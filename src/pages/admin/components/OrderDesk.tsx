import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Download, Search } from 'lucide-react';
import type { Database } from '@/integrations/firebase/types';
import { getStatusInfo } from '@/lib/orderStatusConfig';
import {
  AWAITING_PAYMENT_CHECK, AWAITING_CLERK, IN_PROGRESS, WORK_DONE_REVIEW, CLOSED, PAYOUT_READY,
  advocatePaymentLabel, clerkPayout, inr,
} from '@/lib/orderMoney';
import { AdminOrderDetailsDialog } from './AdminOrderDetailsDialog';

type OrderStatus = Database['public']['Enums']['order_status'];

export interface DeskOrder {
  id: string;
  order_number: string;
  description: string | null;
  status: OrderStatus;
  is_urgent: boolean;
  price: number;
  platform_fee: number;
  total_amount: number;
  created_at: string;
  advocate_id: string;
  clerk_id: string | null;
  clerk_payment_received: boolean;
  admin_payment_proof_url: string | null;
  court: { name: string } | null;
  work_type: { name: string } | null;
  advocate_name?: string;
  advocate_phone?: string;
  clerk_name?: string;
  clerk_phone?: string;
}

interface OrderDeskProps {
  orders: DeskOrder[];
  onRefresh: () => void;
}

const FILTERS: { value: string; label: string; test: (o: DeskOrder) => boolean }[] = [
  { value: 'all', label: 'All orders', test: () => true },
  { value: 'verify', label: 'Payment to verify', test: o => AWAITING_PAYMENT_CHECK.includes(o.status) },
  { value: 'clerk', label: 'Needs a clerk', test: o => AWAITING_CLERK.includes(o.status) },
  { value: 'progress', label: 'In progress', test: o => IN_PROGRESS.includes(o.status) },
  { value: 'review', label: 'Work done, to check', test: o => WORK_DONE_REVIEW.includes(o.status) },
  { value: 'unpaid', label: 'Clerk not paid', test: o => PAYOUT_READY.includes(o.status) && !!o.clerk_id && !o.clerk_payment_received },
  { value: 'closed', label: 'Closed', test: o => CLOSED.includes(o.status) },
];

const toneClass = {
  ok: 'bg-green-100 text-green-800',
  wait: 'bg-amber-100 text-amber-800',
  bad: 'bg-red-100 text-red-800',
  none: 'bg-muted text-muted-foreground',
};

export function OrderDesk({ orders, onRefresh }: OrderDeskProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState<DeskOrder | null>(null);
  const [open, setOpen] = useState(false);

  const rows = useMemo(() => {
    const test = FILTERS.find(f => f.value === filter)?.test ?? (() => true);
    const q = search.trim().toLowerCase();
    return orders.filter(o => {
      if (!test(o)) return false;
      if (!q) return true;
      return [o.order_number, o.advocate_name, o.advocate_phone, o.clerk_name, o.clerk_phone, o.court?.name, o.work_type?.name, o.description]
        .some(v => (v ?? '').toString().toLowerCase().includes(q));
    });
  }, [orders, search, filter]);

  const totals = useMemo(() => rows.reduce((a, o) => ({
    price: a.price + Number(o.price || 0),
    fee: a.fee + Number(o.platform_fee || 0),
    payout: a.payout + clerkPayout(o),
  }), { price: 0, fee: 0, payout: 0 }), [rows]);

  const exportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Order no', 'Date', 'Advocate', 'Advocate phone', 'Court', 'Work type', 'Urgent', 'Details',
      'Price', 'Platform fee', 'Clerk payout', 'Advocate payment', 'Status', 'Clerk', 'Clerk phone', 'Clerk paid'];
    const lines = rows.map(o => [
      o.order_number, o.created_at ? format(new Date(o.created_at), 'dd-MM-yyyy') : '',
      o.advocate_name, o.advocate_phone, o.court?.name, o.work_type?.name, o.is_urgent ? 'Yes' : 'No', o.description,
      o.price, o.platform_fee, clerkPayout(o), advocatePaymentLabel(o.status).label, getStatusInfo(o.status).label,
      o.clerk_name, o.clerk_phone, o.clerk_payment_received ? 'Yes' : 'No',
    ]);
    const csv = '﻿' + [header, ...lines].map(r => r.map(esc).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `adv-sewa-order-desk-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-lg">Order Desk</CardTitle>
          <Button size="sm" variant="outline" onClick={exportCsv} disabled={rows.length === 0}>
            <Download className="w-4 h-4 mr-1" /> Export CSV
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Every order in one place. It updates live. Tap a row to open the order and make changes.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
              <Input
                id="desk-search"
                className="pl-8"
                placeholder="Search order no, name, phone, court"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="sm:w-52"><SelectValue /></SelectTrigger>
              <SelectContent>
                {FILTERS.map(f => (
                  <SelectItem key={f.value} value={f.value}>
                    {f.label} ({orders.filter(f.test).length})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {rows.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No orders match.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-xs whitespace-nowrap">
                <thead className="bg-muted/60 text-left">
                  <tr>
                    {['Order', 'Date', 'Advocate', 'Court / work', 'Price', 'Fee', 'Clerk gets', 'Advocate payment', 'Clerk', 'Status', 'Clerk paid'].map(h => (
                      <th key={h} className="px-2 py-2 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(o => {
                    const pay = advocatePaymentLabel(o.status);
                    const info = getStatusInfo(o.status);
                    const payoutReady = PAYOUT_READY.includes(o.status) && !!o.clerk_id;
                    return (
                      <tr key={o.id} className="border-t cursor-pointer hover:bg-muted/40"
                        onClick={() => { setSelected(o); setOpen(true); }}>
                        <td className="px-2 py-2 font-mono font-medium">
                          {o.order_number}
                          {o.is_urgent && <span className="ml-1 text-destructive">URGENT</span>}
                        </td>
                        <td className="px-2 py-2">{o.created_at ? format(new Date(o.created_at), 'dd MMM yy') : ''}</td>
                        <td className="px-2 py-2">
                          <div>{o.advocate_name || '-'}</div>
                          <div className="text-muted-foreground">{o.advocate_phone}</div>
                        </td>
                        <td className="px-2 py-2">
                          <div>{o.court?.name || '-'}</div>
                          <div className="text-muted-foreground">{o.work_type?.name || '-'}</div>
                        </td>
                        <td className="px-2 py-2">{inr(Number(o.price || 0))}</td>
                        <td className="px-2 py-2">{inr(Number(o.platform_fee || 0))}</td>
                        <td className="px-2 py-2">{inr(clerkPayout(o))}</td>
                        <td className="px-2 py-2">
                          <span className={`px-1.5 py-0.5 rounded ${toneClass[pay.tone]}`}>{pay.label}</span>
                        </td>
                        <td className="px-2 py-2">
                          {o.clerk_name ? (
                            <>
                              <div>{o.clerk_name}</div>
                              <div className="text-muted-foreground">{o.clerk_phone}</div>
                            </>
                          ) : <span className="text-muted-foreground">Not assigned</span>}
                        </td>
                        <td className="px-2 py-2"><Badge className={info.badgeClass}>{info.label}</Badge></td>
                        <td className="px-2 py-2">
                          {!payoutReady ? <span className="text-muted-foreground">-</span>
                            : o.clerk_payment_received ? <span className="text-green-700">Paid</span>
                            : <span className="text-red-600 font-medium">Due</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-muted/40 font-medium">
                  <tr className="border-t">
                    <td className="px-2 py-2" colSpan={4}>{rows.length} orders shown</td>
                    <td className="px-2 py-2">{inr(totals.price)}</td>
                    <td className="px-2 py-2">{inr(totals.fee)}</td>
                    <td className="px-2 py-2">{inr(totals.payout)}</td>
                    <td colSpan={4} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <p className="text-[11px] text-muted-foreground">
            "Clerk gets" = price minus platform fee.
          </p>
        </CardContent>
      </Card>

      <AdminOrderDetailsDialog order={selected} open={open} onOpenChange={setOpen} onRefresh={onRefresh} />
    </div>
  );
}
