import { For, createMemo, type JSX } from "solid-js";
import type { CalendarDay } from "@apiary-dev/core";
import { buildCalendar, type MonthCalendarOptions } from "./model.js";

export interface MonthCalendarProps extends MonthCalendarOptions {
  /** Class on the root element */
  class?: string;
  /** Inline style on the root element */
  style?: JSX.CSSProperties | string;
  /** Conditional classes on the root element */
  classList?: Record<string, boolean | undefined>;
  /** Class (or function) for each week row */
  weekClass?: string | ((days: CalendarDay[]) => string);
  /** Class (or function) for each day cell */
  dayClass?: string | ((day: CalendarDay) => string);
  /** Extra class for blocked/padding days */
  blockedDayClass?: string;
  /** Extra class for today */
  todayClass?: string;
  /** Extra class for weekends */
  weekendClass?: string;
  /** Extra class for the selected day */
  selectedClass?: string;
  /** Selected day key (local "YYYY-MM-DD") */
  selected?: string;
  /** Fully custom cell renderer */
  renderDay?: (day: CalendarDay, defaultContent: JSX.Element) => JSX.Element;
  /** Called when a day is clicked */
  onDaySelect?: (day: CalendarDay) => void;
  /** Accessible label per day (defaults to its date) */
  dayLabel?: (day: CalendarDay) => string;
}

const cx = (...parts: Array<string | false | undefined>): string =>
  parts.filter(Boolean).join(" ");

/**
 * Unstyled month calendar. No CSS is shipped; style it with the class props or
 * replace the cells entirely with `renderDay`. Day cells expose `data-date`,
 * `data-today`, and `data-blocked` attributes.
 */
export function MonthCalendar(props: MonthCalendarProps): JSX.Element {
  const grid = createMemo(() =>
    buildCalendar({
      year: props.year,
      month: props.month,
      weekStartsOn: props.weekStartsOn,
    }),
  );

  return (
    <div
      class={cx("apiary-calendar", props.class)}
      classList={props.classList}
      style={props.style}
      data-month={`${props.year}-${props.month}`}
    >
      <For each={grid()}>
        {(week) => (
          <div
            class={cx(
              "apiary-calendar__week",
              typeof props.weekClass === "function"
                ? props.weekClass(week)
                : props.weekClass,
            )}
            role="row"
          >
            <For each={week}>
              {(day) => {
                const content = () => (
                  <span class="apiary-calendar__day-number">
                    {day.dayOfMonth}
                  </span>
                );
                const dayClass =
                  typeof props.dayClass === "function"
                    ? props.dayClass(day)
                    : props.dayClass;

                return (
                  <button
                    type="button"
                    role="gridcell"
                    class={cx(
                      "apiary-calendar__day",
                      dayClass,
                      day.isBlocked &&
                        cx(
                          "apiary-calendar__day--blocked",
                          props.blockedDayClass,
                        ),
                      day.isToday &&
                        cx("apiary-calendar__day--today", props.todayClass),
                      day.isWeekend &&
                        cx("apiary-calendar__day--weekend", props.weekendClass),
                      props.selected === day.isoString &&
                        cx(
                          "apiary-calendar__day--selected",
                          props.selectedClass,
                        ),
                    )}
                    data-date={day.isoString}
                    data-blocked={day.isBlocked ? "" : undefined}
                    data-today={day.isToday ? "" : undefined}
                    disabled={day.isBlocked}
                    aria-selected={props.selected === day.isoString}
                    aria-label={
                      props.dayLabel ? props.dayLabel(day) : day.isoString
                    }
                    onClick={() => props.onDaySelect?.(day)}
                  >
                    {props.renderDay ? props.renderDay(day, content()) : content()}
                  </button>
                );
              }}
            </For>
          </div>
        )}
      </For>
    </div>
  );
}
