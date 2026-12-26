import { apiSlice } from "./apiSlice";
import { AUTH_URL, TENANT_URL } from "@/constants/api";
import type {
  LoginPayload,
  LogoutPayload,
  RefreshPayload,
  AuthTokens,
  ApiSuccessResponse,
  LoginResponse,
  RequestAuthCodePayload,
  VerifyAuthCodePayload,
  BecomeHostPayload,
  SlugAvailabilityResponse,
} from "@/types/api";

type SetupTwoFactorResponse = {
  success: boolean;
  data: { secret: string; qrCodeDataUrl: string };
};

type VerifyEnableTwoFactorResponse = {
  success: boolean;
  message: string;
  data: { backupCodes: string[] };
};

export const authApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    requestAuthCode: builder.mutation<ApiSuccessResponse, RequestAuthCodePayload>({
      query: (body) => ({
        url: `${AUTH_URL}/code/request`,
        method: "POST",
        body,
      }),
    }),

    verifyAuthCode: builder.mutation<LoginResponse, VerifyAuthCodePayload>({
      query: (body) => ({
        url: `${AUTH_URL}/code/verify`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Auth"],
    }),

    becomeHost: builder.mutation<AuthTokens, BecomeHostPayload>({
      query: (body) => ({
        url: `${AUTH_URL}/host/setup`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Auth", "Tenant"],
    }),

    checkSlugAvailable: builder.query<SlugAvailabilityResponse, string>({
      query: (slug) => ({
        url: `${TENANT_URL}/slug-available`,
        params: { slug },
      }),
    }),

    login: builder.mutation<LoginResponse, LoginPayload>({
      query: (body) => ({
        url: `${AUTH_URL}/login`,
        method: "POST",
        body,
      }),
    }),

    verifyLoginEmailOtp: builder.mutation<
      AuthTokens,
      { email: string; code: string }
    >({
      query: (body) => ({
        url: `${AUTH_URL}/login/verify-email-otp`,
        method: "POST",
        body,
      }),
    }),

    verifyTwoFactorLogin: builder.mutation<
      AuthTokens,
      { challengeToken: string; code: string }
    >({
      query: (body) => ({
        url: `${AUTH_URL}/2fa/verify-login`,
        method: "POST",
        body,
      }),
    }),

    setupTwoFactor: builder.mutation<SetupTwoFactorResponse, void>({
      query: () => ({
        url: `${AUTH_URL}/2fa/setup`,
        method: "POST",
      }),
    }),

    verifyEnableTwoFactor: builder.mutation<
      VerifyEnableTwoFactorResponse,
      { token: string }
    >({
      query: (body) => ({
        url: `${AUTH_URL}/2fa/verify-enable`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Auth"],
    }),

    disableTwoFactor: builder.mutation<
      ApiSuccessResponse,
      { password: string }
    >({
      query: (body) => ({
        url: `${AUTH_URL}/2fa/disable`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Auth"],
    }),

    getMe: builder.query<
      { success: boolean; data: AuthTokens["data"]["user"] },
      void
    >({
      query: () => ({ url: `${AUTH_URL}/me` }),
      providesTags: ["Auth"],
    }),

    refresh: builder.mutation<
      Pick<AuthTokens["data"], "accessToken">,
      RefreshPayload
    >({
      query: (body) => ({
        url: `${AUTH_URL}/refresh`,
        method: "POST",
        body,
      }),
    }),

    logout: builder.mutation<ApiSuccessResponse, LogoutPayload>({
      query: (body) => ({
        url: `${AUTH_URL}/logout`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Auth", "Booking", "Payment"],
    }),

    requestPasswordReset: builder.mutation<
      ApiSuccessResponse,
      { email: string }
    >({
      query: (body) => ({
        url: `${AUTH_URL}/password-reset/request`,
        method: "POST",
        body,
      }),
    }),

    confirmPasswordReset: builder.mutation<
      ApiSuccessResponse,
      { token: string; password: string }
    >({
      query: (body) => ({
        url: `${AUTH_URL}/password-reset/confirm`,
        method: "POST",
        body,
      }),
    }),

    changePassword: builder.mutation<
      ApiSuccessResponse,
      { currentPassword: string; newPassword: string }
    >({
      query: (body) => ({
        url: `${AUTH_URL}/password`,
        method: "PATCH",
        body,
      }),
    }),

    googleOAuthLogin: builder.mutation<
      AuthTokens,
      { code: string; codeVerifier: string }
    >({
      query: (body) => ({
        url: `${AUTH_URL}/oauth/google`,
        method: "POST",
        body,
      }),
    }),
  }),
});

export const {
  useRequestAuthCodeMutation,
  useVerifyAuthCodeMutation,
  useBecomeHostMutation,
  useCheckSlugAvailableQuery,
  useLoginMutation,
  useVerifyLoginEmailOtpMutation,
  useVerifyTwoFactorLoginMutation,
  useSetupTwoFactorMutation,
  useVerifyEnableTwoFactorMutation,
  useDisableTwoFactorMutation,
  useGetMeQuery,
  useRefreshMutation,
  useLogoutMutation,
  useRequestPasswordResetMutation,
  useConfirmPasswordResetMutation,
  useChangePasswordMutation,
  useGoogleOAuthLoginMutation,
} = authApi;