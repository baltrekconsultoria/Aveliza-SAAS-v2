import { createClient, type Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { readSupabaseProfile } from "../features/auth/readSupabaseProfile";
import type { Database } from "../types/database";
import { isSharePointPublishableKey, sharePointProjectOrigin } from "./config";
import { Frame, QaView } from "./QaView";
import { freezeSnapshot, type QaSnapshot } from "./snapshot";

const project = sharePointProjectOrigin(import.meta.env.VITE_SUPABASE_URL);
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = project && isSharePointPublishableKey(key)
  ? createClient<Database>(project, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => {
        const timeout = AbortSignal.timeout(10_000);
        const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
        return fetch(input, { ...init, signal, cache: "no-store", redirect: "error" });
      },
    },
  })
  : null;

const expiry = (session: Session) => (session.expires_at ?? 0) * 1000;
const expired = (session: Session) => !(expiry(session) > Date.now());
const expiredMessage = "La sesión ha vencido. Inicia sesión para continuar.";

function readMessage(status: number, code: string) {
  if (status === 401) return "La sesión no está autorizada o ha vencido.";
  if (status === 403) return "El servidor denegó el acceso al piloto QA.";
  if (code === "timeout") return "La consulta superó el tiempo de espera.";
  if (code === "microsoft_forbidden" || code === "microsoft_unauthorized") return "Microsoft rechazó las credenciales o permisos de lectura.";
  if (code === "title_index_unverified") return "No se pudo confirmar el índice Title en ambas listas.";
  if (code === "incomplete_data") return "Graph devolvió datos incompletos o incompatibles con el contrato.";
  if (code === "graph_projection_violation") return "Graph devolvió campos fuera de la proyección autorizada. Se interrumpió la consulta.";
  if (code === "graph_candidate_limit_exceeded") return "Graph superó el límite de candidatos. Se interrumpió la consulta.";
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
  const accepted = useRef<Session | null>(null);
  const authToken = useRef<string | null>(null);
  const readRequest = useRef<AbortController | null>(null);

  const clearAccess = useCallback((message = "") => {
    accepted.current = null;
    readRequest.current?.abort();
    readRequest.current = null;
    setSession(null);
    setSnapshot(null);
    setBusy(false);
    setError(message);
  }, []);

  const signOut = useCallback(async (message = "") => {
    clearAccess(message);
    setBusy(true);
    try {
      await client?.auth.signOut({ scope: "local" });
    } catch {
      // The in-memory client grant is already inaccessible to the QA view.
    } finally {
      setBusy(false);
    }
  }, [clearAccess]);

  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((event, next) => {
      authToken.current = next?.access_token ?? null;
      const current = accepted.current;
      if (current && (next?.user.id !== current.user.id || authToken.current !== current.access_token ||
        event === "USER_UPDATED" || event === "PASSWORD_RECOVERY")) {
        clearAccess("La sesión cambió. Inicia sesión para continuar.");
      }
    });
    return () => {
      data.subscription.unsubscribe();
      authToken.current = null;
      accepted.current = null;
      readRequest.current?.abort();
      readRequest.current = null;
    };
  }, [clearAccess]);

  useEffect(() => {
    if (!session) return;
    const checkExpiry = () => {
      if (accepted.current !== session || !expired(session)) return;
      clearAccess(expiredMessage);
    };
    const timer = window.setTimeout(() => {
      if (accepted.current === session) clearAccess(expiredMessage);
    }, Math.min(2_147_483_647, Math.max(0, expiry(session) - Date.now())));
    window.addEventListener("focus", checkExpiry);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", checkExpiry);
    };
  }, [session, clearAccess]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy) return;
    const fields = event.currentTarget;
    const form = new FormData(fields);
    fields.reset();
    setBusy(true);
    setError("");
    try {
      const result = await client.auth.signInWithPassword({ email: String(form.get("email")), password: String(form.get("password")) });
      if (result.error || !result.data.session) throw new Error();
      const next = result.data.session;
      const { data, error: profileError } = await readSupabaseProfile(client, next.user.id);
      if (expired(next) || authToken.current !== next.access_token) {
        clearAccess("La sesión no está disponible. Inicia sesión para continuar.");
        return;
      }
      if (profileError || next.user.is_anonymous || data?.id !== next.user.id ||
        data.is_active !== true || data.role !== "administrator") {
        await signOut("Acceso denegado. Se requiere un perfil de administrador activo.");
        return;
      }
      accepted.current = next;
      setSession(next);
    } catch {
      setError("No se pudo iniciar sesión con la identidad ingresada.");
    } finally {
      setBusy(false);
    }
  }

  async function read() {
    const current = accepted.current;
    if (!current || !project || !key || readRequest.current) return;
    if (expired(current)) {
      clearAccess(expiredMessage);
      return;
    }
    const request = new AbortController();
    readRequest.current = request;
    const isCurrent = () => accepted.current === current && readRequest.current === request;
    setBusy(true);
    setSnapshot(null);
    setError("");
    try {
      const response = await fetch(project + "/functions/v1/warehouse-t2-sharepoint-qa-read", {
        method: "GET",
        cache: "no-store",
        redirect: "error",
        headers: { Authorization: "Bearer " + current.access_token, apikey: key },
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(23_000)]),
      });
      const body = await response.json().catch(() => ({}));
      if (!isCurrent()) return;
      if (expired(current)) {
        clearAccess(expiredMessage);
        return;
      }
      if (!response.ok) {
        const message = readMessage(response.status, body?.code);
        if (response.status === 401 || response.status === 403) void signOut(message);
        else setError(message);
        return;
      }
      if (body.snapshot?.source !== "sharepoint" || !Number.isFinite(Date.parse(body.snapshot.queriedAt)) ||
        !["complete", "partial"].includes(body.snapshot.coverage) || !Array.isArray(body.snapshot.orders) ||
        !Array.isArray(body.snapshot.diagnostics)) throw new Error();
      setSnapshot(freezeSnapshot(body.snapshot));
    } catch {
      if (isCurrent()) setError("No se pudo completar la conexión con el servicio de lectura.");
    } finally {
      if (isCurrent()) {
        readRequest.current = null;
        setBusy(false);
      }
    }
  }

  return <Frame restricted={!snapshot} action={session && <div className="access-actions">
    {snapshot && <button className="button" onClick={() => void read()}>Volver a consultar</button>}
    <button className="button" onClick={() => void signOut()}>Cerrar sesión</button>
  </div>}>
    {snapshot && session ? <QaView snapshot={snapshot} /> : <section className="panel login">
      <h1>Acceso QA a SharePoint</h1>
      <p>{session ? "Perfil activo · permiso de lectura por verificar" : "Sesión requerida"}</p>
      {!client ? <p role="alert">El acceso SharePoint requiere la configuración del entorno QA protegido.</p> : session
        ? <button className="button primary" type="button" disabled={busy} onClick={() => void read()}>{busy ? "Consultando…" : "Consultar pedidos autorizados"}</button>
        : <form onSubmit={signIn}>
          <label>Correo <input type="email" name="email" autoComplete="username" required disabled={busy} /></label>
          <label>Contraseña <input type="password" name="password" autoComplete="current-password" required disabled={busy} /></label>
          <button className="button primary" disabled={busy}>{busy ? "Iniciando…" : "Iniciar sesión"}</button>
        </form>}
      {error && <p role="alert" className="error">{error}</p>}
    </section>}
  </Frame>;
}
