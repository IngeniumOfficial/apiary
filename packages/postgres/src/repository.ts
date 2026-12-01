import type { Pool } from "pg";
import type {
  AvailableWindow,
  Booking,
  BookingListParams,
  BookingRepository,
  BookingStatus,
  TimeRange,
  WeeklyRule,
} from "@apiary-dev/core";
import {
  BookingConflictError,
  NotFoundError,
  ValidationError,
  expandWeeklyRules,
} from "@apiary-dev/core";

export { BookingConflictError } from "@apiary-dev/core";

export interface PostgresBookingRepositoryOptions {
  /** How long a created hold reserves a slot, in minutes (default: 10). */
  holdDurationMinutes?: number;
}

const EXCLUSION_VIOLATION = "23P01";

const isExclusionViolation = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  (error as { code?: string }).code === EXCLUSION_VIOLATION;

const toBooking = (row: any): Booking => ({
  id: row.id,
  serviceId: row.service_id,
  providerId: row.provider_id,
  start: new Date(row.start_ts),
  end: new Date(row.end_ts),
  status: row.status as BookingStatus,
  customerId: row.customer_id ?? undefined,
  customerDetails: row.customer_details ?? undefined,
  holdExpiresAt: row.hold_expires_at ? new Date(row.hold_expires_at) : undefined,
  createdAt: new Date(row.created_at),
});

export class PostgresBookingRepository implements BookingRepository {
  private readonly pool: Pool;
  private readonly holdDurationMinutes: number;

  constructor(pool: Pool, options: PostgresBookingRepositoryOptions = {}) {
    this.pool = pool;
    this.holdDurationMinutes = options.holdDurationMinutes ?? 10;
  }

  async getAvailableWindows(params: {
    startDate: Date;
    endDate: Date;
    providerId?: string;
    mode: "dynamic" | "explicit";
    timeZone?: string;
  }): Promise<AvailableWindow[]> {
    return params.mode === "explicit"
      ? this.getExplicitWindows(params)
      : this.getDynamicWindows(params);
  }

  private async getDynamicWindows(params: {
    startDate: Date;
    endDate: Date;
    providerId?: string;
    timeZone?: string;
  }): Promise<AvailableWindow[]> {
    const result = await this.pool.query(
      `SELECT day_of_week, start_time, end_time, time_zone
       FROM scheduling_business_hours
       WHERE $1::uuid IS NULL OR provider_id = $1 OR provider_id IS NULL`,
      [params.providerId ?? null],
    );

    // Group rules by their effective timezone: a rule's stored zone wins,
    // falling back to the caller's. Different groups may use different zones.
    const groups = new Map<string, WeeklyRule[]>();
    for (const row of result.rows) {
      const timeZone: string | undefined = row.time_zone ?? params.timeZone;
      if (!timeZone) {
        throw new ValidationError(
          "No time zone available: set scheduling_business_hours.time_zone or pass timeZone",
        );
      }
      const rules = groups.get(timeZone) ?? [];
      rules.push({
        dayOfWeek: Number(row.day_of_week) as WeeklyRule["dayOfWeek"],
        startTime: row.start_time.slice(0, 5),
        endTime: row.end_time.slice(0, 5),
      });
      groups.set(timeZone, rules);
    }

    const windows: AvailableWindow[] = [];
    for (const [timeZone, rules] of groups) {
      windows.push(
        ...expandWeeklyRules({
          rules,
          startDate: params.startDate,
          endDate: params.endDate,
          timeZone,
        }),
      );
    }

    windows.sort(
      (a, b) =>
        a.start.getTime() - b.start.getTime() ||
        a.end.getTime() - b.end.getTime(),
    );

    const seen = new Set<string>();
    const merged: AvailableWindow[] = [];
    for (const window of windows) {
      const key = `${window.start.getTime()}:${window.end.getTime()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(window);
    }

    return merged;
  }

  private async getExplicitWindows(params: {
    startDate: Date;
    endDate: Date;
    providerId?: string;
  }): Promise<AvailableWindow[]> {
    const result = await this.pool.query(
      `SELECT lower(shift_window) AS start_ts, upper(shift_window) AS end_ts
       FROM scheduling_shifts
       WHERE is_published = true
         AND ($1::uuid IS NULL OR provider_id = $1)
         AND shift_window && tstzrange($2::timestamptz, $3::timestamptz, '[)')`,
      [params.providerId ?? null, params.startDate, params.endDate],
    );

    const startMs = params.startDate.getTime();
    const endMs = params.endDate.getTime();
    const windows: AvailableWindow[] = [];

    for (const row of result.rows) {
      const clippedStart = Math.max(new Date(row.start_ts).getTime(), startMs);
      const clippedEnd = Math.min(new Date(row.end_ts).getTime(), endMs);
      if (clippedEnd > clippedStart) {
        windows.push({
          start: new Date(clippedStart),
          end: new Date(clippedEnd),
        });
      }
    }

    windows.sort(
      (a, b) =>
        a.start.getTime() - b.start.getTime() ||
        a.end.getTime() - b.end.getTime(),
    );

    return windows;
  }

  async getBookingsInRange(
    startDate: Date,
    endDate: Date,
    providerId?: string,
  ): Promise<TimeRange[]> {
    const result = await this.pool.query(
      `SELECT lower(booking_window) AS start_ts, upper(booking_window) AS end_ts
       FROM scheduling_bookings
       WHERE status IN ('hold', 'confirmed')
         AND (status = 'confirmed' OR hold_expires_at > now())
         AND ($1::uuid IS NULL OR provider_id = $1)
         AND booking_window && tstzrange($2::timestamptz, $3::timestamptz, '[)')`,
      [providerId ?? null, startDate, endDate],
    );

    return result.rows.map((row) => ({
      start: new Date(row.start_ts),
      end: new Date(row.end_ts),
    }));
  }

  async createHold(params: {
    serviceId: string;
    providerId: string;
    range: TimeRange;
    customerId?: string;
  }): Promise<{ holdToken: string; expiresAt: Date }> {
    const expiresAt = new Date(
      Date.now() + this.holdDurationMinutes * 60 * 1000,
    );

    // The exclusion constraint blocks any row with status IN ('hold', 'confirmed')
    // regardless of expiry, so expire stale holds first or they would block slots forever.
    await this.pool.query(
      `UPDATE scheduling_bookings
       SET status = 'expired'
       WHERE status = 'hold' AND hold_expires_at <= now()`,
      [],
    );

    try {
      const result = await this.pool.query(
        `INSERT INTO scheduling_bookings
           (service_id, provider_id, booking_window, status, customer_id, hold_expires_at)
         VALUES ($1, $2, tstzrange($3::timestamptz, $4::timestamptz, '[)'), 'hold', $5, $6)
         RETURNING id, hold_expires_at`,
        [
          params.serviceId,
          params.providerId,
          params.range.start,
          params.range.end,
          params.customerId ?? null,
          expiresAt,
        ],
      );

      return {
        holdToken: result.rows[0].id,
        expiresAt: new Date(result.rows[0].hold_expires_at),
      };
    } catch (error) {
      if (isExclusionViolation(error)) {
        throw new BookingConflictError();
      }
      throw error;
    }
  }

  async confirmBooking(params: {
    holdToken: string;
    customerDetails: Record<string, unknown>;
  }): Promise<{ bookingId: string }> {
    const result = await this.pool.query(
      `UPDATE scheduling_bookings
       SET status = 'confirmed', customer_details = $2
       WHERE id = $1::uuid
         AND status = 'hold'
         AND hold_expires_at > now()
       RETURNING id`,
      [params.holdToken, params.customerDetails],
    );

    if (result.rowCount === 0) {
      throw new BookingConflictError("Hold not found or already expired.");
    }

    return { bookingId: result.rows[0].id };
  }

  async cancelBooking(bookingId: string): Promise<void> {
    const result = await this.pool.query(
      `UPDATE scheduling_bookings
       SET status = 'cancelled'
       WHERE id = $1::uuid AND status IN ('hold', 'confirmed')
       RETURNING id`,
      [bookingId],
    );

    if (result.rowCount === 0) {
      throw new NotFoundError(
        `Booking not found or already cancelled: ${bookingId}`,
      );
    }
  }

  async getBooking(bookingId: string): Promise<Booking | null> {
    const result = await this.pool.query(
      `SELECT id, service_id, provider_id,
              lower(booking_window) AS start_ts,
              upper(booking_window) AS end_ts,
              status, customer_id, customer_details,
              hold_expires_at, created_at
       FROM scheduling_bookings
       WHERE id = $1::uuid`,
      [bookingId],
    );

    const row = result.rows[0];
    return row ? toBooking(row) : null;
  }

  async listBookings(params: BookingListParams): Promise<Booking[]> {
    const clauses: string[] = [];
    const values: unknown[] = [];

    const add = (sql: string, value: unknown) => {
      clauses.push(sql.replace("$?", `$${values.length + 1}`));
      values.push(value);
    };

    if (params.providerId) add("provider_id = $?", params.providerId);
    if (params.customerId) add("customer_id = $?", params.customerId);
    if (params.status) add("status = $?", params.status);
    if (params.from) {
      add(
        "booking_window && tstzrange($?::timestamptz, 'infinity', '[)')",
        params.from,
      );
    }
    if (params.to) {
      add(
        "booking_window && tstzrange('-infinity', $?::timestamptz, '[)')",
        params.to,
      );
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const limitIndex = values.push(params.limit ?? 100);
    const offsetIndex = values.push(params.offset ?? 0);

    const result = await this.pool.query(
      `SELECT id, service_id, provider_id,
              lower(booking_window) AS start_ts,
              upper(booking_window) AS end_ts,
              status, customer_id, customer_details,
              hold_expires_at, created_at
       FROM scheduling_bookings
       ${where}
       ORDER BY lower(booking_window)
       LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
      values,
    );

    return result.rows.map(toBooking);
  }

  async expireHolds(): Promise<number> {
    const result = await this.pool.query(
      `UPDATE scheduling_bookings
       SET status = 'expired'
       WHERE status = 'hold' AND hold_expires_at <= now()`,
      [],
    );

    return result.rowCount ?? 0;
  }
}
