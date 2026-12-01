# @apiary-dev/client

Zero-dependency typed `fetch` client for the Apiary server REST API. It pairs
with `@apiary-dev/server`'s `createFetchHandler` and converts JSON back into
`@apiary-dev/core` domain types (`Date`s, `TimeSlot`s, `Booking`s).

## Install

```bash
pnpm add @apiary-dev/client
```

## Usage

```ts
import { createApiaryClient } from "@apiary-dev/client";

const api = createApiaryClient({
  baseUrl: "https://api.example.com/api",
  // optional: fetch, headers
});

const slots = await api.getSlots({
  startDate: new Date("2026-01-05T00:00:00Z"),
  endDate: new Date("2026-01-06T00:00:00Z"),
  timeZone: "America/New_York",
  durationMinutes: 30,
  intervalMinutes: 15,
});

const { holdToken } = await api.createHold({
  serviceId,
  providerId,
  range: { start: slots[0].start, end: slots[0].end },
});

const { bookingId } = await api.confirmBooking({
  holdToken,
  customerDetails: { name: "Ada" },
});

await api.cancelBooking(bookingId);
```

Methods: `getSlots`, `getCalendarAvailability`, `findNextAvailableSlot`,
`createHold`, `confirmBooking`, `getBooking`, `listBookings`, `cancelBooking`.

Error responses map to the core domain errors: `409 → BookingConflictError`,
`400 → ValidationError`, `404 → NotFoundError`. Other failures throw
`ApiaryClientError` with `status` and `body`.

## Documentation

Full guides and API reference: [apiary-f4n.pages.dev](https://apiary-f4n.pages.dev/).

## License

ISC
