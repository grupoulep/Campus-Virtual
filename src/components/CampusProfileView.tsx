import React, { useEffect, useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { isValidPhone, normalizePhone } from '../campus/firebase';
import { updateOwnUserPhone } from '../campus/firestoreCampus';
import { BLUEPRINT_LIMITS, type CampusUserProfile } from '../campus/types';
import { EditorialBanner } from './CampusVisuals';

interface CampusProfileViewProps {
  profile: CampusUserProfile;
  onProfileUpdated: () => Promise<void>;
}

export default function CampusProfileView({
  profile,
  onProfileUpdated,
}: CampusProfileViewProps) {
  const [phone, setPhone] = useState(profile.phone);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setPhone(profile.phone);
    setSavedNotice(false);
    setErrorMsg('');
  }, [profile.uid, profile.phone]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isValidPhone(phone)) {
      setErrorMsg('Ingresa un número de teléfono válido (entre 7 y 20 dígitos).');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    setSavedNotice(false);
    try {
      await updateOwnUserPhone(profile.uid, phone);
      await onProfileUpdated();
      setSavedNotice(true);
    } catch {
      setErrorMsg('No fue posible actualizar tu número de teléfono en este momento.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <EditorialBanner variant="welcome" className="p-5 sm:p-6">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-sky-300">
            Perfil institucional · C.C. {profile.cedula}
          </p>
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight truncate mt-0.5">
            {profile.displayName}
          </h2>
        </div>
      </EditorialBanner>

      <form onSubmit={handleSubmit} className="space-y-5">
        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800"
          >
            {errorMsg}
          </div>
        )}
        {savedNotice && (
          <div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Número de teléfono actualizado.</span>
          </div>
        )}

        <div>
          <label htmlFor="profile-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Nombre del estudiante
          </label>
          <input
            id="profile-name"
            type="text"
            readOnly
            value={profile.displayName}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-100 text-sm text-slate-700 cursor-not-allowed focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="profile-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Correo electrónico
          </label>
          <input
            id="profile-email"
            type="email"
            readOnly
            value={profile.contactEmail}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-100 text-sm text-slate-700 cursor-not-allowed focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="profile-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Número de teléfono
          </label>
          <input
            id="profile-phone"
            type="tel"
            required
            minLength={BLUEPRINT_LIMITS.phoneMin}
            maxLength={BLUEPRINT_LIMITS.phoneMax}
            value={phone}
            onChange={(e) => setPhone(normalizePhone(e.target.value))}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
          />
        </div>

        <div className="pt-1">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-blue-950 hover:bg-blue-900 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4 text-sky-300" />
            <span>{saving ? 'Guardando...' : 'Guardar cambios'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
