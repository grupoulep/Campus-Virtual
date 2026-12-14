import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bug,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Database,
  Globe,
  HardDrive,
  Layers,
  Link2,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
  Send,
  Server,
  ShieldCheck,
  Trash2,
  Wifi,
  XCircle,
} from 'lucide-react';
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
import { auth } from '../../campus/firebase';
import {
  fetchFirestoreStorageStatus,
  saveSharedApiConfig,
  type FirestoreStorageStatus,
} from '../../campus/firestoreCampus';
import {
  fetchResendEmailStatus,
  fetchSqlSystemStatus,
  sendResendTestEmailApi,
  type ResendEmailDiagnostics,
  type SqlSystemStatus,
} from '../../campus/sqlSync';

interface ServiceCheckState {
  active: boolean;
  optional?: boolean;
  label: string;
  detail: string;
  latencyMs?: number;
}

const TABLE_LABELS: Record<string, string> = {
  campus_users: 'Usuarios del campus (estudiantes, docentes y admins)',
  campus_courses: 'Cursos y plantillas',
  course_lessons: 'Lecciones de cursos',
  course_structure_nodes: 'Fases, actividades, guías y exámenes',
  course_panel_entries: 'Entregas, calificaciones y aportes de foro',
  campus_enrollments: 'Matrículas y progreso académico',
  teacher_student_notes: 'Notas privadas docentes',
  campus_teacher_notes: 'Notas privadas docentes',
  teacher_audit_logs: 'Bitácora de auditoría',
  campus_teacher_audit_logs: 'Bitácora de auditoría',
  login_email_codes: 'Códigos de inicio de sesión (6 dígitos)',
  campus_sessions: 'Sesiones activas del campus',
  account_recovery_requests: 'Solicitudes de recuperación (Resend)',
  registration_email_verifications: 'Verificaciones de correo en registro',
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
  const [firestoreStorage, setFirestoreStorage] = useState<FirestoreStorageStatus | null>(null);
  const [sqlStatus, setSqlStatus] = useState<SqlSystemStatus | null>(null);
  const [storageSourceView, setStorageSourceView] = useState<'firestore' | 'sql'>('firestore');
  const [authCheck, setAuthCheck] = useState<ServiceCheckState | null>(null);
  const [apiCheck, setApiCheck] = useState<ServiceCheckState | null>(null);
  const [apiConnInfo, setApiConnInfo] = useState(() => getApiConnectionInfo());
  const [apiUrlInput, setApiUrlInput] = useState(
    () => getApiConnectionInfo().baseUrl || DEFAULT_CLOUD_RUN_API_URL
  );
  const [showApiConfig, setShowApiConfig] = useState(false);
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
  const [resendStatus, setResendStatus] = useState<ResendEmailDiagnostics | null>(null);
  const [testEmailTo, setTestEmailTo] = useState('grupoulep@gmail.com');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [testEmailFeedback, setTestEmailFeedback] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);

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

      // 2. Primary Cloud Storage: Firebase Firestore live size & document counts (always free & active)
      if (currentUser) {
        const fsStorage = await fetchFirestoreStorageStatus();
        setFirestoreStorage(fsStorage);
      } else {
        setFirestoreStorage(null);
      }

      // 3. Optional Express API check (/api/health -> fallback /api/client-meta)
      const apiStart = Date.now();
      let apiReachable = false;
      try {
        let res = await fetch(resolveApiUrl('/api/health'), { cache: 'no-store' });
        if (!res.ok || !isJsonResponse(res)) {
          res = await fetch(resolveApiUrl('/api/client-meta'), { cache: 'no-store' });
        }
        const apiLatency = Math.max(1, Date.now() - apiStart);
        apiReachable = res.ok && isJsonResponse(res);
        setApiCheck({
          active: apiReachable,
          optional: !apiReachable,
          label: 'Servidor API externo (opcional)',
          detail: apiReachable
            ? currentApiInfo.baseUrl
              ? `Conectado a ${currentApiInfo.baseUrl}`
              : 'Express respondiendo en el mismo servidor (/api)'
            : 'No requerido: el campus guarda toda la información en Firebase Firestore (gratis)',
          latencyMs: apiReachable ? apiLatency : undefined,
        });
      } catch {
        setApiCheck({
          active: false,
          optional: true,
          label: 'Servidor API externo (opcional)',
          detail:
            'No requerido: el campus guarda toda la información en Firebase Firestore (gratis)',
        });
      }

      // 4. Optional Cloud SQL (PostgreSQL) & Resend email diagnostics
      if (currentUser && apiReachable) {
        try {
          const [data, emailDiag] = await Promise.all([
            fetchSqlSystemStatus(),
            fetchResendEmailStatus(),
          ]);
          setSqlStatus(data);
          setResendStatus(emailDiag);
        } catch {
          setSqlStatus({
            connected: false,
            checkedAtIso: new Date().toISOString(),
            error: 'Respaldo opcional Cloud SQL no conectado.',
          });
          setResendStatus(null);
        }
      } else {
        setSqlStatus({
          connected: false,
          checkedAtIso: new Date().toISOString(),
          error: 'Opcional · Los datos principales están activos en Firebase Firestore.',
        });
        setResendStatus(null);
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

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingTestEmail) return;
    setSendingTestEmail(true);
    setTestEmailFeedback(null);
    try {
      const res = await sendResendTestEmailApi(testEmailTo.trim());
      if (!res.ok) {
        setTestEmailFeedback({
          tone: 'err',
          text: res.error || 'No se pudo enviar el correo de prueba.',
        });
        return;
      }
      setTestEmailFeedback({
        tone: 'ok',
        text: res.message || 'Correo de prueba enviado correctamente.',
      });
      const updatedDiag = await fetchResendEmailStatus();
      if (updatedDiag) setResendStatus(updatedDiag);
    } finally {
      setSendingTestEmail(false);
    }
  };

  const firestoreConnected = Boolean(firestoreStorage?.connected);
  const sqlConnected = Boolean(sqlStatus?.connected);
  const primaryConnected = Boolean(firestoreConnected && authCheck?.active);

  // If SQL isn't connected, always display Firestore live metrics
  const activeView: 'firestore' | 'sql' =
    storageSourceView === 'sql' && sqlConnected ? 'sql' : 'firestore';

  const activeConnected = activeView === 'sql' ? sqlConnected : firestoreConnected;
  const storageUsed =
    activeView === 'sql'
      ? sqlStatus?.storage?.usedBytes ?? 0
      : firestoreStorage?.storage.usedBytes ?? 0;
  const storageLimit =
    activeView === 'sql'
      ? sqlStatus?.storage?.limitBytes ?? 10 * 1024 * 1024 * 1024
      : firestoreStorage?.storage.limitBytes ?? 1024 * 1024 * 1024;
  const storageAvailable = Math.max(0, storageLimit - storageUsed);
  const storagePercent =
    activeView === 'sql'
      ? sqlStatus?.storage?.percentUsed ?? 0
      : firestoreStorage?.storage.percentUsed ?? 0;

  const activeTables =
    activeView === 'sql'
      ? (sqlStatus?.tables ?? []).map((t) => ({
          tableName: t.tableName,
          label: TABLE_LABELS[t.tableName] ?? t.tableName,
          rowCount: t.rowCount,
          totalBytes: t.totalBytes,
        }))
      : firestoreStorage?.tables ?? [];

  const totalRows = activeTables.reduce((sum, t) => sum + t.rowCount, 0);
  const totalBytesInTables = activeTables.reduce((sum, t) => sum + t.totalBytes, 0);

  const serverConnTotal = sqlStatus?.connections?.serverTotal ?? 0;
  const serverConnActive = sqlStatus?.connections?.serverActive ?? 0;
  const serverConnMax = sqlStatus?.connections?.serverMax ?? 100;
  const serverConnPercent =
    serverConnMax > 0
      ? Math.min(100, Math.round((serverConnTotal / serverConnMax) * 1000) / 10)
      : 0;

  const poolTotal = sqlStatus?.connections?.poolTotal ?? 0;
  const poolIdle = sqlStatus?.connections?.poolIdle ?? 0;
  const poolWaiting = sqlStatus?.connections?.poolWaiting ?? 0;
  const poolMax = sqlStatus?.connections?.poolMax ?? 10;
  const poolPercent = poolMax > 0 ? Math.min(100, Math.round((poolTotal / poolMax) * 100)) : 0;

  const lastCheckedIso =
    activeView === 'sql' ? sqlStatus?.checkedAtIso : firestoreStorage?.checkedAtIso;

  return (
    <div className="space-y-6">
      {/* Header + Source Switch + Refresh action */}
      <div className="pb-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Database className="w-5 h-5 text-sky-600" />
          <div>
            <h2 className="text-base font-bold text-blue-950">
              Almacenamiento SQL y estado de conexión
            </h2>
            <p className="text-xs text-slate-500">
              Espacio utilizado, capacidad disponible y cantidad exacta de registros guardados en la nube
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sqlConnected && firestoreConnected && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setStorageSourceView('firestore')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                  activeView === 'firestore'
                    ? 'bg-white text-blue-950 shadow-xs'
                    : 'text-slate-600 hover:text-blue-950'
                }`}
              >
                Nube Firestore (1 GB gratis)
              </button>
              <button
                type="button"
                onClick={() => setStorageSourceView('sql')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                  activeView === 'sql'
                    ? 'bg-white text-blue-950 shadow-xs'
                    : 'text-slate-600 hover:text-blue-950'
                }`}
              >
                Cloud SQL (10 GB)
              </button>
            </div>
          )}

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
      </div>

      {/* Overall Platform Health Banner */}
      <div
        className={`rounded-xl border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 ${
          loading
            ? 'bg-slate-50 border-slate-200'
            : primaryConnected
            ? 'bg-emerald-50/70 border-emerald-200'
            : 'bg-amber-50/70 border-amber-200'
        }`}
      >
        <div className="flex items-start gap-3">
          {loading ? (
            <Loader2 className="w-5 h-5 text-sky-600 animate-spin mt-0.5 shrink-0" />
          ) : primaryConnected ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
          )}
          <div>
            <p
              className={`text-sm font-bold ${
                loading
                  ? 'text-blue-950'
                  : primaryConnected
                  ? 'text-emerald-950'
                  : 'text-amber-950'
              }`}
            >
              {loading
                ? 'Consultando espacio utilizado y registros guardados...'
                : primaryConnected && sqlConnected
                ? 'Todo conectado: guardado en la nube (Firebase Firestore + Cloud SQL)'
                : primaryConnected
                ? 'Conectado y guardando en la nube (Google Firebase Firestore · Plan gratuito)'
                : 'No fue posible verificar la base de datos en la nube'}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              {primaryConnected
                ? `Base activa: ${firestoreStorage?.databaseId} · ${totalRows} registros guardados · ${formatBytes(
                    firestoreStorage?.storage.usedBytes ?? 0
                  )} usados de 1.00 GB gratis${
                    sqlConnected ? ` · Respaldo Cloud SQL activo (${sqlStatus?.latencyMs} ms)` : ''
                  }`
                : firestoreStorage?.error || 'Verifica tu conexión a internet o inicia sesión nuevamente.'}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Última verificación
          </p>
          <p className="text-xs font-mono tabular-nums text-blue-950 font-semibold mt-0.5">
            {formatTimestamp(lastCheckedIso)}
          </p>
        </div>
      </div>

      {/* Storage & Summary Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Storage Card (always populated from Firestore or Cloud SQL) */}
        <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-sky-600" />
              <h3 className="text-sm font-bold text-blue-950">
                {activeView === 'sql'
                  ? 'Almacenamiento Cloud SQL'
                  : 'Almacenamiento en la nube (Firebase Firestore)'}
              </h3>
            </div>
            <span
              className={`text-xs font-semibold ${
                activeConnected ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {activeConnected ? 'Activo y guardando' : 'Sin conexión'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div>
              <p className="text-[11px] text-slate-500 uppercase tracking-wide font-semibold">
                Gastado / Usado
              </p>
              <p className="text-lg font-bold font-mono tabular-nums text-blue-950 mt-0.5">
                {activeConnected ? formatBytes(storageUsed) : '—'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 uppercase tracking-wide font-semibold">
                Capacidad total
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
                {activeConnected ? formatBytes(storageAvailable) : '—'}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">Capacidad utilizada</span>
              <span className="font-mono tabular-nums font-bold text-blue-950">
                {activeConnected
                  ? storageUsed > 0 && storagePercent < 0.01
                    ? '< 0.01%'
                    : `${storagePercent.toFixed(2)}%`
                  : '—'}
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
                  width: `${
                    activeConnected
                      ? Math.max(storageUsed > 0 ? 2 : 0, Math.min(100, storagePercent))
                      : 0
                  }%`,
                }}
              />
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {activeView === 'sql' ? (
                <>
                  Medición real con <span className="font-mono">pg_database_size</span> sobre{' '}
                  <span className="font-mono text-slate-700">
                    {sqlStatus?.databaseName ?? 'postgres'}
                  </span>
                  .
                </>
              ) : (
                <>
                  Toda la información de la página se guarda automáticamente en{' '}
                  <span className="font-semibold text-blue-950">Google Firebase Firestore</span>{' '}
                  (cuota gratuita de 1.00 GB, funciona en GitHub Pages sin servidor adicional).
                </>
              )}
            </p>
          </div>

          {activeConnected && (storagePercent >= 85 || (activeView === 'sql' && sqlStatus?.maintenanceActive)) && (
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
                  Se superó el umbral del 85% de almacenamiento. Libera registros antiguos o amplía
                  la cuota de base de datos.
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Right Card: Real Records Summary (Firestore) OR Live PostgreSQL Connections (Cloud SQL) */}
        {activeView === 'sql' ? (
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
                    width: `${
                      sqlStatus?.connected ? Math.max(serverConnTotal > 0 ? 3 : 0, serverConnPercent) : 0
                    }%`,
                  }}
                />
              </div>
            </div>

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
        ) : (
          <section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-sky-600" />
                <h3 className="text-sm font-bold text-blue-950">
                  Resumen de datos guardados en la nube
                </h3>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-600">
                {firestoreConnected ? `${firestoreStorage?.latencyMs} ms` : '—'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Registros totales
                </p>
                <p className="text-xl font-bold font-mono tabular-nums text-blue-950 mt-0.5">
                  {firestoreConnected ? totalRows : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Tablas monitoreadas
                </p>
                <p className="text-xl font-bold font-mono tabular-nums text-blue-950 mt-0.5">
                  {activeTables.length}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-sky-100 bg-sky-50/60 px-3.5 py-2.5 text-xs text-slate-700 space-y-1">
              <p className="font-semibold text-blue-950 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                <span>¿Dónde se guarda la información de esta página?</span>
              </p>
              <p className="leading-relaxed">
                Cada curso, estudiante, profesor, actividad, entrega y calificación se guarda al
                instante en <span className="font-mono text-blue-950">{firestoreStorage?.projectId || 'Firebase'}</span>{' '}
                (base <span className="font-mono text-blue-950">{firestoreStorage?.databaseId}</span>),
                con persistencia permanente y gratuita incluso desde GitHub Pages.
              </p>
            </div>
          </section>
        )}
      </div>

      {/* Tables Breakdown (ALWAYS visible with real counts & byte sizes!) */}
      {activeTables.length > 0 && (
        <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-blue-950">
                Desglose de tablas y espacio ocupado ({activeTables.length})
              </h3>
              <p className="text-xs text-slate-500">
                Total de registros guardados:{' '}
                <span className="font-mono font-semibold text-blue-950 tabular-nums">
                  {totalRows}
                </span>{' '}
                · Total ocupado:{' '}
                <span className="font-mono font-semibold text-blue-950 tabular-nums">
                  {formatBytes(totalBytesInTables)}
                </span>
              </p>
            </div>
            <span className="text-xs font-semibold text-sky-700">
              {activeView === 'sql' ? 'Origen: Cloud SQL' : 'Origen: Firebase Firestore'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-5 font-semibold">Tabla / Colección</th>
                  <th className="py-2.5 px-4 font-semibold">Información guardada</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Registros</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Espacio usado</th>
                  <th className="py-2.5 px-5 font-semibold text-right">% del total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeTables.map((t) => {
                  const share =
                    totalBytesInTables > 0
                      ? Math.round((t.totalBytes / totalBytesInTables) * 1000) / 10
                      : 0;
                  return (
                    <tr key={t.tableName} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-5 font-mono text-xs font-semibold text-blue-950 whitespace-nowrap">
                        {t.tableName}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{t.label}</td>
                      <td className="py-2.5 px-4 font-mono text-xs text-right tabular-nums font-semibold text-blue-950">
                        {t.rowCount}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-right tabular-nums text-slate-700 whitespace-nowrap">
                        {formatBytes(t.totalBytes)}
                      </td>
                      <td className="py-2.5 px-5 font-mono text-xs text-right tabular-nums text-slate-600 whitespace-nowrap">
                        {share.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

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
              icon: Server,
              active: firestoreConnected,
              optional: false,
              label: 'Base de datos principal (Firebase Firestore)',
              detail: firestoreConnected
                ? `Activa y guardando (${totalRows} registros · ${formatBytes(
                    firestoreStorage?.storage.usedBytes ?? 0
                  )} usados)`
                : firestoreStorage?.error || 'Desconectada',
              latencyMs: firestoreStorage?.latencyMs,
            },
            {
              icon: ShieldCheck,
              active: Boolean(authCheck?.active),
              optional: false,
              label: authCheck?.label ?? 'Autenticación Firebase',
              detail: authCheck?.detail ?? 'Pendiente de verificación',
              latencyMs: authCheck?.latencyMs,
            },
            {
              icon: Database,
              active: sqlConnected,
              optional: !sqlConnected,
              label: 'Respaldo Cloud SQL (PostgreSQL · opcional)',
              detail: sqlConnected
                ? `Conectado a ${sqlStatus?.databaseName} · PostgreSQL ${sqlStatus?.serverVersion}`
                : 'Opcional · El campus ya opera al 100% con el almacenamiento gratuito de Firestore',
              latencyMs: sqlConnected ? sqlStatus?.latencyMs : undefined,
            },
            {
              icon: Wifi,
              active: Boolean(apiCheck?.active),
              optional: Boolean(apiCheck?.optional),
              label: apiCheck?.label ?? 'Servidor API externo (opcional)',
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
                  ) : service.optional ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700">
                      <Cloud className="w-4 h-4" />
                      Opcional (Firestore activo)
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

      {/* Resend Email Delivery Diagnostics */}
      {resendStatus && (
        <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-sky-600" />
              <div>
                <h3 className="text-sm font-bold text-blue-950">
                  Estado real de envío de correos (Resend)
                </h3>
                <p className="text-xs text-slate-500">
                  Remitente activo: <span className="font-mono text-blue-950">{resendStatus.fromEmail}</span>
                </p>
              </div>
            </div>
            <span
              className={`text-xs font-semibold ${
                resendStatus.configured && resendStatus.keyScope !== 'invalid'
                  ? 'text-emerald-700'
                  : 'text-red-700'
              }`}
            >
              {resendStatus.keyScope === 'missing'
                ? 'Falta RESEND_API_KEY'
                : resendStatus.keyScope === 'invalid'
                ? 'Clave rechazada (401)'
                : resendStatus.keyScope === 'sending_only'
                ? 'Activa (solo envío)'
                : 'Conectada'}
            </span>
          </div>

          <div className="p-5 space-y-4">
            {resendStatus.warning && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>{resendStatus.warning}</span>
              </div>
            )}

            {resendStatus.domains.length > 0 && (
              <div className="text-xs space-y-1">
                <p className="font-semibold text-slate-700">Dominios en tu cuenta Resend:</p>
                <div className="flex flex-wrap gap-2">
                  {resendStatus.domains.map((d) => (
                    <span
                      key={d.name}
                      className={`px-2.5 py-1 rounded-md border font-mono text-[11px] ${
                        d.status === 'verified'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                      }`}
                    >
                      {d.name} · {d.status}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {resendStatus.recentEmails.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-700">
                  Últimos envíos registrados por Resend:
                </p>
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {resendStatus.recentEmails.map((em) => (
                    <div
                      key={em.id}
                      className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-blue-950 truncate">
                          {em.to.join(', ')} · <span className="font-normal text-slate-600">{em.subject}</span>
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono truncate">
                          Desde: {em.from} · {formatTimestamp(em.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${
                          em.lastEvent === 'delivered'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : em.lastEvent === 'bounced' || em.lastEvent === 'complained'
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-sky-50 text-sky-700 border border-sky-200'
                        }`}
                      >
                        {em.lastEvent}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={(e) => void handleSendTestEmail(e)} className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <input
                type="email"
                required
                value={testEmailTo}
                onChange={(e) => setTestEmailTo(e.target.value)}
                placeholder="correo@ejemplo.com"
                className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs text-blue-950"
              />
              <button
                type="submit"
                disabled={sendingTestEmail}
                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                {sendingTestEmail ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300" />
                ) : (
                  <Send className="w-3.5 h-3.5 text-sky-300" />
                )}
                <span>Enviar prueba ahora</span>
              </button>
            </form>

            {testEmailFeedback && (
              <div
                className={`rounded-lg px-3.5 py-2.5 text-xs border ${
                  testEmailFeedback.tone === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {testEmailFeedback.text}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Optional External API Connection Card (Collapsible for Admins) */}
      {isAdmin && (
        <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowApiConfig((prev) => !prev)}
            className="w-full px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-sky-600" />
              <div>
                <h3 className="text-sm font-bold text-blue-950">
                  Conexión de servidor API / Cloud SQL externo (opcional)
                </h3>
                <p className="text-xs text-slate-500">
                  Solo necesario si además deseas sincronizar una copia en un servidor PostgreSQL propio.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-700">
              <span className="font-mono text-slate-500 hidden sm:inline">
                {apiConnInfo.baseUrl ? apiConnInfo.baseUrl : 'Mismo origen (/api)'}
              </span>
              {showApiConfig ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </div>
          </button>

          {showApiConfig && (
            <div className="px-5 pb-5 pt-2 border-t border-slate-100">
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
            </div>
          )}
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
