import type {
  BookingStatus,
  BufferConfig,
  TimeRange,
} from "@apiary-dev/core";

/** Options for {@link createApiaryClient}. */
export interface ApiaryClientOptions {
  /** Base URL of the Apiary fetch handler, e.g. "https://api.example.com/api" */
  baseUrl: string;
  /** Custom fetch implementation (defaults to the global fetch) */
  fetch?: typeof fetch;
  /** Extra headers sent with every request */
  headers?: Record<string, string>;
}

export interface GetSlotsParams {
  startDate: Date;
  endDate: Date;
  /** Fallback IANA timezone; may be stored per rule instead */
  timeZone?: string;
  providerId?: string;
  mode?: "dynamic" | "explicit";
  durationMinutes: number;
  intervalMinutes: number;
  buffers?: BufferConfig;
  minNoticeMinutes?: number;
  maxHorizonMinutes?: number;
}

/** Calendar grouping needs a timezone to determine local days. */
export type CalendarAvailabilityParams = GetSlotsParams & { timeZone: string };

export interface FindNextSlotParams {
  after?: Date;
  timeZone?: string;
  providerId?: string;
  durationMinutes: number;
  intervalMinutes: number;
  lookaheadDays?: number;
}

export interface CreateHoldParams {
  serviceId: string;
  providerId: string;
  range: TimeRange;
  customerId?: string;
}

export interface ConfirmBookingParams {
  holdToken: string;
  customerDetails: Record<string, unknown>;
}

export interface ListBookingsParams {
  providerId?: string;
  customerId?: string;
  status?: BookingStatus;
  from?: Date;
  to?: Date;
  limit?: number;
  offset?: number;
}
