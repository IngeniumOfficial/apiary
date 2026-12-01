# @apiary-dev/client

## 0.2.0

### Minor Changes

- 2f82eeb: Add calendar availability across the stack: a `CalendarDayAvailability` type in
  core, the `getCalendarAvailability` server operation, a
  `GET /availability/calendar` REST route, and a matching client method.
- 3b46150: Store time zones per business-hours rule.
  
  - **postgres:** `scheduling_business_hours` gains a `time_zone` column (per
    rule), used when expanding dynamic availability. Rules are grouped by zone and
    merged.
  - **core:** `getAvailableWindows`'s `timeZone` is now optional — a fallback for
    rules that don't store one.
  - **server/client:** `timeZone` is optional for slot/next-slot lookups (it can
    come from storage); calendar availability still requires a zone for grouping.

### Patch Changes

- Updated dependencies [2f82eeb]
- Updated dependencies [f2cbb91]
- Updated dependencies [3b46150]
  - @apiary-dev/core@0.3.0
