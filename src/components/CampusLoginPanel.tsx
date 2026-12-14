import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  IdCard,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { useCampusAuth } from '../campus/CampusAuthContext';
import {
  isValidContactEmail,
  isValidPhone,
  normalizeCedula,
  normalizePhone,
} from '../campus/firebase';
import {
  requestAccountRecovery,
  resetAccountPasswordWithToken,
  sendRegistrationEmailCode,
  verifyAccountRecoveryCode,
} from '../campus/sqlSync';
import { BLUEPRINT_LIMITS } from '../campus/types';

type AuthTab = 'login' | 'register' | 'recovery';
type RegisterStep = 'form' | 'verify';
type RecoveryStep = 'request' | 'verify' | 'reset';

const REGISTER_MAX_ATTEMPTS = 3;
const RECOVERY_MAX_ATTEMPTS = 5;

export default function CampusLoginPanel({
  maintenanceActive = false,
}: {
  maintenanceActive?: boolean;
}) {
  const {
    loginWithCedula,
    registerWithCode,
    signingIn,
    authError,
    clearAuthMessages,
  } = useCampusAuth();

  const [authTab, setAuthTab] = useState<AuthTab>('login');

  // Login state (cédula + contraseña)
  const [cedula, setCedula] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginSuccessNotice, setLoginSuccessNotice] = useState('');

  // Extended student registration fields
  const [firstName, setFirstName] = useState('');
  const [secondName, setSecondName] = useState('');
  const [firstLastName, setFirstLastName] = useState('');
  const [secondLastName, setSecondLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Registration email verification (6-digit code, max 3 attempts)
  const [registerStep, setRegisterStep] = useState<RegisterStep>('form');
  const [regVerifyCode, setRegVerifyCode] = useState('');
  const [regVerifyBusy, setRegVerifyBusy] = useState(false);
  const [regVerifyNotice, setRegVerifyNotice] = useState('');
  const [regRemainingAttempts, setRegRemainingAttempts] = useState(REGISTER_MAX_ATTEMPTS);
  const [regCodeLocked, setRegCodeLocked] = useState(false);

  // Password recovery state (cédula -> 6-digit code -> new password)
  const [recoveryStep, setRecoveryStep] = useState<RecoveryStep>('request');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [recoveryNotice, setRecoveryNotice] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryRemainingAttempts, setRecoveryRemainingAttempts] = useState(RECOVERY_MAX_ATTEMPTS);
  const [recoveryCodeLocked, setRecoveryCodeLocked] = useState(false);
  const [recoveryResetToken, setRecoveryResetToken] = useState('');
  const [recoveryMaskedEmail, setRecoveryMaskedEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [localError, setLocalError] = useState('');

  const switchTab = (next: AuthTab) => {
    setAuthTab(next);
    setLocalError('');
    if (next !== 'login') {
      setLoginSuccessNotice('');
    }
    setRegisterStep('form');
    setRegVerifyCode('');
    setRegVerifyNotice('');
    setRegRemainingAttempts(REGISTER_MAX_ATTEMPTS);
    setRegCodeLocked(false);

    if (next === 'recovery') {
      setRecoveryStep('request');
      setRecoveryCode('');
      setRecoveryNotice('');
      setRecoveryRemainingAttempts(RECOVERY_MAX_ATTEMPTS);
      setRecoveryCodeLocked(false);
      setRecoveryResetToken('');
      setRecoveryMaskedEmail('');
      setNewPassword('');
      setConfirmNewPassword('');
    }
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

  // =========================================================
  // 1. LOGIN WITH CEDULA + PASSWORD
  // =========================================================
  const handleLoginSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLocalError('');
    setLoginSuccessNotice('');
    clearAuthMessages();

    if (cedula.length < BLUEPRINT_LIMITS.cedulaMin) {
      setLocalError('Ingresa tu número de cédula sin puntos ni espacios (mín. 5 dígitos).');
      return;
    }
    if (!password) {
      setLocalError('Ingresa tu contraseña para iniciar sesión.');
      return;
    }

    const result = await loginWithCedula(cedula, password);
    if (!result.ok && result.error) {
      setLocalError(result.error);
    }
  };

  // =========================================================
  // 2. PASSWORD RECOVERY (EMAIL CODE -> CHANGE PASSWORD)
  // =========================================================
  const handleRequestRecoveryCode = async () => {
    setLocalError('');
    clearAuthMessages();
    if (cedula.length < BLUEPRINT_LIMITS.cedulaMin) {
      setLocalError('Ingresa tu número de cédula sin puntos ni espacios (mín. 5 dígitos).');
      return;
    }

    setRecoveryBusy(true);
    try {
      const result = await requestAccountRecovery({ cedula });
      if (!result.ok) {
        setLocalError(
          result.error || 'No fue posible enviar el código de recuperación al correo electrónico.'
        );
        return;
      }
      setRecoveryCode('');
      setRecoveryRemainingAttempts(RECOVERY_MAX_ATTEMPTS);
      setRecoveryCodeLocked(false);
      setRecoveryResetToken('');
      setRecoveryNotice(
        result.message ||
          'Si existe una cuenta registrada con esta cédula, enviamos un código único de 6 dígitos al correo asociado a tu cuenta (válido por 15 minutos).'
      );
      setRecoveryStep('verify');
    } finally {
      setRecoveryBusy(false);
    }
  };

  const handleRecoveryRequestSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await handleRequestRecoveryCode();
  };

  const handleRecoveryVerifySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (recoveryBusy || recoveryCodeLocked) return;
    setLocalError('');
    clearAuthMessages();

    const cleanCode = recoveryCode.replace(/\D+/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      setLocalError('Digita el código completo de 6 dígitos enviado a tu correo electrónico.');
      return;
    }

    setRecoveryBusy(true);
    try {
      const result = await verifyAccountRecoveryCode({ cedula, code: cleanCode });
      if (!result.ok || !result.resetToken) {
        if (typeof result.remainingAttempts === 'number') {
          setRecoveryRemainingAttempts(result.remainingAttempts);
        }
        if (result.locked || result.remainingAttempts === 0) {
          setRecoveryCodeLocked(true);
          setRecoveryRemainingAttempts(0);
        }
        setLocalError(result.error || 'El código ingresado es incorrecto o venció.');
        return;
      }

      setRecoveryResetToken(result.resetToken);
      setRecoveryMaskedEmail(result.maskedEmail || '');
      setRecoveryNotice(
        result.message || 'Código verificado correctamente. Ahora puedes crear tu nueva contraseña.'
      );
      setNewPassword('');
      setConfirmNewPassword('');
      setRecoveryStep('reset');
    } finally {
      setRecoveryBusy(false);
    }
  };

  const handleRecoveryResetSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (recoveryBusy) return;
    setLocalError('');
    clearAuthMessages();

    if (newPassword.length < 6) {
      setLocalError('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setLocalError('Las contraseñas no coinciden. Verifícalas e intenta nuevamente.');
      return;
    }
    if (!recoveryResetToken) {
      setLocalError('La autorización venció. Solicita un nuevo código de recuperación.');
      setRecoveryStep('request');
      return;
    }

    setRecoveryBusy(true);
    try {
      const result = await resetAccountPasswordWithToken({
        cedula,
        resetToken: recoveryResetToken,
        newPassword,
      });
      if (!result.ok) {
        setLocalError(result.error || 'No se pudo actualizar la contraseña.');
        return;
      }

      // Reset recovery fields and return user to Login tab with confirmation banner
      setRecoveryResetToken('');
      setRecoveryCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPassword('');
      setAuthTab('login');
      setRecoveryStep('request');
      setLoginSuccessNotice(
        result.message ||
          '¡Contraseña actualizada correctamente! Ya puedes iniciar sesión con tu cédula y nueva contraseña.'
      );
    } finally {
      setRecoveryBusy(false);
    }
  };

  // =========================================================
  // 3. STUDENT REGISTRATION (WITH EMAIL CODE + PASSWORD)
  // =========================================================
  const buildRegistrationDisplayName = () =>
    [firstName, secondName, firstLastName, secondLastName]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(' ');

  const requestRegistrationCode = async () => {
    setLocalError('');
    clearAuthMessages();
    setRegVerifyBusy(true);
    try {
      const result = await sendRegistrationEmailCode({
        cedula,
        contactEmail: contactEmail.trim().toLowerCase(),
        displayName: buildRegistrationDisplayName(),
      });
      if (!result.ok) {
        setLocalError(
          result.error || 'No se pudo enviar el código de verificación a tu correo electrónico.'
        );
        return false;
      }
      setRegVerifyCode('');
      setRegRemainingAttempts(result.maxAttempts ?? REGISTER_MAX_ATTEMPTS);
      setRegCodeLocked(false);
      setRegVerifyNotice(
        result.message ||
          `Enviamos un código de 6 dígitos a ${contactEmail.trim().toLowerCase()}. Tienes ${REGISTER_MAX_ATTEMPTS} intentos para verificarlo.`
      );
      setRegisterStep('verify');
      return true;
    } finally {
      setRegVerifyBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (maintenanceActive) return;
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
    if (regPassword.length < 6) {
      setLocalError('Tu contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setLocalError('Las contraseñas no coinciden. Verifícalas antes de continuar.');
      return;
    }

    await requestRegistrationCode();
  };

  const handleVerifyRegistrationCodeSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (maintenanceActive || regCodeLocked || regVerifyBusy || signingIn) return;
    setLocalError('');
    clearAuthMessages();

    const cleanCode = regVerifyCode.replace(/\D+/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      setLocalError('Digita el código completo de 6 dígitos enviado a tu correo electrónico.');
      return;
    }

    setRegVerifyBusy(true);
    try {
      const result = await registerWithCode({
        firstName,
        secondName,
        firstLastName,
        secondLastName,
        cedula,
        phone,
        birthDate,
        issueDate,
        contactEmail: contactEmail.trim().toLowerCase(),
        password: regPassword,
        code: cleanCode,
      });

      if (!result.ok) {
        if (typeof result.remainingAttempts === 'number') {
          setRegRemainingAttempts(result.remainingAttempts);
        }
        if (result.locked || result.remainingAttempts === 0) {
          setRegCodeLocked(true);
          setRegRemainingAttempts(0);
        }
        if (result.error) {
          setLocalError(result.error);
        }
      }
    } finally {
      setRegVerifyBusy(false);
    }
  };

  const activeError = localError || authError;

  const headingTitle =
    authTab === 'login'
      ? 'Iniciar sesión'
      : authTab === 'recovery'
      ? recoveryStep === 'reset'
        ? 'Crea tu nueva contraseña'
        : recoveryStep === 'verify'
        ? 'Verifica tu código de recuperación'
        : 'Recuperar contraseña'
      : registerStep === 'verify'
      ? 'Verifica tu correo electrónico'
      : 'Solicitud de registro estudiantil';

  const headingSubtitle =
    authTab === 'login'
      ? 'Ingresa con tu número de cédula y contraseña para acceder al Campus Virtual.'
      : authTab === 'recovery'
      ? recoveryStep === 'reset'
        ? 'Tu identidad fue verificada. Define una nueva contraseña segura para tu cuenta.'
        : recoveryStep === 'verify'
        ? 'Digita el código de recuperación de 6 dígitos enviado a tu correo registrado.'
        : 'Ingresa tu número de cédula y te enviaremos un código único de 6 dígitos al correo asociado a tu cuenta.'
      : registerStep === 'verify'
      ? 'Digita el código de 6 dígitos enviado a tu correo electrónico para confirmar tu registro (máximo 3 intentos).'
      : 'Completa tus datos personales y crea tu contraseña. Verificaremos tu correo electrónico con un código de 6 dígitos.';

  return (
    <section className="relative z-10 w-full max-w-xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-6 sm:p-9 flex flex-col justify-center">
          <div className="w-full mx-auto">
            <h2 className="text-2xl font-extrabold text-blue-950 tracking-tight">{headingTitle}</h2>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">{headingSubtitle}</p>

            {/* Mode Switcher */}
            {authTab !== 'recovery' && (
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
            )}

            {loginSuccessNotice && authTab === 'login' && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2.5 rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 text-xs sm:text-sm text-emerald-950"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{loginSuccessNotice}</span>
              </div>
            )}

            {activeError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-lg bg-red-50 border border-red-200 p-3.5 text-xs sm:text-sm text-red-800"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{activeError}</span>
              </div>
            )}

            {/* ================= TAB 1: LOGIN (CEDULA + CONTRASEÑA) ================= */}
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
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Contraseña
                    </label>
                    <button
                      type="button"
                      onClick={() => switchTab('recovery')}
                      className="text-xs font-semibold text-sky-700 hover:text-blue-950 underline cursor-pointer"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      maxLength={128}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (localError) setLocalError('');
                      }}
                      placeholder="Ingresa tu contraseña"
                      className="w-full min-h-[44px] pl-10 pr-11 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-blue-950 cursor-pointer"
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
                      <ShieldCheck className="w-4 h-4 text-sky-300" />
                      <span>Ingresar al Campus Virtual</span>
                      <ArrowRight className="w-4 h-4 text-sky-300" />
                    </>
                  )}
                </button>
              </form>
            ) : authTab === 'recovery' ? (
              /* ================= TAB 2: RECUPERAR CONTRASEÑA (CODIGO -> CAMBIAR CLAVE) ================= */
              recoveryStep === 'request' ? (
                <form
                  onSubmit={(e) => void handleRecoveryRequestSubmit(e)}
                  className="mt-5 space-y-4"
                >
                  <div>
                    <label
                      htmlFor="recovery-cedula"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Número de cédula registrado
                    </label>
                    <div className="relative">
                      <IdCard className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="recovery-cedula"
                        type="text"
                        inputMode="numeric"
                        required
                        minLength={BLUEPRINT_LIMITS.cedulaMin}
                        maxLength={BLUEPRINT_LIMITS.cedulaMax}
                        value={cedula}
                        onChange={(e) => handleCedulaChange(e.target.value)}
                        placeholder="Ej. 1061723456"
                        className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono tabular-nums text-slate-900 placeholder:font-sans focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Te enviaremos un código único de 6 dígitos al correo electrónico guardado en
                      tu perfil para que puedas cambiar tu contraseña.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={recoveryBusy}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-950 hover:bg-blue-900 disabled:opacity-65 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                  >
                    {recoveryBusy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                        <span>Enviando código de recuperación...</span>
                      </>
                    ) : (
                      <>
                        <Mail className="w-4 h-4 text-sky-300" />
                        <span>Enviar código de recuperación</span>
                        <ArrowRight className="w-4 h-4 text-sky-300" />
                      </>
                    )}
                  </button>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => switchTab('login')}
                      className="text-xs font-semibold text-slate-600 hover:text-blue-950 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Volver al inicio de sesión</span>
                    </button>
                  </div>
                </form>
              ) : recoveryStep === 'verify' ? (
                <form
                  onSubmit={(e) => void handleRecoveryVerifySubmit(e)}
                  className="mt-5 space-y-4"
                >
                  {recoveryNotice && (
                    <div className="rounded-lg bg-amber-50 border border-amber-200 p-3.5 text-xs sm:text-sm text-amber-950 leading-relaxed flex items-start gap-2.5">
                      <Mail className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>{recoveryNotice}</span>
                    </div>
                  )}

                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Cédula: <strong className="font-mono text-blue-950">{cedula}</strong>
                    </span>
                    <span
                      className={`font-mono font-bold ${
                        recoveryCodeLocked || recoveryRemainingAttempts === 0
                          ? 'text-red-700'
                          : recoveryRemainingAttempts <= 2
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      Intentos: {recoveryRemainingAttempts} de {RECOVERY_MAX_ATTEMPTS}
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="recovery-code"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Código de recuperación de 6 dígitos
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="recovery-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        required
                        disabled={recoveryCodeLocked || recoveryBusy}
                        minLength={6}
                        maxLength={6}
                        value={recoveryCode}
                        onChange={(e) => {
                          setRecoveryCode(e.target.value.replace(/\D+/g, '').slice(0, 6));
                          if (localError) setLocalError('');
                        }}
                        placeholder="000000"
                        className="w-full min-h-[48px] pl-10 pr-4 py-2 rounded-lg border border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 text-lg font-mono font-bold tracking-[0.35em] text-center tabular-nums text-blue-950 placeholder:text-slate-300 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      {recoveryCodeLocked
                        ? 'Este código fue bloqueado o venció. Solicita un nuevo código para continuar.'
                        : 'El código vence en 15 minutos. Revisa también tu carpeta de correo no deseado (spam).'}
                    </p>
                  </div>

                  {recoveryCodeLocked ? (
                    <button
                      type="button"
                      disabled={recoveryBusy}
                      onClick={() => void handleRequestRecoveryCode()}
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-950 hover:bg-blue-900 disabled:opacity-65 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                    >
                      {recoveryBusy ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                          <span>Enviando nuevo código...</span>
                        </>
                      ) : (
                        <>
                          <Mail className="w-4 h-4 text-sky-300" />
                          <span>Solicitar nuevo código de 6 dígitos</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={recoveryBusy || recoveryCode.length !== 6}
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-950 hover:bg-blue-900 disabled:opacity-65 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                    >
                      {recoveryBusy ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                          <span>Verificando código...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4 text-sky-300" />
                          <span>Verificar código y cambiar contraseña</span>
                          <ArrowRight className="w-4 h-4 text-sky-300" />
                        </>
                      )}
                    </button>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {!recoveryCodeLocked && (
                      <button
                        type="button"
                        disabled={recoveryBusy}
                        onClick={() => void handleRequestRecoveryCode()}
                        className="text-xs font-semibold text-sky-700 hover:text-blue-950 underline disabled:opacity-50 cursor-pointer"
                      >
                        Reenviar nuevo código
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={recoveryBusy}
                      onClick={() => switchTab('login')}
                      className="text-xs font-semibold text-slate-600 hover:text-blue-950 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Volver al inicio de sesión</span>
                    </button>
                  </div>
                </form>
              ) : (
                /* Recovery Step 3: Set New Password */
                <form
                  onSubmit={(e) => void handleRecoveryResetSubmit(e)}
                  className="mt-5 space-y-4"
                >
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 text-xs sm:text-sm text-emerald-950 leading-relaxed flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>
                      {recoveryNotice ||
                        'Código verificado correctamente. Ahora crea tu nueva contraseña.'}
                      {recoveryMaskedEmail ? ` (${recoveryMaskedEmail})` : ''}
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="recovery-new-password"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Nueva contraseña *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="recovery-new-password"
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        maxLength={128}
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          if (localError) setLocalError('');
                        }}
                        placeholder="Mínimo 6 caracteres"
                        className="w-full min-h-[44px] pl-10 pr-11 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={showNewPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-blue-950 cursor-pointer"
                      >
                        {showNewPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="recovery-confirm-password"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Confirmar nueva contraseña *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="recovery-confirm-password"
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        maxLength={128}
                        value={confirmNewPassword}
                        onChange={(e) => {
                          setConfirmNewPassword(e.target.value);
                          if (localError) setLocalError('');
                        }}
                        placeholder="Repite tu nueva contraseña"
                        className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={recoveryBusy}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-950 hover:bg-blue-900 disabled:opacity-65 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                  >
                    {recoveryBusy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                        <span>Guardando nueva contraseña...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4 text-sky-300" />
                        <span>Guardar nueva contraseña</span>
                      </>
                    )}
                  </button>

                  <div className="pt-1">
                    <button
                      type="button"
                      disabled={recoveryBusy}
                      onClick={() => switchTab('login')}
                      className="text-xs font-semibold text-slate-600 hover:text-blue-950 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Cancelar y volver al inicio de sesión</span>
                    </button>
                  </div>
                </form>
              )
            ) : maintenanceActive ? (
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/70 p-6 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                    <Wrench className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-blue-950">
                      La plataforma se encuentra en mantenimiento
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-700 mt-1 leading-relaxed">
                      El registro de nuevos estudiantes y los cambios en la plataforma están
                      temporalmente suspendidos. Por favor, intenta nuevamente más tarde.
                    </p>
                  </div>
                </div>
              </div>
            ) : registerStep === 'verify' ? (
              /* ================= TAB 3B: REGISTRATION EMAIL CODE VERIFICATION ================= */
              <form
                onSubmit={(e) => void handleVerifyRegistrationCodeSubmit(e)}
                className="mt-5 space-y-4"
              >
                {regVerifyNotice && (
                  <div className="rounded-lg bg-sky-50 border border-sky-200 p-3.5 text-xs sm:text-sm text-blue-950 leading-relaxed flex items-start gap-2.5">
                    <Mail className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                    <span>{regVerifyNotice}</span>
                  </div>
                )}

                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                  <span className="truncate max-w-[260px]">
                    Correo:{' '}
                    <strong className="font-semibold text-blue-950">
                      {contactEmail.trim().toLowerCase()}
                    </strong>
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      regCodeLocked || regRemainingAttempts === 0
                        ? 'text-red-700'
                        : regRemainingAttempts === 1
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    Intentos: {regRemainingAttempts} de {REGISTER_MAX_ATTEMPTS}
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="reg-email-code"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Código de verificación de 6 dígitos *
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-email-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      disabled={regCodeLocked || regVerifyBusy || signingIn}
                      minLength={6}
                      maxLength={6}
                      value={regVerifyCode}
                      onChange={(e) => {
                        setRegVerifyCode(e.target.value.replace(/\D+/g, '').slice(0, 6));
                        if (localError) setLocalError('');
                      }}
                      placeholder="000000"
                      className="w-full min-h-[48px] pl-10 pr-4 py-2 rounded-lg border border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 text-lg font-mono font-bold tracking-[0.35em] text-center tabular-nums text-blue-950 placeholder:text-slate-300 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    {regCodeLocked
                      ? 'Agotaste los 3 intentos permitidos para este código. Solicita un nuevo código para continuar.'
                      : 'Digita el código enviado a tu correo (revisa también spam). Tienes 3 intentos máximos y 15 minutos de vigencia.'}
                  </p>
                </div>

                {regCodeLocked ? (
                  <button
                    type="button"
                    disabled={regVerifyBusy}
                    onClick={() => void requestRegistrationCode()}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-950 hover:bg-blue-900 disabled:opacity-65 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                  >
                    {regVerifyBusy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                        <span>Enviando nuevo código...</span>
                      </>
                    ) : (
                      <>
                        <Mail className="w-4 h-4 text-sky-300" />
                        <span>Solicitar nuevo código de 6 dígitos</span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={regVerifyBusy || signingIn || regVerifyCode.length !== 6}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-950 hover:bg-blue-900 disabled:opacity-65 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                  >
                    {regVerifyBusy || signingIn ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                        <span>Completando registro...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4 text-sky-300" />
                        <span>Verificar correo y completar registro</span>
                      </>
                    )}
                  </button>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {!regCodeLocked && (
                    <button
                      type="button"
                      disabled={regVerifyBusy || signingIn}
                      onClick={() => void requestRegistrationCode()}
                      className="text-xs font-semibold text-sky-700 hover:text-blue-950 underline disabled:opacity-50 cursor-pointer"
                    >
                      Reenviar nuevo código
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={regVerifyBusy || signingIn}
                    onClick={() => {
                      setRegisterStep('form');
                      setRegVerifyCode('');
                      setLocalError('');
                      clearAuthMessages();
                    }}
                    className="text-xs font-semibold text-slate-600 hover:text-blue-950 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Editar mis datos</span>
                  </button>
                </div>
              </form>
            ) : (
              /* ================= TAB 3A: REGISTRATION FORM ================= */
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
                    placeholder="tucorreo@ejemplo.com"
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                  />
                </div>

                {/* Row 6: Contraseña & Confirmar contraseña */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="reg-password"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Contraseña *
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        type={showRegPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={6}
                        maxLength={128}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        className="w-full min-h-[40px] pl-3 pr-10 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((prev) => !prev)}
                        aria-label={showRegPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-blue-950 cursor-pointer"
                      >
                        {showRegPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="reg-confirm-password"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Confirmar contraseña *
                    </label>
                    <input
                      id="reg-confirm-password"
                      type={showRegPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      maxLength={128}
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="Repite tu contraseña"
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={regVerifyBusy || signingIn}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-950 hover:bg-blue-900 disabled:opacity-65 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                >
                  {regVerifyBusy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                      <span>Enviando código de verificación...</span>
                    </>
                  ) : (
                    <>
                      <Mail className="w-4 h-4 text-sky-300" />
                      <span>Registrar</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
