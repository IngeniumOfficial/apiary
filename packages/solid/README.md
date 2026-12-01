# @apiary-dev/solid

Unstyled, modular **SolidJS 2** widgets for Apiary. Ship scheduling UI without
inheriting anyone's design system: every element takes class/style props, every
piece can be replaced with a render prop, and nothing ships CSS.

Requires Solid 2 (`solid-js` ^2 and `@solidjs/web` ^2); the package ships ESM
only, matching Solid 2.

## Install

```bash
pnpm add @apiary-dev/solid solid-js @solidjs/web
```

## Components

### `MonthCalendar`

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

Customise structure and styling with per-part class props, `style`, `renderDay`,
and `dayLabel`. Day cells expose `data-date`, `data-today`, and `data-blocked`
attributes.

### `SlotPicker`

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

Slot buttons expose `data-start` / `data-available` attributes, are `disabled`
when unavailable, and can be fully replaced with `renderSlot`.

## Helpers

```ts
import {
  buildCalendar,
  groupSlotsByDay,
  summarizeAvailability,
} from "@apiary-dev/solid";

const grid = buildCalendar({ year: 2026, month: 1 });
const days = groupSlotsByDay(slots, "America/New_York");
const summary = summarizeAvailability(slots, "America/New_York");
```

## Styling philosophy

There is **no bundled CSS**. The components emit semantic class names
(`apiary-calendar__day`, `apiary-slots__slot`, …) and data attributes, and
accept class/style props at every level — style them with plain CSS, CSS
modules, or CSS-in-JS. If the default markup is too restricting, `renderDay` and
`renderSlot` give you the data and total control.

## Documentation

Full guides and API reference: [apiary-f4n.pages.dev](https://apiary-f4n.pages.dev/).

## License

ISC
