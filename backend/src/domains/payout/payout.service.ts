import redisClient from "../../config/redis";
import { AppError } from "../../utils/AppError";
import { auditRepository } from "../audit/audit.repository";
import { paystackPayouts, type Bank } from "./paystackPayouts.client";
import { payoutRepository } from "./payout.repository";

const BANKS_CACHE_KEY = "payout:banks:ng";
const BANKS_TTL_SEC = 24 * 60 * 60;

export interface PayoutAccountView {
  bankName: string;
  accountName: string;
  last4: string;
  updatedAt: Date;
}

export interface SavePayoutAccountInput {
  tenantId: string;
  userId: string;
  bankCode: string;
  accountNumber: string;
}

export const payoutService = {
  async listBanks(): Promise<Bank[]> {
    const cached = await redisClient.get(BANKS_CACHE_KEY);
    if (cached) return JSON.parse(cached) as Bank[];
    const banks = await paystackPayouts.listBanks();
    await redisClient.set(
      BANKS_CACHE_KEY,
      JSON.stringify(banks),
      "EX",
      BANKS_TTL_SEC,
    );
    return banks;
  },

  async getAccount(tenantId: string): Promise<PayoutAccountView | null> {
    const row = await payoutRepository.findByTenant(tenantId);
    if (!row) return null;
    return {
      bankName: row.bank_name,
      accountName: row.account_name,
      last4: row.account_number_last4,
      updatedAt: row.updated_at,
    };
  },

  async saveAccount(input: SavePayoutAccountInput): Promise<PayoutAccountView> {
    const banks = await this.listBanks();
    const bank = banks.find((b) => b.code === input.bankCode);
    if (!bank) throw AppError.badRequest("Choose a bank from the list.");

    const { accountName } = await paystackPayouts.resolveAccount(
      input.accountNumber,
      bank.code,
    );
    const { recipientCode } = await paystackPayouts.createRecipient({
      name: accountName,
      accountNumber: input.accountNumber,
      bankCode: bank.code,
    });

    const saved = await payoutRepository.upsert({
      tenantId: input.tenantId,
      recipientCode,
      bankCode: bank.code,
      bankName: bank.name,
      accountName,
      last4: input.accountNumber.slice(-4),
      updatedBy: input.userId,
    });
    if (!saved) throw AppError.internal("Payout account was not saved.");

    await auditRepository.log({
      action: "updated",
      resource: "payout_account",
      resourceId: input.tenantId,
      userId: input.userId,
      newValue: { bank: bank.name, last4: saved.account_number_last4 },
    });

    return {
      bankName: saved.bank_name,
      accountName: saved.account_name,
      last4: saved.account_number_last4,
      updatedAt: saved.updated_at,
    };
  },
};
