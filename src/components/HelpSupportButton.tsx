import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, HelpCircle, MessageCircle, X } from 'lucide-react';

const SUPPORT_PHONE_DISPLAY = '316 900 8561';
const SUPPORT_PHONE_E164 = '573169008561';
const SUPPORT_WHATSAPP_URL =
  `https://wa.me/${SUPPORT_PHONE_E164}?text=` +
  encodeURIComponent(
    'Hola, necesito ayuda con un error en la página del Campus Virtual.'
  );

export default function HelpSupportButton() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3"
    >
      {open && (
        <div
          role="dialog"
          aria-label="Ayuda por errores en la página"
          className="w-[300px] sm:w-[330px] bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden campus-fade-in"
        >
          <div className="bg-blue-950 px-4 py-3.5 flex items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-2 min-w-0">
              <HelpCircle className="w-4 h-4 text-sky-300 shrink-0" />
              <h3 className="text-sm font-bold truncate">Ayuda y soporte</h3>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar ventana de ayuda"
              className="p-1 rounded-md text-sky-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-3.5">
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              ¿Presentas algún error o inconveniente en la página? Comunícate directamente con
              nuestra línea de soporte para recibir ayuda.
            </p>

            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">Línea de soporte</span>
              <span className="text-sm font-mono tabular-nums font-extrabold text-blue-950">
                {SUPPORT_PHONE_DISPLAY}
              </span>
            </div>

            <div>
              <a
                href={SUPPORT_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Reportar error por WhatsApp</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-85" />
              </a>
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Ayuda"
        title="Ayuda por errores en la página"
        className="w-12 h-12 rounded-full bg-blue-950 hover:bg-blue-900 text-white shadow-lg border-2 border-white ring-1 ring-slate-200 flex items-center justify-center transition-all hover:scale-105 cursor-pointer"
      >
        {open ? (
          <X className="w-5 h-5 text-sky-200" />
        ) : (
          <span className="text-xl font-extrabold leading-none">?</span>
        )}
      </button>
    </div>
  );
}
