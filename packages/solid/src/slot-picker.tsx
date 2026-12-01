import { For, type JSX } from "solid-js";
import type { TimeSlot } from "@apiary-dev/core";

export interface SlotPickerProps {
  slots: TimeSlot[];
  /** Class on the root element */
  class?: string;
  /** Inline style on the root element */
  style?: JSX.CSSProperties | string;
  /** Conditional classes on the root element */
  classList?: Record<string, boolean | undefined>;
  /** Class (or function) for each slot button */
  slotClass?: string | ((slot: TimeSlot) => string);
  /** Extra class for available slots */
  availableSlotClass?: string;
  /** Extra class for unavailable slots */
  unavailableSlotClass?: string;
  /** Extra class for the selected slot */
  selectedSlotClass?: string;
  /** Selected slot start as ISO string */
  selectedStart?: string;
  /** Only render available slots (default false) */
  availableOnly?: boolean;
  /** Format the visible time label */
  formatTime?: (slot: TimeSlot) => string;
  /** Fully custom slot renderer */
  renderSlot?: (slot: TimeSlot, defaultContent: JSX.Element) => JSX.Element;
  /** Called when a slot is selected */
  onSelect?: (slot: TimeSlot) => void;
  /** Content shown when there are no slots */
  emptyContent?: JSX.Element;
}

const cx = (...parts: Array<string | false | undefined>): string =>
  parts.filter(Boolean).join(" ");

/**
 * Unstyled slot list. No CSS is shipped; style it with the class props or
 * replace the buttons with `renderSlot`. Slot buttons expose `data-start` and
 * `data-available` attributes and are `disabled` when unavailable.
 */
export function SlotPicker(props: SlotPickerProps): JSX.Element {
  const items = () =>
    props.availableOnly
      ? props.slots.filter((slot) => slot.available)
      : props.slots;

  return (
    <div
      class={cx("apiary-slots", props.class)}
      classList={props.classList}
      style={props.style}
      role="listbox"
    >
      <For
        each={items()}
        fallback={
          <div class="apiary-slots__empty">
            {props.emptyContent ?? "No slots available"}
          </div>
        }
      >
        {(slot) => {
          const content = () => (
            <span class="apiary-slots__time">
              {props.formatTime
                ? props.formatTime(slot)
                : slot.start.toISOString()}
            </span>
          );
          const selected = () =>
            props.selectedStart === slot.start.toISOString();
          const slotClass =
            typeof props.slotClass === "function"
              ? props.slotClass(slot)
              : props.slotClass;

          return (
            <button
              type="button"
              role="option"
              class={cx(
                "apiary-slots__slot",
                slotClass,
                slot.available
                  ? cx("apiary-slots__slot--available", props.availableSlotClass)
                  : cx(
                      "apiary-slots__slot--unavailable",
                      props.unavailableSlotClass,
                    ),
                selected() &&
                  cx("apiary-slots__slot--selected", props.selectedSlotClass),
              )}
              data-start={slot.start.toISOString()}
              data-available={slot.available ? "" : undefined}
              aria-selected={selected()}
              disabled={!slot.available}
              onClick={() => props.onSelect?.(slot)}
            >
              {props.renderSlot ? props.renderSlot(slot, content()) : content()}
            </button>
          );
        }}
      </For>
    </div>
  );
}
