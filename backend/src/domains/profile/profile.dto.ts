export type UpdateProfileInput = {
  displayName?: string;
  bio?: string;
  avatarUrl?: string;
  jobTitle?: string;
  phone?: string;
  taxId?: string;
  address?: Record<string, string>;
  preferences?: Record<string, unknown>;
};
