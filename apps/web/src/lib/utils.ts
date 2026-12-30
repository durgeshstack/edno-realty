import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Formats a project name in capitalized case (e.g. "edno realty project" -> "Edno Realty Project")
 * while preserving existing uppercase letters inside acronyms (e.g. "EDNO", "3BHK").
 */
export function formatProjectName(name: string | null | undefined): string {
  if (!name) return '';
  return name.trim().replace(/(^|\s)([a-z])/g, (_, prefix: string, ch: string) => `${prefix}${ch.toUpperCase()}`);
}
