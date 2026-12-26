import { AppError } from "../../utils/AppError";
import { auditRepository } from "../audit/audit.repository";
import { profileRepository, type Profile } from "./profile.repository";
import { userRepository } from "../auth/auth.repository";
import type { UpdateProfileInput } from "./profile.dto";
export type { UpdateProfileInput };

function toPublic(profile: Profile) {
  return {
    userId:              profile.user_id,
    displayName:         profile.display_name ?? "",
    bio:                 profile.bio ?? undefined,
    avatarUrl:           profile.avatar_url ?? undefined,
    jobTitle:            profile.job_title ?? undefined,
    phone:               profile.phone ?? undefined,
    taxId:               profile.tax_id ?? undefined,
    taxIdVerifiedAt:     profile.tax_id_verified_at ?? null,
    identityVerifiedAt:  profile.identity_verified_at ?? null,
    address:             profile.address ?? {},
    preferences:         profile.preferences ?? {},
    updatedAt:           profile.updated_at,
  };
}

export class ProfileService {
  /**
   * @description Get my profile
   * @param {string} userId - User id
   * @returns The result of get my profile
   */
  async getMyProfile(userId: string) {
    let profile = await profileRepository.findByUserId(userId);
    if (!profile) {
      profile = await profileRepository.create({ userId });
    }
    return toPublic(profile);
  }

  /**
   * @description Update my profile
   * @param {string} userId - User id
   * @param {UpdateProfileInput} body - Body
   * @returns The result of update my profile
   */
  async updateMyProfile(userId: string, body: UpdateProfileInput) {
    const updated = await profileRepository.update(userId, {
      display_name: body.displayName,
      bio:          body.bio,
      avatar_url:   body.avatarUrl,
      job_title:    body.jobTitle,
      phone:        body.phone,
      tax_id:       body.taxId,
      address:      body.address,
      preferences:  body.preferences,
    });

    if (!updated) throw AppError.notFound("Profile not found.");

    await auditRepository.log({
      action:     "updated",
      resource:   "profile",
      resourceId: userId,
      userId,
      newValue:   body as Record<string, unknown>,
    });

    return toPublic(updated);
  }

  /**
   * @description Find by id user
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  findByIdUser(...args: Parameters<typeof userRepository.findById>) {
    return userRepository.findById(...args);
  }

  /**
   * @description Find by user id profile record
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  findByUserIdProfileRecord(...args: Parameters<typeof profileRepository.findByUserId>) {
    return profileRepository.findByUserId(...args);
  }
}

export const profileService = new ProfileService();