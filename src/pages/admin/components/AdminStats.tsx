import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AnimatedCard } from '@/components/ui/animated-card';
import { Users, Clock, CheckCircle, CreditCard, UserCheck, Loader2, Wallet, FileText, ClipboardCheck } from 'lucide-react';
import { inr } from '@/lib/orderMoney';

export interface AdminStatsData {
  totalAdvocates: number;
  totalClerks: number;
  pendingVerifications: number;
  quoteNeeded: number;
  toVerifyPayments: number;
  awaitingClerk: number;
  inProgress: number;
  toReview: number;
  payoutsDueCount: number;
  payoutsDueAmount: number;
  completedOrders: number;
  totalOrders: number;
  revenue: number;
  platformFee: number;
  todayOrders: number;
  todayValue: number;
  todayCompleted: number;
}

interface StatsProps {
  stats: AdminStatsData;
  onNavigate?: (tab: string) => void;
}

export function AdminStats({ stats, onNavigate }: StatsProps) {
  const todo = [
    { label: 'Quote needed', value: stats.quoteNeeded, tab: 'orders', icon: FileText, color: 'text-blue-600' },
    { label: 'Payments to verify', value: stats.toVerifyPayments, tab: 'orders', icon: CreditCard, color: 'text-amber-500' },
    { label: 'Orders need a clerk', value: stats.awaitingClerk, tab: 'orders', icon: UserCheck, color: 'text-blue-500' },
    { label: 'Work done, check it', value: stats.toReview, tab: 'orders', icon: ClipboardCheck, color: 'text-green-600' },
    { label: 'Clerks to pay', value: stats.payoutsDueCount, tab: 'payouts', icon: Wallet, color: 'text-red-500', sub: inr(stats.payoutsDueAmount) },
    { label: 'Users to verify', value: stats.pendingVerifications, tab: 'users', icon: Users, color: 'text-amber-500' },
    { label: 'Work in progress', value: stats.inProgress, tab: 'desk', icon: Loader2, color: 'text-blue-500' },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold mb-2">Needs your action</h3>
        <div className="grid grid-cols-2 gap-3">
          {todo.map((t, i) => (
            <AnimatedCard key={t.label} index={i}>
              <Card
                className={onNavigate ? 'cursor-pointer hover:shadow-md transition-shadow' : ''}
                onClick={() => onNavigate?.(t.tab)}
              >
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                    <t.icon className="w-4 h-4" />
                    {t.label}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className={`text-2xl font-bold ${t.value > 0 ? t.color : 'text-muted-foreground'}`}>{t.value}</p>
                  {t.sub && <p className="text-xs text-muted-foreground">{t.sub} due</p>}
                </CardContent>
              </Card>
            </AnimatedCard>
          ))}
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold mb-2">Today</h3>
        <div className="grid grid-cols-3 gap-3">
          <Card>
            <CardHeader className="pb-1"><CardTitle className="text-xs font-medium text-muted-foreground">New orders</CardTitle></CardHeader>
            <CardContent><p className="text-xl font-bold">{stats.todayOrders}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-1"><CardTitle className="text-xs font-medium text-muted-foreground">Order value</CardTitle></CardHeader>
            <CardContent><p className="text-base font-bold">{inr(stats.todayValue)}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-1"><CardTitle className="text-xs font-medium text-muted-foreground">Completed</CardTitle></CardHeader>
            <CardContent><p className="text-xl font-bold text-green-600">{stats.todayCompleted}</p></CardContent>
          </Card>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold mb-2">Overview</h3>
        <div className="grid grid-cols-2 gap-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <FileText className="w-4 h-4" /> All orders
              </CardTitle>
            </CardHeader>
            <CardContent><p className="text-2xl font-bold">{stats.totalOrders}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4" /> Closed orders
              </CardTitle>
            </CardHeader>
            <CardContent><p className="text-2xl font-bold text-green-500">{stats.completedOrders}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Wallet className="w-4 h-4" /> Paid by advocates
              </CardTitle>
            </CardHeader>
            <CardContent><p className="text-xl font-bold">{inr(stats.revenue)}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Clock className="w-4 h-4" /> Platform fee
              </CardTitle>
            </CardHeader>
            <CardContent><p className="text-xl font-bold">{inr(stats.platformFee)}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Users className="w-4 h-4" /> Advocates
              </CardTitle>
            </CardHeader>
            <CardContent><p className="text-2xl font-bold">{stats.totalAdvocates}</p></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Users className="w-4 h-4" /> Clerks
              </CardTitle>
            </CardHeader>
            <CardContent><p className="text-2xl font-bold">{stats.totalClerks}</p></CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
