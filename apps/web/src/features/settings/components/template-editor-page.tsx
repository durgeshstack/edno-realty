'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Eye, Lock, RotateCcw, Save } from 'lucide-react';
import { renderNotificationTemplate } from '@real-estate/shared';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { decodeRouteId } from '@/lib/url-id';
import { useAuthStore } from '@/stores/auth-store';
import { citySettingsApi } from '../api/settings-api';
import { useSettingsStore } from '../stores/settings-store';
import type { NotificationTemplateItem } from '../types';

export function TemplateEditorPage({ encodedId }: { encodedId: string }): React.JSX.Element {
  const authUser = useAuthStore((s) => s.user);
  const isCityAdmin = authUser?.role === 'city_admin';
  const templates = useSettingsStore((s) => s.templates);
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const updateTemplateAsync = useSettingsStore((s) => s.updateTemplateAsync);
  const resetTemplateAsync = useSettingsStore((s) => s.resetTemplateAsync);
  const [cityTemplate, setCityTemplate] = React.useState<NotificationTemplateItem | null>(null);

  const id = decodeRouteId(encodedId);

  React.useEffect(() => {
    if (!isCityAdmin) {
      void loadSettings(true);
      return;
    }
    if (!id) return;
    let active = true;
    void citySettingsApi
      .getTemplate(id)
      .then((t) => {
        if (!active) return;
        setCityTemplate({
          id: t.id,
          code: t.code,
          name: t.code.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
          category: 'notification',
          channel: t.channel === 'sms' ? 'sms' : 'email',
          subject: t.subject,
          body: t.body,
          variables: t.variables,
          is_active: t.is_active,
          is_system: t.is_system,
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isCityAdmin, loadSettings, id]);

  const template = isCityAdmin ? cityTemplate : templates.find((t) => t.id === id);
  const isReadOnly = Boolean(template?.is_system || isCityAdmin);

  const [subject, setSubject] = React.useState(template?.subject ?? '');
  const [body, setBody] = React.useState(template?.body ?? '');
  const [isActive, setIsActive] = React.useState(template?.is_active ?? true);
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string } | null>(null);

  React.useEffect(() => {
    if (!template) return;
    setSubject(template.subject ?? '');
    setBody(template.body);
    setIsActive(template.is_active);
  }, [template]);

  if (!template) {
    return (
      <PageContainer>
        <Card className="p-8 text-center text-sm text-muted-foreground">Template not found.</Card>
      </PageContainer>
    );
  }

  const sampleData = Object.fromEntries(
    template.variables.map((v) => [
      v,
      v === 'company_name'
        ? 'Edno Realty'
        : v === 'otp'
          ? '482910'
          : v === 'payout_amount'
            ? '₹1,27,400'
            : `Sample_${v}`,
    ]),
  );

  const rendered = renderNotificationTemplate({
    subject: template.channel === 'email' ? subject : null,
    body,
    allowed_variables: template.variables,
    sample_data: sampleData,
  });

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/admin/settings/notifications">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Templates
        </Link>
      </Button>

      <PageHeader
        title={`${isReadOnly ? 'View' : 'Edit'} Template: ${template.name}`}
        description={`Code: ${template.code} · Channel: ${template.channel.toUpperCase()}`}
      />

      {isReadOnly ? (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
          <Lock className="h-4 w-4" />
          {template.is_system
            ? 'System OTP template — read-only and locked from editing.'
            : 'Notification templates are managed by Super Admin (read-only).'}
        </div>
      ) : null}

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
          <Label htmlFor="tpl-active">Template Active</Label>
          <Switch
            id="tpl-active"
            checked={isActive}
            disabled={isReadOnly}
            onCheckedChange={setIsActive}
          />
        </div>

        {template.channel === 'email' ? (
          <div className="space-y-1.5">
            <Label htmlFor="tpl-subject">Subject</Label>
            <Input
              id="tpl-subject"
              value={subject}
              disabled={isReadOnly}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="tpl-body">Body</Label>
          <textarea
            id="tpl-body"
            rows={8}
            disabled={isReadOnly}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            Available Variables (click to insert)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {template.variables.map((v) => (
              <button
                key={v}
                type="button"
                disabled={isReadOnly}
                onClick={() => setBody((prev) => `${prev} {{${v}}}`)}
                className="rounded-full border border-border bg-muted/40 px-2.5 py-1 font-mono text-[11px] text-foreground transition-colors hover:bg-muted disabled:opacity-50"
              >
                {`{{${v}}}`}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          <Button variant="outline" size="sm" onClick={() => setPreviewOpen(true)}>
            <Eye className="mr-1.5 h-4 w-4" /> Preview
          </Button>
          {!isReadOnly ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void resetTemplateAsync(template.id).then((res) => {
                    setNotice(
                      res.ok
                        ? { ok: true, text: 'Template reset to default.' }
                        : { ok: false, text: res.error ?? 'Reset failed.' },
                    );
                  });
                }}
              >
                <RotateCcw className="mr-1.5 h-4 w-4" /> Reset to Default
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  void updateTemplateAsync(template.id, {
                    subject: template.channel === 'email' ? subject : null,
                    body,
                    is_active: isActive,
                  }).then((res) => {
                    setNotice(
                      res.ok
                        ? { ok: true, text: 'Template updated.' }
                        : { ok: false, text: res.error ?? 'Failed to update template.' },
                    );
                  });
                }}
              >
                <Save className="mr-1.5 h-4 w-4" /> Save
              </Button>
            </>
          ) : null}
        </div>
      </Card>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Template Preview</DialogTitle>
            <DialogDescription>Rendered with sample values</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-4 text-xs">
            {rendered.subject ? (
              <p className="font-semibold text-foreground">Subject: {rendered.subject}</p>
            ) : null}
            <pre className="whitespace-pre-wrap font-sans text-sm text-foreground">
              {rendered.body}
            </pre>
            {rendered.invalid_variables.length > 0 ? (
              <p className="text-destructive">
                Invalid variables: {rendered.invalid_variables.join(', ')}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button onClick={() => setPreviewOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
