import {
  Activity,
  ArrowUpDown,
  Baby,
  Building,
  Car,
  Cctv,
  Compass,
  Droplets,
  Dumbbell,
  Flame,
  Gamepad2,
  Landmark,
  ParkingCircle,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  Trees,
  Trophy,
  Users,
  Waves,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export interface AmenityPreset {
  name: string;
  icon: LucideIcon;
  isTop?: boolean;
  aliases?: readonly string[];
}

export const AMENITIES_CATALOG: readonly AmenityPreset[] = [
  { name: 'Swimming Pool', icon: Waves, isTop: true, aliases: ['pool', 'infinity pool'] },
  { name: 'Club House', icon: Building, isTop: true, aliases: ['clubhouse', 'club'] },
  { name: 'Outdoor Tennis Courts', icon: Trophy, isTop: true, aliases: ['tennis', 'tennis court'] },
  { name: 'Vaastu Compliant', icon: Compass, isTop: true, aliases: ['vastu', 'vaastu'] },
  { name: 'Power Back Up', icon: Zap, aliases: ['power backup', 'backup', 'generator'] },
  { name: 'Lift', icon: ArrowUpDown, aliases: ['elevator', 'lifts'] },
  { name: 'Security', icon: ShieldCheck, aliases: ['24x7 security', 'gated security'] },
  { name: 'Park', icon: Trees, aliases: ['garden', 'landscaped garden', 'green area'] },
  { name: 'Reserved Parking', icon: Car, aliases: ['parking', 'covered parking'] },
  { name: 'Visitor Parking', icon: ParkingCircle, aliases: ['guest parking'] },
  { name: 'Intercom Facility', icon: PhoneCall, aliases: ['intercom'] },
  { name: 'Gymnasium', icon: Dumbbell, aliases: ['gym', 'fitness center', 'fitness'] },
  { name: 'Kids Play Area', icon: Baby, aliases: ['play area', 'children play area'] },
  { name: 'Jogging Track', icon: Activity, aliases: ['walking track', 'jogging'] },
  { name: 'CCTV Surveillance', icon: Cctv, aliases: ['cctv', 'camera'] },
  { name: 'Rain Water Harvesting', icon: Droplets, aliases: ['rainwater', 'water harvesting'] },
  { name: 'Fire Fighting', icon: Flame, aliases: ['fire safety', 'sprinkler'] },
  { name: 'Indoor Games', icon: Gamepad2, aliases: ['games room', 'recreation'] },
  { name: 'Banquet Hall', icon: Landmark, aliases: ['party hall', 'community hall'] },
  { name: 'EV Charging', icon: Zap, aliases: ['ev', 'electric vehicle'] },
  { name: 'High-Speed Wi-Fi', icon: Wifi, aliases: ['wifi', 'internet', 'broadband'] },
  { name: 'Senior Citizen Area', icon: Users, aliases: ['senior zone'] },
  { name: 'Amphitheatre', icon: Sparkles, aliases: ['open air theatre'] },
  { name: 'Yoga & Meditation', icon: Activity, aliases: ['yoga', 'meditation'] },
];

export function parseAmenitiesList(raw: string | string[] | null | undefined): string[] {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : raw.split(',');
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const trimmed = String(item ?? '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function serializeAmenitiesList(list: string[]): string | null {
  const cleaned = parseAmenitiesList(list);
  return cleaned.length > 0 ? cleaned.join(', ') : null;
}

export function resolveAmenityMeta(label: string): { icon: LucideIcon; isTop: boolean } {
  const lower = label.trim().toLowerCase();
  const exact = AMENITIES_CATALOG.find((a) => a.name.toLowerCase() === lower);
  if (exact) return { icon: exact.icon, isTop: Boolean(exact.isTop) };

  const aliased = AMENITIES_CATALOG.find(
    (a) =>
      a.aliases?.some((al) => lower.includes(al)) ||
      lower.includes(a.name.toLowerCase()),
  );
  if (aliased) return { icon: aliased.icon, isTop: Boolean(aliased.isTop) };

  return { icon: Sparkles, isTop: false };
}
