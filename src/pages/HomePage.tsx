import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Loader2, LogOut, RefreshCw, Wrench, XCircle } from 'lucide-react';
import { CampusAuthProvider, useCampusAuth } from '../campus/CampusAuthContext';
import { fetchSqlCapacityState, type SqlCapacityState } from '../campus/sqlSync';
import CampusLoginPanel from '../components/CampusLoginPanel';
import CampusWorkspace from '../components/CampusWorkspace';
import ErrorBoundary from '../components/ErrorBoundary';
import HelpSupportButton from '../components/HelpSupportButton';
import SiteLayout from '../components/SiteLayout';
import { withBase } from '../security/paths';
import { getMediaData } from '../security/vault';

function AccountApprovalGate() {
  const { profile, registrationSuccess, refreshProfile, logout } = useCampusAuth();
  const [checking, setChecking] = useState(false);

  if (!profile) return null;

  const isRejected = profile.accountStatus === 'rejected';

  const handleRefresh = async () => {
    setChecking(true);
    try {
      await refreshProfile();
    } finally {
      setChecking(false);
    }
  };

  return (
    <section className="relative z-10 w-full max-w-2xl mx-auto px-4 sm:px-8 py-12 sm:py-16">
      <div className="bg-white rounded-2xl border border-slate-200 p-7 sm:p-10 space-y-6">
        <div className="flex items-start gap-4">
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
              isRejected ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'
            }`}
          >
            {isRejected ? <XCircle className="w-6 h-6" /> : <Clock className="w-6 h-6" />}
          </div>
          <div>
            <p className="text-xs font-semibold text-sky-700">
              Campus Virtual · Estado de solicitud
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold text-blue-950 tracking-tight mt-0.5">
              {isRejected
                ? 'Tu solicitud de registro no fue aprobada'
                : 'Tu registro está pendiente de aprobación'}
            </h1>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              {isRejected
                ? 'La administración del Campus Virtual marcó tu solicitud como rechazada. Si crees que se trata de un error, comunícate con la Fundación ULEP.'
                : registrationSuccess ||
                  'Recibimos tus datos correctamente. Un administrador debe aceptar tu solicitud en el panel administrativo antes de que puedas ingresar a los cursos.'}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div>
            <p className="text-slate-500">Nombre completo</p>
            <p className="font-semibold text-blue-950 mt-0.5">{profile.displayName}</p>
          </div>
          <div>
            <p className="text-slate-500">Cédula</p>
            <p className="font-mono tabular-nums font-semibold text-blue-950 mt-0.5">
              {profile.cedula}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Teléfono</p>
            <p className="font-mono tabular-nums font-semibold text-slate-800 mt-0.5">
              {profile.phone || '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Correo electrónico</p>
            <p className="font-semibold text-slate-800 mt-0.5 truncate">
              {profile.contactEmail || '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Fecha de nacimiento</p>
            <p className="font-mono tabular-nums font-semibold text-slate-800 mt-0.5">
              {profile.birthDate || '—'}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Fecha de expedición</p>
            <p className="font-mono tabular-nums font-semibold text-slate-800 mt-0.5">
              {profile.issueDate || '—'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          {!isRejected && (
            <button
              type="button"
              disabled={checking}
              onClick={() => void handleRefresh()}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 text-sky-300 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? 'Consultando...' : 'Verificar si ya fui aprobado'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ml-auto"
          >
            <LogOut className="w-4 h-4" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </div>
    </section>
  );
}

function PlatformMaintenanceGate({
  signedIn,
  onRetry,
  onLogout,
}: {
  signedIn: boolean;
  onRetry: () => Promise<void>;
  onLogout?: () => void;
}) {
  const [checking, setChecking] = useState(false);

  const handleRetry = async () => {
    setChecking(true);
    try {
      await onRetry();
    } finally {
      setChecking(false);
    }
  };

  return (
    <section className="relative z-10 w-full max-w-2xl mx-auto px-4 sm:px-8 py-12 sm:py-16">
      <div className="bg-white rounded-2xl border border-amber-200 p-7 sm:p-10 space-y-6 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Wrench className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-amber-700">
              Campus Virtual · Aviso del sistema
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold text-blue-950 tracking-tight mt-0.5">
              La plataforma se encuentra en mantenimiento
            </h1>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              En este momento estamos realizando labores de mantenimiento en el Campus Virtual. El
              acceso y los cambios para estudiantes están temporalmente suspendidos; por favor,
              intenta ingresar nuevamente más tarde.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleRetry()}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 text-sky-300 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Verificando...' : 'Verificar nuevamente'}</span>
          </button>
          {signedIn && onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ml-auto"
            >
              <LogOut className="w-4 h-4" />
              <span>Cerrar sesión</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function CampusGateway() {
  const { authReady, firebaseUser, profile, isApproved, isAdmin, isTeacher, logout } =
    useCampusAuth();
  const media = getMediaData();
  const isStaff = isAdmin || isTeacher;

  const [sqlCapacity, setSqlCapacity] = useState<SqlCapacityState>({
    maintenanceActive: false,
    thresholdPercent: 85,
    checkedAtIso: '',
  });

  const refreshSqlCapacity = useCallback(async () => {
    const next = await fetchSqlCapacityState();
    setSqlCapacity(next);
  }, []);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      const next = await fetchSqlCapacityState();
      if (active) {
        setSqlCapacity(next);
      }
    };
    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const studentBlockedByMaintenance = Boolean(
    sqlCapacity.maintenanceActive && firebaseUser && profile && !isStaff
  );

  if (
    authReady &&
    firebaseUser &&
    profile &&
    isApproved &&
    !studentBlockedByMaintenance
  ) {
    return <CampusWorkspace sqlMaintenanceActive={sqlCapacity.maintenanceActive} />;
  }

  return (
    <SiteLayout>
      <main className="relative overflow-hidden w-full flex-1 min-h-[65vh] bg-white flex items-center justify-center">
        <img
          src={withBase(media.patternBg)}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute left-0 top-1/2 -translate-y-1/2 h-[115%] sm:h-[125%] w-auto max-w-none object-contain opacity-[0.16] sm:opacity-[0.18] mix-blend-multiply"
        />
        <img
          src={withBase(media.patternBg)}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute right-0 top-1/2 -translate-y-1/2 h-[115%] sm:h-[125%] w-auto max-w-none object-contain -scale-x-100 opacity-[0.16] sm:opacity-[0.18] mix-blend-multiply"
        />

        {!authReady ? (
          <div className="relative z-10 flex flex-col items-center gap-3 py-16 text-sm text-slate-600">
            <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
            <span>Verificando acceso al Campus Virtual...</span>
          </div>
        ) : studentBlockedByMaintenance ? (
          <PlatformMaintenanceGate
            signedIn
            onRetry={refreshSqlCapacity}
            onLogout={() => void logout()}
          />
        ) : firebaseUser && profile && !isApproved ? (
          <AccountApprovalGate />
        ) : (
          <CampusLoginPanel maintenanceActive={sqlCapacity.maintenanceActive} />
        )}
      </main>
    </SiteLayout>
  );
}

export default function HomePage() {
  return (
    <ErrorBoundary>
      <CampusAuthProvider>
        <CampusGateway />
        <HelpSupportButton />
      </CampusAuthProvider>
    </ErrorBoundary>
  );
}
