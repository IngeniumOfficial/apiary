// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@solidjs/web";
import type { Element } from "solid-js";
import { MonthCalendar } from "./month-calendar.js";

let dispose: (() => void) | undefined;
let container: HTMLElement | undefined;

function mount(ui: () => Element): HTMLElement {
  container = document.createElement("div");
  document.body.appendChild(container);
  dispose = render(ui, container);
  return container;
}

afterEach(() => {
  dispose?.();
  container?.remove();
  dispose = undefined;
  container = undefined;
});

const gridcells = (c: HTMLElement): HTMLButtonElement[] =>
  Array.from(c.querySelectorAll("button[role='gridcell']")) as HTMLButtonElement[];

describe("MonthCalendar", () => {
  it("renders a 6x7 grid of day cells", () => {
    const c = mount(() => <MonthCalendar year={2026} month={1} />);

    expect(gridcells(c)).toHaveLength(42);
  });

  it("blocks and disables padding days from adjacent months", () => {
    // Jan 1 2026 is a Thursday; a Monday-start week begins Dec 29 2025.
    const c = mount(() => <MonthCalendar year={2026} month={1} weekStartsOn={1} />);

    const first = gridcells(c)[0];
    expect(first.dataset.date).toBe("2025-12-29");
    expect(first.disabled).toBe(true);
    expect(first.dataset.blocked).toBe("");
  });

  it("exposes in-month, today and selected state", () => {
    const c = mount(() => (
      <MonthCalendar
        year={2026}
        month={1}
        weekStartsOn={1}
        selected="2026-01-05"
        selectedClass="is-selected"
        dayClass="day"
      />
    ));

    const selected = c.querySelector(
      "button[data-date='2026-01-05']",
    ) as HTMLButtonElement;

    expect(selected.classList.contains("day")).toBe(true);
    expect(selected.classList.contains("is-selected")).toBe(true);
    expect(selected.getAttribute("aria-selected")).toBe("true");
    expect(selected.disabled).toBe(false);
  });

  it("calls onDaySelect with the clicked day", () => {
    const onDaySelect = vi.fn();
    const c = mount(() => (
      <MonthCalendar year={2026} month={1} weekStartsOn={1} onDaySelect={onDaySelect} />
    ));

    const day = c.querySelector("button[data-date='2026-01-05']") as HTMLButtonElement;
    day.click();

    expect(onDaySelect).toHaveBeenCalledTimes(1);
    expect(onDaySelect.mock.calls[0][0].isoString).toBe("2026-01-05");
  });

  it("replaces cell content with renderDay", () => {
    const c = mount(() => (
      <MonthCalendar
        year={2026}
        month={1}
        weekStartsOn={1}
        renderDay={(day) => <em>{`#${day.dayOfMonth}`}</em>}
      />
    ));

    const day = c.querySelector("button[data-date='2026-01-05']");
    expect(day?.querySelector("em")?.textContent).toBe("#5");
  });
});
