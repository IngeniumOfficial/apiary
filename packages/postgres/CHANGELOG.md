# @apiary-dev/postgres

## 0.2.0

### Minor Changes

- Add booking lifecycle support.
  
  - **core:** extend `BookingRepository` with `cancelBooking`, `getBooking`,
    `listBookings`, and `expireHolds`; add `Booking`, `BookingStatus`, and
    `NotFoundError`.
  - **postgres:** implement the new lifecycle methods (cancel, read, list,
    expire).
  - **server:** add `cancelBooking`, `getBooking`, `listBookings`, `expireHolds`,
    and `findNextAvailableSlot` operations, bound on `createApiary`.

### Patch Changes

- Updated dependencies
  - @apiary-dev/core@0.2.0
