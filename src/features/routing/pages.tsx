import { FormEvent, type ReactNode, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth";
import { defaultRouteForRole } from "./moduleRoutes";

function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="min-h-screen grid place-items-center bg-slate-50 p-6">
      <section className="w-full max-w-md rounded-xl bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        <div className="mt-6">{children}</div>
      </section>
    </main>
  );
}

export function LoginPage() {
  const { signIn, error, demoUsers, mode } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch {
      // The provider exposes only normalized messages suitable for this screen.
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthPage title="Iniciar sesión">
      <form className="space-y-4" onSubmit={handleSubmit}>
        <label className="block text-sm font-medium text-slate-700">Correo
          <input className="mt-1 w-full rounded border p-2" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </label>
        <label className="block text-sm font-medium text-slate-700">Contraseña
          <input className="mt-1 w-full rounded border p-2" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        </label>
        {error && <p className="text-sm text-red-600">{error.message}</p>}
        <button className="w-full rounded bg-slate-900 p-2 text-white disabled:opacity-50" disabled={submitting} type="submit">
          {submitting ? "Ingresando…" : "Ingresar"}
        </button>
      </form>
      <Link className="mt-4 inline-block text-sm text-blue-700" to="/forgot-password">¿Olvidaste tu contraseña?</Link>
      {mode === "mock" && demoUsers.length > 0 && (
        <div className="mt-6 border-t pt-4">
          <p className="mb-2 text-sm text-slate-600">Usuarios de demostración</p>
          <div className="space-y-2">
            {demoUsers.map((user) => (
              <button className="block w-full rounded border p-2 text-left text-sm" key={user.id} type="button" onClick={() => { setEmail(user.email ?? ""); setPassword("demo"); }}>
                {user.name} — {user.email}
              </button>
            ))}
          </div>
        </div>
      )}
    </AuthPage>
  );
}

export function ForgotPasswordPage() {
  const { requestPasswordRecovery } = useAuth();
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await requestPasswordRecovery(email);
    } catch {
      // Keep the response generic so this form cannot reveal account existence.
    }
    setSubmitted(true);
  }

  return <AuthPage title="Recuperar contraseña">
    {submitted ? <p className="text-slate-700">Si el correo corresponde a una cuenta, recibirás instrucciones para continuar.</p> : (
      <form className="space-y-4" onSubmit={handleSubmit}>
        <label className="block text-sm font-medium text-slate-700">Correo
          <input className="mt-1 w-full rounded border p-2" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </label>
        <button className="w-full rounded bg-slate-900 p-2 text-white" type="submit">Enviar instrucciones</button>
      </form>
    )}
    <Link className="mt-4 inline-block text-sm text-blue-700" to="/login">Volver a iniciar sesión</Link>
  </AuthPage>;
}

export function ResetPasswordPage() {
  const { updatePassword, error } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) {
      setMessage("Las contraseñas no coinciden.");
      return;
    }
    try {
      await updatePassword(password);
      setMessage("La contraseña fue actualizada.");
    } catch {
      // The provider supplies a generic, non-sensitive error when applicable.
    }
  }

  return <AuthPage title="Actualizar contraseña">
    <form className="space-y-4" onSubmit={handleSubmit}>
      <label className="block text-sm font-medium text-slate-700">Nueva contraseña
        <input className="mt-1 w-full rounded border p-2" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} />
      </label>
      <label className="block text-sm font-medium text-slate-700">Confirmar contraseña
        <input className="mt-1 w-full rounded border p-2" type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required minLength={8} />
      </label>
      {(message || error) && <p className="text-sm text-slate-700">{message || error?.message}</p>}
      <button className="w-full rounded bg-slate-900 p-2 text-white" type="submit">Actualizar contraseña</button>
    </form>
  </AuthPage>;
}

export function AccountInactivePage() {
  return <AuthPage title="Cuenta inactiva"><p className="text-slate-700">Tu cuenta está inactiva. Contacta a un administrador para reactivarla.</p></AuthPage>;
}

export function ProvisioningPage() {
  return <AuthPage title="Cuenta en preparación"><p className="text-slate-700">Tu perfil aún no está listo para acceder a la aplicación. Contacta a un administrador si el estado persiste.</p></AuthPage>;
}

export function UnauthorizedPage() {
  const { role } = useAuth();
  const location = useLocation();
  const requested = typeof location.state?.from === "string" ? location.state.from : null;
  return <AuthPage title="Acceso no autorizado">
    <p className="text-slate-700">No tienes permisos para acceder a este módulo.</p>
    {requested && <p className="mt-2 text-sm text-slate-500">Ruta solicitada: {requested}</p>}
    <Link className="mt-4 inline-block text-sm text-blue-700" to={defaultRouteForRole(role)}>Ir a mi módulo inicial</Link>
  </AuthPage>;
}

export function NotFoundPage() {
  const { role } = useAuth();
  return <AuthPage title="Página no encontrada">
    <p className="text-slate-700">La ruta solicitada no existe.</p>
    <Link className="mt-4 inline-block text-sm text-blue-700" to={defaultRouteForRole(role)}>Ir a mi módulo inicial</Link>
  </AuthPage>;
}

export function PasswordResetRoute() {
  const { loading, status, role } = useAuth();
  const location = useLocation();

  if (loading) return <main className="min-h-screen grid place-items-center">Cargando sesión…</main>;
  if (status === "password_recovery") return <ResetPasswordPage />;
  if (status === "inactive") return <Navigate to="/inactive" replace />;
  if (status === "provisioning_error" || status === "provisioning_pending") return <Navigate to="/provisioning" replace />;
  if (status === "authenticated") return <Navigate to={defaultRouteForRole(role)} replace />;
  return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}${location.hash}` }} />;
}
