import React, { useMemo, useState } from 'react';
import { Globe, Monitor, Search, ShieldCheck } from 'lucide-react';
import type { AuditTargetType, TeacherAuditLog } from '../../campus/types';
import ExpandableBox from '../ExpandableBox';

interface TeacherAuditSectionProps {
  logs: TeacherAuditLog[];
}

const TARGET_LABELS: Record<AuditTargetType, string> = {
  course: 'Curso',
  template: 'Plantilla',
  lesson: 'Lección',
  student: 'Estudiante',
  enrollment: 'Asignación',
  note: 'Comentario',
};

function formatTimestamp(date: Date | null): { dateText: string; timeText: string } {
  if (!date) return { dateText: '—', timeText: '' };
  return {
    dateText: date.toLocaleDateString('es-CO', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }),
    timeText: date.toLocaleTimeString('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  };
}

export default function TeacherAuditSection({ logs }: TeacherAuditSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [targetFilter, setTargetFilter] = useState<'all' | AuditTargetType>('all');

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (targetFilter !== 'all' && log.targetType !== targetFilter) return false;
      if (!q) return true;
      return (
        log.actorName.toLowerCase().includes(q) ||
        log.actorCedula.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.targetName.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q) ||
        log.ipAddress.toLowerCase().includes(q) ||
        log.deviceInfo.toLowerCase().includes(q)
      );
    });
  }, [logs, searchQuery, targetFilter]);

  return (
    <section className="border-b border-slate-200">
      <div className="pb-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-sky-600" />
          <div>
            <h2 className="text-base font-bold text-blue-950">Auditoría del panel docente</h2>
            <p className="text-xs text-slate-500">
              Registro cronológico de cada cambio o adición con dirección IP, ordenador, fecha y hora.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={targetFilter}
            onChange={(e) => setTargetFilter(e.target.value as 'all' | AuditTargetType)}
            className="min-h-[38px] px-3 rounded-lg border border-slate-300 bg-white text-xs text-blue-950"
          >
            <option value="all">Todos los módulos ({logs.length})</option>
            {(Object.keys(TARGET_LABELS) as AuditTargetType[]).map((key) => (
              <option key={key} value={key}>
                {TARGET_LABELS[key]}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar acción, IP, equipo o cambio..."
              className="w-full min-h-[38px] pl-9 pr-3 rounded-lg border border-slate-300 text-xs text-blue-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        </div>
      </div>

      {filteredLogs.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">
          No hay registros de auditoría que coincidan con el filtro actual.
        </div>
      ) : (
        <ExpandableBox maxHeight={380}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 uppercase tracking-wide text-[11px] text-slate-500">
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">Fecha y hora</th>
                  <th className="py-3 px-4 font-semibold">Docente</th>
                  <th className="py-3 px-4 font-semibold">Cambio / adición</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">Dirección IP</th>
                  <th className="py-3 px-4 font-semibold">Ordenador / equipo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((log) => {
                  const { dateText, timeText } = formatTimestamp(log.createdAt);
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-4 font-mono whitespace-nowrap">
                        <p className="font-semibold text-blue-950">{dateText}</p>
                        <p className="text-slate-500">{timeText}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-blue-950">{log.actorName}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          CC {log.actorCedula} · {log.actorRole === 'admin' ? 'Admin' : 'Docente'}
                        </p>
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className="text-sky-700 font-semibold text-[11px]">
                            {TARGET_LABELS[log.targetType] ?? log.targetType}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="font-bold text-blue-950">{log.action}</span>
                        </div>
                        <p className="text-slate-700 leading-relaxed">{log.details}</p>
                        {log.targetName && (
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Objetivo: {log.targetName}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-slate-700">
                          <Globe className="w-3 h-3 text-sky-600" />
                          {log.ipAddress}
                        </span>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <span className="inline-flex items-start gap-1.5 text-slate-600">
                          <Monitor className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span>{log.deviceInfo}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </ExpandableBox>
      )}
    </section>
  );
}
