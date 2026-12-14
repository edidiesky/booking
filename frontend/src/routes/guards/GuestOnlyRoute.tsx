import { useSelector } from "react-redux";
import { Navigate, useLocation, useSearchParams } from "react-router-dom";
import { parseIntent, peekIntent, safeReturnTo } from "@/lib/authIntent";
import { selectAccessToken, selectCurrentUser } from "@/redux/slices/authSlice";

interface Props { children: React.ReactNode; }

export function GuestOnlyRoute({ children }: Props) {
  const accessToken = useSelector(selectAccessToken);
  const currentUser = useSelector(selectCurrentUser);
  const [params]      = useSearchParams();
  const location      = useLocation();

  if (!accessToken || !currentUser) return <>{children}</>;

  const { userType } = currentUser;

  if (userType === "platform:admin")      return <Navigate to="/admin"     replace />;
  if (userType.startsWith("host:"))       return <Navigate to="/dashboard" replace />;
  // Right after a login this runs before the login handler navigates, so it
  // has to pick the same destination or the two redirects fight.
  const intent = params.has("intent") ? parseIntent(params.get("intent")) : peekIntent();
  if (intent === "host") return <Navigate to="/host/setup" replace />;
  const from = (location.state as { from?: string } | null)?.from ?? params.get("returnTo");
  return <Navigate to={safeReturnTo(from)} replace />;
}