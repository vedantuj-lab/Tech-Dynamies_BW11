import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase.ts';

export interface ProdUserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: string;
  orgId?: string;
  workerId?: string;
  status: string;
}

export interface ProdOrganization {
  orgId: string;
  name: string;
  category: string;
  gstinOrCin?: string;
  trustStatus: string;
  ownerUid: string;
  state?: string;
}

export interface ProdGrievance {
  grievanceId: string;
  workerOwnerUid: string;
  orgId: string;
  type: string;
  summary: string;
  status: string;
}

export async function ensureProdUserProfile(user: User): Promise<ProdUserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as ProdUserProfile;
    }
    const profile: ProdUserProfile = {
      uid: user.uid,
      email: user.email ?? 'unknown@niyamsetu.local',
      displayName: (user.displayName || user.email?.split('@')[0] || 'Site User').slice(0, 120),
      role: 'worker',
      status: 'active',
    };
    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listMyOrganizations(uid: string): Promise<ProdOrganization[]> {
  const path = 'organizations';
  try {
    const q = query(collection(db, path), where('ownerUid', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ProdOrganization);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function registerProdOrganization(params: {
  uid: string;
  name: string;
  category: 'infrastructure_owner' | 'principal_contractor' | 'subcontractor' | 'training_provider' | 'workforce_agency';
  gstinOrCin: string;
  state: string;
}): Promise<ProdOrganization> {
  const orgId = `org_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `organizations/${orgId}`;
  try {
    const payload = {
      orgId,
      name: params.name.trim().slice(0, 160),
      category: params.category,
      gstinOrCin: params.gstinOrCin.trim().slice(0, 32),
      trustStatus: 'pending_verification',
      ownerUid: params.uid,
      state: params.state.trim().slice(0, 80),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'organizations', orgId), payload);
    // Add owner membership subcollection record
    await setDoc(doc(db, 'organizations', orgId, 'members', params.uid), {
      uid: params.uid,
      orgId,
      role: params.category === 'training_provider' ? 'training_provider' : 'principal_contractor_admin',
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      orgId,
      name: payload.name,
      category: payload.category,
      gstinOrCin: payload.gstinOrCin,
      trustStatus: payload.trustStatus,
      ownerUid: payload.ownerUid,
      state: payload.state,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listMyGrievances(uid: string): Promise<ProdGrievance[]> {
  const path = 'grievances';
  try {
    const q = query(collection(db, path), where('workerOwnerUid', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ProdGrievance);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitProdGrievance(params: {
  uid: string;
  orgId: string;
  type: 'correction_request' | 'credential_dispute' | 'unauthorized_access_grievance' | 'erasure_request';
  summary: string;
}): Promise<ProdGrievance> {
  const grievanceId = `grv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `grievances/${grievanceId}`;
  try {
    const payload = {
      grievanceId,
      workerOwnerUid: params.uid,
      orgId: params.orgId,
      type: params.type,
      summary: params.summary.trim().slice(0, 600),
      status: 'submitted',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'grievances', grievanceId), payload);
    return {
      grievanceId,
      workerOwnerUid: params.uid,
      orgId: params.orgId,
      type: params.type,
      summary: payload.summary,
      status: 'submitted',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMyDisplayName(uid: string, displayName: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: displayName.trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
