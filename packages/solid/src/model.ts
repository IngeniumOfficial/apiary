import type { CalendarDay, TimeSlot } from "@apiary-dev/core";
import { buildMonthMatrix, utcToWallClock } from "@apiary-dev/core";

export interface MonthCalendarOptions {
  year: number;
  month: number; // 1-indexed
  weekStartsOn?: 0 | 1;
}

/** Build a month grid (re-exported so consumers don't need to import core). */
export function buildCalendar(options: MonthCalendarOptions): CalendarDay[][] {
  return buildMonthMatrix(options);
}

export interface SlotDay {
  /** Local calendar key, "YYYY-MM-DD" */
  isoString: string;
  slots: TimeSlot[];
}

const pad = (value: number): string => String(value).padStart(2, "0");

/** Group slots by local calendar date in the given IANA timezone. */
export function groupSlotsByDay(
  slots: TimeSlot[],
  timeZone: string,
): SlotDay[] {
  const days = new Map<string, SlotDay>();

  for (const slot of slots) {
    const wall = utcToWallClock(slot.start, timeZone);
    const isoString = `${wall.year}-${pad(wall.month)}-${pad(wall.day)}`;
    const day = days.get(isoString) ?? { isoString, slots: [] };
    day.slots.push(slot);
    days.set(isoString, day);
  }

  return [...days.values()].sort((a, b) => a.isoString.localeCompare(b.isoString));
}

export interface DayAvailability {
  isoString: string;
  availableCount: number;
}

/** Count available slots per local calendar day. */
export function summarizeAvailability(
  slots: TimeSlot[],
  timeZone: string,
): DayAvailability[] {
  return groupSlotsByDay(slots, timeZone).map((day) => ({
    isoString: day.isoString,
    availableCount: day.slots.filter((slot) => slot.available).length,
  }));
}
