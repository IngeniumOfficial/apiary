---
"@apiary-dev/core": minor
"@apiary-dev/postgres": minor
---

Support overnight weekly rules.

- **core:** `expandWeeklyRules` now accepts `endTime <= startTime` (the window
  ends on the following day; equal times mean a 24-hour window) instead of
  throwing.
- **postgres:** the business-hours table no longer rejects overnight spans, so
  `22:00`–`02:00` style rules can be stored.
