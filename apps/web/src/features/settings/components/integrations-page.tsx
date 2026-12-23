'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Mail, MessageSquare, Save, XCircle } from 'lucide-react';
import { ENCRYPTED_PLACEHOLDER, type DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useAuthStore } from '@/stores/auth-store';
import { citySettingsApi } from '../api/settings-api';
import { useSettingsStore } from '../stores/settings-store';

const EMAIL_PROVIDER_OPTIONS: DropdownOption<string>[] = [
  { value: 'smtp', label: 'SMTP' },
  { value: 'ses', label: 'AWS SES' },
];

const SMS_PROVIDER_OPTIONS: DropdownOption<string>[] = [
  { value: 'msg91', label: 'MSG91' },
  { value: 'twilio', label: 'Twilio' },
];

export function IntegrationsPage(): React.JSX.Element {
  const authUser = useAuthStore((s) => s.user);
  const isCityAdmin = authUser?.role === 'city_admin';
  const values = useSettingsStore((s) => s.values);
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const saveCategoryAsync = useSettingsStore((s) => s.saveCategoryAsync);
  const testStatus = useSettingsStore((s) => s.testStatus);
  const testConnection = useSettingsStore((s) => s.testConnection);
  const [cityIntegrations, setCityIntegrations] = React.useState<Record<string, Record<string, unknown>> | null>(null);

  React.useEffect(() => {
    if (!isCityAdmin) {
      void loadSettings(true);
      return;
    }
    let active = true;
    void citySettingsApi
      .getIntegrationsStatus()
      .then((res) => {
        if (active) setCityIntegrations(res.integrations);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isCityAdmin, loadSettings]);

  const [emailProvider, setEmailProvider] = React.useState(
    String(values['integrations.email_provider'] ?? 'smtp'),
  );
  const [smtpHost, setSmtpHost] = React.useState(String(values['integrations.smtp_host'] ?? ''));
  const [smtpPort, setSmtpPort] = React.useState(String(values['integrations.smtp_port'] ?? '587'));
  const [smtpUser, setSmtpUser] = React.useState(String(values['integrations.smtp_username'] ?? ''));
  const [smtpPass, setSmtpPass] = React.useState(
    String(values['integrations.smtp_password'] ?? ENCRYPTED_PLACEHOLDER),
  );
  const [smtpFrom, setSmtpFrom] = React.useState(String(values['integrations.smtp_from_email'] ?? ''));
  const [smtpSecure, setSmtpSecure] = React.useState(Boolean(values['integrations.smtp_secure'] ?? true));
  const [sesRegion, setSesRegion] = React.useState(String(values['integrations.ses_region'] ?? 'ap-south-1'));
  const [sesAccess, setSesAccess] = React.useState(String(values['integrations.ses_access_key'] ?? ''));
  const [sesSecret, setSesSecret] = React.useState(String(values['integrations.ses_secret_key'] ?? ''));
  const [testEmail, setTestEmail] = React.useState('test@ednorealty.com');

  const [smsProvider, setSmsProvider] = React.useState(
    String(values['integrations.sms_provider'] ?? 'msg91'),
  );
  const [smsKey, setSmsKey] = React.useState(
    String(values['integrations.sms_api_key'] ?? ENCRYPTED_PLACEHOLDER),
  );
  const [smsSender, setSmsSender] = React.useState(String(values['integrations.sms_sender_id'] ?? ''));
  const [smsEnabled, setSmsEnabled] = React.useState(Boolean(values['integrations.sms_enabled'] ?? false));
  const [testMobile, setTestMobile] = React.useState('9876543210');
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string } | null>(null);

  async function handleSave(): Promise<void> {
    const res = await saveCategoryAsync(
      'integrations',
      {
        'integrations.email_provider': emailProvider,
        'integrations.smtp_host': smtpHost,
        'integrations.smtp_port': Number(smtpPort),
        'integrations.smtp_username': smtpUser,
        'integrations.smtp_password': smtpPass,
        'integrations.smtp_from_email': smtpFrom,
        'integrations.smtp_secure': smtpSecure,
        'integrations.ses_region': sesRegion,
        'integrations.ses_access_key': sesAccess,
        'integrations.ses_secret_key': sesSecret,
        'integrations.sms_provider': smsProvider,
        'integrations.sms_api_key': smsKey,
        'integrations.sms_sender_id': smsSender,
        'integrations.sms_enabled': smsEnabled,
      },
      true,
    );
    setNotice(
      res.ok
        ? { ok: true, text: 'Integration settings saved (credentials encrypted via AES-256).' }
        : { ok: false, text: res.error ?? 'Failed to save integrations.' },
    );
  }

  if (isCityAdmin) {
    const emailStatus = String(cityIntegrations?.email?.status ?? 'not_configured');
    const smsStatus = String(cityIntegrations?.sms?.status ?? 'not_configured');
    return (
      <PageContainer className="space-y-6">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/admin/settings">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Settings
          </Link>
        </Button>

        <PageHeader
          title="Integration Status (Read-Only)"
          description="Integration configuration and credentials are managed by Super Admin."
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="space-y-2 p-5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                <Mail className="h-4 w-4 text-primary" /> Email
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium capitalize text-foreground">
                {emailStatus === 'connected' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <XCircle className="h-3.5 w-3.5 text-muted-foreground" />
                )}
                {emailStatus.replace(/_/g, ' ')}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Provider: {String(cityIntegrations?.email?.provider ?? 'smtp').toUpperCase()}
              {cityIntegrations?.email?.from_email
                ? ` · From: ${String(cityIntegrations.email.from_email)}`
                : ''}
            </p>
          </Card>

          <Card className="space-y-2 p-5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                <MessageSquare className="h-4 w-4 text-primary" /> SMS
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium capitalize text-foreground">
                {smsStatus === 'connected' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <XCircle className="h-3.5 w-3.5 text-muted-foreground" />
                )}
                {smsStatus.replace(/_/g, ' ')}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Provider: {String(cityIntegrations?.sms?.provider ?? 'msg91').toUpperCase()}
              {cityIntegrations?.sms?.sender_id
                ? ` · Sender ID: ${String(cityIntegrations.sms.sender_id)}`
                : ''}
            </p>
          </Card>

          <Card className="space-y-1 p-5">
            <h3 className="text-sm font-semibold text-foreground">WhatsApp</h3>
            <p className="text-xs text-muted-foreground">Not configured</p>
          </Card>

          <Card className="space-y-1 p-5">
            <h3 className="text-sm font-semibold text-foreground">Cloud Calling</h3>
            <p className="text-xs text-muted-foreground">Not configured</p>
          </Card>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/admin/settings">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Settings
        </Link>
      </Button>

      <PageHeader
        title="Integrations"
        description="Configure outbound Email (SMTP / AWS SES) and SMS gateways. Secrets are AES-256 encrypted and masked."
        actions={
          <Button size="sm" onClick={handleSave}>
            <Save className="mr-1.5 h-4 w-4" /> Save Changes
          </Button>
        }
      />

      {notice ? (
        <div
          className={
            notice.ok
              ? 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400'
              : 'rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'
          }
        >
          {notice.text}
        </div>
      ) : null}

      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Mail className="h-4 w-4 text-primary" /> Email Provider
          </h2>
          <div className="w-40">
            <StaticDropdown<string>
              options={EMAIL_PROVIDER_OPTIONS}
              value={emailProvider}
              onChange={(v) => setEmailProvider(typeof v === 'string' ? v : 'smtp')}
            />
          </div>
        </div>

        {emailProvider === 'smtp' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="smtp-host">SMTP Host</Label>
              <Input id="smtp-host" value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="smtp-port">SMTP Port</Label>
              <Input id="smtp-port" type="number" value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="smtp-user">SMTP Username</Label>
              <Input id="smtp-user" value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="smtp-pass">SMTP Password (Encrypted)</Label>
              <Input id="smtp-pass" type="password" value={smtpPass} onChange={(e) => setSmtpPass(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="smtp-from">From Email</Label>
              <Input id="smtp-from" value={smtpFrom} onChange={(e) => setSmtpFrom(e.target.value)} />
            </div>
            <div className="flex items-center gap-2 pt-6">
              <Switch id="smtp-secure" checked={smtpSecure} onCheckedChange={setSmtpSecure} />
              <Label htmlFor="smtp-secure">Use TLS / SSL</Label>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="ses-region">SES Region</Label>
              <Input id="ses-region" value={sesRegion} onChange={(e) => setSesRegion(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ses-key">Access Key (Encrypted)</Label>
              <Input id="ses-key" type="password" value={sesAccess} onChange={(e) => setSesAccess(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ses-secret">Secret Key (Encrypted)</Label>
              <Input id="ses-secret" type="password" value={sesSecret} onChange={(e) => setSesSecret(e.target.value)} />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Input
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
            placeholder="test@example.com"
            className="max-w-xs"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => testConnection('email', testEmail)}
          >
            Test Email Connection
          </Button>
          {testStatus.email ? (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              {testStatus.email.ok ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <XCircle className="h-3.5 w-3.5 text-destructive" />
              )}
              {testStatus.email.message}
            </span>
          ) : null}
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <MessageSquare className="h-4 w-4 text-primary" /> SMS Gateway
          </h2>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Switch id="sms-enabled" checked={smsEnabled} onCheckedChange={setSmsEnabled} />
              <Label htmlFor="sms-enabled" className="text-xs">Enabled</Label>
            </div>
            <div className="w-36">
              <StaticDropdown<string>
                options={SMS_PROVIDER_OPTIONS}
                value={smsProvider}
                onChange={(v) => setSmsProvider(typeof v === 'string' ? v : 'msg91')}
              />
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="sms-key">API Key (Encrypted)</Label>
            <Input id="sms-key" type="password" value={smsKey} onChange={(e) => setSmsKey(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="sms-sender">Sender ID</Label>
            <Input id="sms-sender" value={smsSender} onChange={(e) => setSmsSender(e.target.value)} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Input
            value={testMobile}
            onChange={(e) => setTestMobile(e.target.value)}
            placeholder="9876543210"
            className="max-w-xs"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => testConnection('sms', testMobile)}
          >
            Test SMS Connection
          </Button>
          {testStatus.sms ? (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              {testStatus.sms.ok ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <XCircle className="h-3.5 w-3.5 text-destructive" />
              )}
              {testStatus.sms.message}
            </span>
          ) : null}
        </div>
      </Card>

      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-foreground">WhatsApp (Phase 2 — Disabled)</h3>
          <p className="text-xs text-muted-foreground">Coming soon — flag only in Phase 1.</p>
        </div>
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-foreground">Cloud Calling (Phase 2 — Disabled)</h3>
          <p className="text-xs text-muted-foreground">Coming soon — flag only in Phase 1.</p>
        </div>
      </Card>
    </PageContainer>
  );
}
