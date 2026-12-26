import type { UserType } from "../../types";

export interface OnboardingState {
  step: "email_sent" | "email_verified" | "complete";
  passwordHash: string;
  token?: string;
  tokenExpiresAt?: number;
}

export type SessionDeviceMeta = {
  deviceLabel: string;
  deviceType: "desktop" | "mobile" | "tablet" | "unknown";
  os: string | null;
  browser: string | null;
  ipAddress: string;
  city: string | null;
  country: string | null;
};

export interface InitiateOnboardingInput {
  email: string;
  password: string;
}

export interface ConfirmEmailInput {
  email: string;
  token: string;
}

export interface RegisterGuestInput {
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
}

export interface RegisterHostInput extends RegisterGuestInput {
  tenantName: string;
  tenantSlug: string;
  platformFeePct?: number;
}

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
  };
}
