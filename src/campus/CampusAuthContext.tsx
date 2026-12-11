import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  auth,
  cedulaToCampusEmail,
  composeFullName,
  extractCedulaFromEmail,
  isStrongPassword,
  isValidCedula,
  isValidContactEmail,
  isValidDateString,
  isValidPhone,
  normalizeCedula,
  normalizePhone,
  PRIMARY_ADMIN_CEDULA,
} from './firebase';
import {
  checkIsAdminUser,
  getOrCreateUserProfile,
} from './firestoreCampus';
import { syncUserToSql } from './sqlSync';
import {
  getSavedTestModeRole,
  getTestProfile,
  setSavedTestModeRole,
  type TestModeRole,
} from './testMode';
import { BLUEPRINT_LIMITS, type CampusUserProfile } from './types';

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
}

interface CampusAuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: CampusUserProfile | null;
  isAdmin: boolean;
  isTeacher: boolean;
  isApproved: boolean;
  isTestMode: boolean;
  testModeRole: TestModeRole | null;
  signingIn: boolean;
  authError: string;
  registrationSuccess: string;
  emailPasswordDisabled: boolean;
  signInWithCedula: (cedula: string, password: string) => Promise<void>;
  registerWithCedula: (payload: RegisterCampusPayload) => Promise<void>;
  enterTestMode: (role: TestModeRole) => void;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearAuthMessages: () => void;
}

const CampusAuthContext = createContext<CampusAuthContextValue | null>(null);

function extractFirebaseAuthCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String((error as { code?: unknown }).code);
  }
  return '';
}

export function CampusAuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<CampusUserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [testModeRole, setTestModeRole] = useState<TestModeRole | null>(() => getSavedTestModeRole());
  const [testProfileVersion, setTestProfileVersion] = useState(0);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [registrationSuccess, setRegistrationSuccess] = useState('');
  const [emailPasswordDisabled, setEmailPasswordDisabled] = useState(false);
  const authOperationInFlightRef = useRef(false);

  const syncUserSession = useCallback(async (user: User | null) => {
    if (!user) {
      setFirebaseUser(null);
      setProfile(null);
      setIsAdmin(false);
      setAuthReady(true);
      return;
    }

    const cedula = extractCedulaFromEmail(user.email);
    if (!cedula) {
      setAuthError('El acceso al Campus Virtual está habilitado únicamente con cédula y contraseña.');
      await signOut(auth);
      setFirebaseUser(null);
      setProfile(null);
      setIsAdmin(false);
      setAuthReady(true);
      return;
    }

    try {
      const adminFlag = await checkIsAdminUser(user);
      const userProfile = await getOrCreateUserProfile(user, adminFlag);
      syncUserToSql(userProfile);
      setFirebaseUser(user);
      setIsAdmin(adminFlag);
      setProfile(userProfile);
      setAuthError('');
      setEmailPasswordDisabled(false);
    } catch (err) {
      console.error('Campus profile sync failed:', err);
      setAuthError('No se pudo cargar tu perfil del Campus Virtual. Intenta ingresar nuevamente.');
      setFirebaseUser(user);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (authOperationInFlightRef.current) return;
      void syncUserSession(user);
    });
    return unsubscribe;
  }, [syncUserSession]);

  const signInWithCedula = useCallback(
    async (rawCedula: string, password: string) => {
      if (signingIn) return;
      const cedula = normalizeCedula(rawCedula);
      if (!isValidCedula(cedula)) {
        setAuthError('Ingresa un número de cédula válido (entre 5 y 15 dígitos numéricos).');
        return;
      }
      if (password.length < BLUEPRINT_LIMITS.passwordMin) {
        setAuthError(
          `La contraseña debe tener al menos ${BLUEPRINT_LIMITS.passwordMin} caracteres.`
        );
        return;
      }

      setSigningIn(true);
      setAuthError('');
      setRegistrationSuccess('');
      setEmailPasswordDisabled(false);
      authOperationInFlightRef.current = true;

      const internalEmail = cedulaToCampusEmail(cedula);

      try {
        const cred = await signInWithEmailAndPassword(auth, internalEmail, password);
        authOperationInFlightRef.current = false;
        await syncUserSession(cred.user);
      } catch (error: unknown) {
        const code = extractFirebaseAuthCode(error);

        // First-run activation for the designated primary admin account (no hardcoded password in code).
        if (
          cedula === PRIMARY_ADMIN_CEDULA &&
          (code === 'auth/invalid-credential' || code === 'auth/user-not-found')
        ) {
          try {
            const cred = await createUserWithEmailAndPassword(auth, internalEmail, password);
            await updateProfile(cred.user, { displayName: 'Administrador Fundación ULEP' });
            await getOrCreateUserProfile(cred.user, true, {
              firstName: 'Administrador',
              secondName: 'General',
              firstLastName: 'Fundación',
              secondLastName: 'ULEP',
              phone: '3000000000',
              birthDate: '1990-01-01',
              issueDate: '2010-01-01',
              contactEmail: 'admin@fundacionulep.fun',
              program: 'Dirección Académica',
            });
            authOperationInFlightRef.current = false;
            await syncUserSession(cred.user);
            return;
          } catch (createError: unknown) {
            const createCode = extractFirebaseAuthCode(createError);
            if (createCode === 'auth/email-already-in-use') {
              setAuthError('Cédula o contraseña incorrectas. Verifica tus credenciales.');
            } else if (
              createCode === 'auth/operation-not-allowed' ||
              createCode === 'auth/configuration-not-found'
            ) {
              setEmailPasswordDisabled(true);
              setAuthError(
                'El método de inicio de sesión con contraseña aún no está activado en Firebase Authentication.'
              );
            } else {
              setAuthError('No fue posible iniciar sesión como administrador. Intenta de nuevo.');
            }
            return;
          }
        }

        if (
          code === 'auth/invalid-credential' ||
          code === 'auth/wrong-password' ||
          code === 'auth/user-not-found' ||
          code === 'auth/invalid-email'
        ) {
          setAuthError('Cédula o contraseña incorrectas. Verifica tus datos o regístrate primero.');
        } else if (code === 'auth/too-many-requests') {
          setAuthError(
            'Demasiados intentos fallidos. Espera unos minutos antes de volver a intentarlo.'
          );
        } else if (
          code === 'auth/operation-not-allowed' ||
          code === 'auth/configuration-not-found'
        ) {
          setEmailPasswordDisabled(true);
          setAuthError(
            'El método de inicio de sesión con contraseña aún no está activado en Firebase Authentication.'
          );
        } else if (code === 'auth/network-request-failed') {
          setAuthError('No hay conexión estable con el servidor. Verifica tu red e intenta de nuevo.');
        } else {
          setAuthError('No fue posible iniciar sesión en este momento. Intenta nuevamente.');
        }
      } finally {
        authOperationInFlightRef.current = false;
        setSigningIn(false);
      }
    },
    [signingIn, syncUserSession]
  );

  const registerWithCedula = useCallback(
    async (payload: RegisterCampusPayload) => {
      if (signingIn) return;
      const cedula = normalizeCedula(payload.cedula);
      const firstName = payload.firstName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
      const secondName = payload.secondName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
      const firstLastName = payload.firstLastName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
      const secondLastName = payload.secondLastName.trim().slice(0, BLUEPRINT_LIMITS.namePartMax);
      const phone = normalizePhone(payload.phone).trim();
      const contactEmail = payload.contactEmail.trim().toLowerCase();

      if (firstName.length < 2 || firstLastName.length < 2) {
        setAuthError('Ingresa tu primer nombre y primer apellido.');
        return;
      }
      if (!isValidCedula(cedula)) {
        setAuthError('Ingresa un número de cédula válido (entre 5 y 15 dígitos numéricos).');
        return;
      }
      if (cedula === PRIMARY_ADMIN_CEDULA) {
        setAuthError(
          'Esta cédula está reservada para la administración. Usa la pestaña "Iniciar sesión".'
        );
        return;
      }
      if (!isValidPhone(phone)) {
        setAuthError('Ingresa un número de teléfono válido (entre 7 y 20 dígitos).');
        return;
      }
      if (!isValidDateString(payload.birthDate) || !isValidDateString(payload.issueDate)) {
        setAuthError('Selecciona tu fecha de nacimiento y fecha de expedición de la cédula.');
        return;
      }
      if (!isValidContactEmail(contactEmail)) {
        setAuthError('Ingresa un correo electrónico válido.');
        return;
      }
      if (
        !isStrongPassword(payload.password) ||
        payload.password.length > BLUEPRINT_LIMITS.passwordMax
      ) {
        setAuthError(
          'La contraseña debe tener mínimo 8 caracteres, 1 mayúscula, 1 minúscula, 1 número y 1 carácter especial.'
        );
        return;
      }

      setSigningIn(true);
      setAuthError('');
      setRegistrationSuccess('');
      setEmailPasswordDisabled(false);
      authOperationInFlightRef.current = true;

      let createdUser: User | null = null;
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          cedulaToCampusEmail(cedula),
          payload.password
        );
        createdUser = cred.user;

        const fullName = composeFullName({
          firstName,
          secondName,
          firstLastName,
          secondLastName,
        });
        await updateProfile(cred.user, { displayName: fullName });

        await getOrCreateUserProfile(cred.user, false, {
          firstName,
          secondName,
          firstLastName,
          secondLastName,
          phone,
          birthDate: payload.birthDate,
          issueDate: payload.issueDate,
          contactEmail,
          program: 'Formación Continua',
        });

        authOperationInFlightRef.current = false;
        await syncUserSession(cred.user);
        setRegistrationSuccess(
          'Tu solicitud de registro fue enviada correctamente y quedó pendiente de aprobación por Administración.'
        );
      } catch (error: unknown) {
        const code = extractFirebaseAuthCode(error);
        if (createdUser) {
          try {
            await signOut(auth);
          } catch {
            // Ignore secondary sign-out errors
          }
        }
        if (code === 'auth/email-already-in-use') {
          setAuthError(
            'Esta cédula ya tiene una solicitud o cuenta registrada. Inicia sesión para ver tu estado.'
          );
        } else if (code === 'auth/weak-password') {
          setAuthError('La contraseña es muy débil. Usa al menos 6 caracteres seguros.');
        } else if (
          code === 'auth/operation-not-allowed' ||
          code === 'auth/configuration-not-found'
        ) {
          setEmailPasswordDisabled(true);
          setAuthError(
            'El registro con contraseña aún no está activado en Firebase Authentication.'
          );
        } else if (code === 'auth/too-many-requests') {
          setAuthError('Demasiados intentos recientes. Espera unos minutos e intenta de nuevo.');
        } else if (code === 'auth/network-request-failed') {
          setAuthError('No hay conexión estable con el servidor. Verifica tu red e intenta de nuevo.');
        } else {
          setAuthError('No fue posible enviar tu solicitud de registro en este momento.');
        }
      } finally {
        authOperationInFlightRef.current = false;
        setSigningIn(false);
      }
    },
    [signingIn, syncUserSession]
  );

  const enterTestMode = useCallback((role: TestModeRole) => {
    setAuthError('');
    setRegistrationSuccess('');
    setEmailPasswordDisabled(false);
    setSavedTestModeRole(role);
    setTestModeRole(role);
    setAuthReady(true);
  }, []);

  const logout = useCallback(async () => {
    setAuthError('');
    setRegistrationSuccess('');
    setEmailPasswordDisabled(false);
    if (testModeRole) {
      setSavedTestModeRole(null);
      setTestModeRole(null);
    }
    if (auth.currentUser) {
      await signOut(auth);
    }
  }, [testModeRole]);

  const refreshProfile = useCallback(async () => {
    if (testModeRole) {
      setTestProfileVersion((v) => v + 1);
      return;
    }
    if (!auth.currentUser) return;
    await syncUserSession(auth.currentUser);
  }, [syncUserSession, testModeRole]);

  const clearAuthMessages = useCallback(() => {
    setAuthError('');
    setRegistrationSuccess('');
    setEmailPasswordDisabled(false);
  }, []);

  const isTestMode = Boolean(testModeRole && !firebaseUser);
  void testProfileVersion;
  const effectiveProfile = isTestMode && testModeRole ? getTestProfile(testModeRole) : profile;
  const effectiveIsAdmin = isTestMode ? false : isAdmin;
  const isTeacher = Boolean(
    (isTestMode && testModeRole === 'teacher') || effectiveProfile?.role === 'teacher'
  );
  const isApproved = Boolean(
    isTestMode || effectiveIsAdmin || effectiveProfile?.accountStatus === 'approved'
  );

  return (
    <CampusAuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile: effectiveProfile,
        isAdmin: effectiveIsAdmin,
        isTeacher,
        isApproved,
        isTestMode,
        testModeRole: isTestMode ? testModeRole : null,
        signingIn,
        authError,
        registrationSuccess,
        emailPasswordDisabled,
        signInWithCedula,
        registerWithCedula,
        enterTestMode,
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
