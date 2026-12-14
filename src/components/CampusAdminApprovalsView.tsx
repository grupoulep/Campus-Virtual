import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  deleteCampusUserAdmin,
  updateUserAccountStatus,
} from '../campus/firestoreCampus';
import {
  fetchSqlRecoveryRequests,
  resolveSqlRecoveryRequestApi,
  type SqlRecoveryRequest,
} from '../campus/sqlSync';
import type { AccountStatus, CampusUserProfile } from '../campus/types';
import ExpandableBox from './ExpandableBox';

interface CampusAdminApprovalsViewProps {
  users: CampusUserProfile[];
  loading: boolean;
  onUsersChanged: () => Promise<void>;
}

type StatusFilter = 'pending' | 'approved' | 'rejected' | 'all';

export default function CampusAdminApprovalsView({
  users,
  loading,
  onUsersChanged,
}: CampusAdminApprovalsViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Verified Resend account recovery queue
  const [recoveryAvailable, setRecoveryAvailable] = useState(false);
  const [recoveryLoading, setRecoveryLoading] = useState(true);
  const [recoveryRequests, setRecoveryRequests] = useState<SqlRecoveryRequest[]>([]);
  const [busyRecoveryId, setBusyRecoveryId] = useState<string | null>(null);

  const loadRecoveryRequests = useCallback(async () => {
    setRecoveryLoading(true);
    try {
      const res = await fetchSqlRecoveryRequests();
      setRecoveryAvailable(res.available);
      setRecoveryRequests(res.requests);
    } finally {
      setRecoveryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRecoveryRequests();
  }, [loadRecoveryRequests]);

  const handleResolveRecovery = async (req: SqlRecoveryRequest) => {
    if (busyRecoveryId) return;
    setBusyRecoveryId(req.id);
    setFeedback(null);
    try {
      const result = await resolveSqlRecoveryRequestApi(req.id);
      if (!result.ok || !result.request) {
        setFeedback({
          tone: 'err',
          text: result.error || 'No se pudo marcar la recuperación como resuelta.',
        });
        return;
      }
      setRecoveryRequests((prev) =>
        prev.map((item) => (item.id === req.id ? result.request! : item))
      );
      setFeedback({
        tone: 'ok',
        text: `Solicitud de recuperación ${req.referenceCode} (${req.displayName}) marcada como resuelta.`,
      });
    } finally {
      setBusyRecoveryId(null);
    }
  };

  const verifiedRecoveryList = useMemo(
    () => recoveryRequests.filter((r) => r.status === 'verified' || r.status === 'resolved'),
    [recoveryRequests]
  );
  const pendingVerifiedRecoveries = useMemo(
    () => recoveryRequests.filter((r) => r.status === 'verified').length,
    [recoveryRequests]
  );

  const studentAccounts = useMemo(
    () => users.filter((u) => u.role === 'student'),
    [users]
  );

  const counts = useMemo(
    () => ({
      pending: studentAccounts.filter((u) => u.accountStatus === 'pending').length,
      approved: studentAccounts.filter((u) => u.accountStatus === 'approved').length,
      rejected: studentAccounts.filter((u) => u.accountStatus === 'rejected').length,
      all: studentAccounts.length,
    }),
    [studentAccounts]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentAccounts.filter((u) => {
      if (statusFilter !== 'all' && u.accountStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.cedula.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.contactEmail.toLowerCase().includes(q)
      );
    });
  }, [studentAccounts, statusFilter, searchQuery]);

  const handleSetStatus = async (student: CampusUserProfile, nextStatus: AccountStatus) => {
    if (busyUid) return;
    setBusyUid(student.uid);
    setFeedback(null);
    try {
      await updateUserAccountStatus(student.uid, nextStatus);
      await onUsersChanged();
      setFeedback({
        tone: 'ok',
        text:
          nextStatus === 'approved'
            ? `Registro de ${student.displayName} (C.C. ${student.cedula}) aprobado.`
            : nextStatus === 'rejected'
            ? `Registro de ${student.displayName} (C.C. ${student.cedula}) rechazado.`
            : `Registro de ${student.displayName} devuelto a estado pendiente.`,
      });
    } catch {
      setFeedback({
        tone: 'err',
        text: 'No se pudo actualizar el estado del registro. Intenta nuevamente.',
      });
    } finally {
      setBusyUid(null);
    }
  };

  const handleDeleteUser = async (student: CampusUserProfile) => {
    if (busyUid) return;
    setBusyUid(student.uid);
    setFeedback(null);
    try {
      await deleteCampusUserAdmin(student.uid);
      setConfirmDeleteUid(null);
      await onUsersChanged();
      setFeedback({
        tone: 'ok',
        text: `Registro de ${student.displayName} eliminado.`,
      });
    } catch {
      setFeedback({ tone: 'err', text: 'No se pudo eliminar el registro.' });
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold text-blue-950 tracking-tight">
          Solicitudes de registro estudiantil
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Revisa los datos personales de cada aspirante y aprueba o rechaza su acceso al Campus
          Virtual.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Pendientes por revisar', value: counts.pending, tone: 'text-amber-700' },
          { label: 'Aprobados activos', value: counts.approved, tone: 'text-emerald-700' },
          { label: 'Rechazados', value: counts.rejected, tone: 'text-red-700' },
          { label: 'Total solicitudes', value: counts.all, tone: 'text-blue-950' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">{kpi.label}</p>
            <p className={`text-2xl font-extrabold font-mono tabular-nums mt-1 ${kpi.tone}`}>
              {loading ? '...' : kpi.value}
            </p>
          </div>
        ))}
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.tone === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.tone === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'pending', label: `Pendientes (${counts.pending})` },
              { id: 'approved', label: `Aprobados (${counts.approved})` },
              { id: 'rejected', label: `Rechazados (${counts.rejected})` },
              { id: 'all', label: `Todos (${counts.all})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white text-blue-950 shadow-sm'
                  : 'text-slate-600 hover:text-blue-950'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nombre, cédula o correo..."
            className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
          />
        </div>
      </div>

      {/* Registration Requests List */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 flex items-center justify-center gap-2.5 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
          <span>Cargando solicitudes de registro...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
          <Users className="w-8 h-8 text-sky-600 mx-auto" />
          <p className="text-sm font-bold text-blue-950">
            No hay solicitudes en esta categoría
          </p>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            Cuando un estudiante se registre desde el inicio aparecerá aquí para tu aprobación.
          </p>
        </div>
      ) : (
        <ExpandableBox
          maxHeight={460}
          fadeTone="slate"
          className="rounded-xl overflow-hidden"
        >
          <div className="space-y-3">
          {filtered.map((student) => {
            const isBusy = busyUid === student.uid;
            const statusLabel =
              student.accountStatus === 'approved'
                ? 'Aprobado'
                : student.accountStatus === 'rejected'
                ? 'Rechazado'
                : 'Pendiente';
            const statusColor =
              student.accountStatus === 'approved'
                ? 'text-emerald-700'
                : student.accountStatus === 'rejected'
                ? 'text-red-700'
                : 'text-amber-700';

            return (
              <article
                key={student.uid}
                className="bg-white rounded-xl border border-slate-200 p-5 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">
                      C.C. <span className="font-mono tabular-nums font-semibold text-blue-950">{student.cedula}</span>{' '}
                      ·{' '}
                      <span className={`font-semibold ${statusColor}`}>{statusLabel}</span>
                    </p>
                    <h3 className="text-base font-bold text-blue-950 mt-0.5">
                      {student.displayName}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {student.contactEmail || '—'} · Tel.{' '}
                      <span className="font-mono tabular-nums">{student.phone || '—'}</span>
                    </p>
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {student.accountStatus !== 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSetStatus(student, 'approved')}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Aprobar registro</span>
                      </button>
                    )}

                    {student.accountStatus !== 'rejected' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSetStatus(student, 'rejected')}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg border border-red-300 bg-white hover:bg-red-50 disabled:opacity-60 text-red-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Rechazar</span>
                      </button>
                    )}

                    {student.accountStatus !== 'pending' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSetStatus(student, 'pending')}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Dejar pendiente</span>
                      </button>
                    )}

                    {confirmDeleteUid === student.uid ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteUser(student)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUid(null)}
                          className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-700 cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteUid(student.uid)}
                        aria-label={`Eliminar registro de ${student.displayName}`}
                        className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg border border-slate-200 hover:border-red-300 hover:bg-red-50 text-slate-500 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Complete Registration Fields Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <p className="text-slate-400">Nombre 1</p>
                    <p className="font-semibold text-slate-800 mt-0.5">
                      {student.firstName || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Nombre 2</p>
                    <p className="font-semibold text-slate-800 mt-0.5">
                      {student.secondName || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Apellido 1</p>
                    <p className="font-semibold text-slate-800 mt-0.5">
                      {student.firstLastName || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Apellido 2</p>
                    <p className="font-semibold text-slate-800 mt-0.5">
                      {student.secondLastName || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Fecha nacimiento</p>
                    <p className="font-mono tabular-nums font-semibold text-slate-800 mt-0.5">
                      {student.birthDate || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Fecha expedición</p>
                    <p className="font-mono tabular-nums font-semibold text-slate-800 mt-0.5">
                      {student.issueDate || '—'}
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
          </div>
        </ExpandableBox>
      )}

      {/* Verified Resend Account Recovery Queue */}
      {recoveryAvailable && (
        <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <KeyRound className="w-4 h-4 text-sky-600 mt-1 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-blue-950">
                  Recuperación de cuentas verificadas por correo (Resend)
                  {pendingVerifiedRecoveries > 0 && (
                    <span className="ml-2 font-mono text-xs text-amber-700">
                      · {pendingVerifiedRecoveries} pendiente
                      {pendingVerifiedRecoveries === 1 ? '' : 's'}
                    </span>
                  )}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Solicitudes donde el usuario validó su identidad digitando el código único de 6
                  dígitos enviado a su correo registrado.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={recoveryLoading}
              onClick={() => void loadRecoveryRequests()}
              className="min-h-[34px] px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-blue-950 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {recoveryLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-sky-600" />
              )}
              <span>Actualizar</span>
            </button>
          </div>

          {recoveryLoading ? (
            <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
              <span>Consultando solicitudes de recuperación verificadas...</span>
            </div>
          ) : verifiedRecoveryList.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No hay solicitudes de recuperación de cuenta verificadas en este momento.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {verifiedRecoveryList.map((req) => {
                const isResolved = req.status === 'resolved';
                const isBusy = busyRecoveryId === req.id;
                const verifiedDate = req.verifiedAt
                  ? new Date(req.verifiedAt).toLocaleString('es-CO', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '—';

                return (
                  <div
                    key={req.id}
                    className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs text-slate-500">
                        Radicado{' '}
                        <span className="font-mono font-bold text-blue-950">
                          {req.referenceCode}
                        </span>{' '}
                        · C.C.{' '}
                        <span className="font-mono tabular-nums font-semibold text-blue-950">
                          {req.cedula}
                        </span>{' '}
                        ·{' '}
                        <span
                          className={`font-semibold ${
                            isResolved ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {isResolved ? 'Resuelta' : 'Identidad verificada (pendiente)'}
                        </span>
                      </p>
                      <p className="text-sm font-bold text-blue-950">{req.displayName}</p>
                      <p className="text-xs text-slate-600">
                        {req.contactEmail} · Verificado: {verifiedDate}
                        {isResolved && req.resolvedByName ? ` · Por: ${req.resolvedByName}` : ''}
                      </p>
                    </div>

                    <div className="shrink-0">
                      {isResolved ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Atendida</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleResolveRecovery(req)}
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-sky-300" />
                          )}
                          <span>Marcar como resuelta</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
