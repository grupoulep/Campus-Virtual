import React, { useMemo, useState } from 'react';
import { Check, X, Trash2, Search } from 'lucide-react';
import { useLms } from '../../lms/LmsContext';
import type { AccountStatus } from '../../lms/types';

export const LmsAdminApprovalsGrid: React.FC = () => {
  const { db, updateUserApprovalStatus, deleteUserAccount } = useLms();
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('pending');
  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const studentAccounts = useMemo(
    () => db.users.filter((u) => u.role === 'student'),
    [db.users]
  );

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const u of studentAccounts) {
      if (u.account_status === 'pending') pending += 1;
      else if (u.account_status === 'approved') approved += 1;
      else rejected += 1;
    }
    return { pending, approved, rejected, total: studentAccounts.length };
  }, [studentAccounts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return studentAccounts.filter((u) => {
      if (statusFilter !== 'all' && u.account_status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.cedula.includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [studentAccounts, statusFilter, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Administración · Control de Acceso Estudiantil
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-0.5">
            Solicitudes de Registro ({counts.pending} pendientes)
          </h1>
        </div>
      </div>

      {/* Filter Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white px-4 py-3">
        <div className="inline-flex border border-slate-200 bg-slate-50 p-0.5 text-xs">
          {(
            [
              { id: 'pending', label: `Pendientes (${counts.pending})` },
              { id: 'approved', label: `Aprobados (${counts.approved})` },
              { id: 'rejected', label: `Rechazados (${counts.rejected})` },
              { id: 'all', label: `Todos (${counts.total})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 font-medium whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[240px]">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, cédula o correo..."
            className="w-full border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-[#002D56] focus:outline-none"
          />
        </div>
      </div>

      {/* Flat Approvals Table */}
      <div className="border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[880px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-4">Nombres y apellidos</th>
              <th className="py-2.5 px-3">Cédula</th>
              <th className="py-2.5 px-3">Contacto</th>
              <th className="py-2.5 px-3">Fechas (Nac. / Exp.)</th>
              <th className="py-2.5 px-3">Estado</th>
              <th className="py-2.5 px-4 text-right">Decisión</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  No hay solicitudes que coincidan con el filtro seleccionado.
                </td>
              </tr>
            ) : (
              filtered.map((user) => (
                <tr key={user.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{user.full_name}</div>
                    <div className="text-xs text-slate-500">
                      {[user.first_name, user.second_name].filter(Boolean).join(' ')} ·{' '}
                      {[user.first_last_name, user.second_last_name].filter(Boolean).join(' ')}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-xs text-slate-800">
                    {user.cedula}
                  </td>
                  <td className="py-3 px-3 text-xs">
                    <div className="text-slate-800">{user.email}</div>
                    <div className="font-mono text-slate-500">{user.phone || '—'}</div>
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-xs text-slate-600">
                    <div>Nac: {user.birth_date || '—'}</div>
                    <div>Exp: {user.issue_date || '—'}</div>
                  </td>
                  <td className="py-3 px-3 text-xs whitespace-nowrap">
                    {user.account_status === 'approved' ? (
                      <span className="font-semibold text-emerald-700">Aprobado</span>
                    ) : user.account_status === 'rejected' ? (
                      <span className="font-semibold text-rose-700">Rechazado</span>
                    ) : (
                      <span className="font-semibold text-amber-700">Pendiente</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2 text-xs">
                      {user.account_status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => updateUserApprovalStatus(user.id, 'approved')}
                          className="inline-flex items-center gap-1 bg-emerald-700 px-2.5 py-1 font-medium text-white hover:bg-emerald-800"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Aprobar
                        </button>
                      )}
                      {user.account_status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => updateUserApprovalStatus(user.id, 'rejected')}
                          className="inline-flex items-center gap-1 border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          Rechazar
                        </button>
                      )}
                      {confirmDeleteId === user.id ? (
                        <span className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              deleteUserAccount(user.id);
                              setConfirmDeleteId(null);
                            }}
                            className="font-semibold text-rose-700 hover:underline"
                          >
                            Eliminar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-slate-500 hover:underline"
                          >
                            No
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(user.id)}
                          className="p-1 text-slate-400 hover:text-rose-700"
                          title="Eliminar registro"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
