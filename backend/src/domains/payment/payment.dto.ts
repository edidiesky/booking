import type { PaymentGateway } from "../../types";

export interface InitializePaymentInput {
  bookingId: string;
  guestUserId: string;
  email: string;
  gateway: PaymentGateway;
  callbackUrl: string;
  phone?: string;
}

export interface InitializePaymentResult {
  paymentId: string;
  transactionId: string;
  redirectUrl: string;
  amountNgn: number;
}
