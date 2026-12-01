// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@solidjs/web";
import type { Element } from "solid-js";
import type { TimeSlot } from "@apiary-dev/core";
import { SlotPicker } from "./slot-picker.js";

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

const options = (c: HTMLElement): HTMLButtonElement[] =>
  Array.from(c.querySelectorAll("button[role='option']")) as HTMLButtonElement[];

describe("SlotPicker", () => {
  it("renders a button per slot", () => {
    const c = mount(() => (
      <SlotPicker
        slots={[
          slot("2026-01-05T09:00:00Z", "2026-01-05T09:30:00Z"),
          slot("2026-01-05T10:00:00Z", "2026-01-05T10:30:00Z"),
        ]}
      />
    ));

    expect(options(c)).toHaveLength(2);
    expect(options(c)[0].dataset.start).toBe("2026-01-05T09:00:00.000Z");
  });

  it("disables unavailable slots", () => {
    const c = mount(() => (
      <SlotPicker
        slots={[
          slot("2026-01-05T09:00:00Z", "2026-01-05T09:30:00Z", true),
          slot("2026-01-05T10:00:00Z", "2026-01-05T10:30:00Z", false),
        ]}
      />
    ));

    const [available, unavailable] = options(c);
    expect(available.disabled).toBe(false);
    expect(unavailable.disabled).toBe(true);
    expect(unavailable.dataset.available).toBeUndefined();
  });

  it("hides unavailable slots when availableOnly is set", () => {
    const c = mount(() => (
      <SlotPicker
        availableOnly
        slots={[
          slot("2026-01-05T09:00:00Z", "2026-01-05T09:30:00Z", true),
          slot("2026-01-05T10:00:00Z", "2026-01-05T10:30:00Z", false),
        ]}
      />
    ));

    expect(options(c)).toHaveLength(1);
  });

  it("calls onSelect when an available slot is clicked", () => {
    const onSelect = vi.fn();
    const c = mount(() => (
      <SlotPicker
        slots={[slot("2026-01-05T09:00:00Z", "2026-01-05T09:30:00Z")]}
        onSelect={onSelect}
      />
    ));

    options(c)[0].click();

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0].start.toISOString()).toBe(
      "2026-01-05T09:00:00.000Z",
    );
  });

  it("renders emptyContent when there are no slots", () => {
    const c = mount(() => (
      <SlotPicker slots={[]} emptyContent={<p>Nothing free</p>} />
    ));

    expect(c.textContent).toContain("Nothing free");
  });

  it("uses formatTime for the visible label", () => {
    const c = mount(() => (
      <SlotPicker
        slots={[slot("2026-01-05T09:00:00Z", "2026-01-05T09:30:00Z")]}
        formatTime={() => "9:00 AM"}
      />
    ));

    expect(c.textContent).toContain("9:00 AM");
  });
});
