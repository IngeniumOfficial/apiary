import { describe, expect, it, vi } from "vitest";
import type { BookingRepository } from "@apiary-dev/core";
import { NotFoundError } from "@apiary-dev/core";
import { createFetchHandler } from "./fetch-handler.js";

const at = (iso: string) => new Date(iso);

function makeRepository(
  overrides: Partial<Record<keyof BookingRepository, unknown>> = {},
): BookingRepository {
  return {
    getAvailableWindows: vi.fn().mockResolvedValue([
      { start: at("2026-01-05T09:00:00Z"), end: at("2026-01-05T10:00:00Z") },
    ]),
    getBookingsInRange: vi.fn().mockResolvedValue([]),
    createHold: vi.fn().mockResolvedValue({
      holdToken: "hold-1",
      expiresAt: at("2026-01-05T09:10:00Z"),
    }),
    confirmBooking: vi.fn().mockResolvedValue({ bookingId: "booking-1" }),
    cancelBooking: vi.fn().mockResolvedValue(undefined),
    getBooking: vi.fn().mockResolvedValue(null),
    listBookings: vi.fn().mockResolvedValue([]),
    expireHolds: vi.fn().mockResolvedValue(0),
    ...overrides,
  } as unknown as BookingRepository;
}

function makeHandler(
  overrides: Partial<Record<keyof BookingRepository, unknown>> = {},
  options: { basePath?: string } = {},
) {
  return createFetchHandler({
    repository: makeRepository(overrides),
    defaults: { timeZone: "UTC", durationMinutes: 30, intervalMinutes: 30 },
    ...options,
  });
}

const SLOTS_QUERY =
  "start=2026-01-05T00:00:00Z&end=2026-01-06T00:00:00Z&timeZone=UTC&duration=30&interval=30";

describe("createFetchHandler", () => {
  it("GET /slots returns serialized slots", async () => {
    const handler = makeHandler();

    const res = await handler(new Request(`http://test/slots?${SLOTS_QUERY}`));

    expect(res.status).toBe(200);
    const body = (await res.json()) as { slots: Array<Record<string, unknown>> };
    expect(body.slots).toHaveLength(2);
    expect(body.slots[0]).toMatchObject({
      start: "2026-01-05T09:00:00.000Z",
    });
    expect(typeof body.slots[0].available).toBe("boolean");
    expect(typeof body.slots[0].reason).toBe("string");
  });

  it("GET /slots returns 400 for invalid input", async () => {
    const handler = makeHandler();

    const res = await handler(new Request("http://test/slots"));

    expect(res.status).toBe(400);
  });

  it("POST /holds creates a hold", async () => {
    const handler = makeHandler();

    const res = await handler(
      new Request("http://test/holds", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          serviceId: "svc-1",
          providerId: "provider-1",
          start: "2026-01-05T09:00:00Z",
          end: "2026-01-05T09:30:00Z",
        }),
      }),
    );

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({
      holdToken: "hold-1",
      expiresAt: "2026-01-05T09:10:00.000Z",
    });
  });

  it("maps a BookingConflictError on POST /holds to 409", async () => {
    const { BookingConflictError } = await import("@apiary-dev/core");
    const handler = makeHandler({
      createHold: vi.fn().mockRejectedValue(new BookingConflictError()),
    });

    const res = await handler(
      new Request("http://test/holds", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          serviceId: "svc-1",
          providerId: "provider-1",
          start: "2026-01-05T09:00:00Z",
          end: "2026-01-05T09:30:00Z",
        }),
      }),
    );

    expect(res.status).toBe(409);
  });

  it("POST /bookings/confirm confirms a hold", async () => {
    const handler = makeHandler();

    const res = await handler(
      new Request("http://test/bookings/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          holdToken: "hold-1",
          customerDetails: { name: "Ada" },
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ bookingId: "booking-1" });
  });

  it("GET /bookings returns a serialized list", async () => {
    const handler = makeHandler({
      listBookings: vi.fn().mockResolvedValue([
        {
          id: "booking-1",
          serviceId: "svc-1",
          providerId: "provider-1",
          start: at("2026-01-05T09:00:00Z"),
          end: at("2026-01-05T09:30:00Z"),
          status: "confirmed",
          createdAt: at("2026-01-01T00:00:00Z"),
        },
      ]),
    });

    const res = await handler(new Request("http://test/bookings?providerId=p1"));

    expect(res.status).toBe(200);
    const body = (await res.json()) as { bookings: Array<Record<string, unknown>> };
    expect(body.bookings[0]).toMatchObject({
      id: "booking-1",
      start: "2026-01-05T09:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
  });

  it("GET /bookings/:id returns 404 when missing", async () => {
    const handler = makeHandler();

    const res = await handler(new Request("http://test/bookings/abc"));

    expect(res.status).toBe(404);
  });

  it("POST /bookings/:id/cancel returns 204", async () => {
    const handler = makeHandler();

    const res = await handler(
      new Request("http://test/bookings/abc/cancel", { method: "POST" }),
    );

    expect(res.status).toBe(204);
  });

  it("maps NotFoundError to 404", async () => {
    const handler = makeHandler({
      cancelBooking: vi.fn().mockRejectedValue(new NotFoundError("nope")),
    });

    const res = await handler(
      new Request("http://test/bookings/abc/cancel", { method: "POST" }),
    );

    expect(res.status).toBe(404);
  });

  it("returns 404 for unknown routes", async () => {
    const handler = makeHandler();

    const res = await handler(new Request("http://test/nope"));

    expect(res.status).toBe(404);
  });

  it("honours a basePath", async () => {
    const handler = makeHandler({}, { basePath: "/api" });

    const res = await handler(new Request(`http://test/api/slots?${SLOTS_QUERY}`));

    expect(res.status).toBe(200);
  });

  it("GET /availability/calendar summarizes per day", async () => {
    const start = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    start.setUTCHours(9, 0, 0, 0);
    const end = new Date(start.getTime() + 60 * 60 * 1000);

    const handler = makeHandler({
      getAvailableWindows: vi.fn().mockResolvedValue([{ start, end }]),
    });

    const query = new URLSearchParams({
      start: new Date(start.getTime() - 60 * 60 * 1000).toISOString(),
      end: new Date(end.getTime() + 60 * 60 * 1000).toISOString(),
      timeZone: "UTC",
      duration: "30",
      interval: "30",
    });

    const res = await handler(
      new Request(`http://test/availability/calendar?${query}`),
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      days: Array<{ isoString: string; date: string; availableCount: number }>;
    };
    expect(body.days).toHaveLength(1);
    expect(body.days[0].availableCount).toBe(2);
    expect(typeof body.days[0].date).toBe("string");
  });

  it("GET /slots works without a timeZone (stored zones)", async () => {
    const handler = makeHandler();

    const res = await handler(
      new Request(
        "http://test/slots?start=2026-01-05T00:00:00Z&end=2026-01-06T00:00:00Z&duration=30&interval=30",
      ),
    );

    expect(res.status).toBe(200);
  });

  it("GET /availability/calendar requires a timeZone", async () => {
    const handler = makeHandler();

    const res = await handler(
      new Request(
        "http://test/availability/calendar?start=2026-01-05T00:00:00Z&end=2026-01-06T00:00:00Z&duration=30&interval=30",
      ),
    );

    expect(res.status).toBe(400);
  });
});
