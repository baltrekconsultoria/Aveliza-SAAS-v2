import { createClient, type Session } from "@supabase/supabase-js";
import { useEffect, useState, type FormEvent } from "react";
import { Frame, QaView } from "./QaView";
import { freezeSnapshot, type QaSnapshot } from "./snapshot";

const project = import.meta.env.VITE_SUPABASE_URL?.replace(/\/+$/, "");
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = project && /^https:\/\/[^/?#@]+$/i.test(project) && key
  ? createClient(project, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  : null;

function readMessage(status: number, code: string) {
  if (status === 401) return "La sesión no está autorizada o ha vencido.";
  if (status === 403) return "El servidor denegó el acceso al piloto QA.";
  if (code === "timeout") return "La consulta superó el tiempo de espera.";
  if (code === "microsoft_forbidden" || code === "microsoft_unauthorized") return "Microsoft rechazó las credenciales o permisos de lectura.";
  if (code === "title_index_unverified") return "No se pudo confirmar el índice Title en ambas listas.";
  if (code === "incomplete_data") return "Graph devolvió datos incompletos o incompatibles con el contrato.";
  if (code === "configuration_error") return "El entorno de lectura QA aún no está configurado.";
  if (code === "authorization_unavailable") return "El servicio de autorización no está disponible.";
  if (code === "rate_limited") return "Microsoft limitó temporalmente la consulta.";
  return "No se pudo conectar con el servicio de lectura.";
}

export function LiveQa() {
  const [session, setSession] = useState<Session | null>(null);
  const [snapshot, setSnapshot] = useState<QaSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [authorization, setAuthorization] = useState("Sesión requerida");

  useEffect(() => {
    if (!session) return;
    const expire = () => {
      setSession(null);
      setSnapshot(null);
      setAuthorization("Sesión requerida");
      setError("La sesión ha vencido. Inicia sesión para continuar.");
      void client?.auth.signOut({ scope: "local" });
    };
    const untilExpiry = (session.expires_at ?? 0) * 1000 - Date.now();
    const timer = window.setTimeout(expire, Math.max(0, untilExpiry));
    return () => window.clearTimeout(timer);
  }, [session]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await client.auth.signInWithPassword({ email: String(form.get("email")), password: String(form.get("password")) });
      if (result.error || !result.data.session) throw new Error();
      setSession(result.data.session);
      setAuthorization("Identidad autenticada · permiso por verificar");
    } catch {
      setError("No se pudo iniciar sesión con la identidad ingresada.");
    } finally {
      setBusy(false);
    }
  }

  async function read() {
    if (!session || busy) return;
    setBusy(true);
    setSnapshot(null);
    setError("");
    try {
      const response = await fetch(project + "/functions/v1/warehouse-t2-sharepoint-qa-read", {
        method: "GET",
        cache: "no-store",
        redirect: "error",
        headers: { Authorization: "Bearer " + session.access_token, apikey: key },
        signal: AbortSignal.timeout(23_000),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401) {
          setSession(null);
          void client?.auth.signOut({ scope: "local" });
        }
        setAuthorization(response.status === 401 ? "Sesión requerida" : response.status === 403 ? "Acceso denegado" : "Lectura sin confirmar");
        setError(readMessage(response.status, body.code));
        return;
      }
      if (body.snapshot?.source !== "sharepoint" || !Number.isFinite(Date.parse(body.snapshot.queriedAt)) ||
        !["complete", "partial"].includes(body.snapshot.coverage) || !Array.isArray(body.snapshot.orders) ||
        !Array.isArray(body.snapshot.diagnostics)) throw new Error();
      if ((session.expires_at ?? 0) * 1000 <= Date.now()) return;
      setSnapshot(freezeSnapshot(body.snapshot));
    } catch {
      setAuthorization("Lectura sin confirmar");
      setError("No se pudo completar la conexión con el servicio de lectura.");
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    setSnapshot(null);
    setSession(null);
    setAuthorization("Sesión requerida");
    setError("");
    void client?.auth.signOut({ scope: "local" });
  }

  return <Frame action={session && <button className="button" disabled={busy} onClick={signOut}>Cerrar sesión</button>}>
    {snapshot && session ? <QaView snapshot={snapshot} /> : <section className="panel login">
      <h2>Acceso QA a SharePoint</h2>
      <p>Autorización · {authorization}</p>
      {!client ? <p role="alert">El acceso SharePoint requiere la configuración del entorno QA protegido.</p> : session
        ? <button className="button primary" type="button" disabled={busy} onClick={() => void read()}>{busy ? "Consultando…" : "Consultar pedidos autorizados"}</button>
        : <form onSubmit={signIn}>
          <label>Correo <input type="email" name="email" autoComplete="username" required /></label>
          <label>Contraseña <input type="password" name="password" autoComplete="current-password" required /></label>
          <button className="button primary" disabled={busy}>{busy ? "Iniciando…" : "Iniciar sesión"}</button>
        </form>}
      {error && <p role="alert" className="error">{error}</p>}
    </section>}
  </Frame>;
}
