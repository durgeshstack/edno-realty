'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, MessageCircleQuestion, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatRelativeTime } from '@/features/discovery/utils/format';
import { cn, formatProjectName } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import {
  fetchPublicProjectFaqs,
  submitPublicProjectQuestion,
} from './project-faqs.api';

interface ProjectFaqsSectionProps {
  projectId: number;
  projectName: string;
}

export function ProjectFaqsSection({ projectId, projectName }: ProjectFaqsSectionProps) {
  const user = useAuthStore((s) => s.user);
  const [openId, setOpenId] = React.useState<number | null>(null);
  const [showForm, setShowForm] = React.useState(false);

  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [question, setQuestion] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitted, setSubmitted] = React.useState(false);

  React.useEffect(() => {
    const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
    if (fullName && !name) setName(fullName);
    if (user?.email && !email) setEmail(user.email);
  }, [email, name, user]);

  const faqsQuery = useQuery({
    queryKey: ['public', 'project-faqs', projectId],
    queryFn: () => fetchPublicProjectFaqs(projectId),
  });

  const faqs = faqsQuery.data ?? [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address so we can notify you.');
      return;
    }
    if (question.trim().length < 8) {
      setError('Please write a question of at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await submitPublicProjectQuestion(projectId, {
        asker_name: name.trim(),
        asker_email: email.trim(),
        asker_mobile: mobile.trim() || null,
        question: question.trim(),
      });
      setQuestion('');
      setSubmitted(true);
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit your question.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="project-faqs"
      className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-card md:p-6"
    >
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
            <MessageCircleQuestion className="h-3.5 w-3.5" />
            Buyer Q&amp;A / FAQs
          </div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Questions about {formatProjectName(projectName)}
          </h2>
          <p className="text-xs text-muted-foreground">
            Ask anything about pricing, possession, approvals, or amenities — answered directly by
            the builder or EDNO city team.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => {
            setSubmitted(false);
            setShowForm((prev) => !prev);
          }}
        >
          <MessageCircleQuestion className="h-3.5 w-3.5" />
          {showForm ? 'Close Form' : 'Ask a Question'}
        </Button>
      </div>

      {submitted ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-tint px-4 py-3 text-xs font-medium text-emerald-tint-foreground">
          Thank you! Your question has been sent to the builder and our city team. We will email you
          as soon as it is answered.
        </div>
      ) : null}

      {showForm ? (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-3 rounded-lg border border-border bg-surface-low p-4"
        >
          {error ? (
            <p className="rounded bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
              {error}
            </p>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="faq-name" className="text-xs">
                Your Name *
              </Label>
              <Input
                id="faq-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="faq-email" className="text-xs">
                Email Address *
              </Label>
              <Input
                id="faq-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="faq-mobile" className="text-xs">
                Mobile (Optional)
              </Label>
              <Input
                id="faq-mobile"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+91 98XXXXXXXX"
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="faq-question" className="text-xs">
              Your Question *
            </Label>
            <Textarea
              id="faq-question"
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. Is covered parking included in the base price? What is the RERA possession date?"
              className="text-xs"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submitting}>
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Submitting...' : 'Submit Question'}
            </Button>
          </div>
        </form>
      ) : null}

      {faqs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface-low/50 px-4 py-8 text-center text-xs text-muted-foreground">
          No questions answered yet. Be the first to ask about {formatProjectName(projectName)}!
        </div>
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border">
          {faqs.map((item) => {
            const isOpen = openId === item.id;
            const roleLabel =
              item.answered_by_type === 'builder'
                ? 'Builder'
                : item.answered_by_type === 'city_admin'
                  ? 'City Team'
                  : 'EDNO Support';
            return (
              <div key={item.id} className="bg-card">
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface-low/60"
                >
                  <span className="text-sm font-semibold text-foreground">{item.question}</span>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                      isOpen && 'rotate-180 text-gold-bronze',
                    )}
                  />
                </button>
                {isOpen ? (
                  <div className="space-y-2 border-t border-border/60 bg-surface-low/40 px-4 py-3.5 text-sm">
                    <p className="leading-relaxed text-foreground">{item.answer}</p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <span className="rounded-full bg-gold-tint px-2 py-0.5 font-semibold text-gold-tint-foreground">
                        Answered by {item.answered_by_name || roleLabel} ({roleLabel})
                      </span>
                      {item.answered_at ? (
                        <span>· {formatRelativeTime(item.answered_at)}</span>
                      ) : null}
                      <span>· Asked by {item.asker_name}</span>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
