# @apiary-dev/core

## 0.3.0

### Minor Changes

- 2f82eeb: Add calendar availability across the stack: a `CalendarDayAvailability` type in
  core, the `getCalendarAvailability` server operation, a
  `GET /availability/calendar` REST route, and a matching client method.
- f2cbb91: Support overnight weekly rules.
  
  - **core:** `expandWeeklyRules` now accepts `endTime <= startTime` (the window
    ends on the following day; equal times mean a 24-hour window) instead of
    throwing.
  - **postgres:** the business-hours table no longer rejects overnight spans, so
    `22:00`–`02:00` style rules can be stored.
- 3b46150: Store time zones per business-hours rule.
  
  - **postgres:** `scheduling_business_hours` gains a `time_zone` column (per
    rule), used when expanding dynamic availability. Rules are grouped by zone and
    merged.
  - **core:** `getAvailableWindows`'s `timeZone` is now optional — a fallback for
    rules that don't store one.
  - **server/client:** `timeZone` is optional for slot/next-slot lookups (it can
    come from storage); calendar availability still requires a zone for grouping.

## 0.2.0

### Minor Changes

- Add booking lifecycle support.
  
  - **core:** extend `BookingRepository` with `cancelBooking`, `getBooking`,
    `listBookings`, and `expireHolds`; add `Booking`, `BookingStatus`, and
    `NotFoundError`.
  - **postgres:** implement the new lifecycle methods (cancel, read, list,
    expire).
  - **server:** add `cancelBooking`, `getBooking`, `listBookings`, `expireHolds`,
    and `findNextAvailableSlot` operations, bound on `createApiary`.
