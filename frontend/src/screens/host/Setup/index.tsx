import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { useAppDispatch } from "@/hooks/useAppDispatch";
import { useDebounce } from "@/hooks/useDebounce";
import {
  useBecomeHostMutation,
  useCheckSlugAvailableQuery,
} from "@/redux/services/authApi";
import { selectCurrentUser, setCredentials } from "@/redux/slices/authSlice";
import { PLATFORM_DOMAIN } from "@/utils/storefrontHost";
import { showToast } from "@/components/common/Toast";
import type { User } from "@/types/api";
import {
  AuthShell,
  PillButton,
  authInputClass,
} from "@/screens/auth/entry/AuthShell";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

interface ApiFailure {
  status?: number;
  data?: { message?: string };
}

export default function HostSetup() {
  const user = useSelector(selectCurrentUser);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const debouncedSlug = useDebounce(slug, 300);
  const slugValid = slug.length >= 3 && SLUG_PATTERN.test(slug);
  const settled = debouncedSlug === slug;
  const { data: availability, isFetching } = useCheckSlugAvailableQuery(
    debouncedSlug,
    { skip: !slugValid || !settled },
  );
  const [becomeHost, { isLoading }] = useBecomeHostMutation();

  if (user?.userType.startsWith("host:")) {
    return <Navigate to="/dashboard" replace />;
  }

  const checking = slugValid && (!settled || isFetching);
  const available = slugValid && !checking ? availability?.data.available : undefined;
  const suggestion = availability?.data.suggestion;

  const handleName = (value: string) => {
    setName(value);
    if (!slugEdited) setSlug(slugify(value));
  };

  const handleSlug = (value: string) => {
    setSlugEdited(true);
    setSlug(slugify(value));
  };

  const canSubmit = name.trim().length >= 2 && available === true && !isLoading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null);
    try {
      const { data } = await becomeHost({
        tenantName: name.trim(),
        tenantSlug: slug,
      }).unwrap();
      dispatch(
        setCredentials({
          user: data.user as unknown as User,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          tenantSlug: slug,
        }),
      );
      showToast("Your workspace is ready.", "success");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      const failure = err as ApiFailure;
      setError(
        failure.status === 409
          ? "That subdomain was just taken. Try another."
          : (failure.data?.message ?? "Could not create your workspace."),
      );
    }
  };

  const status = !slug
    ? null
    : !slugValid
      ? { text: "Use at least 3 letters or numbers.", tone: "muted" }
      : checking
        ? { text: "Checking availability...", tone: "muted" }
        : available
          ? { text: "Available", tone: "ok" }
          : {
              text: suggestion
                ? `Taken. Try ${suggestion}`
                : "That subdomain is taken.",
              tone: "bad",
            };

  return (
    <AuthShell
      stepKey="setup"
      title="Name your workspace"
      description="This is how guests will find you. You can change it later."
      footer={
        <Link to="/" className="font-medium text-[#1C1D1F]">
          Not now
        </Link>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
        <input
          autoFocus
          value={name}
          onChange={(e) => handleName(e.target.value)}
          maxLength={100}
          placeholder="Business name"
          aria-label="Business name"
          className={authInputClass}
        />
        <div className="relative">
          <input
            value={slug}
            onChange={(e) => handleSlug(e.target.value)}
            maxLength={40}
            placeholder="subdomain"
            aria-label="Subdomain"
            aria-describedby="slug-status"
            autoCapitalize="none"
            spellCheck={false}
            className={`${authInputClass} pr-36`}
          />
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[13px] text-[#9A9DA3]">
            .{PLATFORM_DOMAIN}
          </span>
        </div>
        <p
          id="slug-status"
          aria-live="polite"
          className={`min-h-5 text-[13px] ${
            status?.tone === "ok"
              ? "text-[#46A758]"
              : status?.tone === "bad"
                ? "text-[#E5484D]"
                : "text-[#6B6F76]"
          }`}
        >
          {status?.text}
        </p>
        {error && (
          <p role="alert" className="text-[13px] text-[#E5484D]">
            {error}
          </p>
        )}
        <PillButton type="submit" variant="primary" disabled={!canSubmit}>
          {isLoading ? "Creating..." : "Create workspace"}
        </PillButton>
      </form>
    </AuthShell>
  );
}
