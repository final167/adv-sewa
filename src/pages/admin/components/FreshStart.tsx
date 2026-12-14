import { useState } from 'react';
import { collection, getDocs, writeBatch, doc } from 'firebase/firestore';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AlertTriangle, Download, Loader2, Trash2 } from 'lucide-react';
import { db } from '@/integrations/firebase/config';
import { useAdminGate } from '@/components/admin/AdminPasswordGate';
import { logActivity } from '@/lib/activityLog';

// Collections that hold test data. Prices, courts, court types, payment settings,
// the admin account and the activity log are NOT touched.
const DATA_COLLECTIONS = [
  'orders',
  'order_proofs',
  'advocate_payment_proofs',
  'order_ratings',
  'notifications',
  'clerk_payment_details',
  'fcm_tokens',
] as const;

function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r))))
    // screenshots / images are stored as long text, keep the backup readable
    .filter((c) => !rows.some((r) => typeof r[c] === 'string' && (r[c] as string).startsWith('data:')));
  const text = [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n');
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

async function deleteAll(coll: string, filter?: (data: Record<string, unknown>) => boolean): Promise<number> {
  if (!db) return 0;
  const snap = await getDocs(collection(db, coll));
  const docs = snap.docs.filter((d) => (filter ? filter(d.data()) : true));
  for (let i = 0; i < docs.length; i += 400) {
    const batch = writeBatch(db);
    docs.slice(i, i + 400).forEach((d) => batch.delete(doc(db!, coll, d.id)));
    await batch.commit();
  }
  return docs.length;
}

export function FreshStart({ onRefresh }: { onRefresh: () => void }) {
  const { confirmAdmin, gateDialog } = useAdminGate();
  const [backedUp, setBackedUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<string | null>(null);

  const backup = async () => {
    if (!db) return;
    setBusy(true);
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      const [orders, users] = await Promise.all([
        getDocs(collection(db, 'orders')),
        getDocs(collection(db, 'users')),
      ]);
      downloadCsv(`orders-backup-${stamp}.csv`, orders.docs.map((d) => ({ id: d.id, ...d.data() })));
      downloadCsv(
        `users-backup-${stamp}.csv`,
        users.docs.map((d) => {
          const { idProofUrl, idProof, ...rest } = d.data() as Record<string, unknown>;
          return { id: d.id, ...rest };
        }),
      );
      setBackedUp(true);
      toast.success(`Backup downloaded (${orders.size} orders, ${users.size} users)`);
    } catch (e) {
      toast.error('Backup failed: ' + (e instanceof Error ? e.message : 'unknown error'));
    } finally {
      setBusy(false);
    }
  };

  const wipe = async () => {
    if (typed.trim() !== 'DELETE' || !backedUp) return;
    if (!(await confirmAdmin())) return;
    setBusy(true);
    setResult(null);
    try {
      const counts: string[] = [];
      for (const c of DATA_COLLECTIONS) {
        const n = await deleteAll(c);
        counts.push(`${c}: ${n}`);
      }
      // Only advocate / clerk profiles; the admin account is never touched.
      const nu = await deleteAll('users', (d) => d.role === 'advocate' || d.role === 'clerk');
      counts.push(`users: ${nu}`);
      await logActivity('fresh_start', `Deleted test data (${counts.join(', ')})`);
      setResult(counts.join(' · '));
      setTyped('');
      toast.success('Test data deleted');
      onRefresh();
    } catch (e) {
      toast.error('Stopped: ' + (e instanceof Error ? e.message : 'unknown error') + ' (publish the latest Firestore rules and try again)');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {gateDialog}
      <Card className="border-destructive/40">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2 text-destructive">
            <AlertTriangle className="w-4 h-4" /> Fresh start (delete test data)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <p className="text-muted-foreground">
            Deletes all advocate/clerk profiles, orders, payment proofs, ratings, notifications and clerk bank details.
            <b> Kept:</b> prices, courts, court types, payment settings (UPI/QR), admin account and the activity log.
            This cannot be undone.
          </p>

          <div className="rounded-lg border p-3 space-y-2">
            <p className="font-medium">Step 1: Backup</p>
            <Button size="sm" variant="outline" onClick={backup} disabled={busy}>
              {busy ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Download className="w-4 h-4 mr-1" />}
              Download backup (CSV)
            </Button>
            {backedUp && <p className="text-green-600">Backup downloaded.</p>}
          </div>

          <div className="rounded-lg border p-3 space-y-2">
            <p className="font-medium">Step 2: Delete</p>
            <p className="text-muted-foreground">Type <b>DELETE</b>, then confirm with the admin password.</p>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="DELETE" className="h-9" />
            <Button
              size="sm"
              variant="destructive"
              disabled={busy || !backedUp || typed.trim() !== 'DELETE'}
              onClick={wipe}
            >
              {busy ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Trash2 className="w-4 h-4 mr-1" />}
              Delete all test data
            </Button>
            {result && <p className="text-green-600">Done. {result}</p>}
          </div>

          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
            <p className="font-medium">Step 3 (important): Firebase console</p>
            <p>
              Authentication → Users: select everyone except your admin account (<b>advsewa@gmail.com</b> / admin@advsewa.app) and delete them.
              Otherwise old numbers cannot sign up again ("already in use").
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
