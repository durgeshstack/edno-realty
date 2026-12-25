'use client';

import * as React from 'react';
import { Check, Copy, Mail, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface ShareProjectModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectName: string;
  shareUrl: string;
}

export function ShareProjectModal({
  open,
  onOpenChange,
  projectName,
  shareUrl,
}: ShareProjectModalProps) {
  const [copied, setCopied] = React.useState(false);

  const effectiveUrl = React.useMemo(() => {
    if (shareUrl) return shareUrl;
    if (typeof window !== 'undefined') return window.location.href;
    return '';
  }, [shareUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(effectiveUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `Check out ${projectName} on EDNO Realty: ${effectiveUrl}`,
  )}`;
  const mailHref = `mailto:?subject=${encodeURIComponent(
    `${projectName} — EDNO Realty`,
  )}&body=${encodeURIComponent(`Explore verified details for ${projectName}:\n${effectiveUrl}`)}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Share Project</DialogTitle>
          <DialogDescription>Share {projectName} with family, friends, or advisors.</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-2 rounded-xl border border-border bg-portal-surface-low p-2">
            <input
              type="text"
              readOnly
              value={effectiveUrl}
              aria-label="Share URL"
              className="w-full bg-transparent px-2 text-xs text-muted-foreground outline-none"
            />
            <Button type="button" size="sm" onClick={() => void handleCopy()} className="shrink-0">
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Button asChild variant="outline" className="w-full">
              <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="h-4 w-4 text-emerald-verified" />
                WhatsApp
              </a>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <a href={mailHref}>
                <Mail className="h-4 w-4 text-gold-bronze" />
                Email
              </a>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
