import { deleteApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { initGlobalPlatformErrorTracking, reportPlatformError } from './errorTracker';

export const CAMPUS_EMAIL_DOMAIN = 'campus.fundacionulep.fun';
export const PRIMARY_ADMIN_CEDULA = '902050377';
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);

export async function createSecondaryTeacherAuthAccount(params: {
  cedula: string;
  password: string;
  displayName: string;
}): Promise<string> {
  const internalEmail = cedulaToCampusEmail(params.cedula);
  const secondaryAppName = `teacher-provisioner-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, internalEmail, params.password);
    if (params.displayName.trim()) {
      await updateProfile(cred.user, { displayName: params.displayName.trim().slice(0, 160) });
    }
    const uid = cred.user.uid;
    await signOut(secondaryAuth);
    return uid;
  } finally {
    try {
      await deleteApp(secondaryApp);
    } catch {
      // Ignore secondary app cleanup errors
    }
  }
}

export function normalizeCedula(raw: string): string {
  return raw.replace(/\D+/g, '').slice(0, 15);
}

export function isValidCedula(cedula: string): boolean {
  return /^[0-9]{5,15}$/.test(cedula);
}

export function normalizePhone(raw: string): string {
  return raw.replace(/[^0-9+\-\s]+/g, '').slice(0, 20);
}

export function isValidPhone(phone: string): boolean {
  const trimmed = phone.trim();
  return /^[0-9+\-\s]{7,20}$/.test(trimmed);
}

export function isValidDateString(dateVal: string): boolean {
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateVal);
}

export function isValidContactEmail(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length >= 5 && trimmed.length <= 160 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmed);
}

export interface PasswordPolicyChecks {
  minLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasSpecialChar: boolean;
  isValid: boolean;
}

export function evaluatePasswordPolicy(password: string): PasswordPolicyChecks {
  const minLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecialChar = /[^A-Za-z0-9]/.test(password);
  return {
    minLength,
    hasUppercase,
    hasLowercase,
    hasNumber,
    hasSpecialChar,
    isValid: minLength && hasUppercase && hasLowercase && hasNumber && hasSpecialChar,
  };
}

export function isStrongPassword(password: string): boolean {
  return evaluatePasswordPolicy(password).isValid;
}

export function cedulaToCampusEmail(cedula: string): string {
  return `${normalizeCedula(cedula)}@${CAMPUS_EMAIL_DOMAIN}`;
}

export function extractCedulaFromEmail(email: string | null | undefined): string {
  if (!email) return '';
  const lower = email.trim().toLowerCase();
  const suffix = `@${CAMPUS_EMAIL_DOMAIN}`;
  if (!lower.endsWith(suffix)) return '';
  const candidate = lower.slice(0, -suffix.length);
  return isValidCedula(candidate) ? candidate : '';
}

export function composeFullName(parts: {
  firstName: string;
  secondName: string;
  firstLastName: string;
  secondLastName: string;
}): string {
  return [parts.firstName, parts.secondName, parts.firstLastName, parts.secondLastName]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, 160);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  reportPlatformError({
    source: `Firestore (${operationType})`,
    message: errInfo.error,
    category: 'firestore',
    path: path ?? undefined,
  });
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return;
    } catch (error) {
      const isOfflineErr =
        error instanceof Error && error.message.includes('the client is offline');
      if (!isOfflineErr) {
        return;
      }
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }
      console.error('Please check your Firebase configuration.');
    }
  }
}

initGlobalPlatformErrorTracking();
void testConnection();
