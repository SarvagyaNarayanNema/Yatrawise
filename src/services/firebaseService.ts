import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  type Firestore,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { SavedTripRecord } from '../types/travel';

const LOCAL_TRIPS_KEY = 'yatra_wise_saved_trips_v1';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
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

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    // Force long-polling so proxies, VPNs, and sandboxed iframes do not buffer
    // WebChannel streams for 10s and trigger false "client is offline" timeouts.
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 15 },
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      // Retry once after a brief delay in case initial transport warm-up timed out
      try {
        await new Promise((resolve) => setTimeout(resolve, 800));
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (retryError) {
        if (
          retryError instanceof Error &&
          retryError.message.includes('the client is offline')
        ) {
          console.error('Please check your Firebase configuration.');
        }
      }
    }
  }
}

if (typeof window !== 'undefined') {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    window.addEventListener(
      'online',
      () => {
        void testConnection();
      },
      { once: true }
    );
  } else {
    void testConnection();
  }
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  const user = result.user;
  if (user.emailVerified) {
    const userRef = doc(db, 'users', user.uid);
    const cleanName = (user.displayName || 'Yatra Wise Traveller').slice(0, 120);
    try {
      const existingSnap = await getDoc(userRef);
      if (!existingSnap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          displayName: cleanName,
          email: (user.email || '').slice(0, 180),
          homeCity: 'Delhi',
          defaultCurrency: 'INR',
          preferredStyle: 'comfort',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(userRef, {
          displayName: cleanName,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Safe fallback if profile rules reject partial update
    }
  }
  return user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function loadLocalTrips(): SavedTripRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_TRIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistLocalTrips(trips: SavedTripRecord[]): void {
  try {
    window.localStorage.setItem(LOCAL_TRIPS_KEY, JSON.stringify(trips));
  } catch {
    // Storage quota full or unavailable
  }
}

export async function fetchUserTrips(user: User | null): Promise<SavedTripRecord[]> {
  const localTrips = loadLocalTrips();
  if (!user) {
    return localTrips;
  }

  const path = 'trips';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', user.uid),
      orderBy('updatedAt', 'desc')
    );
    const snap = await getDocs(q);
    const cloudTrips: SavedTripRecord[] = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const snapItin = d.itinerarySnapshot as
        | (SavedTripRecord['itinerary'] & {
            interests?: SavedTripRecord['interests'];
            decisionSnapshot?: SavedTripRecord['decisionSnapshot'];
          })
        | undefined;
      return {
        tripId: String(d.tripId || docSnap.id),
        ownerId: String(d.ownerId),
        title: String(d.title || 'Saved Trip'),
        destinationId: String(d.destinationId),
        destinationName: String(d.destinationName),
        originCity: String(d.originCity || 'Delhi'),
        startDate: String(d.startDate || ''),
        days: Number(d.days || 3),
        travellers: Number(d.travellers || 2),
        budgetTotal: Number(d.budgetTotal || 15000),
        estimatedTotal: Number(d.estimatedTotal || 12000),
        budgetStatus: (d.budgetStatus as SavedTripRecord['budgetStatus']) || 'within_budget',
        accommodationId: String(d.accommodationId || ''),
        transportMode: (d.transportMode as SavedTripRecord['transportMode']) || 'train',
        travelStyle: (d.travelStyle as SavedTripRecord['travelStyle']) || 'comfort',
        interests: Array.isArray(snapItin?.interests)
          ? snapItin.interests
          : ['Heritage'],
        notes: String(d.notes || ''),
        itinerary: snapItin ?? {
          destinationId: String(d.destinationId),
          destinationName: String(d.destinationName),
          dataLevel: 1,
          isProvisionalOutline: true,
          days: [],
          includedAttractionIds: [],
          validationChecks: [],
        },
        groupMemberNames: Array.isArray(d.groupMemberNames) ? d.groupMemberNames : [],
        expenses: [],
        status: (d.status as SavedTripRecord['status']) || 'planned',
        storageSource: 'firestore',
        createdAtIso: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : new Date().toISOString(),
        updatedAtIso: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : new Date().toISOString(),
        decisionSnapshot: snapItin?.decisionSnapshot,
      };
    });

    // Merge unique local trips not yet synced to cloud
    const cloudIds = new Set(cloudTrips.map((t) => t.tripId));
    return [...cloudTrips, ...localTrips.filter((t) => !cloudIds.has(t.tripId))];
  } catch (error) {
    console.warn('Cloud trip fetch fell back to local storage:', error);
    return localTrips;
  }
}

export async function saveTripRecord(
  trip: SavedTripRecord,
  user: User | null
): Promise<SavedTripRecord> {
  const sanitizedId = trip.tripId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `trip-${Date.now()}`;
  const nowIso = new Date().toISOString();

  // Always save to local storage immediately for resilient offline/guest persistence
  const localRecord: SavedTripRecord = {
    ...trip,
    tripId: sanitizedId,
    ownerId: user ? user.uid : 'local-traveller',
    updatedAtIso: nowIso,
    storageSource: user ? 'firestore' : 'local',
  };

  const existingLocal = loadLocalTrips().filter((t) => t.tripId !== sanitizedId);
  persistLocalTrips([localRecord, ...existingLocal]);

  if (!user || !user.emailVerified) {
    return { ...localRecord, storageSource: 'local' };
  }

  const docPath = `trips/${sanitizedId}`;
  try {
    const cleanGroupNames = (trip.groupMemberNames || [])
      .map((n) => n.trim().slice(0, 80))
      .filter(Boolean)
      .slice(0, 10);

    const tripRef = doc(db, 'trips', sanitizedId);
    const mutableFields = {
      title: trip.title.trim().slice(0, 140),
      startDate: trip.startDate.slice(0, 20),
      days: Math.min(Math.max(Math.round(trip.days), 1), 14),
      travellers: Math.min(Math.max(Math.round(trip.travellers), 1), 20),
      budgetTotal: Math.min(Math.max(Number(trip.budgetTotal), 100), 10000000),
      estimatedTotal: Math.min(Math.max(Number(trip.estimatedTotal), 0), 10000000),
      budgetStatus: trip.budgetStatus,
      accommodationId: trip.accommodationId.slice(0, 64),
      transportMode: trip.transportMode,
      travelStyle: trip.travelStyle,
      notes: trip.notes.slice(0, 1500),
      itinerarySnapshot: {
        ...trip.itinerary,
        interests: trip.interests,
        ...(trip.decisionSnapshot ? { decisionSnapshot: trip.decisionSnapshot } : {}),
      },
      groupMemberNames: cleanGroupNames,
      status: trip.status === 'archived' ? 'planned' : trip.status,
      updatedAt: serverTimestamp(),
    };

    if (trip.storageSource === 'firestore') {
      try {
        await updateDoc(tripRef, mutableFields);
        return localRecord;
      } catch (updateErr) {
        const code = (updateErr as { code?: string })?.code;
        if (code !== 'not-found') {
          throw updateErr;
        }
      }
    }

    await setDoc(tripRef, {
      tripId: sanitizedId,
      ownerId: user.uid,
      destinationId: trip.destinationId.slice(0, 64),
      destinationName: trip.destinationName.slice(0, 100),
      originCity: trip.originCity.slice(0, 80),
      ...mutableFields,
      createdAt: serverTimestamp(),
    });
    return localRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteTripRecord(tripId: string, user: User | null): Promise<void> {
  const remaining = loadLocalTrips().filter((t) => t.tripId !== tripId);
  persistLocalTrips(remaining);

  if (user && user.emailVerified) {
    const docPath = `trips/${tripId}`;
    try {
      await deleteDoc(doc(db, 'trips', tripId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
  }
}
