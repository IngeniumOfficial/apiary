import { describe, expect, it } from "vitest";
import type { TimeSlot } from "@apiary-dev/core";
import {
  buildCalendar,
  groupSlotsByDay,
  summarizeAvailability,
} from "./model.js";

const at = (iso: string) => new Date(iso);

const slot = (
  start: string,
  end: string,
  available = true,
): TimeSlot => ({
  start: at(start),
  end: at(end),
  available,
  reason: available ? "AVAILABLE" : "COLLISION",
});

describe("buildCalendar", () => {
  it("builds a 6x7 month grid", () => {
    const grid = buildCalendar({ year: 2026, month: 1, weekStartsOn: 1 });

    expect(grid).toHaveLength(6);
    expect(grid[0]).toHaveLength(7);
  });
});

describe("groupSlotsByDay", () => {
  it("groups slots by local day in UTC", () => {
    const days = groupSlotsByDay(
      [
        slot("2026-01-05T09:00:00Z", "2026-01-05T09:30:00Z"),
        slot("2026-01-05T10:00:00Z", "2026-01-05T10:30:00Z"),
        slot("2026-01-06T09:00:00Z", "2026-01-06T09:30:00Z"),
      ],
      "UTC",
    );

    expect(days.map((day) => [day.isoString, day.slots.length])).toEqual([
      ["2026-01-05", 2],
      ["2026-01-06", 1],
    ]);
  });

  it("groups by the viewer's timezone", () => {
    // 2026-01-06T02:00Z is 2026-01-05 21:00 in New York (EST)
    const days = groupSlotsByDay(
      [slot("2026-01-06T02:00:00Z", "2026-01-06T02:30:00Z")],
      "America/New_York",
    );

    expect(days[0].isoString).toBe("2026-01-05");
  });
});

describe("summarizeAvailability", () => {
  it("counts only available slots per day", () => {
    const summary = summarizeAvailability(
      [
        slot("2026-01-05T09:00:00Z", "2026-01-05T09:30:00Z", true),
        slot("2026-01-05T10:00:00Z", "2026-01-05T10:30:00Z", false),
      ],
      "UTC",
    );

    expect(summary).toEqual([
      { isoString: "2026-01-05", availableCount: 1 },
    ]);
  });
});
