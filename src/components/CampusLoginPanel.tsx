import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  IdCard,
  Loader2,
  Lock,
  ShieldCheck,
  UserCog,
  XCircle,
} from 'lucide-react';
import { useCampusAuth } from '../campus/CampusAuthContext';
import {
  evaluatePasswordPolicy,
  FIREBASE_PROJECT_ID,
  isValidContactEmail,
  isValidPhone,
  normalizeCedula,
  normalizePhone,
} from '../campus/firebase';
import { BLUEPRINT_LIMITS } from '../campus/types';
import { withBase } from '../security/paths';

type AuthTab = 'login' | 'register';

export default function CampusLoginPanel() {
  const {
    signInWithCedula,
    registerWithCedula,
    enterTestMode,
    signingIn,
    authError,
    emailPasswordDisabled,
    clearAuthMessages,
  } = useCampusAuth();

  const [authTab, setAuthTab] = useState<AuthTab>('login');

  // Shared credentials
  const [cedula, setCedula] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Extended student registration fields
  const [firstName, setFirstName] = useState('');
  const [secondName, setSecondName] = useState('');
  const [firstLastName, setFirstLastName] = useState('');
  const [secondLastName, setSecondLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [contactEmail, setContactEmail] = useState('');

  const [localError, setLocalError] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const switchTab = (next: AuthTab) => {
    setAuthTab(next);
    setLocalError('');
    clearAuthMessages();
  };

  const handleCedulaChange = (raw: string) => {
    setCedula(normalizeCedula(raw));
    if (localError) setLocalError('');
  };

  const handlePhoneChange = (raw: string) => {
    setPhone(normalizePhone(raw));
    if (localError) setLocalError('');
  };

  const handleLoginSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLocalError('');
    if (cedula.length < BLUEPRINT_LIMITS.cedulaMin) {
      setLocalError('Ingresa tu número de cédula sin puntos ni espacios (mín. 5 dígitos).');
      return;
    }
    if (password.length < BLUEPRINT_LIMITS.passwordMin) {
      setLocalError(`Ingresa tu contraseña (mín. ${BLUEPRINT_LIMITS.passwordMin} caracteres).`);
      return;
    }
    await signInWithCedula(cedula, password);
  };

  const passwordPolicy = evaluatePasswordPolicy(password);

  const handleRegisterSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLocalError('');

    if (firstName.trim().length < 2 || firstLastName.trim().length < 2) {
      setLocalError('Ingresa al menos tu primer nombre y primer apellido.');
      return;
    }
    if (cedula.length < BLUEPRINT_LIMITS.cedulaMin) {
      setLocalError('Ingresa un número de cédula válido (entre 5 y 15 dígitos).');
      return;
    }
    if (!isValidPhone(phone)) {
      setLocalError('Ingresa un número de teléfono válido (entre 7 y 20 dígitos).');
      return;
    }
    if (!birthDate || !issueDate) {
      setLocalError('Selecciona tu fecha de nacimiento y fecha de expedición de la cédula.');
      return;
    }
    if (issueDate <= birthDate) {
      setLocalError('La fecha de expedición debe ser posterior a la fecha de nacimiento.');
      return;
    }
    if (!isValidContactEmail(contactEmail)) {
      setLocalError('Ingresa un correo electrónico válido.');
      return;
    }
    if (!passwordPolicy.isValid) {
      setLocalError(
        'La contraseña debe tener mínimo 8 caracteres, 1 mayúscula, 1 minúscula, 1 número y 1 carácter especial.'
      );
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Las contraseñas no coinciden. Verifica e intenta nuevamente.');
      return;
    }

    await registerWithCedula({
      firstName,
      secondName,
      firstLastName,
      secondLastName,
      cedula,
      phone,
      birthDate,
      issueDate,
      contactEmail,
      password,
    });
  };

  const activeError = localError || authError;

  return (
    <section className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-8 py-8 sm:py-12">
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left Column: Campus Visual & Institutional Overview */}
        <div className="lg:col-span-5 bg-blue-950 text-white p-7 sm:p-9 flex flex-col justify-between gap-7">
          <div>
            <p className="text-xs font-semibold text-sky-300 tracking-wide">
              Fundación ULEP · Plataforma Educativa
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-balance mt-2 leading-tight">
              Bienvenido al Campus Virtual de aprendizaje
            </h1>
            <p className="text-sm text-blue-100/85 mt-3 leading-relaxed">
              Accede con tu número de cédula y contraseña a tus cursos inscritos, lecciones por
              módulo, autoevaluaciones y constancias de avance.
            </p>
          </div>

          <div className="rounded-xl overflow-hidden bg-white border border-blue-800/60">
            {heroImgFailed ? (
              <div className="aspect-[16/10] flex flex-col items-center justify-center bg-blue-900/50 p-6 text-center">
                <GraduationCap className="w-10 h-10 text-sky-300 mb-2" />
                <p className="text-sm font-semibold text-white">Aula Virtual Fundación ULEP</p>
              </div>
            ) : (
              <img
                src={withBase('/assets/media/campus-virtual.jpg')}
                alt="Ilustración del Campus Virtual de Fundación ULEP"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full aspect-[16/10] object-cover"
              />
            )}
          </div>

          <div className="space-y-3 pt-2 border-t border-blue-900 text-xs text-blue-100/90">
            <div className="flex items-start gap-2.5">
              <BookOpen className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
              <span>Catálogo abierto con matrícula inmediata y seguimiento por lección.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
              <span>
                Registro estudiantil con validación previa desde el panel de Administración.
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Login & Student Registration Panel */}
        <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-center">
          <div className="max-w-xl w-full mx-auto">
            <p className="text-xs font-semibold text-sky-700">Acceso institucional</p>
            <h2 className="text-2xl font-extrabold text-blue-950 tracking-tight mt-1">
              {authTab === 'login' ? 'Iniciar sesión' : 'Solicitud de registro estudiantil'}
            </h2>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">
              {authTab === 'login'
                ? 'Ingresa tu número de cédula y contraseña para acceder al Campus Virtual.'
                : 'Completa tus datos personales. Tu cuenta será habilitada una vez aprobada por Administración.'}
            </p>

            {/* Mode Switcher */}
            <div
              role="tablist"
              aria-label="Modo de acceso al campus"
              className="mt-5 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'login'}
                onClick={() => switchTab('login')}
                className={`min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  authTab === 'login'
                    ? 'bg-white text-blue-950 shadow-sm'
                    : 'text-slate-600 hover:text-blue-950'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'register'}
                onClick={() => switchTab('register')}
                className={`min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  authTab === 'register'
                    ? 'bg-white text-blue-950 shadow-sm'
                    : 'text-slate-600 hover:text-blue-950'
                }`}
              >
                Registrarse
              </button>
            </div>

            {activeError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-lg bg-red-50 border border-red-200 p-3.5 text-xs sm:text-sm text-red-800"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{activeError}</span>
              </div>
            )}

            {emailPasswordDisabled && (
              <div className="mt-3 rounded-lg bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 space-y-1.5 leading-relaxed">
                <p className="font-bold">Paso requerido en Firebase Authentication:</p>
                <p>
                  1. Abre{' '}
                  <a
                    href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-semibold text-blue-900"
                  >
                    Firebase Console → Authentication → Sign-in method
                  </a>
                  .
                </p>
                <p>2. Activa «Correo electrónico/Contraseña» y guarda los cambios.</p>
                <p>3. Vuelve aquí e ingresa con tu cédula y contraseña.</p>
              </div>
            )}

            {authTab === 'login' ? (
              <form onSubmit={(e) => void handleLoginSubmit(e)} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="login-cedula"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Número de cédula
                  </label>
                  <div className="relative">
                    <IdCard className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-cedula"
                      type="text"
                      inputMode="numeric"
                      autoComplete="username"
                      required
                      minLength={BLUEPRINT_LIMITS.cedulaMin}
                      maxLength={BLUEPRINT_LIMITS.cedulaMax}
                      value={cedula}
                      onChange={(e) => handleCedulaChange(e.target.value)}
                      placeholder="Ej. 1061723456"
                      className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 placeholder:font-sans focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Contraseña
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      minLength={BLUEPRINT_LIMITS.passwordMin}
                      maxLength={BLUEPRINT_LIMITS.passwordMax}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Ingresa tu contraseña"
                      className="w-full min-h-[44px] pl-10 pr-11 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[34px] min-h-[34px] flex items-center justify-center rounded-md text-slate-500 hover:text-blue-950 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-950 hover:bg-blue-900 disabled:opacity-65 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
                >
                  {signingIn ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                      <span>Verificando credenciales...</span>
                    </>
                  ) : (
                    <>
                      <span>Ingresar al Campus Virtual</span>
                      <ArrowRight className="w-4 h-4 text-sky-300" />
                    </>
                  )}
                </button>

                {/* TEMPORARY TEST MODE: Quick-access buttons (remove when requested) */}
                <div className="pt-4 border-t border-slate-200 space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Acceso rápido · Modo prueba
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={() => enterTestMode('student')}
                      className="min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-sky-50 hover:border-sky-300 text-blue-950 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <GraduationCap className="w-4 h-4 text-sky-600 shrink-0" />
                      <span>Estudiante de prueba</span>
                    </button>
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={() => enterTestMode('teacher')}
                      className="min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-sky-50 hover:border-sky-300 text-blue-950 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <UserCog className="w-4 h-4 text-sky-600 shrink-0" />
                      <span>Profesor de prueba</span>
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <form onSubmit={(e) => void handleRegisterSubmit(e)} className="mt-4 space-y-3">
                {/* Row 1: Nombre 1 & Nombre 2 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="reg-first-name"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Primer nombre *
                    </label>
                    <input
                      id="reg-first-name"
                      type="text"
                      required
                      maxLength={BLUEPRINT_LIMITS.namePartMax}
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Nombre 1"
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-second-name"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Segundo nombre (opcional)
                    </label>
                    <input
                      id="reg-second-name"
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.namePartMax}
                      value={secondName}
                      onChange={(e) => setSecondName(e.target.value)}
                      placeholder="Nombre 2"
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                    />
                  </div>
                </div>

                {/* Row 2: Apellido 1 & Apellido 2 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="reg-first-last"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Primer apellido *
                    </label>
                    <input
                      id="reg-first-last"
                      type="text"
                      required
                      maxLength={BLUEPRINT_LIMITS.namePartMax}
                      value={firstLastName}
                      onChange={(e) => setFirstLastName(e.target.value)}
                      placeholder="Apellido 1"
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-second-last"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Segundo apellido
                    </label>
                    <input
                      id="reg-second-last"
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.namePartMax}
                      value={secondLastName}
                      onChange={(e) => setSecondLastName(e.target.value)}
                      placeholder="Apellido 2"
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                    />
                  </div>
                </div>

                {/* Row 3: Cédula & Teléfono */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="reg-cedula"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Número de cédula *
                    </label>
                    <input
                      id="reg-cedula"
                      type="text"
                      inputMode="numeric"
                      autoComplete="username"
                      required
                      minLength={BLUEPRINT_LIMITS.cedulaMin}
                      maxLength={BLUEPRINT_LIMITS.cedulaMax}
                      value={cedula}
                      onChange={(e) => handleCedulaChange(e.target.value)}
                      placeholder="Solo dígitos"
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 placeholder:font-sans focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-phone"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Teléfono *
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      minLength={BLUEPRINT_LIMITS.phoneMin}
                      maxLength={BLUEPRINT_LIMITS.phoneMax}
                      value={phone}
                      onChange={(e) => handlePhoneChange(e.target.value)}
                      placeholder="Ej. 3124567890"
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 placeholder:font-sans focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                    />
                  </div>
                </div>

                {/* Row 4: Fecha de nacimiento & Fecha de expedición */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="reg-birth-date"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Fecha de nacimiento *
                    </label>
                    <input
                      id="reg-birth-date"
                      type="date"
                      required
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-issue-date"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Fecha de expedición *
                    </label>
                    <input
                      id="reg-issue-date"
                      type="date"
                      required
                      value={issueDate}
                      onChange={(e) => setIssueDate(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                    />
                  </div>
                </div>

                {/* Row 5: Correo electrónico */}
                <div>
                  <label
                    htmlFor="reg-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Correo electrónico *
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={BLUEPRINT_LIMITS.contactEmailMax}
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="nombre@correo.com"
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                  />
                </div>

                {/* Row 6: Contraseña & Confirmación */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="reg-password"
                      className={`block text-xs font-semibold mb-1 ${
                        passwordPolicy.isValid ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      Contraseña *
                    </label>
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={BLUEPRINT_LIMITS.registrationPasswordMin}
                      maxLength={BLUEPRINT_LIMITS.passwordMax}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mín. 8 caracteres seguros"
                      aria-invalid={!passwordPolicy.isValid}
                      className={`w-full min-h-[40px] px-3 py-2 rounded-lg border text-sm text-slate-900 focus:outline-none focus:ring-2 transition-colors ${
                        passwordPolicy.isValid
                          ? 'border-emerald-500 bg-emerald-50/20 focus:border-emerald-600 focus:ring-emerald-100'
                          : 'border-red-500 bg-red-50/30 focus:border-red-600 focus:ring-red-100'
                      }`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-confirm"
                      className={`block text-xs font-semibold mb-1 ${
                        confirmPassword.length > 0 && confirmPassword !== password
                          ? 'text-red-700'
                          : 'text-slate-700'
                      }`}
                    >
                      Confirmar contraseña *
                    </label>
                    <input
                      id="reg-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={BLUEPRINT_LIMITS.registrationPasswordMin}
                      maxLength={BLUEPRINT_LIMITS.passwordMax}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repite tu contraseña"
                      aria-invalid={confirmPassword.length > 0 && confirmPassword !== password}
                      className={`w-full min-h-[40px] px-3 py-2 rounded-lg border text-sm text-slate-900 focus:outline-none focus:ring-2 transition-colors ${
                        confirmPassword.length > 0 && confirmPassword !== password
                          ? 'border-red-500 bg-red-50/30 focus:border-red-600 focus:ring-red-100'
                          : confirmPassword.length > 0 &&
                            confirmPassword === password &&
                            passwordPolicy.isValid
                          ? 'border-emerald-500 bg-emerald-50/20 focus:border-emerald-600 focus:ring-emerald-100'
                          : 'border-slate-300 focus:border-sky-600 focus:ring-sky-100'
                      }`}
                    />
                  </div>
                </div>

                {/* Live Password Requirements Checklist */}
                <div
                  className={`rounded-lg border p-3 transition-colors ${
                    passwordPolicy.isValid
                      ? 'bg-emerald-50/60 border-emerald-200'
                      : 'bg-red-50/60 border-red-200'
                  }`}
                >
                  <p
                    className={`text-[11px] font-bold mb-1.5 ${
                      passwordPolicy.isValid ? 'text-emerald-800' : 'text-red-800'
                    }`}
                  >
                    Requisitos de la contraseña:
                  </p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-xs">
                    {[
                      { ok: passwordPolicy.minLength, label: 'Mínimo 8 caracteres' },
                      { ok: passwordPolicy.hasUppercase, label: 'Al menos 1 mayúscula (A-Z)' },
                      { ok: passwordPolicy.hasLowercase, label: 'Al menos 1 minúscula (a-z)' },
                      { ok: passwordPolicy.hasNumber, label: 'Al menos 1 número (0-9)' },
                      {
                        ok: passwordPolicy.hasSpecialChar,
                        label: 'Al menos 1 carácter especial (!@#$%...)',
                      },
                    ].map((rule) => (
                      <li
                        key={rule.label}
                        className={`flex items-center gap-1.5 font-medium ${
                          rule.ok ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {rule.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{rule.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPassword}
                    onChange={(e) => setShowPassword(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-300 text-blue-950"
                  />
                  <span>Mostrar contraseña</span>
                </label>

                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 leading-relaxed">
                  Al enviar tu registro, la solicitud quedará en estado{' '}
                  <strong className="font-semibold text-blue-950">Pendiente</strong> hasta ser
                  aprobada en el panel administrativo.
                </p>

                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-950 hover:bg-blue-900 disabled:opacity-65 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                >
                  {signingIn ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                      <span>Enviando solicitud...</span>
                    </>
                  ) : (
                    <>
                      <span>Enviar solicitud de registro</span>
                      <ArrowRight className="w-4 h-4 text-sky-300" />
                    </>
                  )}
                </button>
              </form>
            )}

            <div className="mt-5 pt-4 border-t border-slate-200 flex items-center gap-2.5 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
              <span>
                Acceso exclusivo con cédula y contraseña · Validación institucional Fundación ULEP.
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
