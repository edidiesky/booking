import { useEffect, useRef, useState } from "react";
import { useShake } from "@/lib/useShake";
import { AuthShell, PillButton, authInputClass } from "./AuthShell";

const CODE_LENGTH = 6;

interface Props {
  email: string;
  isLoading: boolean;
  /** Inline error from the last attempt. */
  error: string | null;
  /** The code can no longer be used, a new one is required. */
  locked: boolean;
  /** Seconds until resend is allowed. */
  cooldown: number;
  onSubmit: (code: string) => void;
  onResend?: () => void;
  onBack: () => void;
}

export function CodeStep({
  email,
  isLoading,
  error,
  locked,
  cooldown,
  onSubmit,
  onResend,
  onBack,
}: Props) {
  const [value, setValue] = useState("");
  const { ref: shakeRef, shake } = useShake<HTMLDivElement>();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!error) return;
    setValue("");
    shake();
    inputRef.current?.focus();
  }, [error, shake]);

  const handleChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, CODE_LENGTH);
    setValue(digits);
    if (digits.length === CODE_LENGTH) onSubmit(digits);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (value.length === CODE_LENGTH) onSubmit(value);
  };

  return (
    <AuthShell
      stepKey="code"
      title="Check your email"
      description={
        <>
          We have sent you a temporary login code. Please check your inbox at{" "}
          <span className="font-medium text-[#1C1D1F]">{email}</span>.
        </>
      }
    >
      {locked ? (
        <>
          <p role="alert" className="text-center text-[13px] text-[#E5484D]">
            {error}
          </p>
          {onResend && (
            <PillButton
              variant="primary"
              onClick={onResend}
              disabled={cooldown > 0 || isLoading}
            >
              {cooldown > 0 ? `Send a new code in ${cooldown}s` : "Send a new code"}
            </PillButton>
          )}
        </>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
          <div ref={shakeRef}>
            <input
              ref={inputRef}
              value={value}
              onChange={(e) => handleChange(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={CODE_LENGTH}
              placeholder="Enter code"
              aria-label="6 digit login code"
              aria-invalid={!!error}
              aria-describedby={error ? "code-error" : undefined}
              disabled={isLoading}
              className={`${authInputClass} text-center font-mono tracking-[0.5em] placeholder:tracking-normal ${
                error ? "border-[#E5484D]" : ""
              }`}
            />
          </div>
          {error && (
            <p
              id="code-error"
              role="alert"
              className="text-center text-[13px] text-[#E5484D]"
            >
              {error}
            </p>
          )}
          <PillButton
            type="submit"
            variant="primary"
            disabled={isLoading || value.length < CODE_LENGTH}
          >
            {isLoading ? "Checking..." : "Continue with login code"}
          </PillButton>
          {onResend && (
            <PillButton
              variant="ghost"
              className="text-[13px] text-[#6B6F76]"
              onClick={onResend}
              disabled={cooldown > 0 || isLoading}
            >
              {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
            </PillButton>
          )}
        </form>
      )}
      <PillButton variant="ghost" onClick={onBack}>
        Back to login
      </PillButton>
    </AuthShell>
  );
}
