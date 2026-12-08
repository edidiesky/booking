import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { Mail } from "lucide-react";
import MaskRevealText from "@/components/common/MaskRevealText";
import {
  selectCurrentUser,
  selectIsAuthenticated,
} from "@/redux/slices/authSlice";
import { BRAND } from "@/constants/brand";

export default function Hero() {
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const currentUser = useSelector(selectCurrentUser);
  const isHost = currentUser?.userType.startsWith("host:") ?? false;

  const secondary = isAuthenticated
    ? { to: isHost ? "/dashboard" : "/search", label: isHost ? "Go to dashboard" : "Start booking" }
    : { to: "/onboarding", label: "List your property" };

  return (
    <section className="relative flex h-dvh min-h-[560px] w-full items-end overflow-hidden bg-brand-navy text-white">
      <div
        aria-hidden
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: "url(/images/hero/stay.jpg)" }}
      />
      <div className="absolute inset-0 bg-black/35" />

      <div className="relative z-10 mx-auto w-full max-w-[1280px] px-4 pb-8 lg:px-0">
        <MaskRevealText
          as="h1"
          className="max-w-[14ch] pb-2 text-5xl leading-[1.02] lg:text-7xl"
        >
          Stay somewhere real. Pay with nothing to lose.
        </MaskRevealText>

        <MaskRevealText
          as="p"
          delay={0.25}
          className="mt-5 max-w-[46ch] text-base text-white/80 lg:text-lg"
        >
          Every booking is held in escrow until checkout. No transfers to
          strangers, no listing that looked different in person.
        </MaskRevealText>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to="/search"
            className="flex h-12 items-center bg-brand-lime px-6 text-sm font-medium text-brand-ink transition-opacity duration-200 hover:opacity-90"
          >
            Browse stays
          </Link>
          <Link
            to={secondary.to}
            className="flex h-12 items-center border border-white/50 px-6 text-sm font-medium transition-colors duration-200 hover:bg-white/10"
          >
            {secondary.label}
          </Link>
        </div>

        <div className="mt-12 flex items-center justify-between border-t border-white/30 pt-5 text-sm">
          <span>{BRAND.location}</span>
          <a
            href={`mailto:${BRAND.email}`}
            className="flex items-center gap-2"
          >
            <Mail className="size-4" strokeWidth={1.5} aria-hidden />
            {BRAND.email}
          </a>
        </div>
      </div>
    </section>
  );
}
