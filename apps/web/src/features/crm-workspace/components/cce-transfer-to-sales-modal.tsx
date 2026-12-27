'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { apiClient, ApiClientError } from '@/lib/api-client';

export interface CceTransferTarget {
  id: number;
  lead_code: string;
  customer_name: string;
}

interface SalesExecutiveOption {
  id: number;
  employee_code: string;
  name: string;
  email: string;
}

interface CceTransferToSalesModalProps {
  lead: CceTransferTarget | null;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => Promise<void>;
}

export function CceTransferToSalesModal({
  lead,
  onOpenChange,
  onSuccess,
}: CceTransferToSalesModalProps) {
  const open = Boolean(lead);
  const [salesExecId, setSalesExecId] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const seQuery = useQuery({
    queryKey: ['cce-leads', 'sales-executives', lead?.id],
    enabled: open && Boolean(lead?.id),
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccessResponse<SalesExecutiveOption[]>>(
          `/crm/cc-executive/leads/${lead!.id}/sales-executives`,
        )
      ).data,
  });

  React.useEffect(() => {
    if (open) {
      setSalesExecId('');
      setNotes('');
    }
  }, [open, lead?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    if (!salesExecId) {
      feedbackModal.error({
        title: 'Sales Executive Required',
        description: 'Select an active Sales Executive for this lead’s city.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.post<ApiSuccessResponse<{ assigned_name: string }>>(
        `/crm/cc-executive/leads/${lead.id}/transfer-to-sales`,
        {
          sales_executive_id: Number(salesExecId),
          notes: notes.trim() || undefined,
        },
      );
      feedbackModal.success({
        title: 'Transferred to Sales',
        description: `Lead ${lead.lead_code} assigned directly to ${res.data.assigned_name}.`,
      });
      await onSuccess();
      onOpenChange(false);
    } catch (err) {
      feedbackModal.error({
        title: 'Transfer Failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to transfer lead.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const options = (seQuery.data ?? []).map((se) => ({
    value: String(se.id),
    label: `${se.name} (${se.employee_code})`,
  }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Transfer to Sales Executive</DialogTitle>
          <DialogDescription>
            {lead
              ? `Transfer ${lead.lead_code} (${lead.customer_name}) directly to a Sales Executive in this city.`
              : ''}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs">
              Sales Executive <span className="text-destructive">*</span>
            </Label>
            <StaticDropdown
              options={options}
              value={salesExecId}
              onChange={(v) => {
                if (typeof v === 'string') setSalesExecId(v);
              }}
              placeholder={
                seQuery.isLoading
                  ? 'Loading sales executives...'
                  : options.length === 0
                    ? 'No active Sales Executives in this city'
                    : 'Select Sales Executive'
              }
              searchable
              clearable={false}
              className="h-9 text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Handoff Notes (optional)</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Summarize customer requirements, budget, or site visit preference..."
              rows={3}
              className="text-xs"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting || !salesExecId}
              className="gap-1.5"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Transfer Lead
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
