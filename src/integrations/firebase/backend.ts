/* eslint-disable @typescript-eslint/no-explicit-any */
// Firestore-backed data layer.
//
// This replaces the old Supabase client. It exposes a small query-builder
// (`backend.from('orders').select(...).eq(...)`), realtime channels, file
// storage and `rpc` helpers, all implemented on top of Firebase (Firestore +
// Firebase Auth). Table names map to Firestore collections of the same name,
// except:
//   - `profiles`   -> `users` collection (doc id = Firebase uid), with
//                     snake_case <-> camelCase field mapping.
//   - `user_roles` -> virtual view over `users.role` + `admins/{uid}`.
//
// Files (images) are compressed in the browser and stored as data URLs inside
// the Firestore documents that reference them (no Firebase Storage needed).

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query as fsQuery,
  where,
  onSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from './config';

// ---------------------------------------------------------------------------
// Session context (set by AuthProvider)
// ---------------------------------------------------------------------------

type Ctx = { uid: string | null; role: string | null };
const ctx: Ctx = { uid: null, role: null };

export function setBackendContext(uid: string | null, role: string | null) {
  ctx.uid = uid;
  ctx.role = role;
}

// ---------------------------------------------------------------------------
// Table configuration
// ---------------------------------------------------------------------------

interface TableCfg {
  coll: string;
  /** Firestore doc id is the value of this field (instead of an auto id). */
  keyField?: string;
  /** Per-role field that must equal the current uid (keeps queries inside the security rules). */
  scope?: Partial<Record<'advocate' | 'clerk', string>>;
  profile?: boolean;
  roles?: boolean;
  defaults?: Record<string, unknown>;
}

const TABLES: Record<string, TableCfg> = {
  profiles: { coll: 'users', keyField: 'user_id', profile: true },
  user_roles: { coll: 'users', keyField: 'user_id', roles: true },
  orders: {
    coll: 'orders',
    scope: { advocate: 'advocate_id', clerk: 'clerk_id' },
    defaults: { is_urgent: false, clerk_payment_received: false, clerk_id: null, commission: 0 },
  },
  advocate_payment_proofs: { coll: 'advocate_payment_proofs', scope: { advocate: 'uploaded_by' } },
  order_proofs: { coll: 'order_proofs', scope: { advocate: 'advocate_id', clerk: 'clerk_id' } },
  notifications: { coll: 'notifications', defaults: { is_read: false, data: {} } },
  payment_settings: { coll: 'payment_settings', keyField: 'setting_key' },
  clerk_payment_details: { coll: 'clerk_payment_details', keyField: 'clerk_id' },
  courts: { coll: 'courts', defaults: { is_active: true } },
  work_types: { coll: 'work_types', defaults: { is_active: true } },
  ticket_categories: { coll: 'ticket_categories', defaults: { is_active: true } },
  support_tickets: { coll: 'support_tickets' },
  ticket_replies: { coll: 'ticket_replies' },
  refund_requests: { coll: 'refund_requests' },
};

// Relation shortcuts used in select strings, e.g. `court:courts(name)`.
// The foreign key is always `<alias>_id` on the parent row.
function cfgOf(table: string): TableCfg {
  return TABLES[table] ?? { coll: table };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function ensureDb() {
  if (!db) throw new Error('Firestore is not initialized. Check VITE_FIREBASE_* env vars.');
  return db;
}

const toSnake = (s: string) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toCamel = (s: string) => s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

const PROFILE_FIELD_TO_DOC: Record<string, string> = {
  user_id: 'uid',
  phone_number: 'mobileNumber',
};
const PROFILE_DOC_TO_FIELD: Record<string, string> = {
  uid: 'user_id',
  mobileNumber: 'phone_number',
};

function tsToIso(v: any): any {
  if (v && typeof v === 'object' && typeof v.toDate === 'function') {
    try { return v.toDate().toISOString(); } catch { return null; }
  }
  return v;
}

function profileDocToRow(id: string, data: Record<string, any>) {
  const row: Record<string, any> = { id, user_id: id };
  for (const [k, v] of Object.entries(data)) {
    const key = PROFILE_DOC_TO_FIELD[k] ?? toSnake(k);
    row[key] = tsToIso(v);
  }
  row.id = id;
  row.user_id = id;
  if (!row.verification_status) row.verification_status = 'pending';
  if (row.first_order_discount_used == null) row.first_order_discount_used = false;
  if (!row.created_at) row.created_at = row.updated_at || null;
  return row;
}

function profileRowToDoc(updates: Record<string, any>) {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(updates)) {
    if (k === 'id' || k === 'created_at' || k === 'updated_at') continue;
    out[PROFILE_FIELD_TO_DOC[k] ?? toCamel(k)] = v;
  }
  return out;
}

function clean(value: any): any {
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object' && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue;
      out[k] = clean(v);
    }
    return out;
  }
  return value;
}

function newId(): string {
  return doc(collection(ensureDb(), '_ids')).id;
}

function nowIso() {
  return new Date().toISOString();
}

type Row = Record<string, any>;

function docToRow(table: string, id: string, data: Record<string, any>): Row {
  const cfg = cfgOf(table);
  if (cfg.profile) return profileDocToRow(id, data);
  if (cfg.roles) return { id, user_id: id, role: data.role ?? null, created_at: tsToIso(data.createdAt) ?? null };
  const row: Row = { ...data, id };
  for (const k of Object.keys(row)) row[k] = tsToIso(row[k]);
  return row;
}

// ---------------------------------------------------------------------------
// Notifications (replaces the old database triggers)
// ---------------------------------------------------------------------------

async function writeNotification(userId: string | null | undefined, type: string, title: string, message: string, data: Row = {}) {
  if (!userId) return;
  try {
    const id = newId();
    await setDoc(doc(ensureDb(), 'notifications', id), clean({
      user_id: userId,
      type,
      title,
      message,
      data,
      is_read: false,
      created_at: nowIso(),
    }));
  } catch (e) {
    console.warn('[notify] could not write notification', e);
  }
}

async function notifyAdmins(type: string, title: string, message: string, data: Row = {}) {
  try {
    const snap = await getDocs(collection(ensureDb(), 'adminDirectory'));
    await Promise.all(snap.docs.map((d) => writeNotification(d.id, type, title, message, data)));
  } catch (e) {
    console.warn('[notify] could not notify admins', e);
  }
}

/** Lets other modules send one notification (used by the invite/reward screens). */
export const notifyUser = writeNotification;

/**
 * Invite programme: when the payment of an invited advocate's order is verified for the first time,
 * tell the inviter and the admins that a reward is due. Runs once per invited user.
 */
async function referralOnPaymentVerified(order: Row) {
  try {
    const database = ensureDb();
    const inviteeRef = doc(database, 'users', order.advocate_id);
    const inviteeSnap = await getDoc(inviteeRef);
    const invitee = inviteeSnap.data() as Row | undefined;
    if (!invitee?.referredBy || invitee.referralNotified) return;

    const found = await getDocs(fsQuery(collection(database, 'users'), where('referralCode', '==', invitee.referredBy)));
    const inviterDoc = found.docs[0];
    // Mark first, so a second verification of another order never notifies again
    await setDoc(inviteeRef, { referralNotified: true }, { merge: true });
    if (!inviterDoc || inviterDoc.id === order.advocate_id) return;

    const who = invitee.fullName || 'Your invited colleague';
    const data = { code: invitee.referredBy, invitee_id: order.advocate_id };
    await writeNotification(
      inviterDoc.id, 'referral_success', 'Your invite worked!',
      `${who} placed an order and the payment is verified. Contact the Adv Sewa team with your code ${invitee.referredBy} to get your reward.`,
      data,
    );
    await notifyAdmins(
      'referral_due', 'Referral reward due',
      `${(inviterDoc.data() as Row).fullName || 'A user'} invited ${who} (code ${invitee.referredBy}). Check Setup > Invites.`,
      data,
    );
  } catch (e) {
    console.warn('[referral] could not send invite notifications', e);
  }
}

/** Registers the signed-in admin so other users' actions can notify them. */
export async function registerAdminDirectory(uid: string) {
  try {
    await setDoc(doc(ensureDb(), 'adminDirectory', uid), { uid, updated_at: nowIso() }, { merge: true });
  } catch (e) {
    console.warn('[admin] could not register admin directory entry', e);
  }
}

async function orderWorkflowNotify(op: 'insert' | 'update', neu: Row, old?: Row) {
  const label = neu.order_number || neu.id;
  const data = { order_id: neu.id, order_number: label, status: neu.status };

  if (op === 'insert') {
    if (!(Number(neu.price) > 0)) {
      await notifyAdmins('order_submitted', 'Quote needed', 'An advocate asked for a price on custom work. Please call and set the price.', data);
      await writeNotification(neu.advocate_id, 'order_submitted', 'Quote Requested', 'Our team will share the price with you shortly.', data);
      return;
    }
    await notifyAdmins('order_submitted', 'New Order Received', 'A new order is waiting for review.', data);
    await writeNotification(neu.advocate_id, 'order_submitted', 'Order Submitted', 'Your order has been submitted successfully.', data);
    return;
  }
  if (!old) return;

  if (!(Number(old.price) > 0) && Number(neu.price) > 0 && neu.status === 'payment_pending') {
    await writeNotification(neu.advocate_id, 'quote_ready', 'Your quote is ready', `Your quote is ready: ₹${Number(neu.price)}. Please pay to start.`, data);
  }

  if ((neu.clerk_id ?? null) !== (old.clerk_id ?? null)) {
    if (old.clerk_id) {
      await writeNotification(old.clerk_id, 'task_reassigned', 'Task Reassigned', 'This task has been reassigned.', data);
    }
    if (neu.clerk_id) {
      await writeNotification(neu.clerk_id, 'new_task_assigned', 'New Task Assigned', 'A new task has been assigned to you.', data);
      await writeNotification(neu.advocate_id, 'clerk_assigned', 'Clerk Assigned', 'A clerk has been assigned to your order.', data);
    }
  }

  if (neu.status !== old.status) {
    switch (neu.status) {
      case 'payment_verified':
        await writeNotification(neu.advocate_id, 'payment_verified', 'Payment Accepted', 'Your payment has been verified. Your order is active now.', data);
        await referralOnPaymentVerified(neu);
        break;
      case 'payment_failed':
        await writeNotification(neu.advocate_id, 'payment_failed', 'Payment Needs Attention', 'Your payment proof could not be verified. Please upload a valid proof again.', data);
        break;
      case 'clerk_assigned':
        // Clerk/advocate were already notified above when clerk_id changed.
        if (neu.clerk_id && (neu.clerk_id ?? null) === (old.clerk_id ?? null)) {
          await writeNotification(neu.clerk_id, 'new_task_assigned', 'New Task Assigned', 'A task has been assigned to you.', data);
          await writeNotification(neu.advocate_id, 'clerk_assigned', 'Clerk Assigned', 'A clerk has been assigned to your order.', data);
        }
        break;
      case 'work_in_progress':
        await writeNotification(neu.advocate_id, 'order_updated', 'Order Updated', 'Work has started on your order.', data);
        break;
      case 'work_completed':
        await writeNotification(neu.advocate_id, 'order_completed', 'Order Completed', 'Work proof has been uploaded for your review.', data);
        await notifyAdmins('order_completed', 'Order Completed', 'A clerk has completed an order.', data);
        break;
      case 'under_review':
        await writeNotification(neu.advocate_id, 'order_updated', 'Order Under Review', 'Your order is ready for review.', data);
        break;
      case 'order_closed':
        await writeNotification(neu.advocate_id, 'order_closed', 'Order Closed', 'Your order has been closed.', data);
        if (neu.clerk_id) await writeNotification(neu.clerk_id, 'task_updated', 'Task Closed', 'The assigned task has been closed.', data);
        await notifyAdmins('order_closed', 'Order Closed', 'An order has been closed.', data);
        break;
      case 'order_cancelled':
        await writeNotification(neu.advocate_id, 'order_cancelled', 'Order Cancelled', 'Your order has been cancelled.', data);
        if (neu.clerk_id) await writeNotification(neu.clerk_id, 'task_updated', 'Task Cancelled', 'An assigned task has been cancelled.', data);
        await notifyAdmins('order_cancelled', 'Order Cancelled', 'An order has been cancelled.', data);
        break;
      case 'refund_pending':
        await notifyAdmins('refund_request_received', 'Refund Request Received', 'A refund request needs review.', data);
        break;
      case 'refund_approved':
        await writeNotification(neu.advocate_id, 'refund_approved', 'Refund Approved', 'Your refund request has been approved.', data);
        break;
      case 'refund_rejected':
        await writeNotification(neu.advocate_id, 'refund_rejected', 'Refund Rejected', 'Your refund request was rejected. Your order is active again.', data);
        break;
      case 'payment_initiated':
        if (neu.clerk_id) await writeNotification(neu.clerk_id, 'payment_updated', 'Payment Initiated', 'Your payment has been initiated by Admin.', data);
        break;
      case 'payment_received':
        if (neu.clerk_id) await writeNotification(neu.clerk_id, 'payment_updated', 'Payment Received', 'Your payment has been marked as received.', data);
        break;
      case 'refunded':
        await writeNotification(neu.advocate_id, 'refund_completed', 'Refund Completed', 'Your refund has been marked as completed.', data);
        break;
      default:
        if (neu.clerk_id && ['assigned', 'in_process', 'proof_uploaded', 'completed'].includes(neu.status)) {
          await writeNotification(neu.clerk_id, 'task_updated', 'Task Updated', 'Your assigned task has been updated.', data);
        }
    }
  }

  if (neu.clerk_payment_received && !old.clerk_payment_received && neu.clerk_id) {
    await writeNotification(neu.clerk_id, 'payment_updated', 'Payment Received', 'Admin has marked your payment as received.', data);
  }
  if (neu.admin_payment_proof_url && neu.admin_payment_proof_url !== old.admin_payment_proof_url && neu.clerk_id) {
    await writeNotification(neu.clerk_id, 'payment_updated', 'Payment Proof Uploaded', 'Admin has uploaded your payment proof.', data);
  }
}

// ---------------------------------------------------------------------------
// Query execution
// ---------------------------------------------------------------------------

type Filter = { col: string; op: 'eq' | 'neq' | 'in' | 'is' | 'gt' | 'gte' | 'lt' | 'lte'; val: any };

function matches(row: Row, f: Filter): boolean {
  const v = row[f.col];
  switch (f.op) {
    case 'eq': return v === f.val || (v == null && f.val == null);
    case 'neq': return v !== f.val;
    case 'in': return Array.isArray(f.val) && f.val.includes(v);
    case 'is': return (v ?? null) === f.val;
    case 'gt': return v > f.val;
    case 'gte': return v >= f.val;
    case 'lt': return v < f.val;
    case 'lte': return v <= f.val;
  }
}

function scopeFor(table: string, filters: Filter[]): Filter | null {
  const cfg = cfgOf(table);
  if (!cfg.scope || !ctx.uid) return null;
  const field = ctx.role === 'advocate' ? cfg.scope.advocate : ctx.role === 'clerk' ? cfg.scope.clerk : undefined;
  if (!field) return null;
  if (filters.some((f) => f.col === field && f.op === 'eq')) return null;
  return { col: field, op: 'eq', val: ctx.uid };
}

/** Fetch raw rows (with Firestore refs) matching the filters. */
async function fetchRows(table: string, filters: Filter[]): Promise<Row[]> {
  const cfg = cfgOf(table);
  const database = ensureDb();

  // Virtual roles view
  if (cfg.roles) return fetchRoles(filters);

  const keyField = cfg.keyField ?? 'id';
  const keyEq = filters.find((f) => f.col === keyField && f.op === 'eq') ?? filters.find((f) => f.col === 'id' && f.op === 'eq');
  const keyIn = filters.find((f) => (f.col === keyField || f.col === 'id') && f.op === 'in');

  let rows: Row[] = [];
  if (keyEq && keyEq.val != null) {
    const snap = await getDoc(doc(database, cfg.coll, String(keyEq.val)));
    if (snap.exists()) rows = [docToRow(table, snap.id, snap.data())];
  } else if (keyIn) {
    const ids: string[] = (keyIn.val || []).map(String);
    const snaps = await Promise.all(ids.map((id) => getDoc(doc(database, cfg.coll, id)).catch(() => null)));
    rows = snaps.filter((s) => s && s.exists()).map((s) => docToRow(table, s!.id, s!.data()!));
  } else {
    const constraints: any[] = [];
    const serverFilters = [...filters];
    const scoped = scopeFor(table, filters);
    if (scoped) serverFilters.push(scoped);
    for (const f of serverFilters) {
      const field = cfg.profile ? (PROFILE_FIELD_TO_DOC[f.col] ?? toCamel(f.col)) : f.col;
      // Only equality filters go to Firestore (no composite indexes needed);
      // everything else is applied in memory below.
      if (f.op === 'eq' && f.val !== undefined) constraints.push(where(field, '==', f.val));
    }
    const ref = collection(database, cfg.coll);
    const snap = await getDocs(constraints.length ? fsQuery(ref, ...constraints) : ref);
    rows = snap.docs.map((d) => docToRow(table, d.id, d.data()));
  }
  return rows.filter((r) => filters.every((f) => matches(r, f)));
}

async function fetchRoles(filters: Filter[]): Promise<Row[]> {
  const database = ensureDb();
  const idFilter = filters.find((f) => (f.col === 'user_id' || f.col === 'id') && f.op === 'eq');
  let rows: Row[] = [];

  const adminIds = new Set<string>();
  try {
    const admins = await getDocs(collection(database, 'adminDirectory'));
    admins.docs.forEach((d) => adminIds.add(d.id));
  } catch { /* not readable for non-admins */ }

  if (idFilter) {
    const uid = String(idFilter.val);
    let isAdmin = adminIds.has(uid);
    if (!isAdmin) {
      try { isAdmin = (await getDoc(doc(database, 'admins', uid))).exists(); } catch { /* ignore */ }
    }
    if (isAdmin) {
      rows = [{ id: uid, user_id: uid, role: 'admin' }];
    } else {
      const snap = await getDoc(doc(database, 'users', uid));
      if (snap.exists() && snap.data().role) rows = [{ id: uid, user_id: uid, role: snap.data().role }];
    }
  } else {
    const snap = await getDocs(collection(database, 'users'));
    rows = snap.docs.filter((d) => d.data().role).map((d) => ({ id: d.id, user_id: d.id, role: d.data().role }));
    adminIds.forEach((id) => { if (!rows.some((r) => r.user_id === id)) rows.push({ id, user_id: id, role: 'admin' }); });
  }
  return rows.filter((r) => filters.every((f) => matches(r, f)));
}

async function attachRelations(rows: Row[], selectStr: string): Promise<Row[]> {
  const re = /(\w+):(\w+)\(([^)]*)\)/g;
  const rels: { alias: string; table: string }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(selectStr)) !== null) rels.push({ alias: m[1], table: m[2] });
  if (!rels.length || !rows.length) return rows;

  const database = ensureDb();
  const cache = new Map<string, Row | null>();
  const load = async (table: string, id: string) => {
    const key = `${table}/${id}`;
    if (cache.has(key)) return cache.get(key)!;
    let row: Row | null = null;
    try {
      const snap = await getDoc(doc(database, cfgOf(table).coll, id));
      row = snap.exists() ? docToRow(table, snap.id, snap.data()) : null;
    } catch { row = null; }
    cache.set(key, row);
    return row;
  };
  for (const row of rows) {
    for (const rel of rels) {
      const fk = row[`${rel.alias}_id`];
      row[rel.alias] = fk ? await load(rel.table, String(fk)) : null;
    }
  }
  return rows;
}

function sortRows(rows: Row[], orders: { col: string; ascending: boolean }[]) {
  if (!orders.length) return rows;
  return [...rows].sort((a, b) => {
    for (const o of orders) {
      const av = a[o.col];
      const bv = b[o.col];
      if (av === bv) continue;
      if (av == null) return o.ascending ? -1 : 1;
      if (bv == null) return o.ascending ? 1 : -1;
      const res = av < bv ? -1 : 1;
      return o.ascending ? res : -res;
    }
    return 0;
  });
}

// ---------------------------------------------------------------------------
// Query builder
// ---------------------------------------------------------------------------

interface Result<T = any> {
  data: T;
  error: { message: string; code?: string } | null;
  count?: number | null;
}

class QueryBuilder implements PromiseLike<Result> {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private filters: Filter[] = [];
  private orders: { col: string; ascending: boolean }[] = [];
  private limitN: number | null = null;
  private selectStr = '*';
  private wantCount = false;
  private head = false;
  private returning = false;
  private payload: any = null;
  private mode: 'many' | 'single' | 'maybeSingle' = 'many';

  constructor(private table: string) {}

  select(cols = '*', opts?: { count?: string; head?: boolean }) {
    this.selectStr = cols;
    if (this.op !== 'select') this.returning = true;
    if (opts?.count) this.wantCount = true;
    if (opts?.head) this.head = true;
    return this;
  }
  insert(payload: any) { this.op = 'insert'; this.payload = payload; return this; }
  update(payload: any) { this.op = 'update'; this.payload = payload; return this; }
  delete() { this.op = 'delete'; return this; }

  eq(col: string, val: any) { this.filters.push({ col, op: 'eq', val }); return this; }
  neq(col: string, val: any) { this.filters.push({ col, op: 'neq', val }); return this; }
  in(col: string, val: any[]) { this.filters.push({ col, op: 'in', val }); return this; }
  is(col: string, val: any) { this.filters.push({ col, op: 'is', val }); return this; }
  gt(col: string, val: any) { this.filters.push({ col, op: 'gt', val }); return this; }
  gte(col: string, val: any) { this.filters.push({ col, op: 'gte', val }); return this; }
  lt(col: string, val: any) { this.filters.push({ col, op: 'lt', val }); return this; }
  lte(col: string, val: any) { this.filters.push({ col, op: 'lte', val }); return this; }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push({ col, ascending: opts?.ascending !== false });
    return this;
  }
  limit(n: number) { this.limitN = n; return this; }
  single() { this.mode = 'single'; return this; }
  maybeSingle() { this.mode = 'maybeSingle'; return this; }

  then<T1 = Result, T2 = never>(
    onfulfilled?: ((value: Result) => T1 | PromiseLike<T1>) | null,
    onrejected?: ((reason: any) => T2 | PromiseLike<T2>) | null,
  ): Promise<T1 | T2> {
    return this.run().then(onfulfilled, onrejected);
  }

  private shape(rows: Row[], count: number | null): Result {
    if (this.mode === 'single') {
      if (rows.length !== 1) {
        return { data: null, error: { message: rows.length === 0 ? 'No rows found' : 'Multiple rows found', code: 'PGRST116' }, count };
      }
      return { data: rows[0], error: null, count };
    }
    if (this.mode === 'maybeSingle') {
      return { data: rows[0] ?? null, error: null, count };
    }
    return { data: rows, error: null, count };
  }

  private async run(): Promise<Result> {
    try {
      switch (this.op) {
        case 'select': return await this.runSelect();
        case 'insert': return await this.runInsert();
        case 'update': return await this.runUpdate();
        case 'delete': return await this.runDelete();
      }
    } catch (e: any) {
      const message = e?.message || 'Request failed';
      return { data: null, error: { message, code: e?.code }, count: null };
    }
  }

  private async runSelect(): Promise<Result> {
    let rows = await fetchRows(this.table, this.filters);
    rows = sortRows(rows, this.orders);
    if (this.limitN != null) rows = rows.slice(0, this.limitN);
    const count = this.wantCount ? rows.length : null;
    if (this.head) return { data: null, error: null, count };
    rows = await attachRelations(rows, this.selectStr);
    return this.shape(rows, count);
  }

  private async runInsert(): Promise<Result> {
    const cfg = cfgOf(this.table);
    const database = ensureDb();
    const items: Row[] = Array.isArray(this.payload) ? this.payload : [this.payload];
    const saved: Row[] = [];

    for (const item of items) {
      const base: Row = { ...(cfg.defaults ?? {}), ...item };
      const now = nowIso();

      if (cfg.profile) {
        const uid = String(base.user_id ?? ctx.uid);
        await setDoc(doc(database, cfg.coll, uid), clean({ ...profileRowToDoc(base), uid }), { merge: true });
        saved.push({ ...base, id: uid, user_id: uid });
        continue;
      }
      if (cfg.roles) {
        const uid = String(base.user_id);
        await setDoc(doc(database, 'users', uid), { role: base.role, uid }, { merge: true });
        saved.push({ id: uid, user_id: uid, role: base.role });
        continue;
      }

      const id = String(base.id ?? (cfg.keyField && base[cfg.keyField] ? base[cfg.keyField] : newId()));
      const row: Row = { ...base, created_at: base.created_at ?? now, updated_at: now };
      delete row.id;

      // Proof rows carry the owners of the order so security rules can scope reads.
      if (this.table === 'order_proofs' || this.table === 'advocate_payment_proofs') {
        try {
          const orderSnap = await getDoc(doc(database, 'orders', String(row.order_id)));
          if (orderSnap.exists()) {
            const o = orderSnap.data();
            row.advocate_id = row.advocate_id ?? o.advocate_id ?? null;
            row.clerk_id = row.clerk_id ?? o.clerk_id ?? null;
            row.order_number = row.order_number ?? o.order_number ?? null;
          }
        } catch { /* best effort */ }
      }

      await setDoc(doc(database, cfg.coll, id), clean(row));
      const full = { ...row, id };
      saved.push(full);

      // Side effects that used to be database triggers.
      if (this.table === 'orders') await orderWorkflowNotify('insert', full);
      if (this.table === 'advocate_payment_proofs') {
        await notifyAdmins('payment_proof_uploaded', 'Payment Proof Uploaded', 'An advocate uploaded payment proof for review.', {
          order_id: row.order_id, proof_id: id, order_number: row.order_number ?? row.order_id,
        });
      }
      if (this.table === 'order_proofs') {
        const data = { order_id: row.order_id, proof_id: id, order_number: row.order_number ?? row.order_id };
        await writeNotification(row.advocate_id, 'proof_uploaded', 'Proof Uploaded', 'The clerk uploaded work proof for your order.', data);
        await notifyAdmins('proof_uploaded', 'Proof Uploaded', 'A clerk uploaded proof for an order.', data);
      }
    }

    if (!this.returning) return { data: null, error: null, count: null };
    return this.shape(saved, null);
  }

  private async runUpdate(): Promise<Result> {
    const cfg = cfgOf(this.table);
    const database = ensureDb();
    const updates: Row = { ...this.payload };
    let rows = await fetchRows(this.table, this.filters);

    // Upsert for key-addressed tables (e.g. payment_settings by setting_key).
    if (!rows.length && cfg.keyField) {
      const keyFilter = this.filters.find((f) => f.col === cfg.keyField && f.op === 'eq');
      if (keyFilter && !cfg.profile && !cfg.roles) {
        const row = { [cfg.keyField]: keyFilter.val, ...updates, created_at: nowIso(), updated_at: nowIso() };
        await setDoc(doc(database, cfg.coll, String(keyFilter.val)), clean(row));
        const out = [{ ...row, id: String(keyFilter.val) }];
        return this.returning ? this.shape(out, null) : { data: null, error: null, count: null };
      }
    }

    const updated: Row[] = [];
    for (const old of rows) {
      const now = nowIso();
      if (cfg.profile) {
        await setDoc(doc(database, cfg.coll, old.id), clean(profileRowToDoc(updates)), { merge: true });
        updated.push({ ...old, ...updates });
        continue;
      }
      if (cfg.roles) {
        await setDoc(doc(database, 'users', old.id), { role: updates.role }, { merge: true });
        updated.push({ ...old, ...updates });
        continue;
      }
      const patch: Row = { ...updates, updated_at: now };
      delete patch.id;
      await setDoc(doc(database, cfg.coll, old.id), clean(patch), { merge: true });
      const neu = { ...old, ...patch };
      updated.push(neu);
      if (this.table === 'orders') await orderWorkflowNotify('update', neu, old);
    }

    if (!this.returning) return { data: null, error: null, count: null };
    return this.shape(updated, null);
  }

  private async runDelete(): Promise<Result> {
    const cfg = cfgOf(this.table);
    const database = ensureDb();
    if (cfg.profile || cfg.roles) return { data: null, error: { message: 'Deleting profiles is not supported here' }, count: null };
    const rows = await fetchRows(this.table, this.filters);
    await Promise.all(rows.map((r) => deleteDoc(doc(database, cfg.coll, r.id))));
    return { data: null, error: null, count: null };
  }
}

// ---------------------------------------------------------------------------
// Realtime channels
// ---------------------------------------------------------------------------

interface Registration {
  opts: { event?: string; table?: string; filter?: string };
  cb: (payload: any) => void;
}

class Channel {
  private regs: Registration[] = [];
  private unsubs: Unsubscribe[] = [];

  constructor(public name: string) {}

  on(_type: string, opts: Registration['opts'], cb: Registration['cb']) {
    this.regs.push({ opts, cb });
    return this;
  }

  subscribe() {
    for (const reg of this.regs) {
      try {
        const unsub = this.attach(reg);
        if (unsub) this.unsubs.push(unsub);
      } catch (e) {
        console.warn('[realtime] could not subscribe', e);
      }
    }
    return this;
  }

  unsubscribe() {
    this.unsubs.forEach((u) => { try { u(); } catch { /* ignore */ } });
    this.unsubs = [];
  }

  private attach(reg: Registration): Unsubscribe | null {
    const table = reg.opts.table;
    if (!table) return null;
    const cfg = cfgOf(table);
    const database = ensureDb();
    const wanted = reg.opts.event ?? '*';
    let first = true;

    const emit = (changeType: 'added' | 'modified' | 'removed', id: string, data: Record<string, any>) => {
      const eventType = changeType === 'added' ? 'INSERT' : changeType === 'modified' ? 'UPDATE' : 'DELETE';
      if (wanted !== '*' && wanted !== eventType) return;
      const row = docToRow(table, id, data);
      reg.cb({ eventType, schema: 'public', table, new: eventType === 'DELETE' ? {} : row, old: eventType === 'DELETE' ? row : {} });
    };
    const onError = (err: unknown) => console.warn(`[realtime] ${table} listener error`, err);

    let col: string | null = null;
    let val: string | null = null;
    if (reg.opts.filter) {
      const m = /^(\w+)=eq\.(.+)$/.exec(reg.opts.filter);
      if (m) { col = m[1]; val = m[2]; }
    }

    // Single-document listener
    if (col && val && (col === 'id' || col === cfg.keyField)) {
      return onSnapshot(doc(database, cfg.coll, val), (snap) => {
        if (first) { first = false; return; }
        if (snap.exists()) emit('modified', snap.id, snap.data());
      }, onError);
    }

    const constraints: any[] = [];
    if (col && val) {
      const field = cfg.profile ? (PROFILE_FIELD_TO_DOC[col] ?? toCamel(col)) : col;
      constraints.push(where(field, '==', val));
    }
    const scoped = scopeFor(table, col && val ? [{ col, op: 'eq', val }] : []);
    if (scoped) constraints.push(where(scoped.col, '==', scoped.val));

    const ref = collection(database, cfg.coll);
    const q = constraints.length ? fsQuery(ref, ...constraints) : ref;
    return onSnapshot(q, (snap) => {
      if (first) { first = false; return; }
      snap.docChanges().forEach((ch) => emit(ch.type, ch.doc.id, ch.doc.data()));
    }, onError);
  }
}

// ---------------------------------------------------------------------------
// File storage (images stored as compressed data URLs)
// ---------------------------------------------------------------------------

const fileStore = new Map<string, string>();

const BUCKET_LIMITS: Record<string, { maxDim: number; maxBytes: number }> = {
  avatars: { maxDim: 360, maxBytes: 60_000 },
  'clerk-ids': { maxDim: 900, maxBytes: 260_000 },
  'clerk-payment-qr': { maxDim: 700, maxBytes: 200_000 },
  'admin-assets': { maxDim: 800, maxBytes: 260_000 },
  'advocate-payments': { maxDim: 1000, maxBytes: 300_000 },
  proofs: { maxDim: 1000, maxBytes: 300_000 },
};

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('Could not read file'));
    r.readAsDataURL(blob);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read image'));
    img.src = src;
  });
}

async function compressToDataUrl(file: Blob, limits: { maxDim: number; maxBytes: number }): Promise<string> {
  const original = await readAsDataUrl(file);
  if (!file.type.startsWith('image/')) {
    if (file.size > 600_000) throw new Error('File is too large. Please upload a photo or screenshot (image) instead.');
    return original;
  }
  const img = await loadImage(original);
  let dim = limits.maxDim;
  let quality = 0.8;
  for (let attempt = 0; attempt < 8; attempt++) {
    const ratio = Math.min(dim / img.width, dim / img.height, 1);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * ratio));
    canvas.height = Math.max(1, Math.round(img.height * ratio));
    const c = canvas.getContext('2d');
    if (!c) return original;
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.drawImage(img, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL('image/jpeg', quality);
    // base64 is ~4/3 the binary size
    if ((url.length * 3) / 4 <= limits.maxBytes) return url;
    quality = Math.max(0.4, quality - 0.1);
    if (attempt % 2 === 1) dim = Math.round(dim * 0.8);
  }
  throw new Error('Image is too large even after compression. Please choose a smaller image.');
}

const storage = {
  from(bucket: string) {
    const limits = BUCKET_LIMITS[bucket] ?? { maxDim: 900, maxBytes: 250_000 };
    return {
      async upload(path: string, file: Blob, _opts?: unknown) {
        try {
          const dataUrl = await compressToDataUrl(file, limits);
          fileStore.set(`${bucket}/${path}`, dataUrl);
          return { data: { path }, error: null };
        } catch (e: any) {
          return { data: null, error: { message: e?.message || 'Upload failed' } };
        }
      },
      getPublicUrl(path: string) {
        return { data: { publicUrl: fileStore.get(`${bucket}/${path}`) ?? '' } };
      },
      async remove(paths: string[]) {
        paths.forEach((p) => fileStore.delete(`${bucket}/${p}`));
        return { data: null, error: null };
      },
    };
  },
};

// ---------------------------------------------------------------------------
// rpc / auth compatibility helpers
// ---------------------------------------------------------------------------

async function rpc(name: string, args: Row = {}): Promise<Result> {
  if (name === 'ensure_profile_for_current_user') {
    const uid = ctx.uid ?? auth?.currentUser?.uid;
    if (!uid) return { data: null, error: { message: 'Not authenticated' } };
    const snap = await getDoc(doc(ensureDb(), 'users', uid));
    if (snap.exists()) return { data: profileDocToRow(uid, snap.data()), error: null };
    return { data: null, error: null };
  }
  return { data: null, error: { message: `Unsupported operation: ${name}` } };
}

export const backend = {
  from(table: string) { return new QueryBuilder(table); },
  channel(name: string) { return new Channel(name); },
  removeChannel(ch: Channel) { ch?.unsubscribe(); return Promise.resolve('ok'); },
  storage,
  rpc,
  auth: {
    async getUser() {
      const u = auth?.currentUser;
      return { data: { user: u ? { id: u.uid, email: u.email } : null }, error: null };
    },
  },
};

export type Backend = typeof backend;
