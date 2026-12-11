import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  deleteCampusUserAdmin,
  updateUserAccountStatus,
} from '../campus/firestoreCampus';
import type { AccountStatus, CampusUserProfile } from '../campus/types';
import ExpandableBox from './ExpandableBox';

interface CampusAdminApprovalsViewProps {
  users: CampusUserProfile[];
  loading: boolean;
  seedingStudents: boolean;
  onSeedDemoStudents: () => Promise<void>;
  onUsersChanged: () => Promise<void>;
}

type StatusFilter = 'pending' | 'approved' | 'rejected' | 'all';

export default function CampusAdminApprovalsView({
  users,
  loading,
  seedingStudents,
  onSeedDemoStudents,
  onUsersChanged,
}: CampusAdminApprovalsViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-blue-950 tracking-tight">
            Solicitudes de registro estudiantil
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Revisa los datos personales de cada aspirante y aprueba o rechaza su acceso al Campus
            Virtual.
          </p>
        </div>

        <button
          type="button"
          disabled={seedingStudents}
          onClick={() => void onSeedDemoStudents()}
          className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-blue-950 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4 text-sky-600" />
          <span>{seedingStudents ? 'Cargando...' : 'Cargar estudiantes de prueba'}</span>
        </button>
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
            También puedes cargar estudiantes de prueba para evaluar el flujo completo.
          </p>
          {counts.all === 0 && (
            <button
              type="button"
              disabled={seedingStudents}
              onClick={() => void onSeedDemoStudents()}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-blue-950 hover:bg-blue-900 text-white text-xs font-semibold cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-sky-300" />
              <span>Cargar estudiantes de prueba</span>
            </button>
          )}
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
                      {student.uid.startsWith('demo-student-') && (
                        <> · <span className="text-slate-500">Estudiante de prueba</span></>
                      )}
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
    </div>
  );
}
