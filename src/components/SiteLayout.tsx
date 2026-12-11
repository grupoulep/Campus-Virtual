import React from 'react';
import { MapPin, Phone, Mail, Clock } from 'lucide-react';
import { withBase } from '../security/paths';
import { getMediaData, getOrgData } from '../security/vault';

interface SiteLayoutProps {
  children: React.ReactNode;
}

export default function SiteLayout({ children }: SiteLayoutProps) {
  const org = getOrgData();
  const media = getMediaData();

  return (
    <div className="min-h-screen bg-white flex flex-col">
      {/* Institutional Header without sections */}
      <header className="w-full bg-white shadow-md sticky top-0 z-50">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-6">
          <div className="w-full flex items-center justify-start py-2 sm:py-2.5">
            <a
              href={withBase('/')}
              aria-label="Ir al inicio de Fundación ULEP"
              className="shrink-0 flex items-center"
            >
              <img
                src={withBase(media.logoPrimary)}
                alt="Fundación ULEP Logo"
                className="h-10 sm:h-12 md:h-14 object-contain"
              />
            </a>
          </div>
        </div>
      </header>

      {/* Main Background Canvas */}
      {children}

      {/* Institutional Footer with only Inicio button */}
      <footer className="w-full bg-blue-950 text-blue-100 mt-auto border-t-2 border-sky-400/70">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 sm:py-14">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-8 sm:gap-10 lg:gap-12">
            {/* Brand Column */}
            <div className="space-y-4 sm:space-y-5">
              <a
                href={withBase('/')}
                className="inline-flex items-center"
                aria-label="Inicio Fundación ULEP"
              >
                <img
                  src={withBase(media.logoFooter)}
                  alt="Fundación ULEP Logo"
                  className="h-12 sm:h-16 object-contain"
                />
              </a>
              <p className="text-[13px] sm:text-sm text-blue-200/90 leading-relaxed max-w-xs">
                Comprometidos con la educación, el acompañamiento integral y el desarrollo social sostenible de nuestra comunidad.
              </p>
            </div>

            {/* Navigation Column (Only Inicio) */}
            <div>
              <h3 className="text-[13px] sm:text-sm font-bold text-white tracking-wider mb-3.5 sm:mb-5 pb-1.5 sm:pb-2 border-b border-sky-400/45 inline-block">
                Navegación
              </h3>
              <ul className="space-y-2.5 sm:space-y-3 text-[13px] sm:text-sm">
                <li>
                  <a
                    href={withBase('/')}
                    className="inline-block py-0.5 text-blue-200/90 hover:text-sky-300 hover:underline underline-offset-4 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 rounded"
                  >
                    Inicio
                  </a>
                </li>
              </ul>
            </div>

            {/* Contact Info */}
            <div className="sm:col-span-2 lg:col-span-1">
              <h3 className="text-[13px] sm:text-sm font-bold text-white tracking-wider mb-3.5 sm:mb-5 pb-1.5 sm:pb-2 border-b border-sky-400/45 inline-block">
                Contacto <span className="text-sky-300">y</span> Horarios
              </h3>
              <ul className="space-y-3 sm:space-y-3.5 text-[13px] sm:text-sm text-blue-200/90">
                <li className="flex items-start gap-2.5 sm:gap-3">
                  <MapPin className="w-4 h-4 text-sky-300 mt-0.5 flex-shrink-0" />
                  <span>{org.addressShort}</span>
                </li>
                <li className="flex items-start gap-2.5 sm:gap-3">
                  <Phone className="w-4 h-4 text-sky-300 mt-0.5 flex-shrink-0" />
                  <span className="tabular-nums">{org.phonesDash}</span>
                </li>
                <li className="flex items-start gap-2.5 sm:gap-3">
                  <Mail className="w-4 h-4 text-sky-300 mt-0.5 flex-shrink-0" />
                  <span className="break-all">{org.emailLegal}</span>
                </li>
                <li className="flex items-start gap-2.5 sm:gap-3">
                  <Clock className="w-4 h-4 text-sky-300 mt-0.5 flex-shrink-0" />
                  <span>{org.schedule}</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Bottom Copyright Bar */}
          <div className="mt-8 sm:mt-12 pt-5 sm:pt-6 border-t border-blue-900 flex items-center justify-center text-center text-xs text-blue-300/80">
            <p>
              <span className="text-sky-300 font-semibold">©</span> {new Date().getFullYear()} Fundación ULEP. Todos los derechos reservados.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
