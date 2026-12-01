import { describe, expect, it, vi } from "vitest";
import {
  BookingConflictError,
  NotFoundError,
  ValidationError,
} from "@apiary-dev/core";
import { createApiaryClient } from "./client.js";

const at = (iso: string) => new Date(iso);

function mockFetch(status: number, body: unknown): typeof fetch {
  return vi.fn(
    async () =>
      new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
  ) as unknown as typeof fetch;
}

const client = (fetchImpl: typeof fetch) =>
  createApiaryClient({ baseUrl: "https://api.test/api/", fetch: fetchImpl });

const firstCall = (
  fetchImpl: typeof fetch,
): [string, RequestInit] =>
  (
    fetchImpl as unknown as {
      mock: { calls: Array<[string, RequestInit]> };
    }
  ).mock.calls[0];

const slotsParams = {
  startDate: at("2026-01-05T00:00:00Z"),
  endDate: at("2026-01-06T00:00:00Z"),
  timeZone: "UTC",
  durationMinutes: 30,
  intervalMinutes: 15,
};

const holdParams = {
  serviceId: "s",
  providerId: "p",
  range: {
    start: at("2026-01-05T09:00:00Z"),
    end: at("2026-01-05T09:30:00Z"),
  },
};

describe("ApiaryClient", () => {
  it("getSlots builds the query and deserializes dates", async () => {
    const fetchImpl = mockFetch(200, {
      slots: [
        {
          start: "2026-01-05T09:00:00.000Z",
          end: "2026-01-05T09:30:00.000Z",
          available: true,
          reason: "AVAILABLE",
        },
      ],
    });

    const slots = await client(fetchImpl).getSlots(slotsParams);

    expect(slots[0].start).toBeInstanceOf(Date);
    expect(slots[0].start.toISOString()).toBe("2026-01-05T09:00:00.000Z");

    const [url] = firstCall(fetchImpl);
    expect(url).toContain("https://api.test/api/slots?");
    expect(url).toContain("duration=30");
    expect(url).toContain("timeZone=UTC");
  });

  it("createHold posts a body and parses expiresAt", async () => {
    const fetchImpl = mockFetch(201, {
      holdToken: "hold-1",
      expiresAt: "2026-01-05T09:10:00.000Z",
    });

    const hold = await client(fetchImpl).createHold(holdParams);

    expect(hold.holdToken).toBe("hold-1");
    expect(hold.expiresAt).toBeInstanceOf(Date);

    const [, init] = firstCall(fetchImpl);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toMatchObject({
      serviceId: "s",
      providerId: "p",
      start: "2026-01-05T09:00:00.000Z",
    });
  });

  it("maps 409 to BookingConflictError", async () => {
    const fetchImpl = mockFetch(409, { error: "taken" });

    await expect(client(fetchImpl).createHold(holdParams)).rejects.toBeInstanceOf(
      BookingConflictError,
    );
  });

  it("maps 400 to ValidationError", async () => {
    const fetchImpl = mockFetch(400, { error: "bad input" });

    await expect(client(fetchImpl).getSlots(slotsParams)).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it("getBooking returns null on 404", async () => {
    const fetchImpl = mockFetch(404, { error: "not found" });

    await expect(client(fetchImpl).getBooking("missing")).resolves.toBeNull();
  });

  it("maps 404 to NotFoundError for cancelBooking", async () => {
    const fetchImpl = mockFetch(404, { error: "not found" });

    await expect(client(fetchImpl).cancelBooking("missing")).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("listBookings deserializes and sends filters", async () => {
    const fetchImpl = mockFetch(200, {
      bookings: [
        {
          id: "b1",
          serviceId: "s",
          providerId: "p",
          start: "2026-01-05T09:00:00.000Z",
          end: "2026-01-05T09:30:00.000Z",
          status: "confirmed",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    });

    const bookings = await client(fetchImpl).listBookings({
      providerId: "p",
      status: "confirmed",
    });

    expect(bookings[0].start).toBeInstanceOf(Date);
    const [url] = firstCall(fetchImpl);
    expect(url).toContain("providerId=p");
    expect(url).toContain("status=confirmed");
  });

  it("cancelBooking resolves on 204", async () => {
    const fetchImpl = mockFetch(204, undefined);

    await expect(client(fetchImpl).cancelBooking("b1")).resolves.toBeUndefined();
  });

  it("findNextAvailableSlot returns null when no slot is found", async () => {
    const fetchImpl = mockFetch(200, { slot: null });

    await expect(
      client(fetchImpl).findNextAvailableSlot({
        after: at("2026-01-05T00:00:00Z"),
        timeZone: "UTC",
        durationMinutes: 30,
        intervalMinutes: 15,
      }),
    ).resolves.toBeNull();
  });

  it("confirmBooking returns the booking id", async () => {
    const fetchImpl = mockFetch(200, { bookingId: "booking-1" });

    await expect(
      client(fetchImpl).confirmBooking({
        holdToken: "hold-1",
        customerDetails: { name: "Ada" },
      }),
    ).resolves.toEqual({ bookingId: "booking-1" });
  });

  it("getCalendarAvailability deserializes dates", async () => {
    const fetchImpl = mockFetch(200, {
      days: [
        {
          isoString: "2026-01-05",
          date: "2026-01-05T00:00:00.000Z",
          availableCount: 3,
          firstAvailable: "2026-01-05T09:00:00.000Z",
        },
      ],
    });

    const days = await client(fetchImpl).getCalendarAvailability(slotsParams);

    expect(days[0].date).toBeInstanceOf(Date);
    expect(days[0].availableCount).toBe(3);
    expect(days[0].firstAvailable?.toISOString()).toBe(
      "2026-01-05T09:00:00.000Z",
    );

    const [url] = firstCall(fetchImpl);
    expect(url).toContain("/availability/calendar");
  });
});
