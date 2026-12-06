import { useSelector } from "react-redux";
import {
  Calendar,
  User,
  CreditCard,
  Building2,
  Users,
  Palette,
  Settings,
  Shield,
  Bell,
  LayoutDashboard,
  Heart,
} from "lucide-react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import {
  selectCurrentUser,
  selectIsAuthenticated,
} from "@/redux/slices/authSlice";
import AccountDropdown from "@/components/common/AccountDropdown";
import { Link } from "react-router-dom";
import { useRef } from "react"; 
import AnimateTextWord from "@/components/common/AnimateTextWord";

export default function Hero() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });

  return (
    <div
      ref={ref}
      className="relative flex min-h-dvh w-full flex-col items-end overflow-hidden bg-transparent"
    >
      <HeroTop />
      <div
        className="relative h-dvh w-full"
        style={{ clipPath: "polygon(0% 0, 100% 0%, 100% 100%, 0 100%)" }}
      >
        <div className="fixed bottom-0 h-dvh w-full">
          <HeroBottom progress={scrollYProgress} />
        </div>
      </div>
    </div>
  );
}

function HeroTop() {
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const currentUser = useSelector(selectCurrentUser);
  const isHost = currentUser?.userType.startsWith("host:") ?? false;
  return (
    <div className="absolute inset-x-0 top-0 z-40 w-full">
      <div className="mx-auto flex w-full max-w-custom items-center justify-between py-6 px-4 lg:px-0">
        <Link to="/" className="flex items-center gap-2">
          <span className="block h-8 w-8 overflow-hidden">
            <img
              src="/icons/Icon.svg"
              alt=""
              className="block h-8 w-auto max-w-none"
            />
          </span>
          <span className="text-xl font-medium text-white">Booking</span>
        </Link>
        <div className="hidden items-center gap-2 md:flex">
          {["Properties", "How it works", "About"].map((item) => (
            <Link
              key={item}
              to={`/search`}
              className="px-4 py-2 text-lg font-medium text-white transition-colors duration-200 hover:bg-white/10 lg:text-xl"
            >
              {item}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-3">
          {isAuthenticated && currentUser ? (
            isHost ? (
              <AccountDropdown
                triggerLabel="My Account"
                profilePath="/dashboard/account"
                items={[
                  {
                    label: "Dashboard",
                    to: "/dashboard",
                    icon: LayoutDashboard,
                    group: 0,
                  },
                  {
                    label: "Bookings",
                    to: "/dashboard/bookings",
                    icon: Calendar,
                    group: 0,
                  },
                  {
                    label: "Payments",
                    to: "/dashboard/payments",
                    icon: CreditCard,
                    group: 0,
                  },
                  {
                    label: "Properties",
                    to: "/dashboard/properties",
                    icon: Building2,
                    group: 0,
                  },
                  {
                    label: "Tenants",
                    to: "/dashboard/renters",
                    icon: Users,
                    group: 0,
                  },
                  {
                    label: "Appearance",
                    to: "/dashboard/account",
                    icon: Palette,
                    group: 0,
                  },
                  {
                    label: "Settings",
                    to: "/dashboard/account",
                    icon: Settings,
                    group: 0,
                  },
                  {
                    label: "Security",
                    to: "/dashboard/account",
                    icon: Shield,
                    group: 1,
                  },
                  {
                    label: "Notifications",
                    to: "/dashboard/account",
                    icon: Bell,
                    group: 1,
                  },
                ]}
              />
            ) : (
              <AccountDropdown
                triggerLabel="My Account"
                profilePath="/profile"
                items={[
                  {
                    label: "My Trips",
                    to: "/profile?tab=trips",
                    icon: Calendar,
                    group: 0,
                  },
                  {
                    label: "My Favorites",
                    to: "/favorites",
                    icon: Heart,
                    group: 0,
                  },
                  {
                    label: "Profile",
                    to: "/profile?tab=account",
                    icon: User,
                    group: 0,
                  },
                  {
                    label: "Appearance",
                    to: "/profile?tab=account",
                    icon: Palette,
                    group: 0,
                  },
                  {
                    label: "Settings",
                    to: "/profile?tab=account",
                    icon: Settings,
                    group: 0,
                  },
                  {
                    label: "Security",
                    to: "/profile?tab=security",
                    icon: Shield,
                    group: 1,
                  },
                  {
                    label: "Notifications",
                    to: "/profile?tab=notifications",
                    icon: Bell,
                    group: 1,
                  },
                ]}
              />
            )
          ) : (
            <>
              <Link
                to="/login"
                className="hidden lg:flex h-14 items-center px-5 text-base text-white transition-colors duration-200 hover:bg-white/10"
              >
                Log in
              </Link>
              <Link
                to="/onboarding"
                className="flex h-12 lg:h-14 items-center bg-black px-5 text-base text-white transition-opacity duration-200 hover:opacity-80"
              >
                Get started
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function HeroBottom({ progress }: { progress: MotionValue<number> }) {
  const reduced = useReducedMotion();

  // Photo drifts down slowly while the next section covers it
  const imgY = useTransform(progress, [0, 1], ["0%", reduced ? "0%" : "8%"]);
  // Headline moves up a little and fades, so it separates from the photo
  const textY = useTransform(progress, [0, 1], [0, reduced ? 0 : -80]);
  const textOpacity = useTransform(progress, [0, 0.8], [1, reduced ? 1 : 0.2]);

  return (
    <div className="relative z-30 flex min-h-dvh w-full overflow-hidden">
      {/* Oversized wrapper so the shift never exposes an edge */}
      <motion.div
        style={{ y: imgY }}
        className="absolute inset-x-0 -top-[10%] z-20 h-[120%] will-change-transform"
      >
        <img
          src="https://framerusercontent.com/images/zN6n1wTuWYTsp2NqY904ukw10cQ.png?scale-down-to=4096&width=5760&height=4096"
          alt=""
          className="block size-full object-cover"
        />
      </motion.div>
      <div aria-hidden className="absolute inset-0 z-[25] bg-black/40" />
      <motion.div
        style={{ y: textY, opacity: textOpacity }}
        className="absolute bottom-0 left-0 z-30 h-full w-full"
      >
        <div className="flex h-full w-full flex-col items-end justify-end gap-2 pb-12 lg:pb-20">
          <div className="mx-auto flex w-full max-w-custom flex-col gap-10 px-4 lg:px-0">
            <div className="flex w-full flex-col gap-2 border-b border-white/30 pb-12">
              <h1 className="text-[length:clamp(2.5rem,5vw,7rem)] font-medium leading-[1.1] tracking-[-0.04em] text-white">
                <AnimateTextWord type="bigtext">
                  Find The Right Property
                </AnimateTextWord>
                 <AnimateTextWord type="bigtext">
                  With Confidence
                </AnimateTextWord>
              </h1>
            </div>
            <div className="flex w-full items-center justify-between gap-2">
              <h4 className="text-[length:clamp(1rem,1.05vw,1.25rem)] font-normal text-white">
                Chicago, United States (EST)
              </h4>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
