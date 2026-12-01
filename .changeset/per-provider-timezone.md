---
"@apiary-dev/core": minor
"@apiary-dev/postgres": minor
"@apiary-dev/server": minor
"@apiary-dev/client": minor
---

Store time zones per business-hours rule.

- **postgres:** `scheduling_business_hours` gains a `time_zone` column (per
  rule), used when expanding dynamic availability. Rules are grouped by zone and
  merged.
- **core:** `getAvailableWindows`'s `timeZone` is now optional — a fallback for
  rules that don't store one.
- **server/client:** `timeZone` is optional for slot/next-slot lookups (it can
  come from storage); calendar availability still requires a zone for grouping.
