export function slugifyProjectName(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || 'project';
}

export function buildProjectDetailHref(
  id: number,
  name: string,
  origin?: { latitude: number; longitude: number } | null,
): string {
  const slug = slugifyProjectName(name);
  const base = `/projects/${id}/${slug}`;
  if (origin && Number.isFinite(origin.latitude) && Number.isFinite(origin.longitude)) {
    return `${base}?lat=${origin.latitude}&lng=${origin.longitude}`;
  }
  return base;
}
