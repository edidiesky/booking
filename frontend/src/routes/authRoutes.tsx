import { lazy, Suspense }   from "react";
import { Navigate, type RouteObject } from "react-router-dom";
import { GuestOnlyRoute }   from "./guards/GuestOnlyRoute";
import { ProtectRoute }     from "./guards/ProtectRoute";
import PageLoader           from "@/components/common/PageLoader";
import AcceptInvite from "@/screens/auth/AcceptInvite";
const GoogleCallback = lazy(() => import("@/screens/auth/GoogleCallback"));
const AuthEntry      = lazy(() => import("@/screens/auth/entry"));
const PasswordLogin  = lazy(() => import("@/screens/auth/login"));
const HostSetup      = lazy(() => import("@/screens/host/Setup"));
const ResetPassword  = lazy(() => import("@/screens/auth/ResetPassword"));
const NewPassword    = lazy(() => import("@/screens/auth/NewPassword"));

const wrap = (el: React.ReactNode) => (
  <GuestOnlyRoute>
    <Suspense fallback={<PageLoader />}>{el}</Suspense>
  </GuestOnlyRoute>
);

export const authRoutes: RouteObject[] = [
  { path: "/auth",                     element: wrap(<AuthEntry />)      },
  { path: "/signup",                   element: wrap(<AuthEntry mode="signup" />) },
  { path: "/auth/password",            element: wrap(<PasswordLogin />)  },
  {
    path: "/host/setup",
    element: (
      <ProtectRoute>
        <Suspense fallback={<PageLoader />}>
          <HostSetup />
        </Suspense>
      </ProtectRoute>
    ),
  },
  { path: "/login",                    element: <Navigate to="/auth" replace /> },
  { path: "/onboarding",               element: <Navigate to="/signup?intent=host" replace /> },
  { path: "/reset-password",            element: wrap(<ResetPassword />)  },
  { path: "/reset-password/:token",     element: wrap(<NewPassword />)    },
  { path: "/oauth/google/callback", element: wrap(<GoogleCallback />) },
  { path: "/accept-invite", element: wrap(<AcceptInvite />) },
];