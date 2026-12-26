import { Link } from "react-router-dom";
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
  Menu,
} from "lucide-react";
import {
  selectCurrentUser,
  selectIsAuthenticated,
} from "@/redux/slices/authSlice";
import AccountDropdown from "@/components/common/AccountDropdown";
import { useState } from "react";
import MobileSidebar from "../dashboard/common/MobileSidebar";

// const NAV_LINKS = [
//   { label: "Stays", to: "/search" },
//   { label: "How it works", to: "/#how-it-works" },
//   { label: "About", to: "/#about" },
// ];

// const TRANSPARENT_ROUTES = ["/"];

// export default function Header() {
// const location = useLocation();
// const [scrolled, setScrolled] = useState(false);
// const [mobileOpen, setMobileOpen] = useState(false);

//   const canBeTransparent = TRANSPARENT_ROUTES.includes(location.pathname);
//   const isTransparent = canBeTransparent && !scrolled && !mobileOpen;
//   const isAuthenticated = useSelector(selectIsAuthenticated);
//   const currentUser = useSelector(selectCurrentUser);
//   const isHost = currentUser?.userType.startsWith("host:") ?? false;
//   useEffect(() => {
//     if (!canBeTransparent) return;
//     const onScroll = () => setScrolled(window.scrollY > 40);
//     onScroll();
//     window.addEventListener("scroll", onScroll, { passive: true });
//     return () => window.removeEventListener("scroll", onScroll);
//   }, [canBeTransparent]);

//   useEffect(() => {
//     setMobileOpen(false);
//   }, [location.pathname]);
//   return (
//     <nav
//       className={`${canBeTransparent ? "fixed" : "sticky"} top-0 left-0 right-0 z-50 transition-colors duration-300 ${
//         isTransparent
//           ? "bg-transparent"
//           : "bg-white border-b border-black/10"
//       }`}
//     >
// <MobileSidebar isOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
//       <div className="mx-auto px-4 h-16 flex items-center justify-between max-w-screen-2xl">
// <div className="flex items-center gap-3">
//   <button
//     onClick={() => setMobileOpen(true)}
//     aria-label="Open menu"
//     className="lg:hidden w-9 h-9 flex items-center justify-center rounded-xl hover:bg-brand-mist transition-colors"
//   >
//     <Menu size={18} aria-hidden className={isTransparent ? "text-white" : "text-brand-navy"} />
//   </button>
//           <Link
//             to="/"
//             className={`${isTransparent ? "text-white" : "text-brand-navy"} flex items-center gap-2 text-lg font-medium`}
//           >
//             <span className="flex size-6 items-center justify-center bg-brand-lime text-base font-semibold text-brand-ink">
//               {BRAND.name[0]}
//             </span>
//             {BRAND.name}
//           </Link>
//         </div>

//         <div className="hidden md:flex items-center gap-4">
//           {NAV_LINKS.map((item) => (
//             <Link
//               key={item.label}
//               to={item.to}
//               className={`${isTransparent ? "text-white hover:bg-white/10" : "text-brand-navy hover:bg-brand-mist"} px-4 py-2 text-base transition-colors duration-200`}
//             >
//               {item.label}
//             </Link>
//           ))}
//         </div>

//         <div className="flex items-center gap-3">
//           {isAuthenticated && currentUser ? (
//             isHost ? (
//               <AccountDropdown
//                 triggerLabel="My Account"
//                 profilePath="/dashboard/account"
//                 items={[
//                   {
//                     label: "Dashboard",
//                     to: "/dashboard",
//                     icon: LayoutDashboard,
//                     group: 0,
//                   },
//                   {
//                     label: "Bookings",
//                     to: "/dashboard/bookings",
//                     icon: Calendar,
//                     group: 0,
//                   },
//                   {
//                     label: "Payments",
//                     to: "/dashboard/payments",
//                     icon: CreditCard,
//                     group: 0,
//                   },
//                   {
//                     label: "Properties",
//                     to: "/dashboard/properties",
//                     icon: Building2,
//                     group: 0,
//                   },
//                   {
//                     label: "Tenants",
//                     to: "/dashboard/renters",
//                     icon: Users,
//                     group: 0,
//                   },
//                   {
//                     label: "Appearance",
//                     to: "/dashboard/account",
//                     icon: Palette,
//                     group: 0,
//                   },
//                   {
//                     label: "Settings",
//                     to: "/dashboard/account",
//                     icon: Settings,
//                     group: 0,
//                   },
//                   {
//                     label: "Security",
//                     to: "/dashboard/account",
//                     icon: Shield,
//                     group: 1,
//                   },
//                   {
//                     label: "Notifications",
//                     to: "/dashboard/account",
//                     icon: Bell,
//                     group: 1,
//                   },
//                 ]}
//               />
//             ) : (
//               <AccountDropdown
//                 triggerLabel="My Account"
//                 profilePath="/profile"
//                 items={[
//                   {
//                     label: "My Trips",
//                     to: "/profile?tab=trips",
//                     icon: Calendar,
//                     group: 0,
//                   },
//                   {
//                     label: "My Favorites",
//                     to: "/favorites",
//                     icon: Heart,
//                     group: 0,
//                   },
//                   {
//                     label: "Profile",
//                     to: "/profile?tab=account",
//                     icon: User,
//                     group: 0,
//                   },
//                   {
//                     label: "Appearance",
//                     to: "/profile?tab=account",
//                     icon: Palette,
//                     group: 0,
//                   },
//                   {
//                     label: "Settings",
//                     to: "/profile?tab=account",
//                     icon: Settings,
//                     group: 0,
//                   },
//                   {
//                     label: "Security",
//                     to: "/profile?tab=security",
//                     icon: Shield,
//                     group: 1,
//                   },
//                   {
//                     label: "Notifications",
//                     to: "/profile?tab=notifications",
//                     icon: Bell,
//                     group: 1,
//                   },
//                 ]}
//               />
//             )
//           ) : (
//             <>
//               <Link
//                 to="/auth"
//                 className={`${isTransparent ? "text-white hover:bg-white/10" : "text-brand-navy hover:bg-brand-mist"} flex h-10 items-center px-5 text-base transition-colors duration-200`}
//               >
//                 Log in
//               </Link>
//               <Link
//                 to="/signup"
//                 className={`${isTransparent ? "bg-brand-lime text-brand-ink" : "bg-brand-ink text-white"} flex h-10 items-center px-5 text-base font-medium transition-opacity duration-200 hover:opacity-90`}
//               >
//                 Get started
//               </Link>
//             </>
//           )}
//         </div>
//       </div>
//     </nav>
//   );
// }

export default function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const currentUser = useSelector(selectCurrentUser);
  const isHost = currentUser?.userType.startsWith("host:") ?? false;
  return (
    <>
      <MobileSidebar isOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="w-full">
        <div className="mx-auto flex w-full max-w-custom items-center justify-between py-6 px-4 lg:px-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden w-9 h-9 flex items-center justify-center rounded-xl hover:bg-brand-mist transition-colors"
            >
              <Menu
                size={18}
                aria-hidden
                className={"text-white" }
              />
            </button>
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
          </div>

          <div className="hidden items-center gap-2 md:flex">
            {["Properties", "How it works", "About"].map((item) => (
              <Link
                key={item}
                to={`/search`}
                className="px-4 py-2 text-lg font-medium text-dark transition-colors duration-200 hover:bg-dark/10 lg:text-xl"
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
    </>
  );
}
