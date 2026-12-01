---
title: "@apiary-dev/client Reference"
description: "Typed fetch client for the Apiary REST handler — with examples."
---

`@apiary-dev/client` is a zero-dependency typed `fetch` client for the REST API
produced by [`createFetchHandler`](reference/server/#createfetchhandler). It
deserializes JSON back into `@apiary-dev/core` types (real `Date`s) and maps
error statuses to the core domain errors.

## `createApiaryClient`

```ts
function createApiaryClient(options: ApiaryClientOptions): ApiaryClient;

interface ApiaryClientOptions {
  baseUrl: string;              // e.g. "https://api.example.com/api"
  fetch?: typeof fetch;         // injectable (tests, non-global runtimes)
  headers?: Record<string, string>;
}
```

**Example — create a client:**

```ts
import { createApiaryClient } from "@apiary-dev/client";

const api = createApiaryClient({
  baseUrl: "https://api.example.com/api",
  headers: { authorization: `Bearer ${token}` },
});
```

## Methods

### `getSlots`

```ts
getSlots(params: GetSlotsParams): Promise<TimeSlot[]>;

interface GetSlotsParams {
  startDate: Date;
  endDate: Date;
  /** Fallback IANA timezone; may be stored per rule instead */
  timeZone?: string;
  providerId?: string;
  mode?: "dynamic" | "explicit";
  durationMinutes: number;
  intervalMinutes: number;
  buffers?: BufferConfig;
  minNoticeMinutes?: number;
  maxHorizonMinutes?: number;
}
```

**Example — availability for a range:**

```ts
const slots = await api.getSlots({
  startDate: new Date("2026-01-05T00:00:00Z"),
  endDate: new Date("2026-01-06T00:00:00Z"),
  timeZone: "America/New_York",
  durationMinutes: 30,
  intervalMinutes: 15,
});

const bookable = slots.filter((slot) => slot.available);
```

### `getCalendarAvailability`

```ts
getCalendarAvailability(
  params: CalendarAvailabilityParams, // GetSlotsParams & { timeZone: string }
): Promise<CalendarDayAvailability[]>;
```

Returns per-day availability summaries. A `timeZone` is required here because
the day buckets are local to it.

**Example — render a month heat-map:**

```ts
const days = await api.getCalendarAvailability({
  startDate: new Date("2026-01-01T00:00:00Z"),
  endDate: new Date("2026-02-01T00:00:00Z"),
  timeZone: "America/New_York",
  durationMinutes: 30,
  intervalMinutes: 15,
});
// [{ isoString: "2026-01-05", date: Date, availableCount: 12, firstAvailable: Date }, ...]
```

### `findNextAvailableSlot`

```ts
findNextAvailableSlot(params: FindNextSlotParams): Promise<TimeSlot | null>;
```

**Example — a "next available" button:**

```ts
const next = await api.findNextAvailableSlot({
  after: new Date(),
  timeZone: "America/New_York",
  durationMinutes: 30,
  intervalMinutes: 15,
});
```

### `createHold`

```ts
createHold(params: CreateHoldParams): Promise<{ holdToken: string; expiresAt: Date }>;
```

**Example — reserve a slot:**

```ts
const { holdToken, expiresAt } = await api.createHold({
  serviceId,
  providerId,
  range: { start: slot.start, end: slot.end },
});
```

### `confirmBooking`

```ts
confirmBooking(params: ConfirmBookingParams): Promise<{ bookingId: string }>;
```

**Example — complete the booking:**

```ts
const { bookingId } = await api.confirmBooking({
  holdToken,
  customerDetails: { name: "Ada Lovelace" },
});
```

### `getBooking`

```ts
getBooking(bookingId: string): Promise<Booking | null>;
```

Returns `null` on `404`.

**Example — load a booking:**

```ts
const booking = await api.getBooking(bookingId);
```

### `listBookings`

```ts
listBookings(params?: ListBookingsParams): Promise<Booking[]>;

interface ListBookingsParams {
  providerId?: string;
  customerId?: string;
  status?: BookingStatus;
  from?: Date;
  to?: Date;
  limit?: number;
  offset?: number;
}
```

**Example — a provider's upcoming bookings:**

```ts
const upcoming = await api.listBookings({
  providerId,
  status: "confirmed",
  from: new Date(),
});
```

### `cancelBooking`

```ts
cancelBooking(bookingId: string): Promise<void>;
```

**Example — cancel a booking:**

```ts
await api.cancelBooking(bookingId);
```

## Errors

Error responses are turned into domain errors:

- `409` → `BookingConflictError`
- `400` → `ValidationError`
- `404` → `NotFoundError`

Any other failure throws `ApiaryClientError` with `status` and `body`.

```ts
import { BookingConflictError } from "@apiary-dev/client";

try {
  await api.createHold({ serviceId, providerId, range });
} catch (error) {
  if (error instanceof BookingConflictError) {
    // slot was taken
  }
}
```
