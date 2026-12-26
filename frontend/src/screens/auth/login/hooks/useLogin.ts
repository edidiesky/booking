import { useState } from "react";
import { useAppDispatch } from "@/hooks/useAppDispatch";
import { useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { setCredentials } from "@/redux/slices/authSlice";
import {
  useLoginMutation,
  useVerifyLoginEmailOtpMutation,
} from "@/redux/services/authApi";
import { tenantApi } from "@/redux/services/tenantApi";
import { showToast } from "@/components/common/Toast";
import type { LoginFormData } from "../schema/login.schema";
import type { User, AuthTokens } from "@/types/api";
import { safeReturnTo, peekIntent } from "@/lib/authIntent";

type LoginStep =
  | { step: "password" }
  | { step: "email_otp"; email: string }
  | { step: "totp"; challengeToken: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function useLogin() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const from = safeReturnTo(
    (location.state as { from?: string } | null)?.from ??
      searchParams.get("returnTo"),
  );

  const [login, { isLoading: isLoginLoading }] = useLoginMutation();
  const [verifyEmailOtp, { isLoading: isOtpLoading }] =
    useVerifyLoginEmailOtpMutation();

  const [loginStep, setLoginStep] = useState<LoginStep>({ step: "password" });

  const clearChallenge = () => setLoginStep({ step: "password" });

  const finishLogin = async (result: AuthTokens) => {
    const root = result as unknown as Record<string, unknown>;
    const data = (
      isRecord(root.data) && "accessToken" in (root.data as object)
        ? root.data
        : root
    ) as {
      accessToken: string;
      refreshToken: string;
      user: User;
    };

    if (!data?.accessToken || !data?.user) {
      showToast(
        "You can reach out to the system adminstrators for this specific issues!.",
        "error",
      );
      return;
    }

    const user = data.user;
    const userType = user.userType;
    const intent = peekIntent();

    dispatch(
      setCredentials({
        user,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      }),
    );

    if (userType.startsWith("host:") && user.tenantId) {
      try {
        const tenantResult = await dispatch(
          tenantApi.endpoints.getMyTenant.initiate(undefined, {
            forceRefetch: true,
          }),
        ).unwrap();

        dispatch(
          setCredentials({
            user,
            accessToken: data.accessToken,
            tenantSlug: tenantResult.data.slug,
          }),
        );
      } catch {
        /* non-blocking */
      }
    }

    showToast("You are signed in.", "success");

    if (userType === "platform:admin") {
      navigate("/admin", { replace: true });
      return;
    }
    if (userType.startsWith("host:")) {
      navigate("/dashboard", { replace: true });
      return;
    }
    navigate(intent === "host" ? "/host/setup" : from, { replace: true });
  };

  const handleLogin = async (data: LoginFormData): Promise<boolean> => {
    try {
      const result = await login({
        email: data.email,
        password: data.password,
      }).unwrap();

      const payload = (
        isRecord(result) && isRecord(result.data) ? result.data : result
      ) as Record<string, unknown>;

      // The server no longer echoes the email. The client already has
      // the address the user typed, and the backend normalizes it on verify.
      if (payload.emailOtpRequired === true) {
        setLoginStep({
          step: "email_otp",
          email: data.email.trim().toLowerCase(),
        });
        return true;
      }

      if (
        payload.twoFactorRequired === true &&
        typeof payload.challengeToken === "string"
      ) {
        setLoginStep({
          step: "totp",
          challengeToken: payload.challengeToken,
        });
        return true;
      }

      await finishLogin(result as AuthTokens);
      return true;
    } catch {
      /* handled by rtkQueryErrorMiddleware */
      return false;
    }
  };

  const handleVerifyEmailOtp = async (code: string) => {
    if (loginStep.step !== "email_otp") return;

    try {
      const result = await verifyEmailOtp({
        email: loginStep.email,
        code,
      }).unwrap();
      await finishLogin(result as AuthTokens);
    } catch {
      /* handled by rtkQueryErrorMiddleware */
    }
  };

  return {
    handleLogin,
    handleVerifyEmailOtp,
    isLoading: isLoginLoading || isOtpLoading,
    loginStep,
    challengeToken: loginStep.step === "totp" ? loginStep.challengeToken : null,
    emailForOtp: loginStep.step === "email_otp" ? loginStep.email : null,
    finishLogin,
    clearChallenge,
  };
}