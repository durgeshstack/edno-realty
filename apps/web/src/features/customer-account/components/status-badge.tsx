import { cn } from '@/lib/utils';

const TONE_CLASSES: Record<string, string> = {
  green: 'bg-emerald-tint text-emerald-tint-foreground',
  blue: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  purple: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300',
  yellow: 'bg-gold-tint text-gold-tint-foreground',
  red: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
};

export function CustomerStatusBadge({
  label,
  tone = 'yellow',
  className,
}: {
  label: string;
  tone?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold',
        TONE_CLASSES[tone] ?? TONE_CLASSES.yellow,
        className,
      )}
    >
      {label}
    </span>
  );
}
