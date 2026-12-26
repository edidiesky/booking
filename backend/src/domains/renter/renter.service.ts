import { renterRepository } from "./renter.repository";
import { query } from "@booking/shared";
import { AppError } from "@booking/shared";
import { auditRepository } from "../audit/audit.repository";

export class RenterService {
  /**
   * @description Create renter
   * @param {string} ownerId - Owner id
   * @param {object} body - Body
   * @returns The result of create renter
   */
  async createRenter(ownerId: string, body: {
    fullName: string; email?: string; phone?: string;
    emergencyContactName?: string; emergencyContactPhone?: string;
  }) {
    return renterRepository.create({ ownerId, ...body });
  }

  /**
   * @description List renters
   * @param {string} ownerId - Owner id
   * @returns The result of list renters
   */
  async listRenters(ownerId: string) {
    const renters = await renterRepository.listByOwner(ownerId);
    return {
      renters,
      stats: {
        total:         renters.length,
        withPhone:     renters.filter((r) => Boolean(r.phone)).length,
        withEmergency: renters.filter((r) => Boolean(r.emergency_contact_name)).length,
      },
    };
  }

  /**
   * @description Get one renter and their current stay, within the caller's tenant
   * @param {string} renterId - The renter ID
   * @param {string} ownerId - The caller's tenant ID
   * @returns The renter and the current occupancy, or null occupancy
   */
  async getRenterDetail(renterId: string, ownerId: string) {
    const renter = await renterRepository.findByIdForOwner(renterId, ownerId);
    if (!renter) throw AppError.notFound("Renter not found.");

    // A renter added by hand has no user account, so no booking can match.
    const occupancy = !renter.guest_user_id ? [] : await query<{ property_name: string; room_type_name: string; check_out: string; status: string }>(
      `SELECT p.name AS property_name, rt.name AS room_type_name, b.check_out, b.status
       FROM bookings b
       JOIN room_types rt ON rt.id = b.room_type_id
       JOIN properties p  ON p.id = rt.property_id
       WHERE b.guest_user_id = $1
         AND b.tenant_id = $2
         AND b.status IN ('confirmed', 'checked_in')
         AND b.check_in <= CURRENT_DATE AND b.check_out >= CURRENT_DATE
       ORDER BY b.check_in DESC
       LIMIT 1`,
      [renter.guest_user_id, ownerId],
    );

    return { renter, occupancy: occupancy[0] ?? null };
  }

  /**
   * @description Record audit entry
   * @param {...unknown} args - Forwarded to the repository
   * @returns The repository result
   */
  logAudit(...args: Parameters<typeof auditRepository.log>) {
    return auditRepository.log(...args);
  }
}

export const renterService = new RenterService();