import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { reviewService } from "./review.service";
import { reviewRepository } from "./review.repository";
import { bookingRepository } from "../booking/booking.repository";
import { expectAppError } from "../../__tests__/helpers/expectAppError";

jest.mock("./review.repository");
jest.mock("../booking/booking.repository");
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn() },
}));

const mockedReviewRepo = reviewRepository as jest.Mocked<
  typeof reviewRepository
>;
const mockedBookingRepo = bookingRepository as jest.Mocked<
  typeof bookingRepository
>;

describe("reviewService", () => {
  beforeEach(() => {
    {jest.clearAllMocks()};
  });

  it.each([
    { name: "the booking is not found", booking: null, code: 404 },
    { name: "the booking is not checked_out", booking: { id: "booking-1", status: "confirmed", guest_user_id: "guest-1" }, code: 409 },
  ])("rejects when $name", async ({ booking, code }) => {
    mockedBookingRepo.findById.mockResolvedValue(booking as never);
    await expectAppError(
      reviewService.createReview({ bookingId: "booking-1", guestUserId: "guest-1", rating: 5, comment: "Great" } as never),
      code,
    );
  });

  it("rejects when not booking guest", async () => {
    mockedBookingRepo.findById.mockResolvedValue({
      id: "booking-1",
      status: "checked_out",
      guest_user_id: "guest-1",
    } as never);
    await expectAppError(
      reviewService.createReview({
        bookingId: "booking-1",
        guestUserId: "other",
        rating: 5,
        comment: "Great",
      } as never),
      403,
    );
  });

  it("creates review after checkout for guest", async () => {
    mockedBookingRepo.findById.mockResolvedValue({
      id: "booking-1",
      status: "checked_out",
      guest_user_id: "guest-1",
      property_id: "prop-1",
      tenant_id: "tenant-1",
    } as never);
    mockedReviewRepo.findById?.mockResolvedValue?.(null as never);
    mockedReviewRepo.create.mockResolvedValue({
      id: "rev-1",
      rating: 5,
      comment: "Great",
    } as never);
    const result = await reviewService.createReview({
      bookingId: "booking-1",
      guestUserId: "guest-1",
      rating: 5,
      comment: "Great",
    } as never);
    expect(result).toMatchObject({ rating: 5 });
  });
});
