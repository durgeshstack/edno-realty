import crypto from 'node:crypto';
import { db } from '../../core/database/index.js';
import { env } from '../../config/env.js';
import { NotFoundError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { notificationService } from '../../core/notifications/index.js';

export interface SubscribePropertyAlertInput {
  email: string;
  name?: string | null;
  mobile?: string | null;
  city_id: number;
  property_type?: string | null;
  locality?: string | null;
  budget_min?: number | null;
  budget_max?: number | null;
  customer_id?: number | null;
}

export interface ProjectPublishRecipientCandidate {
  customerId: number | null;
  email: string;
  phone?: string | null;
  name: string;
  source: 'tier_a_lead' | 'property_alert';
  unsubscribeToken?: string | null;
}

export interface BudgetMatchInput {
  projectMinPrice: number | null;
  projectMaxPrice: number | null;
  budgetMin: number | null;
  budgetMax: number | null;
  toleranceRatio?: number;
}

/**
 * Pure helper: checks whether a project's price range overlaps a customer's
 * budget range expanded by toleranceRatio (default +/-25%).
 * If either side has no budget/price specified, returns true so we don't hide
 * valid launches lacking pricing metadata.
 */
export function isBudgetMatch(input: BudgetMatchInput): boolean {
  const { projectMinPrice, projectMaxPrice, budgetMin, budgetMax, toleranceRatio = 0.25 } = input;
  const hasProjectPrice =
    (projectMinPrice !== null && projectMinPrice > 0) ||
    (projectMaxPrice !== null && projectMaxPrice > 0);
  const hasBudget =
    (budgetMin !== null && budgetMin > 0) || (budgetMax !== null && budgetMax > 0);

  if (!hasProjectPrice || !hasBudget) return true;

  const pLow = projectMinPrice ?? projectMaxPrice!;
  const pHigh = projectMaxPrice ?? projectMinPrice!;
  const bLow = (budgetMin ?? budgetMax!) * (1 - toleranceRatio);
  const bHigh = (budgetMax ?? budgetMin!) * (1 + toleranceRatio);

  return pLow <= bHigh && pHigh >= bLow;
}

/**
 * Pure helper: deduplicates recipients by lowercase email, preferring
 * property_alert records (so unsubscribe token is preserved when available).
 */
export function deduplicateRecipients(
  candidates: ProjectPublishRecipientCandidate[],
): ProjectPublishRecipientCandidate[] {
  const map = new Map<string, ProjectPublishRecipientCandidate>();
  for (const item of candidates) {
    const key = item.email.trim().toLowerCase();
    if (!key) continue;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { ...item, email: key });
    } else if (existing.source === 'tier_a_lead' && item.source === 'property_alert') {
      map.set(key, {
        ...item,
        email: key,
        phone: item.phone ?? existing.phone ?? null,
        customerId: item.customerId ?? existing.customerId,
      });
    } else if ((!existing.customerId && item.customerId) || (!existing.phone && item.phone)) {
      map.set(key, {
        ...existing,
        customerId: existing.customerId ?? item.customerId,
        phone: existing.phone ?? item.phone ?? null,
      });
    }
  }
  return Array.from(map.values());
}

export async function subscribePropertyAlert(input: SubscribePropertyAlertInput) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedMobile = input.mobile?.trim() || null;
  const normalizedType = input.property_type?.trim().toLowerCase() || null;
  const normalizedLocality = input.locality?.trim() || null;

  const existing = await db('property_alert_subscriptions')
    .whereRaw('LOWER(email) = ?', [normalizedEmail])
    .where({ city_id: input.city_id })
    .first();

  if (existing) {
    const [updated] = await db('property_alert_subscriptions')
      .where({ id: existing.id })
      .update({
        name: input.name?.trim() || existing.name,
        mobile: normalizedMobile ?? existing.mobile,
        customer_id: input.customer_id ?? existing.customer_id,
        property_type: normalizedType,
        locality: normalizedLocality,
        budget_min: input.budget_min ?? null,
        budget_max: input.budget_max ?? null,
        is_active: true,
        unsubscribed_at: null,
        updated_at: db.fn.now(),
      })
      .returning(['id', 'email', 'mobile', 'city_id', 'property_type', 'locality', 'is_active']);
    return { subscription: updated, message: 'Your property alert preferences have been updated.' };
  }

  const token = crypto.randomBytes(24).toString('hex');
  const [inserted] = await db('property_alert_subscriptions')
    .insert({
      customer_id: input.customer_id ?? null,
      email: normalizedEmail,
      mobile: normalizedMobile,
      name: input.name?.trim() || null,
      city_id: input.city_id,
      property_type: normalizedType,
      locality: normalizedLocality,
      budget_min: input.budget_min ?? null,
      budget_max: input.budget_max ?? null,
      unsubscribe_token: token,
      is_active: true,
    })
    .returning(['id', 'email', 'mobile', 'city_id', 'property_type', 'locality', 'is_active']);

  return {
    subscription: inserted,
    message: 'Subscribed! You will be notified when matching projects launch.',
  };
}

export async function unsubscribePropertyAlert(token: string) {
  const row = await db('property_alert_subscriptions')
    .where({ unsubscribe_token: token.trim() })
    .first();
  if (!row) {
    throw new NotFoundError('Invalid or expired unsubscribe link.');
  }
  await db('property_alert_subscriptions')
    .where({ id: row.id })
    .update({
      is_active: false,
      unsubscribed_at: db.fn.now(),
      updated_at: db.fn.now(),
    });
  return {
    email: String(row.email),
    message: 'You have been unsubscribed from property launch alerts.',
  };
}

function getWebOrigin(): string {
  return (env.CORS_ORIGIN || 'http://localhost:3000').split(',')[0]!.trim().replace(/\/$/, '');
}

/**
 * Non-blocking dispatch when a project is approved/published:
 * 1. Notifies all active Partners mapped to the project's city (skips lead_sale projects).
 * 2. Notifies interested Customers: Tier A (same city + property_type/budget match in last 6 months, unbooked)
 *    + Property Alert opt-in subscribers, deduplicated by email.
 */
export function dispatchProjectPublishedNotificationsAsync(projectId: number): void {
  setImmediate(() => {
    void (async () => {
      const project = await db('projects as p')
        .join('builders as b', 'b.id', 'p.builder_id')
        .join('cities as c', 'c.id', 'p.city_id')
        .where('p.id', projectId)
        .whereNull('p.deleted_at')
        .select(
          'p.id',
          'p.project_code',
          'p.name',
          'p.city_id',
          'p.project_type',
          'p.location',
          'p.billing_model',
          'b.name as builder_name',
          'c.name as city_name',
        )
        .first();

      if (!project) return;

      const priceAgg = await db('project_configurations')
        .where({ project_id: projectId })
        .whereNull('deleted_at')
        .select(
          db.raw('MIN(COALESCE(total_price, price_min)) as min_price'),
          db.raw('MAX(COALESCE(total_price, price_max)) as max_price'),
        )
        .first();

      const cityId = Number(project.city_id);
      const projectName = String(project.name);
      const projectCode = String(project.project_code);
      const builderName = String(project.builder_name);
      const cityName = String(project.city_name);
      const location = project.location ? String(project.location) : cityName;
      const projectType = String(project.project_type ?? 'residential').toLowerCase();
      const billingModel = String(project.billing_model ?? 'commission');
      const minPrice = priceAgg?.min_price != null ? Number(priceAgg.min_price) : null;
      const maxPrice = priceAgg?.max_price != null ? Number(priceAgg.max_price) : null;
      const webOrigin = getWebOrigin();

      // 1. City Partners (skip lead_sale projects since partners cannot access them)
      if (billingModel !== 'lead_sale') {
        const partners = await db('partner_city_mappings as pcm')
          .join('partners as pt', 'pt.id', 'pcm.partner_id')
          .where('pcm.city_id', cityId)
          .where('pcm.status', 'active')
          .where('pt.status', 'active')
          .whereNull('pt.deleted_at')
          .distinct('pt.id', 'pt.name', 'pt.email');

        for (const p of partners as Array<{ id: unknown; name: unknown; email: unknown }>) {
          await notificationService.sendNow({
            recipientType: 'partner',
            recipientId: Number(p.id),
            type: 'project_published',
            title: `New Project Launched in ${cityName}: ${projectName}`,
            message: `${builderName} launched ${projectName} (${projectCode}) in ${location}. Open your partner portal to view inventory and submit leads.`,
            email: p.email ? String(p.email) : null,
            referenceType: 'project',
            referenceId: projectId,
            link: `${webOrigin}/partner/projects`,
            channels: ['in_app', 'email'],
          });
        }
      }

      // 2. Interested Customers: Tier A leads + Property Alert opt-in
      const sixMonthsAgo = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
      const bookedStatuses = ['booked', 'booking_completed', 'booking_verified'];

      const [tierARows, alertRows] = await Promise.all([
        db('leads as l')
          .join('customers as cu', 'cu.id', 'l.customer_id')
          .where('l.city_id', cityId)
          .where('l.created_at', '>=', sixMonthsAgo)
          .whereNotIn('l.status', bookedStatuses)
          .whereNull('l.deleted_at')
          .whereNull('cu.deleted_at')
          .whereNotNull('cu.email')
          .select(
            'cu.id as customer_id',
            'cu.email',
            'cu.mobile',
            'cu.first_name',
            'cu.last_name',
            'l.property_type',
            'l.budget_min',
            'l.budget_max',
          ),
        db('property_alert_subscriptions')
          .where({ city_id: cityId, is_active: true })
          .select('customer_id', 'email', 'mobile', 'name', 'property_type', 'locality', 'budget_min', 'budget_max', 'unsubscribe_token'),
      ]);

      const candidates: ProjectPublishRecipientCandidate[] = [];

      for (const r of tierARows as Array<Record<string, unknown>>) {
        const leadType = r.property_type ? String(r.property_type).trim().toLowerCase() : null;
        if (leadType && leadType !== projectType) continue;
        if (
          !isBudgetMatch({
            projectMinPrice: minPrice,
            projectMaxPrice: maxPrice,
            budgetMin: r.budget_min != null ? Number(r.budget_min) : null,
            budgetMax: r.budget_max != null ? Number(r.budget_max) : null,
          })
        ) {
          continue;
        }
        const name = `${String(r.first_name ?? '')} ${String(r.last_name ?? '')}`.trim() || 'Homebuyer';
        candidates.push({
          customerId: Number(r.customer_id),
          email: String(r.email),
          phone: r.mobile ? String(r.mobile) : null,
          name,
          source: 'tier_a_lead',
        });
      }

      for (const a of alertRows as Array<Record<string, unknown>>) {
        const subType = a.property_type ? String(a.property_type).trim().toLowerCase() : null;
        if (subType && subType !== projectType) continue;
        const subLocality = a.locality ? String(a.locality).trim().toLowerCase() : null;
        if (subLocality && !location.toLowerCase().includes(subLocality)) continue;
        if (
          !isBudgetMatch({
            projectMinPrice: minPrice,
            projectMaxPrice: maxPrice,
            budgetMin: a.budget_min != null ? Number(a.budget_min) : null,
            budgetMax: a.budget_max != null ? Number(a.budget_max) : null,
          })
        ) {
          continue;
        }
        candidates.push({
          customerId: a.customer_id != null ? Number(a.customer_id) : null,
          email: String(a.email),
          phone: a.mobile ? String(a.mobile) : null,
          name: a.name ? String(a.name) : 'Homebuyer',
          source: 'property_alert',
          unsubscribeToken: a.unsubscribe_token ? String(a.unsubscribe_token) : null,
        });
      }

      const recipients = deduplicateRecipients(candidates);
      const projectLink = `${webOrigin}/projects/${projectId}`;

      for (const rec of recipients) {
        const unsubLink = rec.unsubscribeToken
          ? `${webOrigin}/alerts/unsubscribe?token=${encodeURIComponent(rec.unsubscribeToken)}`
          : null;
        const emailHtml = `<div style="font-family:system-ui,sans-serif;line-height:1.5;color:#0f172a">
          <h2 style="margin:0 0 8px">New Project in ${cityName}: ${projectName}</h2>
          <p style="margin:0 0 8px">Hi ${rec.name},</p>
          <p style="margin:0 0 12px">A new verified ${projectType} project by <strong>${builderName}</strong> has just launched in <strong>${location}</strong>.</p>
          <p style="margin:0 0 16px"><a href="${projectLink}" style="color:#b4873e;font-weight:600">Explore ${projectName} →</a></p>
          ${unsubLink ? `<p style="margin:16px 0 0;font-size:12px;color:#64748b">Don't want these alerts? <a href="${unsubLink}" style="color:#64748b">Unsubscribe</a></p>` : ''}
        </div>`;

        await notificationService.sendNow({
          recipientType: 'customer',
          recipientId: rec.customerId ?? 0,
          type: 'new_project_alert',
          title: `New Project in ${cityName}: ${projectName}`,
          message: `${builderName} just launched ${projectName} in ${location}.`,
          email: rec.email,
          phone: rec.phone ?? null,
          emailHtml,
          referenceType: 'project',
          referenceId: projectId,
          link: projectLink,
          channels: rec.customerId ? ['in_app', 'email'] : ['email'],
        });
      }
    })().catch((err) => {
      logger.error({ err, projectId }, 'Failed to dispatch project published notifications');
    });
  });
}
