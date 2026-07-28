import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import App from "../../App";
import { useAuth } from "../auth";
import { ActiveUserRoute, AuthenticatedRoute, ProvisionedUserRoute, PublicOnlyRoute, RoleGuard } from "./guards";
import { defaultRouteForRole, moduleIdFromPath } from "./moduleRoutes";
import { UserManagementPage } from "../users/UserManagementPage";
import {
  AccountInactivePage,
  AcceptInvitePage,
  ForgotPasswordPage,
  LoginPage,
  NotFoundPage,
  PasswordResetRoute,
  ProvisioningPage,
  UnauthorizedPage,
} from "./pages";

function DefaultModuleRoute() {
  const { role } = useAuth();
  return <Navigate to={defaultRouteForRole(role)} replace />;
}

function ModuleRoute() {
  const location = useLocation();
  const moduleId = moduleIdFromPath(location.pathname);

  if (!moduleId) return <NotFoundPage />;
  return <RoleGuard moduleId={moduleId}><App /></RoleGuard>;
}

export function AppRouter() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>
      <Route path="/reset-password" element={<PasswordResetRoute />} />
      <Route path="/accept-invite" element={<AcceptInvitePage />} />

      <Route element={<AuthenticatedRoute />}>
        <Route path="/inactive" element={<AccountInactivePage />} />
        <Route path="/provisioning" element={<ProvisioningPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
        <Route element={<ActiveUserRoute />}>
          <Route element={<ProvisionedUserRoute />}>
            <Route path="/users" element={<RoleGuard moduleId="users"><UserManagementPage /></RoleGuard>} />
            <Route path="/" element={<DefaultModuleRoute />} />
            <Route path="*" element={<ModuleRoute />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  );
}
