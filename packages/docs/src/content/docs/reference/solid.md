---
title: "@apiary-dev/solid Reference"
description: "Unstyled, modular SolidJS 2 widgets — components, props, and helpers."
---

`@apiary-dev/solid` provides **unstyled**, highly modular widgets for **Solid 2**.
No CSS ships; every element accepts class/style props, and `renderDay` /
`renderSlot` let you replace the markup entirely. Data is passed in as props, so
the widgets work with `@apiary-dev/client`, a server function, or anything else.

## Install

```bash
pnpm add @apiary-dev/solid solid-js @solidjs/web
```

Requires Solid 2 (`solid-js` ^2 and `@solidjs/web` ^2). The package ships ESM
only, matching Solid 2's module format.

## `MonthCalendar`

```tsx
function MonthCalendar(props: MonthCalendarProps): JSX.Element;
```

| Prop | Type | Notes |
| --- | --- | --- |
| `year` | `number` | |
| `month` | `number` | 1-indexed |
| `weekStartsOn` | `0 \| 1` | default `0` (Sunday) |
| `class` / `style` | string / style | applied to the root |
| `weekClass` | `string \| (days) => string` | per week row |
| `dayClass` | `string \| (day) => string` | per day cell |
| `blockedDayClass` / `todayClass` / `weekendClass` / `selectedClass` | `string` | state modifiers |
| `selected` | `string` | selected day key (`YYYY-MM-DD`) |
| `renderDay` | `(day, defaultContent) => JSX.Element` | fully custom cell |
| `onDaySelect` | `(day) => void` | click handler |
| `dayLabel` | `(day) => string` | accessible label |

Day buttons expose `data-date`, `data-today`, and `data-blocked`, and are
`disabled` when blocked.

**Example:**

```tsx
import { MonthCalendar } from "@apiary-dev/solid";

<MonthCalendar
  year={2026}
  month={1}
  weekStartsOn={1}
  selected={selectedDate}
  class="calendar"
  dayClass="calendar__day"
  todayClass="calendar__day--today"
  onDaySelect={(day) => setSelectedDate(day.isoString)}
/>
```

## `SlotPicker`

```tsx
function SlotPicker(props: SlotPickerProps): JSX.Element;
```

| Prop | Type | Notes |
| --- | --- | --- |
| `slots` | `TimeSlot[]` | |
| `class` / `style` | string / style | applied to the root |
| `slotClass` | `string \| (slot) => string` | per slot button |
| `availableSlotClass` / `unavailableSlotClass` / `selectedSlotClass` | `string` | state modifiers |
| `selectedStart` | `string` | selected slot start (ISO) |
| `availableOnly` | `boolean` | hide unavailable slots |
| `formatTime` | `(slot) => string` | visible label |
| `renderSlot` | `(slot, defaultContent) => JSX.Element` | fully custom button |
| `onSelect` | `(slot) => void` | click handler |
| `emptyContent` | `JSX.Element` | shown when there are no slots |

Slot buttons expose `data-start` and `data-available`, and are `disabled` when
unavailable.

**Example:**

```tsx
import { SlotPicker } from "@apiary-dev/solid";

<SlotPicker
  slots={slots}
  availableOnly
  class="slots"
  slotClass="slots__item"
  formatTime={(slot) => slot.start.toLocaleTimeString()}
  onSelect={(slot) => selectSlot(slot)}
  emptyContent={<p>Nothing free that day</p>}
/>
```

## Helpers

```ts
function buildCalendar(options: {
  year: number;
  month: number;
  weekStartsOn?: 0 | 1;
}): CalendarDay[][];

function groupSlotsByDay(slots: TimeSlot[], timeZone: string): SlotDay[];
// SlotDay = { isoString: string; slots: TimeSlot[] }

function summarizeAvailability(
  slots: TimeSlot[],
  timeZone: string,
): DayAvailability[];
// DayAvailability = { isoString: string; availableCount: number }
```

**Example — feed a month calendar from fetched slots:**

```ts
import { groupSlotsByDay, summarizeAvailability } from "@apiary-dev/solid";

const byDay = groupSlotsByDay(slots, "America/New_York");
const counts = summarizeAvailability(slots, "America/New_York");
```

## Styling philosophy

- **No bundled CSS.** Components emit semantic class names
  (`apiary-calendar__day`, `apiary-slots__slot`, …) and data attributes.
- **Class/style at every level** via the per-part props above.
- **Total control** through `renderDay` and `renderSlot`, which receive the
  domain object and default content.
- Works with plain CSS, CSS modules, or CSS-in-JS — nothing is imposed.
