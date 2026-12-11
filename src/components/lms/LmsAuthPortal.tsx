import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, ShieldAlert, UserPlus } from 'lucide-react';
import { useLms } from '../../lms/LmsContext';
import { evaluatePasswordPolicy } from '../../lms/utils';

interface LmsAuthPortalProps {
  onSuccessExit: () => void;
}

export const LmsAuthPortal: React.FC<LmsAuthPortalProps> = ({ onSuccessExit }) => {
  const { authenticateWithCedula, registerStudentAccount } = useLms();
  const [tab, setTab] = useState<'login' | 'register'>('login');

  // Login fields
  const [loginCedula, setLoginCedula] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // Registration fields (all 10 required fields)
  const [firstName, setFirstName] = useState('');
  const [secondName, setSecondName] = useState('');
  const [firstLastName, setFirstLastName] = useState('');
  const [secondLastName, setSecondLastName] = useState('');
  const [regCedula, setRegCedula] = useState('');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [email, setEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regError, setRegError] = useState('');
  const [regSuccess, setRegSuccess] = useState('');

  const policy = useMemo(() => evaluatePasswordPolicy(regPassword), [regPassword]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const result = await authenticateWithCedula(loginCedula, loginPassword);
    if (!result.ok) {
      setLoginError(result.error || 'No fue posible iniciar sesión.');
      return;
    }
    onSuccessExit();
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');
    setRegSuccess('');
    const result = await registerStudentAccount({
      first_name: firstName,
      second_name: secondName,
      first_last_name: firstLastName,
      second_last_name: secondLastName,
      cedula: regCedula,
      phone,
      birth_date: birthDate,
      issue_date: issueDate,
      email,
      password: regPassword,
    });
    if (!result.ok) {
      setRegError(result.error || 'No fue posible registrar la solicitud.');
      return;
    }
    setRegSuccess(
      'Solicitud enviada correctamente. Un administrador debe aprobar tu cuenta en la sección "Solicitudes de Registro" antes de ingresar.'
    );
    setFirstName('');
    setSecondName('');
    setFirstLastName('');
    setSecondLastName('');
    setRegCedula('');
    setPhone('');
    setBirthDate('');
    setIssueDate('');
    setEmail('');
    setRegPassword('');
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Acceso Independiente por Cédula y Contraseña
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-0.5">
            Ingreso y Registro al Campus Virtual
          </h1>
        </div>
        <button
          type="button"
          onClick={onSuccessExit}
          className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver al Campus
        </button>
      </div>

      {/* Mode Tabs */}
      <div className="inline-flex border border-slate-200 bg-slate-100 p-0.5 text-xs">
        <button
          type="button"
          onClick={() => {
            setTab('login');
            setLoginError('');
          }}
          className={`inline-flex items-center gap-1.5 px-4 py-2 font-medium whitespace-nowrap ${
            tab === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          <KeyRound className="h-3.5 w-3.5" />
          Iniciar sesión (Cédula)
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('register');
            setRegError('');
            setRegSuccess('');
          }}
          className={`inline-flex items-center gap-1.5 px-4 py-2 font-medium whitespace-nowrap ${
            tab === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          <UserPlus className="h-3.5 w-3.5" />
          Solicitar registro de estudiante
        </button>
      </div>

      {tab === 'login' ? (
        <form onSubmit={handleLogin} className="border border-slate-200 bg-white p-6 space-y-4">
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Número de cédula *
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={loginCedula}
                onChange={(e) => setLoginCedula(e.target.value.replace(/\D/g, ''))}
                placeholder="Ej. 902050377 o 1061732098"
                className="w-full border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contraseña *
              </label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Ingresa tu contraseña"
                className="w-full border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
          </div>

          {loginError && (
            <div className="border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 flex items-start gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full bg-[#002D56] py-2.5 text-sm font-medium text-white hover:bg-[#001F3D]"
          >
            Ingresar al Campus Virtual
          </button>

          <div className="border-t border-slate-200 pt-3 text-xs text-slate-600 space-y-1">
            <div className="font-semibold text-slate-800">Accesos de prueba precargados:</div>
            <div className="font-mono">
              Administrador: <span className="text-slate-900">902050377</span> /{' '}
              <span className="text-slate-900">902050377</span>
            </div>
            <div className="font-mono">
              Profesor: <span className="text-slate-900">76321890</span> /{' '}
              <span className="text-slate-900">Docente2026*</span>
            </div>
            <div className="font-mono">
              Estudiante: <span className="text-slate-900">1061732098</span> /{' '}
              <span className="text-slate-900">Ulep2026*</span>
            </div>
          </div>
        </form>
      ) : (
        <form onSubmit={handleRegister} className="border border-slate-200 bg-white p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Primer nombre *
              </label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Segundo nombre
              </label>
              <input
                type="text"
                value={secondName}
                onChange={(e) => setSecondName(e.target.value)}
                className="w-full border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Primer apellido *
              </label>
              <input
                type="text"
                required
                value={firstLastName}
                onChange={(e) => setFirstLastName(e.target.value)}
                className="w-full border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Segundo apellido *
              </label>
              <input
                type="text"
                required
                value={secondLastName}
                onChange={(e) => setSecondLastName(e.target.value)}
                className="w-full border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Número de cédula *
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={regCedula}
                onChange={(e) => setRegCedula(e.target.value.replace(/\D/g, ''))}
                className="w-full border border-slate-300 px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Teléfono *</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full border border-slate-300 px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fecha de nacimiento *
              </label>
              <input
                type="date"
                required
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full border border-slate-300 px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fecha de expedición de cédula *
              </label>
              <input
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full border border-slate-300 px-3 py-1.5 text-sm font-mono text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Correo electrónico *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-[#002D56] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contraseña segura *
              </label>
              <input
                type="password"
                required
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                className={`w-full border px-3 py-1.5 text-sm focus:outline-none ${
                  regPassword.length === 0
                    ? 'border-slate-300 text-slate-900 focus:border-[#002D56]'
                    : policy.isValid
                      ? 'border-emerald-600 bg-emerald-50/40 text-emerald-900'
                      : 'border-rose-600 bg-rose-50/50 text-rose-900'
                }`}
              />
              {/* Mandatory Red Policy Checklist until all rules pass */}
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs">
                {[
                  { ok: policy.minLength, label: 'Mínimo 8 caracteres' },
                  { ok: policy.hasUppercase, label: 'Al menos 1 letra mayúscula' },
                  { ok: policy.hasLowercase, label: 'Al menos 1 letra minúscula' },
                  { ok: policy.hasNumber, label: 'Al menos 1 número' },
                  { ok: policy.hasSpecialChar, label: 'Al menos 1 carácter especial (!@#$%)' },
                ].map((rule) => (
                  <div
                    key={rule.label}
                    className={`font-medium ${rule.ok ? 'text-emerald-700' : 'text-rose-600'}`}
                  >
                    {rule.ok ? '✓' : '✕'} {rule.label}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {regError && (
            <div className="border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {regError}
            </div>
          )}

          {regSuccess && (
            <div className="border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{regSuccess}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={!policy.isValid}
            className="w-full bg-[#002D56] py-2.5 text-sm font-medium text-white hover:bg-[#001F3D] disabled:opacity-40"
          >
            Enviar solicitud de registro
          </button>
        </form>
      )}
    </div>
  );
};
