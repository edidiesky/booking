import { useState } from "react";
import { useShake } from "@/lib/useShake";
import { useVerifyTwoFactorLoginMutation } from "@/redux/services/authApi";
import type { AuthTokens } from "@/types/api";
import { AuthShell, PillButton, authInputClass } from "./AuthShell";

interface Props {
  challengeToken: string;
  onVerified: (result: AuthTokens) => void;
  onBack: () => void;
}

export function TotpStep({ challengeToken, onVerified, onBack }: Props) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { ref: shakeRef, shake } = useShake<HTMLInputElement>();
  const [verify, { isLoading }] = useVerifyTwoFactorLoginMutation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (trimmed.length < 6) return;
    setError(null);
    try {
      onVerified(await verify({ challengeToken, code: trimmed }).unwrap());
    } catch {
      setError("That code is not valid. Try again or use a backup code.");
      setCode("");
      shake();
    }
  };

  return (
    <AuthShell
      stepKey="totp"
      title="Enter your authenticator code"
      description="Open your authenticator app and enter the 6 digit code, or use one of your backup codes."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
        <input
          ref={shakeRef}
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="one-time-code"
          maxLength={16}
          placeholder="Enter code"
          aria-label="Authenticator or backup code"
          aria-invalid={!!error}
          className={`${authInputClass} text-center font-mono tracking-[0.3em] placeholder:tracking-normal`}
        />
        {error && (
          <p role="alert" className="text-center text-[13px] text-[#E5484D]">
            {error}
          </p>
        )}
        <PillButton
          type="submit"
          variant="primary"
          disabled={isLoading || code.trim().length < 6}
        >
          {isLoading ? "Checking..." : "Continue"}
        </PillButton>
      </form>
      <PillButton variant="ghost" onClick={onBack}>
        Back to login
      </PillButton>
    </AuthShell>
  );
}
