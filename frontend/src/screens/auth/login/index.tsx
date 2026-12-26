import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AuthShell,
  PillButton,
  authInputClass,
} from "../entry/AuthShell";
import { CodeStep } from "../entry/CodeStep";
import { TotpStep } from "../entry/TotpStep";
import { parseIntent, saveIntent } from "@/lib/authIntent";
import { loginSchema } from "./schema/login.schema";
import { useLogin } from "./hooks/useLogin";
import { useShake } from "@/lib/useShake";

export default function PasswordLogin() {
  const [params] = useSearchParams();
  const intent = parseIntent(params.get("intent"));
  const {
    handleLogin,
    handleVerifyEmailOtp,
    isLoading,
    loginStep,
    challengeToken,
    emailForOtp,
    finishLogin,
    clearChallenge,
  } = useLogin();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { ref: fieldsRef, shake } = useShake<HTMLFormElement>();

  useEffect(() => saveIntent(intent), [intent]);

  if (loginStep.step === "totp" && challengeToken) {
    return (
      <TotpStep
        challengeToken={challengeToken}
        onVerified={finishLogin}
        onBack={clearChallenge}
      />
    );
  }

  if (loginStep.step === "email_otp" && emailForOtp) {
    return (
      <CodeStep
        email={emailForOtp}
        isLoading={isLoading}
        error={null}
        locked={false}
        cooldown={0}
        onSubmit={handleVerifyEmailOtp}
        onBack={clearChallenge}
      />
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your details.");
      shake();
      return;
    }
    setError(null);
    void handleLogin(parsed.data).then((ok) => {
      if (!ok) shake();
    });
  };

  return (
    <AuthShell
      stepKey="password"
      title="Log in with your password"
      footer={
        <>
          <Link
            to={intent === "host" ? "/auth?intent=host" : "/auth"}
            className="font-medium text-[#1C1D1F]"
          >
            Email me a code instead
          </Link>
          <p className="mt-2">
            Do not have an account?{" "}
            <Link
              to={intent === "host" ? "/signup?intent=host" : "/signup"}
              className="font-medium text-[#1C1D1F]"
            >
              Sign up
            </Link>
          </p>
         
          {/* By clicking the buttons above, you acknowledge that you have read, understood, and agree to Tailscale’s Terms of Service and Privacy Policy. */}
        </>
      }
    >
      <form ref={fieldsRef} onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
        <input
          autoFocus
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email address"
          aria-label="Email address"
          className={authInputClass}
        />
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          aria-label="Password"
          className={authInputClass}
        />
        {error && (
          <p role="alert" className="text-[13px] text-[#E5484D]">
            {error}
          </p>
        )}
        <PillButton type="submit" variant="primary" disabled={isLoading}>
          {isLoading ? "Signing in..." : "Log in"}
        </PillButton>
      </form>
      <Link
        to="/reset-password"
        className="text-center text-[13px] text-[#6B6F76] hover:text-[#1C1D1F]"
      >
        Forgot password?
      </Link>
    </AuthShell>
  );
}
