import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AnimatedCard } from '@/components/ui/animated-card';
import { Users, FileText, Clock, CheckCircle } from 'lucide-react';

interface StatsProps {
  stats: {
    totalAdvocates: number;
    totalClerks: number;
    pendingVerifications: number;
    pendingOrders: number;
    completedOrders: number;
  };
}

export function AdminStats({ stats }: StatsProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <AnimatedCard index={0}>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Users className="w-4 h-4" />
              Advocates
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{stats.totalAdvocates}</p>
          </CardContent>
        </Card>
      </AnimatedCard>

      <AnimatedCard index={1}>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Users className="w-4 h-4" />
              Clerks
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{stats.totalClerks}</p>
          </CardContent>
        </Card>
      </AnimatedCard>

      <AnimatedCard index={2}>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Pending Verification
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-amber-500">{stats.pendingVerifications}</p>
          </CardContent>
        </Card>
      </AnimatedCard>

      <AnimatedCard index={3}>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Pending Orders
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-blue-500">{stats.pendingOrders}</p>
          </CardContent>
        </Card>
      </AnimatedCard>

      <AnimatedCard index={4} className="col-span-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <CheckCircle className="w-4 h-4" />
              Completed Orders
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-green-500">{stats.completedOrders}</p>
          </CardContent>
        </Card>
      </AnimatedCard>
    </div>
  );
}
