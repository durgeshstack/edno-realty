'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileUp,
  History,
  Loader2,
  Search,
} from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import {
  BANK_ACCOUNT_NUMBER_REGEX,
  INDIAN_GSTIN_REGEX,
  INDIAN_IFSC_REGEX,
  INDIAN_MOBILE_REGEX,
  INDIAN_PAN_REGEX,
  normalizeIndianMobile,
} from '@real-estate/validation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { apiClient, ApiClientError } from '@/lib/api-client';

interface KycDocItem {
  key: string;
  label: string;
  file_name: string;
  uploaded: boolean;
}

interface HistoryItem {
  id: number;
  action: string;
  summary: string;
  reason: string | null;
  timestamp: string;
}

interface PartnerStatusData {
  id: number;
  reference_code: string;
  status: 'pending' | 'approved' | 'rejected';
  rejection_reason: string | null;
  reviewed_at: string | null;
  created_at: string;
  can_resubmit: boolean;
  kyc_documents?: KycDocItem[];
  history?: HistoryItem[];
  application: {
    name: string;
    category: string;
    email: string;
    mobile: string;
    business_name: string;
    business_address: string;
    gstin: string;
    rera_agent_number: string;
    pan: string;
    bank_account_name: string;
    bank_account_number: string;
    bank_ifsc: string;
    bank_name: string;
  };
}

const DEFAULT_DOC_SLOTS: Array<{ key: string; label: string }> = [
  { key: 'pan', label: 'PAN Card' },
  { key: 'aadhaar', label: 'Aadhaar / ID Proof' },
  { key: 'business_proof', label: 'Business Proof' },
  { key: 'rera_cert', label: 'RERA Certificate' },
];

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? String(iso)
    : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export function PartnerStatusPage(): React.JSX.Element {
  const [lookupEmail, setLookupEmail] = React.useState('');
  const [lookupRef, setLookupRef] = React.useState('');
  const [checking, setChecking] = React.useState(false);
  const [lookupError, setLookupError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<PartnerStatusData | null>(null);

  const [form, setForm] = React.useState({
    name: '',
    mobile: '',
    business_name: '',
    business_address: '',
    gstin: '',
    rera_agent_number: '',
    pan: '',
    bank_account_name: '',
    bank_account_number: '',
    bank_ifsc: '',
    bank_name: '',
  });
  const [docs, setDocs] = React.useState<KycDocItem[]>([]);
  const [replacedKeys, setReplacedKeys] = React.useState<Record<string, boolean>>({});
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [resubmitted, setResubmitted] = React.useState(false);

  const loadStatus = async (emailVal: string, refVal: string) => {
    const res = await apiClient.post<ApiSuccessResponse<PartnerStatusData>>(
      '/public/partner-registration/status',
      { email: emailVal.trim(), reference_code: refVal.trim().toUpperCase() },
    );
    setResult(res.data);
    const a = res.data.application;
    setForm({
      name: a.name,
      mobile: a.mobile,
      business_name: a.business_name,
      business_address: a.business_address,
      gstin: a.gstin,
      rera_agent_number: a.rera_agent_number,
      pan: a.pan,
      bank_account_name: a.bank_account_name,
      bank_account_number: a.bank_account_number,
      bank_ifsc: a.bank_ifsc,
      bank_name: a.bank_name,
    });
    const existingByKey = new Map((res.data.kyc_documents ?? []).map((d) => [d.key, d]));
    const merged = DEFAULT_DOC_SLOTS.map((slot) => {
      const ex = existingByKey.get(slot.key);
      return {
        key: slot.key,
        label: ex?.label ?? slot.label,
        file_name: ex?.file_name ?? '',
        uploaded: Boolean(ex?.uploaded && ex?.file_name),
      };
    });
    setDocs(merged);
    setReplacedKeys({});
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setSubmitError(null);
    setResubmitted(false);
    setFieldErrors({});
    setChecking(true);
    try {
      await loadStatus(lookupEmail, lookupRef);
    } catch (err) {
      setResult(null);
      setLookupError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to check application status. Please try again.',
      );
    } finally {
      setChecking(false);
    }
  };

  const handleDocReplace = (key: string, fileName: string) => {
    setDocs((prev) =>
      prev.map((d) => (d.key === key ? { ...d, file_name: fileName, uploaded: Boolean(fileName) } : d)),
    );
    setReplacedKeys((prev) => ({ ...prev, [key]: true }));
  };

  const handleResubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    setSubmitError(null);
    const errors: Record<string, string> = {};

    const normalizedMobile = normalizeIndianMobile(form.mobile);
    const normalizedPan = form.pan.trim().toUpperCase();
    const normalizedGstin = form.gstin.trim().toUpperCase();
    const normalizedIfsc = form.bank_ifsc.trim().toUpperCase();
    const normalizedAccount = form.bank_account_number.trim().replace(/[\s-]/g, '');

    if (!INDIAN_MOBILE_REGEX.test(normalizedMobile)) {
      errors.mobile = 'Enter a valid 10-digit Indian mobile number starting with 6-9.';
    }
    if (!INDIAN_PAN_REGEX.test(normalizedPan)) {
      errors.pan = 'Enter a valid 10-character PAN (e.g. AAACA1234A).';
    }
    if (normalizedGstin && !INDIAN_GSTIN_REGEX.test(normalizedGstin)) {
      errors.gstin = 'Enter a valid 15-character GSTIN (e.g. 08AAACA1234A1Z5).';
    }
    if (!BANK_ACCOUNT_NUMBER_REGEX.test(normalizedAccount)) {
      errors.bank_account_number = 'Bank account number must be 9 to 18 digits.';
    }
    if (!INDIAN_IFSC_REGEX.test(normalizedIfsc)) {
      errors.bank_ifsc = 'Enter a valid 11-character IFSC code (e.g. HDFC0001234).';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSubmitError('Please fix the highlighted validation errors before resubmitting.');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await apiClient.post('/public/partner-registration/resubmit', {
        email: result.application.email,
        reference_code: result.reference_code,
        name: form.name.trim(),
        mobile: normalizedMobile,
        business_name: form.business_name.trim(),
        business_address: form.business_address.trim(),
        gstin: normalizedGstin,
        rera_agent_number: form.rera_agent_number.trim(),
        pan: normalizedPan,
        kyc_documents: docs.filter((d) => d.uploaded && d.file_name),
        bank_account_name: form.bank_account_name.trim(),
        bank_account_number: normalizedAccount,
        bank_ifsc: normalizedIfsc,
        bank_name: form.bank_name.trim(),
      });
      setResubmitted(true);
      await loadStatus(result.application.email, result.reference_code);
    } catch (err) {
      setSubmitError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to resubmit your application. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-portal-surface px-4 py-10 md:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/partner-register"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold-bronze hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Partner Registration
            </Link>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
              Partner Application Status
            </h1>
            <p className="text-sm text-muted-foreground">
              Track every review step, replace flagged KYC documents, and resubmit directly.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/login">Sign In</Link>
          </Button>
        </div>

        <Card className="border-border bg-card shadow-card">
          <CardContent className="p-6">
            <form onSubmit={handleLookup} className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-end">
              <div className="space-y-1.5 sm:col-span-5">
                <Label htmlFor="ps-email">Registered Email *</Label>
                <Input
                  id="ps-email"
                  type="email"
                  value={lookupEmail}
                  onChange={(e) => setLookupEmail(e.target.value)}
                  placeholder="partner@domain.in"
                  required
                />
              </div>
              <div className="space-y-1.5 sm:col-span-4">
                <Label htmlFor="ps-ref">Reference Code *</Label>
                <Input
                  id="ps-ref"
                  value={lookupRef}
                  onChange={(e) => setLookupRef(e.target.value.toUpperCase())}
                  placeholder="REQ-2026-0001"
                  className="font-mono uppercase"
                  required
                />
              </div>
              <div className="sm:col-span-3">
                <Button type="submit" disabled={checking} className="w-full gap-1.5">
                  {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  Check Status
                </Button>
              </div>
            </form>
            {lookupError ? <p className="mt-3 text-xs font-medium text-destructive">{lookupError}</p> : null}
          </CardContent>
        </Card>

        {result ? (
          <>
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-5 p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                  <div className="flex items-start gap-3">
                    {result.status === 'approved' ? (
                      <CheckCircle2 className="mt-0.5 h-6 w-6 text-emerald-verified" />
                    ) : result.status === 'rejected' ? (
                      <AlertCircle className="mt-0.5 h-6 w-6 text-destructive" />
                    ) : (
                      <Clock className="mt-0.5 h-6 w-6 text-gold-bronze" />
                    )}
                    <div>
                      <p className="font-mono text-xs font-bold text-gold-bronze">{result.reference_code}</p>
                      <h2 className="text-lg font-bold capitalize text-foreground">
                        {result.status === 'pending'
                          ? 'Pending Review'
                          : result.status === 'approved'
                            ? 'Approved'
                            : 'Rejected — Action Required'}
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        {resubmitted
                          ? 'Your corrected application and documents have been resubmitted and are back in review.'
                          : result.status === 'approved'
                            ? 'Your partner account is approved. Check your email for login setup instructions.'
                            : result.status === 'pending'
                              ? 'Our compliance team is reviewing your KYC details and documents.'
                              : 'Replace flagged documents and fix the details below, then resubmit.'}
                      </p>
                    </div>
                  </div>
                </div>

                {result.status === 'rejected' && result.rejection_reason ? (
                  <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
                    <p className="text-xs font-bold uppercase tracking-wider">Rejection Reason</p>
                    <p className="mt-1">{result.rejection_reason}</p>
                  </div>
                ) : null}

                {result.can_resubmit ? (
                  <form onSubmit={handleResubmit} className="space-y-5">
                    {/* KYC Documents Replacement */}
                    <div className="space-y-2.5 rounded-xl border border-border bg-background p-4">
                      <div>
                        <h3 className="text-sm font-bold text-foreground">
                          KYC Documents (Upload / Replace)
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Upload clear, valid PDF/JPG/PNG documents to replace any rejected file.
                        </p>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {docs.map((doc) => (
                          <div
                            key={doc.key}
                            className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card p-3"
                          >
                            <div className="min-w-0">
                              <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                                {doc.label}
                                {replacedKeys[doc.key] ? (
                                  <span className="rounded bg-emerald-tint px-1.5 py-0.5 text-[10px] font-bold text-emerald-tint-foreground">
                                    Updated
                                  </span>
                                ) : null}
                              </p>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {doc.file_name || 'Not uploaded'}
                              </p>
                            </div>
                            <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-border bg-background px-2.5 py-1.5 text-[11px] font-semibold text-foreground hover:border-gold">
                              <FileUp className="h-3.5 w-3.5 text-gold-bronze" />
                              {doc.file_name ? 'Replace' : 'Upload'}
                              <input
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png"
                                className="sr-only"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) handleDocReplace(doc.key, file.name);
                                }}
                              />
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="pr-name">Full Name *</Label>
                        <Input id="pr-name" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} required />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pr-mobile">Mobile Number *</Label>
                        <Input
                          id="pr-mobile"
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          pattern="[6-9][0-9]{9}"
                          value={form.mobile}
                          onChange={(e) => {
                            setForm((p) => ({ ...p, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) }));
                            setFieldErrors((p) => ({ ...p, mobile: '' }));
                          }}
                          required
                        />
                        {fieldErrors.mobile ? <p className="text-[11px] font-medium text-destructive">{fieldErrors.mobile}</p> : null}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="pr-bname">Business / Firm Name</Label>
                        <Input id="pr-bname" value={form.business_name} onChange={(e) => setForm((p) => ({ ...p, business_name: e.target.value }))} />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pr-rera">RERA Agent Number</Label>
                        <Input id="pr-rera" value={form.rera_agent_number} onChange={(e) => setForm((p) => ({ ...p, rera_agent_number: e.target.value.toUpperCase() }))} className="font-mono uppercase" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="pr-pan">PAN *</Label>
                        <Input
                          id="pr-pan"
                          value={form.pan}
                          maxLength={10}
                          onChange={(e) => {
                            setForm((p) => ({ ...p, pan: e.target.value.toUpperCase().slice(0, 10) }));
                            setFieldErrors((p) => ({ ...p, pan: '' }));
                          }}
                          className="font-mono uppercase"
                          required
                        />
                        {fieldErrors.pan ? <p className="text-[11px] font-medium text-destructive">{fieldErrors.pan}</p> : null}
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pr-gstin">GSTIN (optional)</Label>
                        <Input
                          id="pr-gstin"
                          value={form.gstin}
                          maxLength={15}
                          onChange={(e) => {
                            setForm((p) => ({ ...p, gstin: e.target.value.toUpperCase().slice(0, 15) }));
                            setFieldErrors((p) => ({ ...p, gstin: '' }));
                          }}
                          className="font-mono uppercase"
                        />
                        {fieldErrors.gstin ? <p className="text-[11px] font-medium text-destructive">{fieldErrors.gstin}</p> : null}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="pr-addr">Business Address</Label>
                      <Textarea id="pr-addr" rows={2} value={form.business_address} onChange={(e) => setForm((p) => ({ ...p, business_address: e.target.value }))} />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="pr-baccname">Account Holder Name *</Label>
                        <Input id="pr-baccname" value={form.bank_account_name} onChange={(e) => setForm((p) => ({ ...p, bank_account_name: e.target.value }))} required />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pr-bankname">Bank Name *</Label>
                        <Input id="pr-bankname" value={form.bank_name} onChange={(e) => setForm((p) => ({ ...p, bank_name: e.target.value }))} required />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pr-bacc">Account Number *</Label>
                        <Input
                          id="pr-bacc"
                          inputMode="numeric"
                          value={form.bank_account_number}
                          onChange={(e) => {
                            setForm((p) => ({ ...p, bank_account_number: e.target.value }));
                            setFieldErrors((p) => ({ ...p, bank_account_number: '' }));
                          }}
                          className="font-mono"
                          required
                        />
                        {fieldErrors.bank_account_number ? <p className="text-[11px] font-medium text-destructive">{fieldErrors.bank_account_number}</p> : null}
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pr-ifsc">IFSC Code *</Label>
                        <Input
                          id="pr-ifsc"
                          value={form.bank_ifsc}
                          maxLength={11}
                          onChange={(e) => {
                            setForm((p) => ({ ...p, bank_ifsc: e.target.value.toUpperCase().slice(0, 11) }));
                            setFieldErrors((p) => ({ ...p, bank_ifsc: '' }));
                          }}
                          className="font-mono uppercase"
                          required
                        />
                        {fieldErrors.bank_ifsc ? <p className="text-[11px] font-medium text-destructive">{fieldErrors.bank_ifsc}</p> : null}
                      </div>
                    </div>

                    {submitError ? <p className="text-xs font-medium text-destructive">{submitError}</p> : null}

                    <div className="flex justify-end pt-2">
                      <Button type="submit" disabled={submitting}>
                        {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                        Resubmit Application
                      </Button>
                    </div>
                  </form>
                ) : null}
              </CardContent>
            </Card>

            {/* Full Review & Resubmission History Timeline */}
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-3 p-6">
                <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <History className="h-4 w-4 text-gold-bronze" />
                  Application History ({result.history?.length ?? 0})
                </h3>
                {(result.history ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">Submitted on {fmtDateTime(result.created_at)}</p>
                ) : (
                  <ol className="space-y-2.5 border-l border-border pl-4 text-xs">
                    {result.history!.map((h) => (
                      <li key={h.id} className="relative space-y-0.5">
                        <span
                          className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ${
                            h.action === 'reject'
                              ? 'bg-destructive'
                              : h.action === 'approve'
                                ? 'bg-emerald-verified'
                                : 'bg-gold'
                          }`}
                        />
                        <p className="font-semibold capitalize text-foreground">{h.summary}</p>
                        {h.reason ? <p className="text-destructive">Reason: {h.reason}</p> : null}
                        <p className="font-mono text-[11px] text-muted-foreground">{fmtDateTime(h.timestamp)}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </main>
  );
}
