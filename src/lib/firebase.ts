import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import appletConfig from '../../firebase-applet-config.json';

interface ResolvedFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
}

const envApiKey = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined;

const useEnvConfig =
  Boolean(envApiKey) &&
  envApiKey !== 'YOUR_FIREBASE_API_KEY' &&
  Boolean(envProjectId) &&
  envProjectId !== 'YOUR_PROJECT_ID';

export const resolvedFirebaseConfig: ResolvedFirebaseConfig = useEnvConfig
  ? {
      apiKey: envApiKey!,
      authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string) || '',
      projectId: envProjectId!,
      storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string) || '',
      messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string) || '',
      appId: (import.meta.env.VITE_FIREBASE_APP_ID as string) || '',
      firestoreDatabaseId:
        (import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID as string) || '(default)',
    }
  : {
      apiKey: appletConfig.apiKey || '',
      authDomain: appletConfig.authDomain || '',
      projectId: appletConfig.projectId || '',
      storageBucket: appletConfig.storageBucket || '',
      messagingSenderId: appletConfig.messagingSenderId || '',
      appId: appletConfig.appId || '',
      firestoreDatabaseId: appletConfig.firestoreDatabaseId || '(default)',
    };

export const isFirebaseConfigured = Boolean(
  resolvedFirebaseConfig.apiKey &&
    resolvedFirebaseConfig.projectId &&
    resolvedFirebaseConfig.appId &&
    resolvedFirebaseConfig.projectId !== 'remixed-project-id' &&
    resolvedFirebaseConfig.projectId !== 'YOUR_PROJECT_ID'
);

export const BOOTSTRAPPED_ADMIN_EMAIL = 'abhishekgutte99@gmail.com';
export const BOOTSTRAPPED_ADMIN_UID = (import.meta.env.VITE_BOOTSTRAP_ADMIN_UID as string | undefined)?.trim() || '';

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let storageInstance: FirebaseStorage | null = null;

if (isFirebaseConfigured) {
  appInstance = initializeApp({
    apiKey: resolvedFirebaseConfig.apiKey,
    authDomain: resolvedFirebaseConfig.authDomain,
    projectId: resolvedFirebaseConfig.projectId,
    storageBucket: resolvedFirebaseConfig.storageBucket,
    messagingSenderId: resolvedFirebaseConfig.messagingSenderId,
    appId: resolvedFirebaseConfig.appId,
  });
  authInstance = getAuth(appInstance);
  dbInstance =
    resolvedFirebaseConfig.firestoreDatabaseId &&
    resolvedFirebaseConfig.firestoreDatabaseId !== '(default)'
      ? getFirestore(appInstance, resolvedFirebaseConfig.firestoreDatabaseId)
      : getFirestore(appInstance);
  storageInstance = getStorage(appInstance);
}

export const app = appInstance as FirebaseApp;
export const auth = authInstance as Auth;
export const db = dbInstance as Firestore;
export const storage = storageInstance as FirebaseStorage;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
  const currentUser = authInstance?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function extractFriendlyErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return 'An unexpected network or database error occurred.';
  try {
    const parsed = JSON.parse(error.message) as Partial<FirestoreErrorInfo>;
    if (parsed.error) {
      if (parsed.error.includes('Quota exceeded')) {
        return 'Daily Firestore free-tier quota exceeded. Quota resets at midnight Pacific time.';
      }
      if (parsed.error.includes('Missing or insufficient permissions')) {
        return 'You do not have permission to perform this action.';
      }
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return error.message;
}

async function testConnection() {
  if (!dbInstance) return;
  try {
    await getDocFromServer(doc(dbInstance, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
