import { apiSlice } from "./apiSlice";
import { PAYOUT_URL } from "@/constants/api";

export interface Bank {
  name: string;
  code: string;
}

export interface PayoutAccount {
  bankName: string;
  accountName: string;
  last4: string;
  updatedAt: string;
}

export interface SavePayoutAccountPayload {
  bankCode: string;
  accountNumber: string;
}

export const payoutApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getBanks: builder.query<{ success: boolean; data: Bank[] }, void>({
      query: () => ({ url: `${PAYOUT_URL}/banks` }),
    }),

    getPayoutAccount: builder.query<
      { success: boolean; data: PayoutAccount | null },
      void
    >({
      query: () => ({ url: `${PAYOUT_URL}/account` }),
      providesTags: ["Payout"],
    }),

    savePayoutAccount: builder.mutation<
      { success: boolean; data: PayoutAccount },
      SavePayoutAccountPayload
    >({
      query: (body) => ({ url: `${PAYOUT_URL}/account`, method: "PUT", body }),
      invalidatesTags: ["Payout", "SetupStatus"],
    }),
  }),
});

export const {
  useGetBanksQuery,
  useGetPayoutAccountQuery,
  useSavePayoutAccountMutation,
} = payoutApi;
