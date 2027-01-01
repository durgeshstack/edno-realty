import type { Knex } from 'knex';
import { db, withTransaction } from '../../core/database/index.js';
import { emailService } from '../../core/email/index.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';
import { logAudit } from '../audit/audit.service.js';
import { notificationService } from '../../core/notifications/index.js';

const TERMINAL_STATUSES = new Set([
  'booked',
  'booking_completed',
  'booking_verified',
  'lost',
  'closed',
  'junk',
  'invalid',
  'duplicate',
  'not_interested',
]);

export interface ScheduleSiteVisitParams {
  leadId: number;
  projectId?: number | null;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  notes?: string | null;
  salesExecutiveId?: number | null;
  actor: {
    userType: 'user' | 'partner';
    userId: number | null; // users.id (null for partner)
    auditUserId: number; // users.id or partners.id
    label: string; // e.g. "Call Center Executive Priya" or "Partner Acme Realty"
  };
  ipAddress?: string | null;
  userAgent?: string | null;
  trx?: Knex.Transaction;
}

export interface ScheduleSiteVisitResult {
  site_visit_id: number;
  site_visit_code: string;
  lead_id: number;
  project: { id: number; name: string };
  scheduled_date: string;
  scheduled_time: string;
  status: 'scheduled';
  lead_status_updated_to: 'site_visit_scheduled';
  assigned_sales_executive: {
    id: number | null;
    name: string | null;
    assignment_mode: 'existing' | 'manual' | 'round_robin' | 'unassigned';
  };
  message: string;
}

function fullName(first: unknown, last: unknown, fallback = 'Sales Executive'): string {
  const joined = `${String(first ?? '')} ${String(last ?? '')}`.trim();
  return joined || fallback;
}

function validateVisitDateTime(date: string, time: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new ValidationError('Invalid date format. Use YYYY-MM-DD.');
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new ValidationError('Invalid time format. Use HH:mm.');
  }
  const todayIst = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  if (date < todayIst) {
    throw new ValidationError('Site visit date cannot be in the past.');
  }
}

async function findEligibleSalesExecs(trx: Knex.Transaction, cityId: number) {
  return trx('users as u')
    .join('roles as r', 'r.id', 'u.role_id')
    .leftJoin('user_cities as uc', 'uc.user_id', 'u.id')
    .where('r.slug', 'sales_executive')
    .where('u.status', 'active')
    .whereNull('u.deleted_at')
    .where((qb) => {
      qb.where('u.city_id', cityId).orWhere('uc.city_id', cityId);
    })
    .distinct('u.id', 'u.first_name', 'u.last_name')
    .orderBy('u.id', 'asc');
}

async function executeSchedule(
  trx: Knex.Transaction,
  params: ScheduleSiteVisitParams,
): Promise<ScheduleSiteVisitResult> {
  validateVisitDateTime(params.scheduledDate, params.scheduledTime);

  const lead = await trx('leads')
    .where({ id: params.leadId })
    .whereNull('deleted_at')
    .first();
  if (!lead) throw new NotFoundError('Lead not found.');

  const oldStatus = String(lead.status);
  if (TERMINAL_STATUSES.has(oldStatus)) {
    throw new ConflictError('Cannot schedule a site visit for a closed or booked lead.');
  }

  const cityId = Number(lead.city_id);
  const targetProjectId = params.projectId ?? (lead.project_id ? Number(lead.project_id) : null);
  if (!targetProjectId) {
    throw new ValidationError('Project is required for scheduling a site visit.');
  }

  const project = await trx('projects')
    .where({ id: targetProjectId })
    .whereNull('deleted_at')
    .select('id', 'name', 'city_id')
    .first();
  if (!project) throw new NotFoundError('Project not found.');

  const dup = await trx('site_visits')
    .where({
      lead_id: params.leadId,
      scheduled_date: params.scheduledDate,
      status: 'scheduled',
    })
    .first();
  if (dup) {
    throw new ConflictError(
      'A site visit is already scheduled for this lead on the selected date.',
    );
  }

  // Resolve Sales Executive: explicit -> existing assigned SE -> atomic city round-robin
  let assignedSeId: number | null = null;
  let assignedSeName: string | null = null;
  let assignmentMode: 'existing' | 'manual' | 'round_robin' | 'unassigned' = 'unassigned';

  if (params.salesExecutiveId) {
    const eligible = await findEligibleSalesExecs(trx, cityId);
    const matched = eligible.find((u) => Number(u.id) === params.salesExecutiveId);
    if (!matched) {
      throw new ValidationError('Selected Sales Executive is not active in this lead’s city.');
    }
    assignedSeId = Number(matched.id);
    assignedSeName = fullName(matched.first_name, matched.last_name);
    assignmentMode = 'manual';
  } else if (lead.assignment_queue === 'sales' && lead.current_assigned_to) {
    const existingSe = await trx('users as u')
      .where({ id: Number(lead.current_assigned_to), status: 'active' })
      .whereNull('u.deleted_at')
      .select('u.id', 'u.first_name', 'u.last_name')
      .first();
    if (existingSe) {
      assignedSeId = Number(existingSe.id);
      assignedSeName = fullName(existingSe.first_name, existingSe.last_name);
      assignmentMode = 'existing';
    }
  }

  if (assignedSeId === null) {
    const eligible = await findEligibleSalesExecs(trx, cityId);
    if (eligible.length > 0) {
      await trx('city_round_robin_cursors')
        .insert({
          city_id: cityId,
          last_assigned_user_id: null,
          last_sales_executive_id: null,
        })
        .onConflict('city_id')
        .ignore();

      const cursor = await trx('city_round_robin_cursors')
        .where({ city_id: cityId })
        .forUpdate()
        .first();

      const lastSeId = cursor?.last_sales_executive_id
        ? Number(cursor.last_sales_executive_id)
        : null;
      const activeIds = eligible.map((u) => Number(u.id));
      const lastIdx = lastSeId !== null ? activeIds.indexOf(lastSeId) : -1;
      const nextIdx = lastIdx >= 0 ? (lastIdx + 1) % eligible.length : 0;
      const chosen = eligible[nextIdx]!;

      assignedSeId = Number(chosen.id);
      assignedSeName = fullName(chosen.first_name, chosen.last_name);
      assignmentMode = 'round_robin';

      await trx('city_round_robin_cursors')
        .where({ city_id: cityId })
        .update({
          last_sales_executive_id: assignedSeId,
          updated_at: trx.fn.now(),
        });
    }
  }

  // Generate unique site visit code
  const year = params.scheduledDate.slice(0, 4);
  const countRow = await trx('site_visits').count<{ count: string }[]>('id as count').first();
  const svCode = `SV-${year}-${String(Number(countRow?.count ?? 0) + 1).padStart(4, '0')}`;

  const [svRow] = await trx('site_visits')
    .insert({
      site_visit_code: svCode,
      lead_id: params.leadId,
      project_id: targetProjectId,
      scheduled_date: params.scheduledDate,
      scheduled_time: params.scheduledTime,
      assigned_sales_executive: assignedSeId,
      status: 'scheduled',
      customer_notes: params.notes?.trim() || null,
      created_by: params.actor.userId,
    })
    .returning('id');

  const svId = Number(svRow?.id);

  // Move lead to sales queue & assign SE if it wasn't already assigned to one
  const leadPatch: Record<string, unknown> = { updated_at: trx.fn.now() };
  if (oldStatus !== 'site_visit_scheduled') {
    leadPatch.status = 'site_visit_scheduled';
  }
  if (assignedSeId !== null && (assignmentMode === 'manual' || assignmentMode === 'round_robin')) {
    leadPatch.assignment_queue = 'sales';
    leadPatch.current_assigned_to = assignedSeId;
  }
  await trx('leads').where({ id: params.leadId }).update(leadPatch);

  if (oldStatus !== 'site_visit_scheduled') {
    await trx('lead_status_history').insert({
      lead_id: params.leadId,
      from_status: oldStatus,
      to_status: 'site_visit_scheduled',
      changed_by: params.actor.userId,
      notes: `Site visit ${svCode} scheduled for ${params.scheduledDate} at ${params.scheduledTime} by ${params.actor.label}${assignedSeName ? ` (SE: ${assignedSeName})` : ''}`,
    });
  }

  if (assignedSeId !== null && (assignmentMode === 'manual' || assignmentMode === 'round_robin')) {
    await trx('lead_assignments').insert({
      lead_id: params.leadId,
      assigned_to: assignedSeId,
      assigned_by: params.actor.userId,
      assignment_type:
        assignmentMode === 'round_robin' ? 'site_visit_auto_round_robin' : 'site_visit_manual',
      notes: `Assigned for site visit ${svCode} scheduled by ${params.actor.label}`,
    });
  }

  await logAudit(
    {
      user_type: params.actor.userType,
      user_id: params.actor.auditUserId,
      entity_type: 'site_visit',
      entity_id: svId,
      entity_label: svCode,
      city_id: cityId,
      action: 'create',
      old_value: null,
      new_value: {
        lead_id: params.leadId,
        project_id: targetProjectId,
        scheduled_date: params.scheduledDate,
        scheduled_time: params.scheduledTime,
        status: 'scheduled',
        assigned_sales_executive: assignedSeId,
        assignment_mode: assignmentMode,
      },
      ip_address: params.ipAddress ?? null,
      user_agent: params.userAgent ?? null,
    },
    trx,
  );

  // Best-effort notifications (outside blocking critical path)
  const customer = await trx('customers')
    .where({ id: lead.customer_id })
    .select('email', 'first_name')
    .first();

  if (customer?.email) {
    void emailService
      .queueEmailSafe({
        to: String(customer.email),
        subject: `Site visit scheduled: ${String(project.name)}`,
        text: `Hi ${String(customer.first_name ?? '')}, your site visit (${svCode}) for ${String(project.name)} is scheduled on ${params.scheduledDate} at ${params.scheduledTime}.`,
        html: `<p>Hi ${String(customer.first_name ?? '')},</p><p>Your site visit (<strong>${svCode}</strong>) for <strong>${String(project.name)}</strong> is scheduled on ${params.scheduledDate} at ${params.scheduledTime}.</p>`,
      })
      .catch(() => undefined);
  }

  if (assignedSeId !== null) {
    void notificationService
      .sendNow({
        recipientType: 'user',
        recipientId: assignedSeId,
        type: 'site_visit_scheduled',
        title: `Site visit scheduled: ${svCode}`,
        message: `${params.actor.label} scheduled a site visit for ${String(project.name)} on ${params.scheduledDate} at ${params.scheduledTime}.`,
        referenceType: 'site_visit',
        referenceId: svId,
      })
      .catch(() => undefined);
  }

  return {
    site_visit_id: svId,
    site_visit_code: svCode,
    lead_id: params.leadId,
    project: { id: Number(project.id), name: String(project.name) },
    scheduled_date: params.scheduledDate,
    scheduled_time: params.scheduledTime,
    status: 'scheduled',
    lead_status_updated_to: 'site_visit_scheduled',
    assigned_sales_executive: {
      id: assignedSeId,
      name: assignedSeName,
      assignment_mode: assignmentMode,
    },
    message: assignedSeName
      ? `Site visit ${svCode} scheduled and assigned to ${assignedSeName}.`
      : `Site visit ${svCode} scheduled.`,
  };
}

export async function scheduleSiteVisitWithAutoSe(
  params: ScheduleSiteVisitParams,
): Promise<ScheduleSiteVisitResult> {
  if (params.trx) {
    return executeSchedule(params.trx, params);
  }
  return withTransaction((trx) => executeSchedule(trx, params));
}

export async function listLeadSiteVisitsLite(leadId: number) {
  const rows = await db('site_visits as sv')
    .leftJoin('projects as p', 'p.id', 'sv.project_id')
    .leftJoin('users as u', 'u.id', 'sv.assigned_sales_executive')
    .where('sv.lead_id', leadId)
    .orderBy('sv.scheduled_date', 'desc')
    .orderBy('sv.id', 'desc')
    .select(
      'sv.id',
      'sv.site_visit_code',
      'sv.scheduled_date',
      'sv.scheduled_time',
      'sv.status',
      'sv.customer_notes',
      'p.name as project_name',
      'u.first_name as se_first_name',
      'u.last_name as se_last_name',
    );
  return rows.map((r) => ({
    id: Number(r.id),
    site_visit_code: String(r.site_visit_code),
    scheduled_date:
      r.scheduled_date instanceof Date
        ? r.scheduled_date.toISOString().slice(0, 10)
        : String(r.scheduled_date ?? '').slice(0, 10),
    scheduled_time: r.scheduled_time ? String(r.scheduled_time).slice(0, 5) : null,
    status: String(r.status),
    notes: r.customer_notes ? String(r.customer_notes) : null,
    project_name: r.project_name ? String(r.project_name) : null,
    sales_executive_name: r.se_first_name
      ? fullName(r.se_first_name, r.se_last_name, '')
      : null,
  }));
}
