import http from "k6/http";

export const BASE_URL = __ENV.BASE_URL || "http://localhost:4000";
export const fixtures = JSON.parse(open("../out/fixtures.json"));

export function book(roomTypeId, guest, tags = {}) {
  return http.post(
    `${BASE_URL}/api/v1/bookings`,
    JSON.stringify({
      propertyId: fixtures.propertyId,
      roomTypeId,
      checkIn: fixtures.checkIn,
      checkOut: fixtures.checkOut,
      roomsCount: 1,
      guestCount: 1,
    }),
    { tags, headers: { "Content-Type": "application/json", Authorization: `Bearer ${guest.token}` } },
  );
}

export function summary(data) {
  return { [__ENV.OUT]: JSON.stringify(data.metrics) };
}
