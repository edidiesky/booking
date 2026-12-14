import { useState } from "react";
import Title from "@/components/dashboard/common/Title";
import { showToast } from "@/components/common/Toast";
import {
  useGetBanksQuery,
  useGetPayoutAccountQuery,
  useSavePayoutAccountMutation,
} from "@/redux/services/payoutApi";
import { useShake } from "@/lib/useShake";

const ACCOUNT_NUMBER = /^\d{10}$/;

const fieldClass =
  "h-11 w-full border border-black/15 bg-white px-3 text-base text-brand-ink focus:border-brand-ink focus:outline-none";

export default function DashboardPayouts() {
  const { data: banksData, isLoading: loadingBanks } = useGetBanksQuery();
  const { data: accountData, isLoading: loadingAccount } =
    useGetPayoutAccountQuery();
  const [save, { isLoading: saving }] = useSavePayoutAccountMutation();
  const { ref: formRef, shake } = useShake<HTMLFormElement>();

  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [error, setError] = useState<string | null>(null);

  const account = accountData?.data ?? null;
  const banks = banksData?.data ?? [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankCode) {
      setError("Choose your bank.");
      shake();
      return;
    }
    if (!ACCOUNT_NUMBER.test(accountNumber)) {
      setError("Account number must be 10 digits.");
      shake();
      return;
    }
    setError(null);
    try {
      const result = await save({ bankCode, accountNumber }).unwrap();
      setAccountNumber("");
      showToast(`Payouts go to ${result.data.accountName}.`, "success");
    } catch {
      shake();
    }
  };

  return (
    <div className="flex w-full max-w-xl flex-col gap-8 p-4 lg:p-10">
      <Title
        title="Payouts"
        description="Tell us which bank account should receive your earnings."
      />

      {loadingAccount ? (
        <div className="h-20 animate-pulse bg-brand-mist" />
      ) : (
        account && (
          <section
            aria-label="Current payout account"
            className="border border-black/10 bg-brand-mist p-5"
          >
            <p className="text-sm text-brand-slate">Current account</p>
            <p className="mt-1 text-base font-medium text-brand-ink">
              {account.accountName}
            </p>
            <p className="text-base text-brand-slate">
              {account.bankName}, ending {account.last4}
            </p>
          </section>
        )
      )}

      <form
        ref={formRef}
        onSubmit={handleSubmit}
        noValidate
        className="flex flex-col gap-4"
      >
        <label className="flex flex-col gap-1.5 text-base text-brand-ink">
          Bank
          <select
            value={bankCode}
            onChange={(e) => setBankCode(e.target.value)}
            disabled={loadingBanks}
            className={fieldClass}
          >
            <option value="">
              {loadingBanks ? "Loading banks..." : "Select your bank"}
            </option>
            {banks.map((b) => (
              <option key={b.code} value={b.code}>
                {b.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-base text-brand-ink">
          Account number
          <input
            value={accountNumber}
            onChange={(e) =>
              setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 10))
            }
            inputMode="numeric"
            autoComplete="off"
            placeholder="0123456789"
            className={fieldClass}
          />
        </label>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="flex h-11 items-center justify-center bg-brand-ink px-4 text-base font-medium text-white transition-opacity hover:opacity-85 disabled:opacity-50"
        >
          {saving
            ? "Verifying account..."
            : account
              ? "Replace account"
              : "Save account"}
        </button>
        <p className="text-sm text-brand-slate">
          We verify the account name with your bank and never store the full
          account number.
        </p>
      </form>
    </div>
  );
}
