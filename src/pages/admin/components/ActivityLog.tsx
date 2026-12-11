import { useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { format } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, RefreshCw } from 'lucide-react';
import { db } from '@/integrations/firebase/config';

interface LogRow {
  id: string;
  action: string;
  summary: string;
  created_at: string;
}

export function ActivityLog() {
  const [rows, setRows] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = async () => {
    if (!db) return;
    setLoading(true);
    setFailed(false);
    try {
      // Only the latest 100 entries are read, so this stays cheap as the log grows
      const snap = await getDocs(query(collection(db, 'activity_log'), orderBy('created_at', 'desc'), limit(100)));
      setRows(snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<LogRow, 'id'>) })));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-lg">Activity log</CardTitle>
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`w-4 h-4 mr-1 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-xs text-muted-foreground">The last 100 admin changes: prices, courts, payments, orders, users.</p>
        {loading && rows.length === 0 && (
          <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
        )}
        {failed && <p className="text-sm text-destructive">Could not load the log. Check that the new Firestore rules are published.</p>}
        {!loading && !failed && rows.length === 0 && (
          <p className="text-center text-muted-foreground py-8">Nothing recorded yet.</p>
        )}
        {rows.map(r => (
          <div key={r.id} className="p-2 rounded-lg border text-sm">
            <p>{r.summary}</p>
            <p className="text-xs text-muted-foreground">{r.created_at ? format(new Date(r.created_at), 'dd MMM yyyy, h:mm a') : ''}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
