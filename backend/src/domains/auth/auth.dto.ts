import type { UserType } from "../../types";

export type SessionDeviceMeta = {
  deviceLabel: string;
  deviceType: "desktop" | "mobile" | "tablet" | "unknown";
  os: string | null;
  browser: string | null;
  ipAddress: string;
  city: string | null;
  country: string | null;
};

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    firstName?: string;
    lastName?: string;
    userType: UserType;
    tenantId?: string;
    onboarded: boolean;
  };
}

export const COMPANY_SIZES = ["1-5", "6-10", "11-25", "26-50", "51-100", "101-500", "500+"] as const;
export type CompanySize = (typeof COMPANY_SIZES)[number];

export interface TwoFactorChallenge {
  twoFactorRequired: true;
  challengeToken: string;
  method: "totp";
}

export interface RequestCodeDto { email: string; intent: "guest" | "host" }
export interface VerifyCodeDto { email: string; code: string }
export interface ProfileDto { name: string; jobTitle: string }
export interface BecomeHostDto { tenantName: string; tenantSlug: string; companySize?: CompanySize }
export interface GoogleOAuthDto { code: string; codeVerifier: string }
export interface TwoFactorLoginDto { challengeToken: string; code: string }
export interface VerifyTotpDto { token: string }
export interface DisableTwoFactorDto { password: string }
export interface RefreshDto { refreshToken: string }
export interface LogoutDto { refreshToken?: string }
export interface EmailDto { email: string }
export interface ChangePasswordDto { currentPassword: string; newPassword: string }
export interface ResetPasswordDto { token: string; password: string }
