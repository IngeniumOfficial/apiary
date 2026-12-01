import type { Booking, CalendarDayAvailability, TimeSlot } from "@apiary-dev/core";
import {
  BookingConflictError,
  NotFoundError,
  ValidationError,
} from "@apiary-dev/core";
import type {
  ApiaryClientOptions,
  CalendarAvailabilityParams,
  ConfirmBookingParams,
  CreateHoldParams,
  FindNextSlotParams,
  GetSlotsParams,
  ListBookingsParams,
} from "./types.js";

/** Thrown for non-domain API failures (5xx, unexpected statuses). */
export class ApiaryClientError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown, message: string) {
    super(message);
    this.name = "ApiaryClientError";
    this.status = status;
    this.body = body;
  }
}

type QueryValue = string | number | undefined;

interface SerializedSlot {
  start: string;
  end: string;
  available: boolean;
  reason: TimeSlot["reason"];
}

type SerializedBooking = Omit<
  Booking,
  "start" | "end" | "createdAt" | "holdExpiresAt"
> & {
  start: string;
  end: string;
  createdAt: string;
  holdExpiresAt?: string;
};

const trimTrailingSlash = (value: string): string => value.replace(/\/$/, "");

function toQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

const toDate = (value: string): Date => new Date(value);

const deserializeSlot = (slot: SerializedSlot): TimeSlot => ({
  start: toDate(slot.start),
  end: toDate(slot.end),
  available: slot.available,
  reason: slot.reason,
});

const deserializeBooking = (booking: SerializedBooking): Booking => ({
  ...booking,
  start: toDate(booking.start),
  end: toDate(booking.end),
  createdAt: toDate(booking.createdAt),
  holdExpiresAt: booking.holdExpiresAt
    ? toDate(booking.holdExpiresAt)
    : undefined,
});

interface SerializedCalendarDay {
  isoString: string;
  date: string;
  availableCount: number;
  firstAvailable?: string;
}

const deserializeCalendarDay = (
  day: SerializedCalendarDay,
): CalendarDayAvailability => ({
  isoString: day.isoString,
  date: toDate(day.date),
  availableCount: day.availableCount,
  firstAvailable: day.firstAvailable ? toDate(day.firstAvailable) : undefined,
});

function slotsQuery(params: GetSlotsParams): string {
  return toQuery({
    start: params.startDate.toISOString(),
    end: params.endDate.toISOString(),
    timeZone: params.timeZone,
    providerId: params.providerId,
    mode: params.mode,
    duration: params.durationMinutes,
    interval: params.intervalMinutes,
    bufferBefore: params.buffers?.beforeMinutes,
    bufferAfter: params.buffers?.afterMinutes,
    minNotice: params.minNoticeMinutes,
    maxHorizon: params.maxHorizonMinutes,
  });
}

/** Typed client for the `@apiary-dev/server` REST handler. */
export class ApiaryClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly headers: Record<string, string>;

  constructor(options: ApiaryClientOptions) {
    this.baseUrl = trimTrailingSlash(options.baseUrl);
    this.fetchImpl = options.fetch ?? globalThis.fetch;
    this.headers = options.headers ?? {};

    if (typeof this.fetchImpl !== "function") {
      throw new Error(
        "No fetch implementation available; pass one via `options.fetch`",
      );
    }
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        "content-type": "application/json",
        ...this.headers,
        ...(init?.headers as Record<string, string> | undefined),
      },
    });

    if (!response.ok) {
      let body: unknown = null;
      try {
        body = await response.json();
      } catch {
        // ignore non-JSON error bodies
      }

      const message =
        body && typeof body === "object" && "error" in body
          ? String((body as { error: unknown }).error)
          : `Request failed with status ${response.status}`;

      if (response.status === 409) throw new BookingConflictError(message);
      if (response.status === 400) throw new ValidationError(message);
      if (response.status === 404) throw new NotFoundError(message);
      throw new ApiaryClientError(response.status, body, message);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  }

  async getSlots(params: GetSlotsParams): Promise<TimeSlot[]> {
    const data = await this.request<{ slots: SerializedSlot[] }>(
      `/slots${slotsQuery(params)}`,
    );
    return data.slots.map(deserializeSlot);
  }

  async getCalendarAvailability(
    params: CalendarAvailabilityParams,
  ): Promise<CalendarDayAvailability[]> {
    const data = await this.request<{ days: SerializedCalendarDay[] }>(
      `/availability/calendar${slotsQuery(params)}`,
    );
    return data.days.map(deserializeCalendarDay);
  }

  async findNextAvailableSlot(
    params: FindNextSlotParams,
  ): Promise<TimeSlot | null> {
    const query = toQuery({
      after: (params.after ?? new Date()).toISOString(),
      timeZone: params.timeZone,
      providerId: params.providerId,
      duration: params.durationMinutes,
      interval: params.intervalMinutes,
      lookaheadDays: params.lookaheadDays,
    });

    const data = await this.request<{ slot: SerializedSlot | null }>(
      `/next-slot${query}`,
    );
    return data.slot ? deserializeSlot(data.slot) : null;
  }

  async createHold(
    params: CreateHoldParams,
  ): Promise<{ holdToken: string; expiresAt: Date }> {
    const data = await this.request<{ holdToken: string; expiresAt: string }>(
      "/holds",
      {
        method: "POST",
        body: JSON.stringify({
          serviceId: params.serviceId,
          providerId: params.providerId,
          start: params.range.start.toISOString(),
          end: params.range.end.toISOString(),
          customerId: params.customerId,
        }),
      },
    );

    return { holdToken: data.holdToken, expiresAt: toDate(data.expiresAt) };
  }

  async confirmBooking(
    params: ConfirmBookingParams,
  ): Promise<{ bookingId: string }> {
    return this.request<{ bookingId: string }>("/bookings/confirm", {
      method: "POST",
      body: JSON.stringify(params),
    });
  }

  async getBooking(bookingId: string): Promise<Booking | null> {
    try {
      const data = await this.request<{ booking: SerializedBooking }>(
        `/bookings/${encodeURIComponent(bookingId)}`,
      );
      return deserializeBooking(data.booking);
    } catch (error) {
      if (error instanceof NotFoundError) return null;
      throw error;
    }
  }

  async listBookings(params: ListBookingsParams = {}): Promise<Booking[]> {
    const query = toQuery({
      providerId: params.providerId,
      customerId: params.customerId,
      status: params.status,
      from: params.from?.toISOString(),
      to: params.to?.toISOString(),
      limit: params.limit,
      offset: params.offset,
    });

    const data = await this.request<{ bookings: SerializedBooking[] }>(
      `/bookings${query}`,
    );
    return data.bookings.map(deserializeBooking);
  }

  async cancelBooking(bookingId: string): Promise<void> {
    await this.request<void>(
      `/bookings/${encodeURIComponent(bookingId)}/cancel`,
      { method: "POST" },
    );
  }
}

/** Create a typed client for an Apiary REST handler. */
export function createApiaryClient(
  options: ApiaryClientOptions,
): ApiaryClient {
  return new ApiaryClient(options);
}
