import { type FormEvent, type ReactNode, useEffect, useId, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { defaultRouteForRole } from "./moduleRoutes";

type RecoveryRequestState = "idle" | "submitting" | "success" | "error";
type InviteState = "idle" | "submitting" | "success" | "error";

// ─── Shared layout ────────────────────────────────────────────────────────────

function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="min-h-screen flex items-center justify-center bg-[#f9f9fc] p-4 sm:p-6">
      <section className="w-full min-w-0 max-w-sm rounded-2xl border border-[#e2e2e5] bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#76005a] to-[#3b002c] text-sm font-black text-white shadow-sm">A</div>
          <div>
            <p className="text-sm font-black tracking-wide text-[#1a1c1e]">AVELIZA <span className="text-[#971d75]">ERP</span></p>
            <h1 className="text-xl font-semibold text-[#1a1c1e]">{title}</h1>
          </div>
        </div>
        <div className="mt-6">{children}</div>
      </section>
    </main>
  );
}

function LoadingPage() {
  return (
    <main className="min-h-screen grid place-items-center bg-slate-50 text-slate-600">
      Cargando sesión…
    </main>
  );
}

// ─── LoginPage ────────────────────────────────────────────────────────────────

export function LoginPage() {
  const { signIn, error, demoUsers, mode } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const emailId = useId();
  const passwordId = useId();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch {
      // AuthProvider exposes a normalized, non-sensitive message via context.
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoSignIn(userEmail: string, userId: string) {
    if (submitting) return;
    setSubmitting(true);
    try {
      // The mock adapter accepts any non-empty password; userId is used as a
      // non-displayed token so no demo credential is ever visible in the UI.
      await signIn(userEmail, userId);
    } catch {
      // no-op
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Iniciar sesión">
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <div>
          <label
            htmlFor={emailId}
            className="block text-sm font-medium text-[#3c3e42]"
          >
            Correo electrónico
          </label>
          <input
            id={emailId}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nombre@aveliza.com"
            className="mt-1 w-full min-h-[44px] rounded-xl border border-[#c8c9cd] bg-white px-3 py-2 text-[#1a1c1e] placeholder:text-[#7b7d82] focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/30"
          />
        </div>
        <div>
          <label
            htmlFor={passwordId}
            className="block text-sm font-medium text-[#3c3e42]"
          >
            Contraseña
          </label>
          <input
            id={passwordId}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="mt-1 w-full min-h-[44px] rounded-xl border border-[#c8c9cd] bg-white px-3 py-2 text-[#1a1c1e] placeholder:text-[#7b7d82] focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/30"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error.message}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[44px] rounded-xl bg-[#971d75] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#801460] disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#971d75] focus:ring-offset-2"
        >
          {submitting ? "Ingresando…" : "Ingresar"}
        </button>
      </form>

      <Link
        to="/forgot-password"
        className="mt-4 inline-block rounded text-sm font-medium text-[#971d75] underline-offset-2 hover:text-[#801460] hover:underline focus:outline-none focus:ring-2 focus:ring-[#971d75]"
      >
        ¿Olvidaste tu contraseña?
      </Link>

      {mode === "mock" && demoUsers.length > 0 && (
        <div className="mt-6 border-t border-slate-200 pt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#54565b]">
            Accesos de demostración
          </p>
          <div className="space-y-2">
            {demoUsers.map((user) => (
              <button
                key={user.id}
                type="button"
                disabled={submitting}
                onClick={() => void handleDemoSignIn(user.email ?? "", user.id)}
                className="flex w-full min-h-[44px] items-center gap-3 rounded-xl border border-[#d6d7da] px-3 py-2 text-left text-sm transition-colors hover:border-[#971d75]/40 hover:bg-[#fcf3f8] focus:outline-none focus:ring-2 focus:ring-[#971d75]/30 disabled:opacity-50"
              >
                <span className="shrink-0 font-semibold text-[#1a1c1e]">{user.name}</span>
                <span className="min-w-0 truncate text-[#54565b]">{user.email}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </AuthLayout>
  );
}

// ─── ForgotPasswordPage ───────────────────────────────────────────────────────

export function ForgotPasswordPage() {
  const { requestPasswordRecovery } = useAuth();
  const [email, setEmail] = useState("");
  const [requestState, setRequestState] = useState<RecoveryRequestState>("idle");
  const emailId = useId();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestState === "submitting") return;
    setRequestState("submitting");
    try {
      await requestPasswordRecovery(email);
      setRequestState("success");
    } catch {
      setRequestState("error");
    }
  }

  if (requestState === "success") {
    return (
      <AuthLayout title="Recuperar contraseña">
        <p className="text-[#3c3e42]">
          Si la cuenta existe, recibirás instrucciones.
        </p>
        <Link
          to="/login"
          className="mt-4 inline-block rounded text-sm font-medium text-[#971d75] underline-offset-2 hover:text-[#801460] hover:underline focus:outline-none focus:ring-2 focus:ring-[#971d75]"
        >
          Volver a iniciar sesión
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Recuperar contraseña">
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <div>
          <label
            htmlFor={emailId}
            className="block text-sm font-medium text-[#3c3e42]"
          >
            Correo electrónico
          </label>
          <input
            id={emailId}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (requestState === "error") setRequestState("idle");
            }}
            placeholder="nombre@aveliza.com"
            aria-describedby={requestState === "error" ? `${emailId}-error` : undefined}
            className="mt-1 w-full min-h-[44px] rounded-xl border border-[#c8c9cd] bg-white px-3 py-2 text-[#1a1c1e] caret-[#971d75] placeholder:text-[#7b7d82] focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/30"
          />
        </div>
        {requestState === "error" && (
          <p id={`${emailId}-error`} role="alert" className="text-sm font-medium text-red-700">
            No fue posible procesar la solicitud. Inténtalo nuevamente.
          </p>
        )}
        <button
          type="submit"
          disabled={requestState === "submitting"}
          aria-busy={requestState === "submitting"}
          className="w-full min-h-[44px] rounded-xl bg-[#971d75] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#801460] disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#971d75] focus:ring-offset-2"
        >
          {requestState === "submitting" ? "Enviando…" : "Enviar instrucciones"}
        </button>
      </form>
      <Link
        to="/login"
        className="mt-4 inline-block rounded text-sm font-medium text-[#971d75] underline-offset-2 hover:text-[#801460] hover:underline focus:outline-none focus:ring-2 focus:ring-[#971d75]"
      >
        Volver a iniciar sesión
      </Link>
    </AuthLayout>
  );
}

// ─── ResetPasswordPage (internal — rendered only by PasswordResetRoute) ───────

function ResetPasswordPage() {
  const { updatePassword, error } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [localError, setLocalError] = useState("");
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const passwordId = useId();
  const confirmId = useId();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError("");
    if (password !== confirmation) {
      setLocalError("Las contraseñas no coinciden.");
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    try {
      await updatePassword(password);
      setDone(true);
    } catch {
      // AuthProvider surfaces a normalized error via context.
    } finally {
      setSubmitting(false);
    }
  }

  const displayError = localError || error?.message;

  if (done) {
    return (
      <AuthLayout title="Nueva contraseña">
        <p className="text-[#3c3e42]">La contraseña fue actualizada correctamente.</p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Nueva contraseña">
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <div>
          <label
            htmlFor={passwordId}
            className="block text-sm font-medium text-[#3c3e42]"
          >
            Nueva contraseña
          </label>
          <input
            id={passwordId}
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mínimo 8 caracteres"
            className="mt-1 w-full min-h-[44px] rounded-xl border border-[#c8c9cd] bg-white px-3 py-2 text-[#1a1c1e] caret-[#971d75] placeholder:text-[#7b7d82] focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/30"
          />
        </div>
        <div>
          <label
            htmlFor={confirmId}
            className="block text-sm font-medium text-[#3c3e42]"
          >
            Confirmar contraseña
          </label>
          <input
            id={confirmId}
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            placeholder="Repite la contraseña"
            className="mt-1 w-full min-h-[44px] rounded-xl border border-[#c8c9cd] bg-white px-3 py-2 text-[#1a1c1e] caret-[#971d75] placeholder:text-[#7b7d82] focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/30"
          />
        </div>
        {displayError && (
          <p role="alert" className="text-sm font-medium text-red-700">
            {displayError}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          aria-busy={submitting}
          className="w-full min-h-[44px] rounded-xl bg-[#971d75] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#801460] disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#971d75] focus:ring-offset-2"
        >
          {submitting ? "Actualizando…" : "Actualizar contraseña"}
        </button>
      </form>
    </AuthLayout>
  );
}

export function AcceptInvitePage() {
  const { loading, refreshProfile, role, status, updatePassword } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [state, setState] = useState<InviteState>("idle");
  const [localError, setLocalError] = useState("");
  const passwordId = useId();
  const confirmId = useId();

  useEffect(() => {
    if (state === "success" && status === "authenticated" && role) {
      navigate(defaultRouteForRole(role), { replace: true });
    }
  }, [navigate, role, state, status]);

  if (loading) return <LoadingPage />;
  if (status === "anonymous" || status === "password_recovery") return (
    <AuthLayout title="Configura tu acceso">
      <p className="text-[#3c3e42]">La invitación no es válida o ha expirado.</p>
      <p className="mt-2 text-sm text-[#54565b]">Solicita una nueva invitación al administrador.</p>
      <Link to="/login" className="mt-4 inline-block rounded text-sm font-medium text-[#971d75] hover:underline focus:outline-none focus:ring-2 focus:ring-[#971d75]">Volver a iniciar sesión</Link>
    </AuthLayout>
  );
  if (status === "inactive" || status === "provisioning_pending" || status === "provisioning_error") return (
    <AuthLayout title="Configura tu acceso"><p className="text-[#3c3e42]">No fue posible completar la invitación. Contacta al administrador.</p></AuthLayout>
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "submitting") return;
    setLocalError("");
    if (password.length < 8) { setLocalError("La contraseña debe tener al menos 8 caracteres."); return; }
    if (password !== confirmation) { setLocalError("Las contraseñas no coinciden."); return; }
    setState("submitting");
    try { await updatePassword(password); await refreshProfile(); setState("success"); }
    catch { setState("error"); }
  }

  return <AuthLayout title="Configura tu acceso">
    <p className="mb-5 text-sm text-[#3c3e42]">Establece una contraseña para completar tu invitación a Aveliza.</p>
    <form className="space-y-4" onSubmit={submit} noValidate>
      <div><label htmlFor={passwordId} className="block text-sm font-medium text-[#3c3e42]">Nueva contraseña</label><input id={passwordId} type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Mínimo 8 caracteres" className="mt-1 w-full min-h-[44px] rounded-xl border border-[#c8c9cd] bg-white px-3 py-2 text-[#1a1c1e] caret-[#971d75] placeholder:text-[#7b7d82] focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/30" /></div>
      <div><label htmlFor={confirmId} className="block text-sm font-medium text-[#3c3e42]">Confirmar contraseña</label><input id={confirmId} type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder="Repite la contraseña" className="mt-1 w-full min-h-[44px] rounded-xl border border-[#c8c9cd] bg-white px-3 py-2 text-[#1a1c1e] caret-[#971d75] placeholder:text-[#7b7d82] focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/30" /></div>
      {(localError || state === "error") && <p role="alert" className="text-sm font-medium text-red-700">{localError || "No fue posible configurar tu contraseña. Inténtalo nuevamente."}</p>}
      {state === "success" && <p className="text-sm font-medium text-[#3c3e42]">Tu contraseña fue configurada correctamente.</p>}
      <button type="submit" disabled={state === "submitting"} aria-busy={state === "submitting"} className="w-full min-h-[44px] rounded-xl bg-[#971d75] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#801460] disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#971d75] focus:ring-offset-2">{state === "submitting" ? "Configurando…" : "Configurar contraseña"}</button>
    </form>
  </AuthLayout>;
}

// ─── PasswordResetRoute ───────────────────────────────────────────────────────

export function PasswordResetRoute() {
  const { loading, status, role } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingPage />;
  if (status === "password_recovery") return <ResetPasswordPage />;
  if (status === "inactive") return <Navigate to="/inactive" replace />;
  if (status === "provisioning_error" || status === "provisioning_pending") {
    return <Navigate to="/provisioning" replace />;
  }
  if (status === "authenticated") return <Navigate to={defaultRouteForRole(role)} replace />;
  return (
    <Navigate
      to="/login"
      replace
      state={{ from: `${location.pathname}${location.search}${location.hash}` }}
    />
  );
}

// ─── Status pages ─────────────────────────────────────────────────────────────

export function AccountInactivePage() {
  return (
    <AuthLayout title="Cuenta inactiva">
      <p className="text-slate-700">
        Tu cuenta está inactiva. Contacta a un administrador para solicitar la reactivación.
      </p>
    </AuthLayout>
  );
}

export function ProvisioningPage() {
  return (
    <AuthLayout title="Perfil en preparación">
      <p className="text-slate-700">
        Tu perfil aún no tiene acceso operativo asignado. Si el problema persiste,
        contacta a un administrador.
      </p>
    </AuthLayout>
  );
}

export function UnauthorizedPage() {
  const { role } = useAuth();
  const location = useLocation();
  const requested =
    typeof location.state?.from === "string" ? location.state.from : null;

  return (
    <AuthLayout title="Acceso no autorizado">
      <p className="text-slate-700">No tienes permisos para acceder a este módulo.</p>
      {requested && (
        <p className="mt-2 text-sm text-slate-500">Ruta solicitada: {requested}</p>
      )}
      <Link
        to={defaultRouteForRole(role)}
        className="mt-4 inline-block text-sm text-blue-700 underline-offset-2 hover:underline"
      >
        Ir a mi módulo inicial
      </Link>
    </AuthLayout>
  );
}

export function NotFoundPage() {
  const { role } = useAuth();

  return (
    <AuthLayout title="Página no encontrada">
      <p className="text-slate-700">La ruta solicitada no existe.</p>
      <Link
        to={defaultRouteForRole(role)}
        className="mt-4 inline-block text-sm text-blue-700 underline-offset-2 hover:underline"
      >
        Ir a mi módulo inicial
      </Link>
    </AuthLayout>
  );
}
