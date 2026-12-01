import type { BookingStatus } from "@apiary-dev/core";
import {
  BookingConflictError,
  NotFoundError,
  ValidationError,
} from "@apiary-dev/core";
import { createApiary } from "./facade.js";
import type { ApiaryOptions } from "./facade.js";
import {
  parseSlotsQuery,
  serializeBooking,
  serializeCalendarDayAvailability,
  serializeSlot,
} from "./parse.js";

export interface FetchHandlerOptions extends ApiaryOptions {
  /** Base path prefix for every route (default: "") */
  basePath?: string;
}

const JSON_HEADERS = { "content-type": "application/json" };

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });

const noContent = (): Response => new Response(null, { status: 204 });

function errorResponse(error: unknown): Response {
  if (error instanceof BookingConflictError) {
    return json({ error: error.message }, 409);
  }
  if (error instanceof ValidationError) {
    return json({ error: error.message }, 400);
  }
  if (error instanceof NotFoundError) {
    return json({ error: error.message }, 404);
  }
  return json({ error: "Internal server error" }, 500);
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    return (await request.json()) as Record<string, unknown>;
  } catch {
    throw new ValidationError("Invalid JSON body");
  }
}

function requireString(
  body: Record<string, unknown>,
  key: string,
): string {
  const value = body[key];
  if (typeof value !== "string" || value === "") {
    throw new ValidationError(`Missing required field "${key}"`);
  }
  return value;
}

function parseDate(value: string, name: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ValidationError(`Invalid date for "${name}": ${value}`);
  }
  return date;
}

function dateParam(value: string | null, name: string): Date | undefined {
  return value ? parseDate(value, name) : undefined;
}

function numberParam(value: string | null, name: string): number | undefined {
  if (value === null || value === "") return undefined;
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new ValidationError(`Invalid number for "${name}": ${value}`);
  }
  return num;
}

/**
 * Build a Web Standard `Request → Response` fetch handler exposing the Apiary
 * operations as REST routes.
 *
 * Routes:
 * - `GET  /slots` — `parseSlotsQuery` → `{ slots }`
 * - `GET  /next-slot` — `{ slot | null }`
 * - `POST /holds` — `{ holdToken, expiresAt }`
 * - `POST /bookings/confirm` — `{ bookingId }`
 * - `GET  /bookings` — `{ bookings }`
 * - `GET  /bookings/:id` — `{ booking }`
 * - `POST /bookings/:id/cancel` — 204
 */
export function createFetchHandler(
  options: FetchHandlerOptions,
): (request: Request) => Promise<Response> {
  const apiary = createApiary({
    repository: options.repository,
    defaults: options.defaults,
  });
  const basePath = (options.basePath ?? "").replace(/\/$/, "");

  return async (request) => {
    try {
      const url = new URL(request.url);
      const path = basePath && url.pathname.startsWith(basePath)
        ? url.pathname.slice(basePath.length)
        : url.pathname;
      const method = request.method.toUpperCase();
      const params = url.searchParams;

      if (method === "GET" && path === "/slots") {
        const slots = await apiary.getSlots(parseSlotsQuery(params));
        return json({ slots: slots.map(serializeSlot) });
      }

      if (method === "GET" && path === "/availability/calendar") {
        const input = parseSlotsQuery(params);
        if (!input.timeZone) {
          throw new ValidationError(
            'Missing required query parameter "timeZone" for calendar availability',
          );
        }
        const days = await apiary.getCalendarAvailability({
          ...input,
          timeZone: input.timeZone,
        });
        return json({ days: days.map(serializeCalendarDayAvailability) });
      }

      if (method === "GET" && path === "/next-slot") {
        const slot = await apiary.findNextAvailableSlot({
          after: dateParam(params.get("after"), "after") ?? new Date(),
          timeZone: params.get("timeZone") ?? undefined,
          providerId: params.get("providerId") ?? undefined,
          durationMinutes: numberParam(params.get("duration"), "duration"),
          intervalMinutes: numberParam(params.get("interval"), "interval"),
          lookaheadDays: numberParam(params.get("lookaheadDays"), "lookaheadDays"),
        });
        return json({ slot: slot ? serializeSlot(slot) : null });
      }

      if (method === "POST" && path === "/holds") {
        const body = await readBody(request);
        const result = await apiary.createHold({
          serviceId: requireString(body, "serviceId"),
          providerId: requireString(body, "providerId"),
          range: {
            start: parseDate(requireString(body, "start"), "start"),
            end: parseDate(requireString(body, "end"), "end"),
          },
          customerId: body.customerId ? String(body.customerId) : undefined,
        });
        return json(result, 201);
      }

      if (method === "POST" && path === "/bookings/confirm") {
        const body = await readBody(request);
        const result = await apiary.confirmBooking({
          holdToken: requireString(body, "holdToken"),
          customerDetails:
            (body.customerDetails as Record<string, unknown> | undefined) ?? {},
        });
        return json(result);
      }

      if (method === "GET" && path === "/bookings") {
        const bookings = await apiary.listBookings({
          providerId: params.get("providerId") ?? undefined,
          customerId: params.get("customerId") ?? undefined,
          status: (params.get("status") as BookingStatus | null) ?? undefined,
          from: dateParam(params.get("from"), "from"),
          to: dateParam(params.get("to"), "to"),
          limit: numberParam(params.get("limit"), "limit"),
          offset: numberParam(params.get("offset"), "offset"),
        });
        return json({ bookings: bookings.map(serializeBooking) });
      }

      const bookingMatch = /^\/bookings\/([^/]+)(\/cancel)?$/.exec(path);
      if (bookingMatch) {
        const [, bookingId, cancel] = bookingMatch;

        if (cancel && method === "POST") {
          await apiary.cancelBooking({ bookingId });
          return noContent();
        }

        if (!cancel && method === "GET") {
          const booking = await apiary.getBooking({ bookingId });
          if (!booking) return json({ error: "Booking not found" }, 404);
          return json({ booking: serializeBooking(booking) });
        }
      }

      return json({ error: "Not found" }, 404);
    } catch (error) {
      return errorResponse(error);
    }
  };
}
