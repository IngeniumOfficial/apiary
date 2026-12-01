import type {
  AvailableWindow,
  Booking,
  BookingListParams,
  BookingRepository,
  TimeRange,
  TimeSlot,
} from "@apiary-dev/core";
import {
  ValidationError,
  applyBufferToRange,
  generateTimeSlots,
  rangesOverlap,
  utcToWallClock,
  wallClockToUTC,
} from "@apiary-dev/core";
import type {
  CalendarAvailabilityInput,
  CalendarDayAvailability,
  CancelBookingInput,
  ConfirmBookingInput,
  CreateHoldInput,
  FindNextAvailableSlotInput,
  GetBookingInput,
  GetSlotsInput,
  IsRangeAvailableInput,
} from "./types.js";

interface AvailabilityData {
  windows: AvailableWindow[];
  bookings: TimeRange[];
}

async function fetchAvailability(
  repository: BookingRepository,
  params: {
    startDate: Date;
    endDate: Date;
    timeZone?: string;
    providerId?: string;
    mode?: "dynamic" | "explicit";
  },
): Promise<AvailabilityData> {
  const [windows, bookings] = await Promise.all([
    repository.getAvailableWindows({
      startDate: params.startDate,
      endDate: params.endDate,
      providerId: params.providerId,
      mode: params.mode ?? "dynamic",
      timeZone: params.timeZone,
    }),
    repository.getBookingsInRange(
      params.startDate,
      params.endDate,
      params.providerId,
    ),
  ]);

  return { windows, bookings };
}

/**
 * Fetch availability for a range and carve it into candidate slots.
 *
 * Both repository reads use the same range/provider, so windows and existing
 * bookings can never drift apart.
 */
export async function getSlots(
  repository: BookingRepository,
  input: GetSlotsInput,
): Promise<TimeSlot[]> {
  const { windows, bookings } = await fetchAvailability(repository, input);

  return generateTimeSlots(
    {
      windows,
      existingBookings: bookings,
      durationMinutes: input.durationMinutes,
      intervalMinutes: input.intervalMinutes,
      buffers: input.buffers,
      minNoticeMinutes: input.minNoticeMinutes,
      maxHorizonMinutes: input.maxHorizonMinutes,
    },
    input.now,
  );
}

/**
 * Determine whether an exact range is bookable: no overlapping booking/hold
 * and (by default) fully inside an availability window.
 */
export async function isRangeAvailable(
  repository: BookingRepository,
  input: IsRangeAvailableInput,
): Promise<boolean> {
  const candidate = applyBufferToRange(input.range, input.buffers);

  const bookings = await repository.getBookingsInRange(
    input.range.start,
    input.range.end,
    input.providerId,
  );

  const collides = bookings
    .map((booking) => applyBufferToRange(booking, input.buffers))
    .some((booking) => rangesOverlap(candidate, booking));

  if (collides) return false;
  if (input.checkWindows === false) return true;

  if (!input.timeZone) {
    throw new ValidationError(
      'timeZone is required when checkWindows is enabled (pass checkWindows: false to skip window checks)',
    );
  }

  const windows = await repository.getAvailableWindows({
    startDate: input.range.start,
    endDate: input.range.end,
    providerId: input.providerId,
    mode: input.mode ?? "dynamic",
    timeZone: input.timeZone,
  });

  return windows.some(
    (window) =>
      window.start.getTime() <= candidate.start.getTime() &&
      window.end.getTime() >= candidate.end.getTime(),
  );
}

/** Create an atomic hold through the repository. */
export async function createHold(
  repository: BookingRepository,
  input: CreateHoldInput,
): Promise<{ holdToken: string; expiresAt: Date }> {
  return repository.createHold(input);
}

/** Confirm a hold into a booking through the repository. */
export async function confirmBooking(
  repository: BookingRepository,
  input: ConfirmBookingInput,
): Promise<{ bookingId: string }> {
  return repository.confirmBooking(input);
}

/** Cancel a hold or confirmed booking. Throws `NotFoundError` if missing. */
export async function cancelBooking(
  repository: BookingRepository,
  input: CancelBookingInput,
): Promise<void> {
  return repository.cancelBooking(input.bookingId);
}

/** Fetch a single booking, or `null` if it does not exist. */
export async function getBooking(
  repository: BookingRepository,
  input: GetBookingInput,
): Promise<Booking | null> {
  return repository.getBooking(input.bookingId);
}

/** List bookings matching the given filters, ordered by start time. */
export async function listBookings(
  repository: BookingRepository,
  params: BookingListParams,
): Promise<Booking[]> {
  return repository.listBookings(params);
}

/** Mark expired holds as `expired`. Returns the number updated. */
export async function expireHolds(
  repository: BookingRepository,
): Promise<number> {
  return repository.expireHolds();
}

/**
 * Find the first bookable slot at or after `after`, scanning forward in
 * one-day chunks up to `lookaheadDays` (default 14).
 */
export async function findNextAvailableSlot(
  repository: BookingRepository,
  input: FindNextAvailableSlotInput,
): Promise<TimeSlot | null> {
  const lookaheadDays = input.lookaheadDays ?? 14;
  const chunkMs = 24 * 60 * 60 * 1000;
  const afterMs = input.after.getTime();
  const endMs = afterMs + lookaheadDays * chunkMs;

  for (let chunkStart = afterMs; chunkStart < endMs; chunkStart += chunkMs) {
    const chunkEnd = Math.min(chunkStart + chunkMs, endMs);

    const slots = await getSlots(repository, {
      startDate: new Date(chunkStart),
      endDate: new Date(chunkEnd),
      timeZone: input.timeZone,
      providerId: input.providerId,
      mode: input.mode,
      durationMinutes: input.durationMinutes,
      intervalMinutes: input.intervalMinutes,
      buffers: input.buffers,
      minNoticeMinutes: input.minNoticeMinutes,
      maxHorizonMinutes: input.maxHorizonMinutes,
      now: input.after,
    });

    const match = slots.find(
      (slot) => slot.available && slot.start.getTime() >= afterMs,
    );
    if (match) return match;
  }

  return null;
}

const pad = (value: number): string => String(value).padStart(2, "0");

/**
 * Summarize availability per local calendar day for a range. Days with no
 * available slots are omitted.
 */
export async function getCalendarAvailability(
  repository: BookingRepository,
  input: CalendarAvailabilityInput,
): Promise<CalendarDayAvailability[]> {
  const slots = await getSlots(repository, input);
  const days = new Map<string, CalendarDayAvailability>();

  for (const slot of slots) {
    if (!slot.available) continue;

    const wall = utcToWallClock(slot.start, input.timeZone);
    const isoString = `${wall.year}-${pad(wall.month)}-${pad(wall.day)}`;

    let day = days.get(isoString);
    if (!day) {
      day = {
        isoString,
        date: wallClockToUTC({ ...wall, hour: 0, minute: 0 }, input.timeZone),
        availableCount: 0,
      };
      days.set(isoString, day);
    }

    day.availableCount += 1;
    if (
      !day.firstAvailable ||
      slot.start.getTime() < day.firstAvailable.getTime()
    ) {
      day.firstAvailable = slot.start;
    }
  }

  return [...days.values()].sort((a, b) =>
    a.isoString.localeCompare(b.isoString),
  );
}
