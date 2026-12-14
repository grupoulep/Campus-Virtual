import React, { createContext, useCallback, useContext, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  auth,
  isValidCedula,
  isValidContactEmail,
  isValidDateString,
  isValidPhone,
  normalizeCedula,
  normalizePhone,
  PRIMARY_ADMIN_CEDULA,
} from './firebase';
import {
  clearCampusSessionToken,
  getCampusSessionToken,
  setCampusSessionToken,
} from './sessionStore';
import {
  completeRegistrationWithCode,
  fetchCurrentCampusSession,
  loginWithCedulaPassword,
  logoutCampusSession,
  type PasswordLoginResult,
} from './sqlSync';
import { BLUEPRINT_LIMITS, type CampusUserProfile } from './types';

export interface CampusSessionUser {
  uid: string;
  email: string;
  displayName: string;
}

export interface RegisterCampusPayload {
  firstName: string;
  secondName: string;
  firstLastName: string;
  secondLastName: string;
  cedula: string;
  phone: string;
  birthDate: string;
  issueDate: string;
  contactEmail: string;
  password: string;
  code: string;
}

interface CampusAuthContextValue {
  authReady: boolean;
  firebaseUser: CampusSessionUser | null;
  profile: CampusUserProfile | null;
  isAdmin: boolean;
  isTeacher: boolean;
  isApproved: boolean;
  signingIn: boolean;
  authError: string;
  registrationSuccess: string;
  emailPasswordDisabled: boolean;
  loginWithCedula: (cedula: string, password: string) => Promise<PasswordLoginResult>;
  registerWithCode: (payload: RegisterCampusPayload) => Promise<{
    ok: boolean;
    remainingAttempts?: number;
    locked?: boolean;
    error?: string;
  }>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearAuthMessages: () => void;
}

const CampusAuthContext = createContext<CampusAuthContextValue | null>(null);

function toSessionUser(profile: CampusUserProfile): CampusSessionUser {
  return {
    uid: profile.uid,
    email: profile.email,
    displayName: profile.displayName,
  };
}

export function CampusAuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<CampusSessionUser | null>(null);
  const [profile, setProfile] = useState<CampusUserProfile | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [registrationSuccess, setRegistrationSuccess] = useState('');

  const applyAuthenticatedProfile = useCallback((token: string, nextProfile: CampusUserProfile) => {
    setCampusSessionToken(token);
    setProfile(nextProfile);
    setFirebaseUser(toSessionUser(nextProfile));
    setAuthError('');
  }, []);

  const loginWithCedula = useCallback(
    async (rawCedula: string, password: string): Promise<PasswordLoginResult> => {
      const cedula = normalizeCedula(rawCedula);
      if (!isValidCedula(cedula)) {
        const error = 'Ingresa un número de cédula válido (entre 5 y 15 dígitos numéricos).';
        setAuthError(error);
        return { ok: false, error };
      }
      if (!password) {
        const error = 'Ingresa tu contraseña para continuar.';
        setAuthError(error);
        return { ok: false, error };
      }

      setSigningIn(true);
      setAuthError('');
      setRegistrationSuccess('');
      try {
        const result = await loginWithCedulaPassword({ cedula, password });
        if (!result.ok || !result.sessionToken || !result.user) {
          setAuthError(result.error || 'Cédula o contraseña incorrectas.');
          return result;
        }
        applyAuthenticatedProfile(result.sessionToken, result.user);
        return result;
      } finally {
        setSigningIn(false);
      }
    },
    [applyAuthenticatedProfile]
  );

  const registerWithCode = useCallback(
    async (payload: RegisterCampusPayload) => {
      const cedula = normalizeCedula(payload.cedula);
      const firstName = payload.firstName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
      const secondName = payload.secondName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
      const firstLastName = payload.firstLastName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
      const secondLastName = payload.secondLastName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
      const phone = normalizePhone(payload.phone).trim();
      const contactEmail = payload.contactEmail.trim().toLowerCase();
      const code = payload.code.replace(/\D+/g, '').slice(0, 6);

      if (firstName.length < 2 || firstLastName.length < 2) {
        const error = 'Ingresa tu primer nombre y primer apellido.';
        setAuthError(error);
        return { ok: false, error };
      }
      if (!isValidCedula(cedula)) {
        const error = 'Ingresa un número de cédula válido (entre 5 y 15 dígitos numéricos).';
        setAuthError(error);
        return { ok: false, error };
      }
      if (cedula === PRIMARY_ADMIN_CEDULA) {
        const error = 'Esta cédula está reservada para la administración. Usa "Iniciar sesión".';
        setAuthError(error);
        return { ok: false, error };
      }
      if (!isValidPhone(phone)) {
        const error = 'Ingresa un número de teléfono válido (entre 7 y 20 dígitos).';
        setAuthError(error);
        return { ok: false, error };
      }
      if (!isValidDateString(payload.birthDate) || !isValidDateString(payload.issueDate)) {
        const error = 'Selecciona tu fecha de nacimiento y fecha de expedición de la cédula.';
        setAuthError(error);
        return { ok: false, error };
      }
      if (!isValidContactEmail(contactEmail)) {
        const error = 'Ingresa un correo electrónico válido.';
        setAuthError(error);
        return { ok: false, error };
      }
      if (payload.password.length < 6) {
        const error = 'Tu contraseña debe tener al menos 6 caracteres.';
        setAuthError(error);
        return { ok: false, error };
      }
      if (code.length !== 6) {
        const error = 'Digita el código completo de 6 dígitos enviado a tu correo.';
        setAuthError(error);
        return { ok: false, error };
      }

      setSigningIn(true);
      setAuthError('');
      setRegistrationSuccess('');
      try {
        const result = await completeRegistrationWithCode({
          firstName,
          secondName,
          firstLastName,
          secondLastName,
          cedula,
          phone,
          birthDate: payload.birthDate,
          issueDate: payload.issueDate,
          contactEmail,
          password: payload.password,
          code,
        });
        if (!result.ok || !result.sessionToken || !result.user) {
          setAuthError(result.error || 'No fue posible completar tu solicitud de registro.');
          return {
            ok: false,
            remainingAttempts: result.remainingAttempts,
            locked: result.locked,
            error: result.error,
          };
        }
        applyAuthenticatedProfile(result.sessionToken, result.user);
        setRegistrationSuccess(
          result.message ||
            'Tu solicitud de registro fue verificada y enviada correctamente. Quedó pendiente de aprobación por Administración.'
        );
        return { ok: true };
      } finally {
        setSigningIn(false);
      }
    },
    [applyAuthenticatedProfile]
  );

  const logout = useCallback(async () => {
    setAuthError('');
    setRegistrationSuccess('');
    await logoutCampusSession();
    clearCampusSessionToken();
    if (auth.currentUser) {
      try {
        await signOut(auth);
      } catch {
        // Ignore legacy Firebase signOut errors
      }
    }
    setFirebaseUser(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!getCampusSessionToken()) return;
    const latest = await fetchCurrentCampusSession();
    if (latest) {
      setProfile(latest);
      setFirebaseUser(toSessionUser(latest));
    }
  }, []);

  const clearAuthMessages = useCallback(() => {
    setAuthError('');
    setRegistrationSuccess('');
  }, []);

  const isAdmin = Boolean(
    profile && (profile.role === 'admin' || profile.cedula === PRIMARY_ADMIN_CEDULA)
  );
  const isTeacher = Boolean(profile?.role === 'teacher');
  const isApproved = Boolean(isAdmin || profile?.accountStatus === 'approved');

  return (
    <CampusAuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        isAdmin,
        isTeacher,
        isApproved,
        signingIn,
        authError,
        registrationSuccess,
        emailPasswordDisabled: false,
        loginWithCedula,
        registerWithCode,
        logout,
        refreshProfile,
        clearAuthMessages,
      }}
    >
      {children}
    </CampusAuthContext.Provider>
  );
}

export function useCampusAuth(): CampusAuthContextValue {
  const ctx = useContext(CampusAuthContext);
  if (!ctx) {
    throw new Error('useCampusAuth must be used inside CampusAuthProvider');
  }
  return ctx;
}
