// Thin Firestore helpers — typed CRUD wrappers to avoid duplicate code.

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  type DocumentData,
  type QueryConstraint,
  type WithFieldValue,
} from 'firebase/firestore';
import { db } from './config';

function ensureDb() {
  if (!db) {
    throw new Error(
      'Firestore is not initialized. Check VITE_FIREBASE_* env vars.'
    );
  }
  return db;
}

export async function getDocById<T = DocumentData>(
  path: string,
  id: string
): Promise<T | null> {
  const snap = await getDoc(doc(ensureDb(), path, id));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as T) : null;
}

export async function setDocById<T extends DocumentData>(
  path: string,
  id: string,
  data: WithFieldValue<T>,
  merge = true
): Promise<void> {
  await setDoc(doc(ensureDb(), path, id), data, { merge });
}

export async function updateDocById(
  path: string,
  id: string,
  data: Record<string, unknown>
): Promise<void> {
  await updateDoc(doc(ensureDb(), path, id), data);
}

export async function deleteDocById(path: string, id: string): Promise<void> {
  await deleteDoc(doc(ensureDb(), path, id));
}

export async function queryCollection<T = DocumentData>(
  path: string,
  ...constraints: QueryConstraint[]
): Promise<T[]> {
  const q = constraints.length
    ? query(collection(ensureDb(), path), ...constraints)
    : query(collection(ensureDb(), path));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
}

export { where };
