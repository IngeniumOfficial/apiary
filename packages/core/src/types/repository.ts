import type {
  AvailableWindow,
  Booking,
  BookingStatus,
  TimeRange,
} from "./index.js";

/** Filters for {@link BookingRepository.listBookings}. */
export interface BookingListParams {
  providerId?: string;
  customerId?: string;
  /** Only bookings overlapping `[from, ∞)` */
  from?: Date;
  /** Only bookings overlapping `(-∞, to)` */
  to?: Date;
  status?: BookingStatus;
  /** Maximum rows to return (default 100) */
  limit?: number;
  offset?: number;
}

export interface BookingRepository {
  /** Fetch active windows: supporting both Dynamic rules and Explicit shifts */
  getAvailableWindows(params: {
    startDate: Date;
    endDate: Date;
    providerId?: string;
    mode: "dynamic" | "explicit";
    /**
     * Fallback IANA timezone for dynamic rules that do not store their own.
     * Adapters may derive the timezone from storage instead.
     */
    timeZone?: string;
  }): Promise<AvailableWindow[]>;

  /** Fetch confirmed bookings and active holds in target window */
  getBookingsInRange(
    startDate: Date,
    endDate: Date,
    providerId?: string,
  ): Promise<TimeRange[]>;

  /** Create an atomic slot hold */
  createHold(params: {
    serviceId: string;
    providerId: string;
    range: TimeRange;
    customerId?: string;
  }): Promise<{ holdToken: string; expiresAt: Date }>;

  /** Confirm a hold into a permanent booking */
  confirmBooking(params: {
    holdToken: string;
    customerDetails: Record<string, unknown>;
  }): Promise<{ bookingId: string }>;

  /** Cancel a hold or confirmed booking */
  cancelBooking(bookingId: string): Promise<void>;

  /** Fetch a single booking, or null if it does not exist */
  getBooking(bookingId: string): Promise<Booking | null>;

  /** List bookings matching the filters, ordered by start time */
  listBookings(params: BookingListParams): Promise<Booking[]>;

  /** Mark expired holds as 'expired'; returns the number updated */
  expireHolds(): Promise<number>;
}
