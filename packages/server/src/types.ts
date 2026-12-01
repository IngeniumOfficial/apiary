import type { BufferConfig, TimeRange } from "@apiary-dev/core";

/** Input for {@link getSlots}. */
export interface GetSlotsInput {
  /** Query range start (inclusive), UTC */
  startDate: Date;
  /** Query range end (exclusive), UTC */
  endDate: Date;
  /**
   * Fallback IANA timezone for dynamic rules. Adapters may use a timezone
   * stored per rule instead, so this may be omitted.
   */
  timeZone?: string;
  providerId?: string;
  /** Availability model (default: "dynamic") */
  mode?: "dynamic" | "explicit";
  durationMinutes: number;
  intervalMinutes: number;
  buffers?: BufferConfig;
  minNoticeMinutes?: number;
  maxHorizonMinutes?: number;
  /** Reference time for min-notice/horizon checks (default: now) */
  now?: Date;
}

/** Input for {@link isRangeAvailable}. */
export interface IsRangeAvailableInput {
  range: TimeRange;
  providerId?: string;
  /** Availability model (default: "dynamic") */
  mode?: "dynamic" | "explicit";
  /** Required when `checkWindows` is not `false` */
  timeZone?: string;
  buffers?: BufferConfig;
  /**
   * Also verify the range fits inside an availability window.
   * Defaults to `true`; set `false` to check only for booking collisions.
   */
  checkWindows?: boolean;
}

/** Input for {@link createHold}. */
export interface CreateHoldInput {
  serviceId: string;
  providerId: string;
  range: TimeRange;
  customerId?: string;
}

/** Input for {@link confirmBooking}. */
export interface ConfirmBookingInput {
  holdToken: string;
  customerDetails: Record<string, unknown>;
}

/** Input for {@link cancelBooking}. */
export interface CancelBookingInput {
  bookingId: string;
}

/** Input for {@link getBooking}. */
export interface GetBookingInput {
  bookingId: string;
}

/** Input for {@link findNextAvailableSlot}. */
export interface FindNextAvailableSlotInput {
  /** Earliest start time to consider */
  after: Date;
  timeZone?: string;
  providerId?: string;
  mode?: "dynamic" | "explicit";
  durationMinutes: number;
  intervalMinutes: number;
  buffers?: BufferConfig;
  minNoticeMinutes?: number;
  maxHorizonMinutes?: number;
  /** How many days ahead to search (default 14) */
  lookaheadDays?: number;
}

/** Input for {@link getCalendarAvailability} (timezone required for grouping). */
export type CalendarAvailabilityInput = GetSlotsInput & { timeZone: string };

export type { CalendarDayAvailability } from "@apiary-dev/core";
