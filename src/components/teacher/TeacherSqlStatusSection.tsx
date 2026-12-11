import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bug,
  CheckCircle2,
  Database,
  Globe,
  HardDrive,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldCheck,
  Trash2,
  Wifi,
  XCircle,
} from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import {
  DEFAULT_CLOUD_RUN_API_URL,
  getApiConnectionInfo,
  isJsonResponse,
  isStaticHostingEnvironment,
  resolveApiUrl,
  setRuntimeApiBaseUrl,
  testApiConnection,
} from '../../campus/apiBase';
import { useCampusAuth } from '../../campus/CampusAuthContext';
import {
  clearPlatformErrors,
  listPlatformErrors,
  subscribePlatformErrors,
  type PlatformErrorCategory,
  type PlatformErrorEntry,
} from '../../campus/errorTracker';
import { auth, db } from '../../campus/firebase';
import { saveSharedApiConfig } from '../../campus/firestoreCampus';
import { fetchSqlSystemStatus, type SqlSystemStatus } from '../../campus/sqlSync';

interface ServiceCheckState {
  active: boolean;
  label: string;
  detail: string;
  latencyMs?: number;
}

const TABLE_LABELS: Record<string, string> = {
  campus_users: 'Usuarios del campus',
  campus_courses: 'Cursos y plantillas',
  course_structure_nodes: 'Fases, actividades y paneles',
  course_panel_entries: 'Entregas y aportes de foro',
  campus_enrollments: 'Matrículas y progreso',
  teacher_student_notes: 'Notas privadas docentes',
  teacher_audit_logs: 'Bitácora de auditoría',
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const decimals = unitIndex >= 2 ? 2 : unitIndex === 1 ? 1 : 0;
  return `${value.toFixed(decimals)} ${units[unitIndex]}`;
}

function formatTimestamp(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const ERROR_CATEGORY_LABELS: Record<PlatformErrorCategory, string> = {
  upload: 'Archivos y entregas',
  sql: 'SQL',
  firestore: 'Firestore',
  auth: 'Sesión',
  runtime: 'Sistema',
};

export default function TeacherSqlStatusSection() {
  const { isAdmin, firebaseUser, profile } = useCampusAuth();
  const [loading, setLoading] = useState(true);
  const [sqlStatus, setSqlStatus] = useState<SqlSystemStatus | null>(null);
  const [firestoreCheck, setFirestoreCheck] = useState<ServiceCheckState | null>(null);
  const [authCheck, setAuthCheck] = useState<ServiceCheckState | null>(null);
  const [apiCheck, setApiCheck] = useState<ServiceCheckState | null>(null);
  const [apiConnInfo, setApiConnInfo] = useState(() => getApiConnectionInfo());
  const [apiUrlInput, setApiUrlInput] = useState(
    () => getApiConnectionInfo().baseUrl || DEFAULT_CLOUD_RUN_API_URL
  );
  const [savingApi, setSavingApi] = useState(false);
  const [apiFeedback, setApiFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null
  );
  const [platformErrors, setPlatformErrors] = useState<PlatformErrorEntry[]>(() =>
    listPlatformErrors()
  );
  const [errorCategoryFilter, setErrorCategoryFilter] = useState<'all' | PlatformErrorCategory>(
    'all'
  );

  useEffect(() => {
    setPlatformErrors(listPlatformErrors());
    return subscribePlatformErrors((entries) => {
      setPlatformErrors(entries);
    });
  }, []);

  const runDiagnostics = useCallback(async () => {
    setLoading(true);
    const currentApiInfo = getApiConnectionInfo();
    setApiConnInfo(currentApiInfo);
    try {
      // 1. Firebase Auth session check
      const currentUser = auth.currentUser;
      setAuthCheck({
        active: Boolean(currentUser),
        label: 'Autenticación Firebase',
        detail: currentUser
          ? `Sesión verificada (${currentUser.email ?? currentUser.uid})`
          : 'Sin sesión activa',
      });

      // 2. Express API check (/api/health -> fallback /api/client-meta)
      const apiStart = Date.now();
      try {
        let res = await fetch(resolveApiUrl('/api/health'), { cache: 'no-store' });
        if (!res.ok || !isJsonResponse(res)) {
          res = await fetch(resolveApiUrl('/api/client-meta'), { cache: 'no-store' });
        }
        const apiLatency = Math.max(1, Date.now() - apiStart);
        const isValidApi = res.ok && isJsonResponse(res);
        setApiCheck({
          active: isValidApi,
          label: 'Servidor API de la plataforma',
          detail: isValidApi
            ? currentApiInfo.baseUrl
              ? `Conectado a ${currentApiInfo.baseUrl}`
              : 'Express respondiendo en el mismo servidor (/api)'
            : currentApiInfo.baseUrl
            ? `Sin respuesta JSON en ${currentApiInfo.baseUrl} (HTTP ${res.status})`
            : 'Despliegue estático sin servidor API conectado',
          latencyMs: apiLatency,
        });
      } catch {
        setApiCheck({
          active: false,
          label: 'Servidor API de la plataforma',
          detail: currentApiInfo.baseUrl
            ? `No se pudo alcanzar ${currentApiInfo.baseUrl}`
            : 'No responde el servidor backend',
        });
      }

      // 3. Firestore live connectivity check
      if (currentUser) {
        const fsStart = Date.now();
        try {
          await getDocs(query(collection(db, 'campus_courses'), limit(1)));
          const fsLatency = Math.max(1, Date.now() - fsStart);
          setFirestoreCheck({
            active: true,
            label: 'Base documental Firestore',
            detail: 'Lectura sincronizada activa',
            latencyMs: fsLatency,
          });
        } catch (err) {
          setFirestoreCheck({
            active: false,
            label: 'Base documental Firestore',
            detail:
              err instanceof Error
                ? err.message.slice(0, 120)
                : 'No fue posible consultar Firestore',
          });
        }
      } else {
        setFirestoreCheck({
          active: false,
          label: 'Base documental Firestore',
          detail: 'Inicia sesión para verificar Firestore',
        });
      }

      // 4. Cloud SQL (PostgreSQL) live storage, limits & connections check
      if (currentUser) {
        try {
          const data = await fetchSqlSystemStatus();
          setSqlStatus(data);
        } catch (err) {
          setSqlStatus({
            connected: false,
            checkedAtIso: new Date().toISOString(),
            error:
              err instanceof Error
                ? err.message
                : 'No fue posible obtener las métricas de Cloud SQL.',
          });
        }
      } else {
        setSqlStatus({
          connected: false,
          checkedAtIso: new Date().toISOString(),
          error: 'Se requiere una sesión activa para consultar el estado de Cloud SQL.',
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void runDiagnostics();
  }, [runDiagnostics]);

  const handleConnectApi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !firebaseUser) return;
    setSavingApi(true);
    setApiFeedback(null);
    try {
      const check = await testApiConnection(apiUrlInput);
      if (!check.ok) {
        setApiFeedback({ type: 'error', text: check.detail });
        return;
      }
      await saveSharedApiConfig({
        apiBaseUrl: check.normalizedUrl,
        updatedByUid: firebaseUser.uid,
        updatedByName: profile?.displayName || 'Administrador',
      });
      setRuntimeApiBaseUrl(check.normalizedUrl);
      setApiUrlInput(check.normalizedUrl);
      setApiFeedback({
        type: 'ok',
        text: `API conectada y guardada para todo el campus (${check.latencyMs} ms).`,
      });
      await runDiagnostics();
    } catch (err) {
      setApiFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No fue posible guardar la configuración del servidor API.',
      });
    } finally {
      setSavingApi(false);
    }
  };

  const handleResetApi = async () => {
    if (!isAdmin || !firebaseUser) return;
    setSavingApi(true);
    setApiFeedback(null);
    try {
      await saveSharedApiConfig({
        apiBaseUrl: '',
        updatedByUid: firebaseUser.uid,
        updatedByName: profile?.displayName || 'Administrador',
      });
      setRuntimeApiBaseUrl('');
      const nextInfo = getApiConnectionInfo();
      setApiUrlInput(nextInfo.baseUrl || DEFAULT_CLOUD_RUN_API_URL);
      setApiFeedback({
        type: 'ok',
        text: isStaticHostingEnvironment()
          ? 'Se restableció la URL predeterminada del servidor API.'
          : 'Se restableció la conexión al mismo servidor (/api).',
      });
      await runDiagnostics();
    } catch (err) {
      setApiFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No fue posible restablecer la configuración de la API.',
      });
    } finally {
      setSavingApi(false);
    }
  };

  const allConnected = Boolean(
    sqlStatus?.connected && firestoreCheck?.active && authCheck?.active && apiCheck?.active
  );

  const storageUsed = sqlStatus?.storage?.usedBytes ?? 0;
  const storageLimit = sqlStatus?.storage?.limitBytes ?? 10 * 1024 * 1024 * 1024;
  const storageAvailable = Math.max(0, storageLimit - storageUsed);
  const storagePercent = sqlStatus?.storage?.percentUsed ?? 0;

  const serverConnTotal = sqlStatus?.connections?.serverTotal ?? 0;
  const serverConnActive = sqlStatus?.connections?.serverActive ?? 0;
  const serverConnMax = sqlStatus?.connections?.serverMax ?? 100;
  const serverConnPercent =
    serverConnMax > 0 ? Math.min(100, Math.round((serverConnTotal / serverConnMax) * 1000) / 10) : 0;

  const poolTotal = sqlStatus?.connections?.poolTotal ?? 0;
  const poolIdle = sqlStatus?.connections?.poolIdle ?? 0;
  const poolWaiting = sqlStatus?.connections?.poolWaiting ?? 0;
  const poolMax = sqlStatus?.connections?.poolMax ?? 10;
  const poolPercent = poolMax > 0 ? Math.min(100, Math.round((poolTotal / poolMax) * 100)) : 0;

  const totalSqlRows = (sqlStatus?.tables ?? []).reduce((sum, t) => sum + t.rowCount, 0);

  return (
    <div className="space-y-6">
      {/* Header + Refresh action */}
      <div className="pb-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Database className="w-5 h-5 text-sky-600" />
          <div>
            <h2 className="text-base font-bold text-blue-950">
              Almacenamiento SQL y estado de conexión
            </h2>
            <p className="text-xs text-slate-500">
              Monitoreo en vivo de cuota de almacenamiento PostgreSQL, límites de conexión y servicios activos
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void runDiagnostics()}
          className="min-h-[38px] px-4 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5 text-sky-300" />
          )}
          <span>{loading ? 'Verificando...' : 'Actualizar estado'}</span>
        </button>
      </div>

      {/* Overall Platform Health Banner */}
      <div
        className={`rounded-xl border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 ${
          loading
            ? 'bg-slate-50 border-slate-200'
            : allConnected
            ? 'bg-emerald-50/70 border-emerald-200'
            : 'bg-amber-50/70 border-amber-200'
        }`}
      >
        <div className="flex items-start gap-3">
          {loading ? (
            <Loader2 className="w-5 h-5 text-sky-600 animate-spin mt-0.5 shrink-0" />
          ) : allConnected ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
          )}
          <div>
            <p
              className={`text-sm font-bold ${
                loading
                  ? 'text-blue-950'
                  : allConnected
                  ? 'text-emerald-950'
                  : 'text-amber-950'
              }`}
            >
              {loading
                ? 'Verificando conexiones y almacenamiento de la plataforma...'
                : allConnected
                ? 'Todo conectado y activo dentro de la plataforma'
                : 'Atención: uno o más servicios no están conectados'}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              {sqlStatus?.connected
                ? `Cloud SQL PostgreSQL ${sqlStatus.serverVersion} (${sqlStatus.databaseName}) · Latencia ${sqlStatus.latencyMs} ms`
                : sqlStatus?.error || 'Verifica la sesión o la disponibilidad de Cloud SQL.'}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Última verificación
          </p>
          <p className="text-xs font-mono tabular-nums text-blue-950 font-semibold mt-0.5">
            {formatTimestamp(sqlStatus?.checkedAtIso)}
          </p>
        </div>
      </div>

      {/* Live API Connection Configuration Card */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-sky-600" />
            <div>
              <h3 className="text-sm font-bold text-blue-950">Conexión del servidor API</h3>
              <p className="text-xs text-slate-500">
                Enlaza la interfaz (por ejemplo en GitHub Pages) con el servidor Express y Cloud SQL.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-slate-600 break-all">
            {apiConnInfo.baseUrl ? apiConnInfo.baseUrl : 'Mismo origen (/api)'}
          </span>
        </div>

        {isAdmin && (
          <form onSubmit={(e) => void handleConnectApi(e)} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="url"
                  value={apiUrlInput}
                  onChange={(e) => setApiUrlInput(e.target.value)}
                  placeholder="https://tu-servidor-api.run.app"
                  className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-mono text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-600"
                />
              </div>
              <button
                type="submit"
                disabled={savingApi}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shrink-0"
              >
                {savingApi ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wifi className="w-3.5 h-3.5" />
                )}
                <span>{savingApi ? 'Probando...' : 'Probar y conectar API'}</span>
              </button>
              <button
                type="button"
                disabled={savingApi}
                onClick={() => void handleResetApi()}
                className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restablecer</span>
              </button>
            </div>

            {apiFeedback && (
              <div
                className={`rounded-lg px-3.5 py-2.5 text-xs border flex items-start gap-2 ${
                  apiFeedback.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                {apiFeedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                )}
                <span>{apiFeedback.text}</span>
              </div>
            )}
          </form>
        )}
      </section>

      {/* Storage & Connection Limits Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* SQL Storage Card */}
        <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-sky-600" />
              <h3 className="text-sm font-bold text-blue-950">Almacenamiento SQL</h3>
            </div>
            <span
              className={`text-xs font-semibold ${
                sqlStatus?.connected ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {sqlStatus?.connected ? 'Activo' : 'Sin conexión'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div>
              <p className="text-[11px] text-slate-500 uppercase tracking-wide font-semibold">
                Usado
              </p>
              <p className="text-lg font-bold font-mono tabular-nums text-blue-950 mt-0.5">
                {sqlStatus?.connected ? formatBytes(storageUsed) : '—'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 uppercase tracking-wide font-semibold">
                Límite SQL
              </p>
              <p className="text-lg font-bold font-mono tabular-nums text-blue-950 mt-0.5">
                {formatBytes(storageLimit)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 uppercase tracking-wide font-semibold">
                Disponible
              </p>
              <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                {sqlStatus?.connected ? formatBytes(storageAvailable) : '—'}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">Capacidad utilizada</span>
              <span className="font-mono tabular-nums font-bold text-blue-950">
                {sqlStatus?.connected ? `${storagePercent.toFixed(2)}%` : '—'}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  storagePercent >= 85
                    ? 'bg-red-600'
                    : storagePercent >= 65
                    ? 'bg-amber-500'
                    : 'bg-sky-600'
                }`}
                style={{
                  width: `${sqlStatus?.connected ? Math.max(storageUsed > 0 ? 2 : 0, Math.min(100, storagePercent)) : 0}%`,
                }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Medición real con <span className="font-mono">pg_database_size</span> sobre la base{' '}
              <span className="font-mono text-slate-700">
                {sqlStatus?.databaseName ?? 'postgres'}
              </span>
              .
            </p>
          </div>

          {sqlStatus?.connected && (storagePercent >= 85 || sqlStatus.maintenanceActive) && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 flex items-start gap-2.5 text-xs text-red-900"
            >
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold text-red-950">
                  Alerta de capacidad crítica ({storagePercent.toFixed(2)}% utilizado)
                </p>
                <p className="leading-relaxed">
                  Se superó el umbral del 85% de almacenamiento en Cloud SQL. El panel docente
                  continúa operando con normalidad para gestionar cursos y liberar espacio o
                  ampliar la cuota de base de datos.
                </p>
              </div>
            </div>
          )}
        </section>

        {/* SQL Connections Limit Card */}
        <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wifi className="w-4 h-4 text-sky-600" />
              <h3 className="text-sm font-bold text-blue-950">Conexiones SQL y límites</h3>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              {sqlStatus?.connected ? `${sqlStatus.latencyMs} ms` : '—'}
            </span>
          </div>

          {/* PostgreSQL Server Connections */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-700 font-semibold">
                Servidor PostgreSQL ({serverConnActive} activa{serverConnActive === 1 ? '' : 's'})
              </span>
              <span className="font-mono tabular-nums font-bold text-blue-950">
                {sqlStatus?.connected ? `${serverConnTotal} / ${serverConnMax} máx.` : '—'}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  serverConnPercent >= 80 ? 'bg-amber-500' : 'bg-emerald-600'
                }`}
                style={{
                  width: `${sqlStatus?.connected ? Math.max(serverConnTotal > 0 ? 3 : 0, serverConnPercent) : 0}%`,
                }}
              />
            </div>
          </div>

          {/* Application Pool Connections */}
          <div className="space-y-1.5 pt-1 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-700 font-semibold">
                Pool de la aplicación ({poolIdle} en reposo · {poolWaiting} en espera)
              </span>
              <span className="font-mono tabular-nums font-bold text-blue-950">
                {sqlStatus?.connected ? `${poolTotal} / ${poolMax} máx.` : '—'}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-sky-600 transition-all"
                style={{
                  width: `${sqlStatus?.connected ? Math.max(poolTotal > 0 ? 5 : 0, poolPercent) : 0}%`,
                }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Límite del servidor (<span className="font-mono">max_connections</span>) y límite del pool local de Node.js.
            </p>
          </div>
        </section>
      </div>

      {/* Platform Services Connectivity Checklist */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-sky-600" />
            <h3 className="text-sm font-bold text-blue-950">
              Servicios conectados y activos en la plataforma
            </h3>
          </div>
          <span className="text-xs text-slate-500">Verificación en tiempo real</span>
        </div>

        <div className="divide-y divide-slate-100">
          {[
            {
              icon: Database,
              active: Boolean(sqlStatus?.connected),
              label: 'Cloud SQL (PostgreSQL)',
              detail: sqlStatus?.connected
                ? `Conectado a ${sqlStatus.databaseName} · PostgreSQL ${sqlStatus.serverVersion}`
                : sqlStatus?.error || 'Desconectado',
              latencyMs: sqlStatus?.latencyMs,
            },
            {
              icon: Server,
              active: Boolean(firestoreCheck?.active),
              label: firestoreCheck?.label ?? 'Base documental Firestore',
              detail: firestoreCheck?.detail ?? 'Pendiente de verificación',
              latencyMs: firestoreCheck?.latencyMs,
            },
            {
              icon: ShieldCheck,
              active: Boolean(authCheck?.active),
              label: authCheck?.label ?? 'Autenticación Firebase',
              detail: authCheck?.detail ?? 'Pendiente de verificación',
              latencyMs: authCheck?.latencyMs,
            },
            {
              icon: Wifi,
              active: Boolean(apiCheck?.active),
              label: apiCheck?.label ?? 'Servidor API de la plataforma',
              detail: apiCheck?.detail ?? 'Pendiente de verificación',
              latencyMs: apiCheck?.latencyMs,
            },
          ].map((service) => {
            const Icon = service.icon;
            return (
              <div
                key={service.label}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 text-slate-500 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-blue-950">{service.label}</p>
                    <p className="text-xs text-slate-500 truncate">{service.detail}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {typeof service.latencyMs === 'number' && (
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {service.latencyMs} ms
                    </span>
                  )}
                  {service.active ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      Conectado y activo
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                      <XCircle className="w-4 h-4" />
                      Inactivo
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SQL Tables Breakdown */}
      {sqlStatus?.connected && sqlStatus.tables && sqlStatus.tables.length > 0 && (
        <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-blue-950">
                Desglose de tablas SQL ({sqlStatus.tables.length})
              </h3>
              <p className="text-xs text-slate-500">
                Total de registros sincronizados:{' '}
                <span className="font-mono font-semibold text-blue-950 tabular-nums">
                  {totalSqlRows}
                </span>
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-5 font-semibold">Tabla SQL</th>
                  <th className="py-2.5 px-4 font-semibold">Descripción</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Registros</th>
                  <th className="py-2.5 px-5 font-semibold text-right">Tamaño en disco</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sqlStatus.tables.map((t) => (
                  <tr key={t.tableName} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-5 font-mono text-xs font-semibold text-blue-950 whitespace-nowrap">
                      {t.tableName}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">
                      {TABLE_LABELS[t.tableName] ?? t.tableName}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-right tabular-nums font-semibold text-blue-950">
                      {t.rowCount}
                    </td>
                    <td className="py-2.5 px-5 font-mono text-xs text-right tabular-nums text-slate-700 whitespace-nowrap">
                      {formatBytes(t.totalBytes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Platform Error Identifier */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bug className="w-4 h-4 text-sky-600" />
            <div>
              <h3 className="text-sm font-bold text-blue-950">
                Identificador de errores ({platformErrors.length})
              </h3>
              <p className="text-xs text-slate-500">
                Detección automática de fallos al subir archivos, entregas, sincronización SQL o permisos
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar categoría de error"
              value={errorCategoryFilter}
              onChange={(e) =>
                setErrorCategoryFilter(e.target.value as 'all' | PlatformErrorCategory)
              }
              className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-blue-950 font-semibold"
            >
              <option value="all">Todas las categorías ({platformErrors.length})</option>
              <option value="upload">Archivos y entregas</option>
              <option value="sql">SQL</option>
              <option value="firestore">Firestore</option>
              <option value="auth">Sesión</option>
              <option value="runtime">Sistema</option>
            </select>

            {platformErrors.length > 0 && (
              <button
                type="button"
                onClick={() => clearPlatformErrors()}
                className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 text-slate-500" />
                <span>Limpiar</span>
              </button>
            )}
          </div>
        </div>

        {(() => {
          const visibleErrors =
            errorCategoryFilter === 'all'
              ? platformErrors
              : platformErrors.filter((item) => item.category === errorCategoryFilter);

          if (visibleErrors.length === 0) {
            return (
              <div className="px-5 py-8 text-center flex flex-col items-center gap-1.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <p className="text-sm font-semibold text-blue-950">
                  No se han detectado errores en esta categoría
                </p>
                <p className="text-xs text-slate-500">
                  Cualquier fallo en carga de archivos, entregas o base de datos aparecerá identificado aquí con su código y causa probable.
                </p>
              </div>
            );
          }

          return (
            <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
              {visibleErrors.map((err) => (
                <div key={err.id} className="px-5 py-3.5 space-y-1.5 hover:bg-slate-50/70">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-red-50 border border-red-200 font-mono text-[11px] font-bold text-red-700">
                        {err.code}
                      </span>
                      <span className="text-xs font-semibold text-blue-950">{err.source}</span>
                      <span className="text-[11px] text-slate-500">
                        · {ERROR_CATEGORY_LABELS[err.category]}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      {formatTimestamp(err.occurredAtIso)}
                    </span>
                  </div>

                  <p className="text-xs text-red-900 break-words">{err.message}</p>

                  {err.path && (
                    <p className="text-[11px] font-mono text-slate-500 break-all">
                      Ruta: {err.path}
                    </p>
                  )}

                  <p className="text-[11px] text-slate-600">
                    <span className="font-semibold text-blue-950">Diagnóstico:</span> {err.hint}
                  </p>
                </div>
              ))}
            </div>
          );
        })()}
      </section>
    </div>
  );
}
