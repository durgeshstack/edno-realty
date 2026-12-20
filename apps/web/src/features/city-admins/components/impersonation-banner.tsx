'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Clock, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCityAdminsStore } from '../stores/city-admins-store';

function formatCountdown(remainingSec: number): string {
  const clamped = Math.max(0, remainingSec);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ImpersonationBanner() {
  const router = useRouter();
  const active = useCityAdminsStore((s) => s.activeImpersonation);
  const endImpersonation = useCityAdminsStore((s) => s.endImpersonation);
  const [remainingSec, setRemainingSec] = React.useState(0);

  React.useEffect(() => {
    if (!active) return;

    const tick = () => {
      const diff = Math.floor((active.expires_at - Date.now()) / 1000);
      if (diff <= 0) {
        endImpersonation('expired');
        router.push('/super-admin/users/city-admins');
        return;
      }
      setRemainingSec(diff);
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [active, endImpersonation, router]);

  if (!active) return null;

  return (
    <div
      role="status"
      className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-2 border-b border-warning/40 bg-warning px-4 py-2 text-xs font-medium text-warning-foreground"
    >
      <div className="flex items-center gap-2">
        <Eye className="h-4 w-4 shrink-0" />
        <span>
          You are impersonating <strong>{active.target_name}</strong> (City Admin
          {active.target_city_name ? `, ${active.target_city_name}` : ''}) · Mode:{' '}
          <strong>{active.mode === 'read_only' ? 'Read-only' : 'Full access'}</strong>
        </span>
      </div>

      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Clock className="h-3.5 w-3.5" />
          {formatCountdown(remainingSec)}
        </span>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="h-7 px-2.5 text-xs"
          onClick={() => {
            endImpersonation('manual');
            router.push('/super-admin/users/city-admins');
          }}
        >
          End Impersonation
        </Button>
      </div>
    </div>
  );
}
