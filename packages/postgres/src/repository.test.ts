import { describe, expect, it, vi } from "vitest";
import type { Pool } from "pg";
import { NotFoundError, ValidationError } from "@apiary-dev/core";
import {
  BookingConflictError,
  PostgresBookingRepository,
} from "./repository.js";

type FakePool = Pool & { query: ReturnType<typeof vi.fn> };

const fakePool = (): FakePool =>
  ({ query: vi.fn() }) as unknown as FakePool;

const repo = (pool: FakePool, holdDurationMinutes?: number) =>
  new PostgresBookingRepository(
    pool,
    holdDurationMinutes === undefined ? {} : { holdDurationMinutes },
  );

const queryArgs = (pool: FakePool, callIndex = 0): [string, unknown[]] =>
  pool.query.mock.calls[callIndex] as [string, unknown[]];

describe("PostgresBookingRepository", () => {
  describe("getAvailableWindows (dynamic)", () => {
    it("expands weekly business hours into windows using the provided timezone", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({
        rows: [
          { day_of_week: 1, start_time: "09:00:00", end_time: "17:00:00" },
        ],
      });
      const repository = repo(pool);

      const windows = await repository.getAvailableWindows({
        startDate: new Date("2026-01-05T00:00:00Z"),
        endDate: new Date("2026-01-06T00:00:00Z"),
        mode: "dynamic",
        timeZone: "America/New_York",
      });

      expect(windows).toEqual([
        {
          start: new Date("2026-01-05T14:00:00Z"),
          end: new Date("2026-01-05T22:00:00Z"),
        },
      ]);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("scheduling_business_hours"),
        [null],
      );
    });

    it("passes the providerId filter for scoped business hours", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({ rows: [] });
      const repository = repo(pool);

      await repository.getAvailableWindows({
        startDate: new Date("2026-01-05T00:00:00Z"),
        endDate: new Date("2026-01-06T00:00:00Z"),
        providerId: "provider-1",
        mode: "dynamic",
        timeZone: "UTC",
      });

      const [, params] = queryArgs(pool);
      expect(params).toEqual(["provider-1"]);
    });

    it("expands overnight business hours across midnight", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({
        rows: [
          { day_of_week: 1, start_time: "22:00:00", end_time: "02:00:00" },
        ],
      });
      const repository = repo(pool);

      const windows = await repository.getAvailableWindows({
        startDate: new Date("2026-01-05T00:00:00Z"),
        endDate: new Date("2026-01-07T00:00:00Z"),
        mode: "dynamic",
        timeZone: "UTC",
      });

      expect(windows).toEqual([
        {
          start: new Date("2026-01-05T22:00:00Z"),
          end: new Date("2026-01-06T02:00:00Z"),
        },
      ]);
    });

    it("uses a rule's stored time zone when the caller omits one", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({
        rows: [
          {
            day_of_week: 1,
            start_time: "09:00:00",
            end_time: "17:00:00",
            time_zone: "America/New_York",
          },
        ],
      });
      const repository = repo(pool);

      const windows = await repository.getAvailableWindows({
        startDate: new Date("2026-01-05T00:00:00Z"),
        endDate: new Date("2026-01-06T00:00:00Z"),
        mode: "dynamic",
      });

      expect(windows).toEqual([
        {
          start: new Date("2026-01-05T14:00:00Z"),
          end: new Date("2026-01-05T22:00:00Z"),
        },
      ]);
    });

    it("groups rules by their stored time zones", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({
        rows: [
          {
            day_of_week: 1,
            start_time: "09:00:00",
            end_time: "10:00:00",
            time_zone: "UTC",
          },
          {
            day_of_week: 1,
            start_time: "09:00:00",
            end_time: "10:00:00",
            time_zone: "America/New_York",
          },
        ],
      });
      const repository = repo(pool);

      const windows = await repository.getAvailableWindows({
        startDate: new Date("2026-01-05T00:00:00Z"),
        endDate: new Date("2026-01-06T00:00:00Z"),
        mode: "dynamic",
      });

      expect(windows).toEqual([
        {
          start: new Date("2026-01-05T09:00:00Z"),
          end: new Date("2026-01-05T10:00:00Z"),
        },
        {
          start: new Date("2026-01-05T14:00:00Z"),
          end: new Date("2026-01-05T15:00:00Z"),
        },
      ]);
    });

    it("throws ValidationError when no time zone is available", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({
        rows: [
          {
            day_of_week: 1,
            start_time: "09:00:00",
            end_time: "17:00:00",
            time_zone: null,
          },
        ],
      });
      const repository = repo(pool);

      await expect(
        repository.getAvailableWindows({
          startDate: new Date("2026-01-05T00:00:00Z"),
          endDate: new Date("2026-01-06T00:00:00Z"),
          mode: "dynamic",
        }),
      ).rejects.toBeInstanceOf(ValidationError);
    });
  });

  describe("getAvailableWindows (explicit)", () => {
    it("returns published shifts clipped to the requested range", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({
        rows: [
          {
            start_ts: new Date("2026-01-05T10:00:00Z"),
            end_ts: new Date("2026-01-05T18:00:00Z"),
          },
        ],
      });
      const repository = repo(pool);

      const windows = await repository.getAvailableWindows({
        startDate: new Date("2026-01-05T00:00:00Z"),
        endDate: new Date("2026-01-05T12:00:00Z"),
        mode: "explicit",
        timeZone: "UTC",
      });

      expect(windows).toEqual([
        {
          start: new Date("2026-01-05T10:00:00Z"),
          end: new Date("2026-01-05T12:00:00Z"),
        },
      ]);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining("scheduling_shifts"),
        expect.arrayContaining([
          new Date("2026-01-05T00:00:00Z"),
          new Date("2026-01-05T12:00:00Z"),
        ]),
      );
    });

    it("drops shifts entirely outside the requested range", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({
        rows: [
          {
            start_ts: new Date("2026-01-06T00:00:00Z"),
            end_ts: new Date("2026-01-06T08:00:00Z"),
          },
        ],
      });
      const repository = repo(pool);

      const windows = await repository.getAvailableWindows({
        startDate: new Date("2026-01-05T00:00:00Z"),
        endDate: new Date("2026-01-05T23:00:00Z"),
        mode: "explicit",
        timeZone: "UTC",
      });

      expect(windows).toEqual([]);
    });
  });

  describe("getBookingsInRange", () => {
    it("maps overlapping hold/confirmed rows to TimeRange", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({
        rows: [
          {
            start_ts: new Date("2026-01-05T09:30:00Z"),
            end_ts: new Date("2026-01-05T10:00:00Z"),
          },
        ],
      });
      const repository = repo(pool);

      const bookings = await repository.getBookingsInRange(
        new Date("2026-01-05T00:00:00Z"),
        new Date("2026-01-06T00:00:00Z"),
        "provider-1",
      );

      expect(bookings).toEqual([
        {
          start: new Date("2026-01-05T09:30:00Z"),
          end: new Date("2026-01-05T10:00:00Z"),
        },
      ]);
      const [, params] = queryArgs(pool);
      expect(params).toEqual([
        "provider-1",
        new Date("2026-01-05T00:00:00Z"),
        new Date("2026-01-06T00:00:00Z"),
      ]);
    });

    it("excludes expired holds via the SQL predicate", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({ rows: [] });
      const repository = repo(pool);

      await repository.getBookingsInRange(
        new Date("2026-01-05T00:00:00Z"),
        new Date("2026-01-06T00:00:00Z"),
      );

      const [sql] = queryArgs(pool);
      expect(sql).toContain("hold_expires_at > now()");
    });
  });

  describe("createHold", () => {
    it("creates a hold and returns the token and expiry", async () => {
      const pool = fakePool();
      const expiresAt = new Date("2026-01-05T10:10:00Z");
      pool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 }); // expire stale holds
      pool.query.mockResolvedValue({
        rows: [{ id: "hold-1", hold_expires_at: expiresAt }],
      });
      const repository = repo(pool, 10);

      const result = await repository.createHold({
        serviceId: "svc-1",
        providerId: "provider-1",
        range: {
          start: new Date("2026-01-05T10:00:00Z"),
          end: new Date("2026-01-05T10:30:00Z"),
        },
      });

      expect(result).toEqual({ holdToken: "hold-1", expiresAt });
      const [expireSql] = queryArgs(pool, 0);
      expect(expireSql).toContain("status = 'expired'");
      const [, params] = queryArgs(pool, 1);
      expect(params[0]).toBe("svc-1");
      expect(params[1]).toBe("provider-1");
      expect(params[2]).toEqual(new Date("2026-01-05T10:00:00Z"));
      expect(params[3]).toEqual(new Date("2026-01-05T10:30:00Z"));
    });

    it("throws BookingConflictError on an exclusion violation", async () => {
      const pool = fakePool();
      const violation = new Error("conflicting key value violates exclusion");
      (violation as { code?: string }).code = "23P01";
      pool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 }); // expire stale holds
      pool.query.mockRejectedValue(violation);
      const repository = repo(pool);

      await expect(
        repository.createHold({
          serviceId: "svc-1",
          providerId: "provider-1",
          range: {
            start: new Date("2026-01-05T10:00:00Z"),
            end: new Date("2026-01-05T10:30:00Z"),
          },
        }),
      ).rejects.toBeInstanceOf(BookingConflictError);
    });

    it("rethrows unrelated database errors", async () => {
      const pool = fakePool();
      const dbError = new Error("connection refused");
      pool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 }); // expire stale holds
      pool.query.mockRejectedValue(dbError);
      const repository = repo(pool);

      await expect(
        repository.createHold({
          serviceId: "svc-1",
          providerId: "provider-1",
          range: {
            start: new Date("2026-01-05T10:00:00Z"),
            end: new Date("2026-01-05T10:30:00Z"),
          },
        }),
      ).rejects.toBe(dbError);
    });
  });

  describe("confirmBooking", () => {
    it("confirms a valid hold and returns the booking id", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({
        rows: [{ id: "booking-1" }],
        rowCount: 1,
      });
      const repository = repo(pool);

      const result = await repository.confirmBooking({
        holdToken: "hold-1",
        customerDetails: { name: "Ada" },
      });

      expect(result).toEqual({ bookingId: "booking-1" });
      const [, params] = queryArgs(pool);
      expect(params[1]).toEqual({ name: "Ada" });
    });

    it("throws when the hold is missing or expired", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({ rows: [], rowCount: 0 });
      const repository = repo(pool);

      await expect(
        repository.confirmBooking({
          holdToken: "hold-1",
          customerDetails: {},
        }),
      ).rejects.toBeInstanceOf(BookingConflictError);
    });
  });

  describe("cancelBooking", () => {
    it("cancels a hold or confirmed booking", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({ rows: [{ id: "booking-1" }], rowCount: 1 });
      const repository = repo(pool);

      await expect(repository.cancelBooking("booking-1")).resolves.toBeUndefined();

      const [sql, params] = queryArgs(pool);
      expect(sql).toContain("status = 'cancelled'");
      expect(params).toEqual(["booking-1"]);
    });

    it("throws NotFoundError when no booking was updated", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({ rows: [], rowCount: 0 });
      const repository = repo(pool);

      await expect(repository.cancelBooking("missing")).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });
  });

  describe("getBooking", () => {
    const row = {
      id: "booking-1",
      service_id: "svc-1",
      provider_id: "provider-1",
      start_ts: new Date("2026-01-05T09:00:00Z"),
      end_ts: new Date("2026-01-05T09:30:00Z"),
      status: "confirmed",
      customer_id: null,
      customer_details: { name: "Ada" },
      hold_expires_at: null,
      created_at: new Date("2026-01-01T00:00:00Z"),
    };

    it("maps a row to a Booking", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({ rows: [row], rowCount: 1 });
      const repository = repo(pool);

      const booking = await repository.getBooking("booking-1");

      expect(booking).toMatchObject({
        id: "booking-1",
        serviceId: "svc-1",
        providerId: "provider-1",
        status: "confirmed",
        customerDetails: { name: "Ada" },
      });
      expect(booking?.start.toISOString()).toBe("2026-01-05T09:00:00.000Z");
      expect(booking?.customerId).toBeUndefined();
      expect(booking?.holdExpiresAt).toBeUndefined();
    });

    it("returns null when the booking does not exist", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({ rows: [], rowCount: 0 });
      const repository = repo(pool);

      await expect(repository.getBooking("missing")).resolves.toBeNull();
    });
  });

  describe("listBookings", () => {
    it("builds filters and maps rows", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({
        rows: [
          {
            id: "b1",
            service_id: "s",
            provider_id: "p",
            start_ts: new Date("2026-01-05T09:00:00Z"),
            end_ts: new Date("2026-01-05T09:30:00Z"),
            status: "confirmed",
            customer_id: "c",
            customer_details: null,
            hold_expires_at: null,
            created_at: new Date("2026-01-01T00:00:00Z"),
          },
        ],
        rowCount: 1,
      });
      const repository = repo(pool);

      const bookings = await repository.listBookings({
        providerId: "p",
        status: "confirmed",
        from: new Date("2026-01-01T00:00:00Z"),
      });

      expect(bookings).toHaveLength(1);
      const [sql, params] = queryArgs(pool);
      expect(sql).toContain("provider_id = $1");
      expect(sql).toContain("status = $2");
      expect(sql).toContain("booking_window &&");
      expect(sql).toContain("LIMIT $4 OFFSET $5");
      expect(params.slice(0, 3)).toEqual([
        "p",
        "confirmed",
        new Date("2026-01-01T00:00:00Z"),
      ]);
      expect(params[3]).toBe(100);
      expect(params[4]).toBe(0);
    });

    it("uses no WHERE clause when there are no filters", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({ rows: [], rowCount: 0 });
      const repository = repo(pool);

      await repository.listBookings({});

      const [sql, params] = queryArgs(pool);
      expect(sql).not.toContain("WHERE");
      expect(params).toEqual([100, 0]);
    });
  });

  describe("expireHolds", () => {
    it("returns the number of expired holds", async () => {
      const pool = fakePool();
      pool.query.mockResolvedValue({ rows: [], rowCount: 3 });
      const repository = repo(pool);

      await expect(repository.expireHolds()).resolves.toBe(3);
      const [sql] = queryArgs(pool);
      expect(sql).toContain("status = 'expired'");
    });
  });
});
