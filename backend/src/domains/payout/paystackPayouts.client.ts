import axios, { AxiosError } from "axios";
import { AppError } from "../../utils/AppError";

export interface Bank {
  name: string;
  code: string;
}

interface PaystackEnvelope<T> {
  status: boolean;
  message: string;
  data: T;
}

const client = axios.create({
  baseURL: "https://api.paystack.co",
  timeout: 15_000,
});

function authHeaders() {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) {
    throw new AppError(
      "Payouts are not configured.",
      503,
      "PAYOUTS_NOT_CONFIGURED",
    );
  }
  return { Authorization: `Bearer ${key}` };
}

/** 4xx from Paystack means the caller's input was wrong, anything else is on us. */
function toAppError(err: unknown, userMessage: string): AppError {
  const status = (err as AxiosError).response?.status;
  if (status && status >= 400 && status < 500 && status !== 401) {
    return AppError.badRequest(userMessage);
  }
  return new AppError(
    "The payment provider is unavailable. Try again shortly.",
    502,
    "PAYOUT_PROVIDER_ERROR",
  );
}

export const paystackPayouts = {
  async listBanks(): Promise<Bank[]> {
    try {
      const { data } = await client.get<
        PaystackEnvelope<{ name: string; code: string }[]>
      >("/bank", {
        headers: authHeaders(),
        params: { country: "nigeria", perPage: 200, use_cursor: false },
      });
      return data.data.map(({ name, code }) => ({ name, code }));
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw toAppError(err, "Could not load banks.");
    }
  },

  async resolveAccount(
    accountNumber: string,
    bankCode: string,
  ): Promise<{ accountName: string }> {
    try {
      const { data } = await client.get<
        PaystackEnvelope<{ account_name: string }>
      >("/bank/resolve", {
        headers: authHeaders(),
        params: { account_number: accountNumber, bank_code: bankCode },
      });
      return { accountName: data.data.account_name };
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw toAppError(err, "We could not verify that account number.");
    }
  },

  async createRecipient(input: {
    name: string;
    accountNumber: string;
    bankCode: string;
  }): Promise<{ recipientCode: string }> {
    try {
      const { data } = await client.post<
        PaystackEnvelope<{ recipient_code: string }>
      >(
        "/transferrecipient",
        {
          type: "nuban",
          name: input.name,
          account_number: input.accountNumber,
          bank_code: input.bankCode,
          currency: "NGN",
        },
        { headers: authHeaders() },
      );
      return { recipientCode: data.data.recipient_code };
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw toAppError(err, "Could not register this account for payouts.");
    }
  },
};
