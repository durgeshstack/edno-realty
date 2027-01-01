'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EdnoLogo } from '@/components/common/edno-logo';
import { unsubscribePropertyAlert } from '@/features/property-alerts/property-alerts-api';

function UnsubscribeContent(): React.JSX.Element {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [status, setStatus] = React.useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = React.useState('');

  React.useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Missing unsubscribe token.');
      return;
    }
    let active = true;
    unsubscribePropertyAlert(token)
      .then((res) => {
        if (!active) return;
        setStatus('success');
        setMessage(`${res.email} has been unsubscribed from property launch alerts.`);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setStatus('error');
        setMessage(err instanceof Error ? err.message : 'Invalid or expired unsubscribe link.');
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <Card className="w-full max-w-md space-y-4 p-8 text-center">
      {status === 'loading' ? (
        <>
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-gold-bronze" />
          <p className="text-sm text-muted-foreground">Updating your alert preferences...</p>
        </>
      ) : status === 'success' ? (
        <>
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <h1 className="text-xl font-bold text-foreground">Unsubscribed</h1>
          <p className="text-sm text-muted-foreground">{message}</p>
        </>
      ) : (
        <>
          <XCircle className="mx-auto h-10 w-10 text-destructive" />
          <h1 className="text-xl font-bold text-foreground">Link Invalid</h1>
          <p className="text-sm text-muted-foreground">{message}</p>
        </>
      )}
      <Button asChild size="sm" variant="outline">
        <Link href="/">Back to EDNO Realty</Link>
      </Button>
    </Card>
  );
}

export default function UnsubscribePropertyAlertPage(): React.JSX.Element {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-portal-surface px-4 py-12">
      <div className="mb-6">
        <Link href="/" aria-label="EDNO Realty Home">
          <EdnoLogo className="h-9" />
        </Link>
      </div>
      <React.Suspense
        fallback={
          <Card className="w-full max-w-md p-8 text-center">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-gold-bronze" />
          </Card>
        }
      >
        <UnsubscribeContent />
      </React.Suspense>
    </div>
  );
}
