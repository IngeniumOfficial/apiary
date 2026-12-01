---
title: "@apiary-dev/postgres Reference"
description: "The PostgreSQL adapter: repository, options, and error types — with examples."
---

`@apiary-dev/postgres` implements the core [`BookingRepository`](reference/core/#bookingrepository)
port using `node-postgres`. See the [PostgreSQL guide](guides/postgres/) for
setup, the schema, and behavior notes. In most apps you pass this repository to
`createApiary` rather than calling it directly — see
[Using Apiary in an App](guides/using-apiary-in-an-app/).

## `PostgresBookingRepository`

```ts
class PostgresBookingRepository implements BookingRepository {
  constructor(pool: Pool, options?: PostgresBookingRepositoryOptions);
}
```

Takes a `pg.Pool` instance — you own its lifecycle (create, configure, and
`pool.end()` it yourself).

**Example — construct the repository:**

```ts
import { Pool } from "pg";
import { PostgresBookingRepository } from "@apiary-dev/postgres";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const repository = new PostgresBookingRepository(pool, {
  holdDurationMinutes: 10, // optional, default 10
});
```

### `getAvailableWindows`

```ts
getAvailableWindows(params: {
  startDate: Date;
  endDate: Date;
  providerId?: string;
  mode: "dynamic" | "explicit";
  /** Fallback for rules that do not store their own zone */
  timeZone?: string;
}): Promise<AvailableWindow[]>;
```

- **`mode: "dynamic"`** — reads `scheduling_business_hours` and expands them
  with core's `expandWeeklyRules`. Each rule's `time_zone` is used when set;
  otherwise the optional `timeZone` parameter is the fallback. Rules using
  different zones are expanded separately and merged.
  `provider_id IS NULL` rows act as global fallback rules; a non-null
  `providerId` matches both the provider's rules and the global ones.
- **`mode: "explicit"`** — reads `scheduling_shifts` where `is_published =
  true`, overlapping the requested range, clipped to it, and sorted.

**Example — dynamic business hours:**

```ts
const windows = await repository.getAvailableWindows({
  startDate: new Date("2026-01-05T00:00:00Z"),
  endDate: new Date("2026-01-12T00:00:00Z"),
  providerId,
  mode: "dynamic",
  timeZone: "America/New_York",
});
// -> AvailableWindow[] (UTC Dates)
```

**Example — explicit published shifts:**

```ts
const windows = await repository.getAvailableWindows({
  startDate,
  endDate,
  providerId,
  mode: "explicit",
  timeZone: "America/New_York",
});
```

### `getBookingsInRange`

```ts
getBookingsInRange(
  startDate: Date,
  endDate: Date,
  providerId?: string,
): Promise<TimeRange[]>;
```

Returns confirmed bookings and **active** holds overlapping the range. Expired
holds (`hold_expires_at <= now()`) are excluded.

**Example — feed existing bookings into the slot generator:**

```ts
import { generateTimeSlots } from "@apiary-dev/core";

const bookings = await repository.getBookingsInRange(startDate, endDate, providerId);

const slots = generateTimeSlots({
  windows,
  existingBookings: bookings,
  durationMinutes: 30,
  intervalMinutes: 15,
});
```

### `createHold`

```ts
createHold(params: {
  serviceId: string;
  providerId: string;
  range: TimeRange;
  customerId?: string;
}): Promise<{ holdToken: string; expiresAt: Date }>;
```

Atomically inserts a hold for `range` (half-open `'[)'`). Overlapping holds or
confirmations for the same provider are rejected by the exclusion constraint
and surfaced as [`BookingConflictError`](#bookingconflicterror). Before
inserting, expired holds are marked `'expired'` so stale rows never block
slots. `holdToken` is the booking row's UUID.

**Example — reserve a slot:**

```ts
import { BookingConflictError } from "@apiary-dev/postgres";

try {
  const { holdToken, expiresAt } = await repository.createHold({
    serviceId,
    providerId,
    range: { start: slot.start, end: slot.end },
    customerId,
  });
} catch (error) {
  if (error instanceof BookingConflictError) {
    // the slot was taken by another hold/booking
  }
}
```

### `confirmBooking`

```ts
confirmBooking(params: {
  holdToken: string;
  customerDetails: Record<string, unknown>;
}): Promise<{ bookingId: string }>;
```

Transitions a hold to `confirmed`, storing `customerDetails` in the
`customer_details` JSONB column. Fails with `BookingConflictError` when the
hold is missing or expired. `bookingId` equals the original `holdToken`.

**Example — turn a hold into a booking:**

```ts
const { bookingId } = await repository.confirmBooking({
  holdToken,
  customerDetails: { name: "Ada Lovelace", email: "ada@example.com" },
});
```

### `cancelBooking`

```ts
cancelBooking(bookingId: string): Promise<void>;
```

Sets a hold or confirmed booking to `cancelled`. Throws `NotFoundError` if there
is no such booking (or it is already cancelled/expired).

**Example — cancel a booking:**

```ts
import { NotFoundError } from "@apiary-dev/postgres";

try {
  await repository.cancelBooking(bookingId);
} catch (error) {
  if (error instanceof NotFoundError) {
    // no such booking (or already cancelled)
  }
}
```

### `getBooking`

```ts
getBooking(bookingId: string): Promise<Booking | null>;
```

Returns the booking (with `start`/`end`, `status`, and customer details), or
`null` if it does not exist.

**Example — load a booking for a confirmation page:**

```ts
const booking = await repository.getBooking(bookingId);
if (!booking) return notFound();
return { id: booking.id, start: booking.start, status: booking.status };
```

### `listBookings`

```ts
listBookings(params: BookingListParams): Promise<Booking[]>;

interface BookingListParams {
  providerId?: string;
  customerId?: string;
  from?: Date;   // overlaps [from, ∞)
  to?: Date;     // overlaps (-∞, to)
  status?: BookingStatus;
  limit?: number;  // default 100
  offset?: number;
}
```

Returns bookings matching the filters, ordered by start time.

**Example — a provider's upcoming confirmed bookings:**

```ts
const bookings = await repository.listBookings({
  providerId,
  status: "confirmed",
  from: new Date(),
  limit: 50,
});
```

### `expireHolds`

```ts
expireHolds(): Promise<number>;
```

Marks expired holds (`hold_expires_at <= now()`) as `expired` and returns how
many were updated. `createHold` already does this inline; call it explicitly
from a cron if you want periodic cleanup.

**Example — scheduled cleanup:**

```ts
const expired = await repository.expireHolds();
console.log(`Expired ${expired} stale holds`);
```

## `PostgresBookingRepositoryOptions`

```ts
interface PostgresBookingRepositoryOptions {
  holdDurationMinutes?: number; // default 10
}
```

Controls how long `createHold` reserves a slot before it is considered
expired.

## `BookingConflictError`

```ts
class BookingConflictError extends Error;
```

Thrown when an operation conflicts with an existing booking or hold:

- `createHold` overlapping an existing hold/confirmation (PostgreSQL exclusion
  violation, SQLSTATE `23P01`)
- `confirmBooking` with a missing or expired hold

It is defined in `@apiary-dev/core` and re-exported here for convenience.

It is the single, typed signal for "that slot is no longer available" and maps
naturally to a `409 Conflict` in an HTTP layer. Unrelated database errors are
rethrown unchanged.

## Schema

The migration (`src/migrations/001_init.sql`) creates:

| Table | Purpose | Notable constraints |
| --- | --- | --- |
| `scheduling_business_hours` | Weekly rules (dynamic mode) | `day_of_week` 0–6, `time_zone TEXT` (per rule), nullable `provider_id` (global fallback); `end_time` may be earlier than `start_time` for overnight rules |
| `scheduling_shifts` | Admin shifts (explicit mode) | `shift_window TSTZRANGE`, `is_published` gates availability |
| `scheduling_bookings` | Holds + confirmed bookings | `EXCLUDE USING GIST (provider_id WITH =, booking_window WITH &&) WHERE status IN ('hold','confirmed')` |

Requires the `btree_gist` extension, created by the migration itself.
