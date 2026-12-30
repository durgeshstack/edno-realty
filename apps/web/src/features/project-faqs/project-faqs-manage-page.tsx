'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Eye,
  EyeOff,
  MessageCircleQuestion,
  Reply,
  Send,
} from 'lucide-react';
import { feedbackModal } from '@/components/common/feedback-modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { formatRelativeTime } from '@/features/discovery/utils/format';
import { cn, formatProjectName } from '@/lib/utils';
import {
  answerManagedFaq,
  fetchManagedFaqs,
  updateManagedFaq,
  type ManageProjectFaq,
  type ProjectFaqStatus,
} from './project-faqs.api';

function StatusBadge({ status, isPublic }: { status: ProjectFaqStatus; isPublic: boolean }) {
  if (status === 'hidden' || (!isPublic && status === 'answered')) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-badge px-2.5 py-0.5 text-[11px] font-semibold text-slate-badge-foreground">
        Hidden
      </span>
    );
  }
  if (status === 'answered') {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-badge px-2.5 py-0.5 text-[11px] font-semibold text-emerald-badge-foreground">
        Answered
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-amber-badge px-2.5 py-0.5 text-[11px] font-semibold text-amber-badge-foreground">
      Pending
    </span>
  );
}

interface ProjectFaqsManagePageProps {
  scope: 'builder' | 'admin';
  title?: string;
  description?: string;
}

export function ProjectFaqsManagePage({
  scope,
  title = 'Project FAQs',
  description = 'Reply to buyer questions. Answers publish immediately on the project page and notify the customer by email.',
}: ProjectFaqsManagePageProps) {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = React.useState<'all' | ProjectFaqStatus>('all');
  const [replyingId, setReplyingId] = React.useState<number | null>(null);
  const [draftAnswer, setDraftAnswer] = React.useState('');
  const [busyId, setBusyId] = React.useState<number | null>(null);

  const faqsQuery = useQuery({
    queryKey: ['managed-faqs', scope, statusFilter],
    queryFn: () => fetchManagedFaqs(scope, statusFilter),
  });

  const faqs = faqsQuery.data ?? [];
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['managed-faqs', scope] });
    void qc.invalidateQueries({ queryKey: ['public', 'project-faqs'] });
  };

  const handleOpenReply = (faq: ManageProjectFaq) => {
    setReplyingId(faq.id);
    setDraftAnswer(faq.answer ?? '');
  };

  const handleSaveAnswer = async (faq: ManageProjectFaq) => {
    if (draftAnswer.trim().length < 3) {
      feedbackModal.error({
        title: 'Answer required',
        description: 'Please enter at least 3 characters.',
      });
      return;
    }
    setBusyId(faq.id);
    try {
      await answerManagedFaq(scope, faq.id, draftAnswer.trim(), true);
      setReplyingId(null);
      setDraftAnswer('');
      invalidate();
      feedbackModal.success({
        title: 'Answer published',
        description: 'The answer is now live on the project page and the buyer has been notified via email.',
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Failed to publish answer',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleVisibility = async (faq: ManageProjectFaq) => {
    const nextHidden = faq.status !== 'hidden';
    setBusyId(faq.id);
    try {
      await updateManagedFaq(scope, faq.id, {
        status: nextHidden ? 'hidden' : faq.answer ? 'answered' : 'pending',
        is_public: !nextHidden,
      });
      invalidate();
    } catch (err) {
      feedbackModal.error({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Unable to update FAQ visibility.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PageContainer>
      <PageHeader title={title} description={description} />

      <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-border pb-3">
        {(['all', 'pending', 'answered', 'hidden'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={cn(
              'rounded-full px-4 py-1.5 text-xs font-semibold capitalize transition-colors',
              statusFilter === tab
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:text-foreground',
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {faqsQuery.isLoading ? (
        <LoadingState label="Loading project FAQs..." />
      ) : faqsQuery.isError ? (
        <ErrorState
          title="Unable to load FAQs"
          description="Please check your connection and try again."
          onRetry={() => void faqsQuery.refetch()}
        />
      ) : faqs.length === 0 ? (
        <EmptyState
          icon={<MessageCircleQuestion className="h-6 w-6 text-muted-foreground" />}
          title="No questions found"
          description="Buyer questions submitted on project pages will appear here."
        />
      ) : (
        <div className="space-y-3">
          {faqs.map((faq) => {
            const isReplying = replyingId === faq.id;
            return (
              <Card key={faq.id} className="space-y-3 border border-border p-4 md:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={faq.status} isPublic={faq.is_public} />
                      <span className="text-xs font-bold text-gold-bronze">
                        {formatProjectName(faq.project_name)}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        · {faq.city_name} · {faq.builder_name.toUpperCase()}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-foreground">{faq.question}</h3>
                    <p className="text-[11px] text-muted-foreground">
                      Asked by <strong>{faq.asker_name}</strong> ({faq.asker_email}
                      {faq.asker_mobile ? ` · ${faq.asker_mobile}` : ''}) ·{' '}
                      {formatRelativeTime(faq.created_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => (isReplying ? setReplyingId(null) : handleOpenReply(faq))}
                    >
                      <Reply className="h-3.5 w-3.5" />
                      {faq.answer ? 'Edit Answer' : 'Reply'}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busyId === faq.id}
                      onClick={() => void handleToggleVisibility(faq)}
                    >
                      {faq.status === 'hidden' ? (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          Show
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          Hide
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {faq.answer && !isReplying ? (
                  <div className="rounded-lg border-l-4 border-gold bg-surface-low px-4 py-3 text-sm">
                    <p className="text-foreground">{faq.answer}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Answered by <strong>{faq.answered_by_name || faq.answered_by_type}</strong>
                      {faq.answered_at ? ` · ${formatRelativeTime(faq.answered_at)}` : ''}
                    </p>
                  </div>
                ) : null}

                {isReplying ? (
                  <div className="space-y-2 rounded-lg border border-border bg-surface-low p-3">
                    <Textarea
                      rows={3}
                      value={draftAnswer}
                      onChange={(e) => setDraftAnswer(e.target.value)}
                      placeholder="Write a clear, helpful answer for the buyer..."
                      className="text-sm"
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setReplyingId(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId === faq.id}
                        onClick={() => void handleSaveAnswer(faq)}
                      >
                        <Send className="h-3.5 w-3.5" />
                        {busyId === faq.id ? 'Publishing...' : 'Publish & Notify Buyer'}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
