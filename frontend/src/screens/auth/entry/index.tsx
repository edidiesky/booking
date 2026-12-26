import { useState } from "react";
import { Link } from "react-router-dom";
import { AuthShell, PillButton, authInputClass } from "./AuthShell";
import { CodeStep } from "./CodeStep";
import { TotpStep } from "./TotpStep";
import { IntentSwitch } from "./IntentSwitch";
import { useAuthEntry } from "./useAuthEntry";
import { useShake } from "@/lib/useShake";

export type EntryMode = "login" | "signup";

const COPY = {
  login: {
    guest: { title: "Log in to Bukkings", description: undefined },
    host: {
      title: "Log in to your host workspace",
      description: undefined,
    },
  },
  signup: {
    guest: {
      title: "Create your Bukkings account",
      description: "Book stays across Nigeria.",
    },
    host: {
      title: "Start hosting",
      description: "Create your host workspace in about a minute.",
    },
  },
} as const;

const Terms = () => (
  <>
    By continuing, you agree to our{" "}
    <span className="font-medium text-[#1C1D1F]">Terms of Service</span> and{" "}
    <span className="font-medium text-[#1C1D1F]">Privacy Policy</span>.
  </>
);

export default function AuthEntry({ mode = "login" }: { mode?: EntryMode }) {
  const entry = useAuthEntry();
  const { step, intent } = entry;
  const query = intent === "host" ? "?intent=host" : "";
  const [email, setEmail] = useState("");
  const { ref: emailRef, shake } = useShake<HTMLInputElement>();

  if (step.name === "code") {
    return (
      <CodeStep
        email={step.email}
        isLoading={entry.isVerifying || entry.isRequesting}
        error={entry.codeError}
        locked={entry.locked}
        cooldown={entry.cooldown}
        onSubmit={entry.submitCode}
        onResend={entry.resend}
        onBack={entry.back}
      />
    );
  }

  if (step.name === "totp") {
    return (
      <TotpStep
        challengeToken={step.challengeToken}
        onVerified={entry.finishLogin}
        onBack={entry.back}
      />
    );
  }

  if (step.name === "email") {
    return (
      <AuthShell stepKey="email" title="What is your email address?">
        <form
          noValidate
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void entry.sendCode(email).then((ok) => {
              if (!ok) shake();
            });
          }}
        >
          <input
            ref={emailRef}
            autoFocus
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email address..."
            aria-label="Email address"
            aria-invalid={!!entry.emailError}
            aria-describedby={entry.emailError ? "email-error" : undefined}
            className={authInputClass}
          />
          {entry.emailError && (
            <p id="email-error" role="alert" className="text-[13px] text-[#E5484D]">
              {entry.emailError}
            </p>
          )}
          <PillButton type="submit" disabled={entry.isRequesting}>
            {entry.isRequesting ? "Sending code..." : "Continue with email"}
          </PillButton>
        </form>
        <PillButton variant="ghost" onClick={entry.back}>
          Back to login
        </PillButton>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      stepKey="choose"
      title={COPY[mode][intent].title}
      description={COPY[mode][intent].description}
      footer={
        <>
          {mode === "signup" && <Terms />}
          <p className={mode === "signup" ? "mt-4" : undefined}>
            {mode === "signup" ? (
              <>
                Already have an account?{" "}
                <Link to={`/auth${query}`} className="font-medium text-[#1C1D1F]">
                  Log in
                </Link>
              </>
            ) : (
              <>
                Do not have an account?{" "}
                <Link to={`/signup${query}`} className="font-medium text-[#1C1D1F]">
                  Sign up
                </Link>
              </>
            )}
          </p>
          {mode === "login" && (
            <p className="mt-2">
              <Link
                to={`/auth/password${query}`}
                className="font-medium text-[#1C1D1F]"
              >
                Log in with password
              </Link>
            </p>
          )}
        </>
      }
    >
      
      <IntentSwitch value={intent} onChange={entry.setIntent} />
      <PillButton variant="primary" onClick={entry.startGoogleLogin}>
        Continue with Google
      </PillButton>
      <PillButton onClick={() => entry.setStep({ name: "email" })}>
        Continue with email
      </PillButton>
    </AuthShell>
  );
}
