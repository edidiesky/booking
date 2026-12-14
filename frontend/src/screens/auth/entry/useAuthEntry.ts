import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { z } from "zod";
import {
  useRequestAuthCodeMutation,
  useVerifyAuthCodeMutation,
} from "@/redux/services/authApi";
import { useGoogleOAuth } from "@/hooks/useGoogleOAuth";
import { useLogin } from "../login/hooks/useLogin";
import { parseIntent, saveIntent, type AuthIntent } from "@/lib/authIntent";

export type EntryStep =
  | { name: "choose" }
  | { name: "email" }
  | { name: "code"; email: string }
  | { name: "totp"; challengeToken: string };

const RESEND_COOLDOWN_SEC = 30;
const emailSchema = z.email();

interface ApiFailure {
  status?: number;
  data?: { message?: string };
}

export function useAuthEntry() {
  const [params, setParams] = useSearchParams();
  const intent = parseIntent(params.get("intent"));

  const [step, setStep] = useState<EntryStep>({ name: "choose" });
  const [emailError, setEmailError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const [requestCode, { isLoading: isRequesting }] =
    useRequestAuthCodeMutation();
  const [verifyCode, { isLoading: isVerifying }] = useVerifyAuthCodeMutation();
  const { finishLogin } = useLogin();
  const { startGoogleLogin } = useGoogleOAuth();

  useEffect(() => saveIntent(intent), [intent]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const setIntent = useCallback(
    (next: AuthIntent) =>
      setParams(
        (prev) => {
          const copy = new URLSearchParams(prev);
          if (next === "host") copy.set("intent", "host");
          else copy.delete("intent");
          return copy;
        },
        { replace: true },
      ),
    [setParams],
  );

  const sendCode = async (rawEmail: string): Promise<boolean> => {
    const parsed = emailSchema.safeParse(rawEmail.trim().toLowerCase());
    if (!parsed.success) {
      setEmailError("Enter a valid email address.");
      return false;
    }
    setEmailError(null);
    try {
      await requestCode({ email: parsed.data, intent }).unwrap();
    } catch {
      return false;
    }
    setCodeError(null);
    setLocked(false);
    setCooldown(RESEND_COOLDOWN_SEC);
    setStep({ name: "code", email: parsed.data });
    return true;
  };

  const submitCode = async (code: string) => {
    if (step.name !== "code") return;
    try {
      const result = await verifyCode({ email: step.email, code }).unwrap();
      const payload = ("data" in result ? result.data : result) as unknown as {
        twoFactorRequired?: boolean;
        challengeToken?: string;
      };
      if (payload.twoFactorRequired && payload.challengeToken) {
        setStep({ name: "totp", challengeToken: payload.challengeToken });
        return;
      }
      await finishLogin(result as Parameters<typeof finishLogin>[0]);
    } catch (err) {
      const failure = err as ApiFailure;
      setLocked(failure.status === 410);
      setCodeError(failure.data?.message ?? "That code is not correct.");
    }
  };

  const resend = async () => {
    if (step.name !== "code" || cooldown > 0) return;
    await sendCode(step.email);
  };

  const back = () => {
    setCodeError(null);
    setLocked(false);
    setStep({ name: "choose" });
  };

  return {
    intent,
    setIntent,
    step,
    setStep,
    emailError,
    codeError,
    locked,
    cooldown,
    isRequesting,
    isVerifying,
    sendCode,
    submitCode,
    resend,
    back,
    startGoogleLogin,
    finishLogin,
  };
}
