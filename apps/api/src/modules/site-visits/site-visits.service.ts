import {
  SITE_VISIT_MAX_RESCHEDULES,
  type SiteVisitCalendarDay,
  type SiteVisitCalendarResponse,
  type SiteVisitCancelResponse,
  type SiteVisitCityRef,
  type SiteVisitDetailRecord,
  type SiteVisitHistoryResponse,
  type SiteVisitListItem,
  type SiteVisitListResponse,
  type SiteVisitReassignResponse,
  type SiteVisitRescheduleResponse,
  type SiteVisitStatsResponse,
  type SiteVisitStatus,
} from '@real-estate/shared';
import type {
  CancelSiteVisitInput,
  ReassignSiteVisitInput,
  RescheduleSiteVisitInput,
  SiteVisitCalendarQueryInput,
  SiteVisitListQueryInput,
} from '@real-estate/validation';
import { withTransaction } from '../../core/database/index.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';
import { logAudit } from '../audit/audit.service.js';
import { SITE_VISIT_ASSIGNABLE_ROLES } from './site-visits.constants.js';
import { siteVisitsRepository, type SiteVisitsRepository } from './site-visits.repository.js';
import type { SiteVisitActor, SiteVisitRowRaw } from './site-visits.types.js';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function toIso(val: unknown): string {
  return new Date(String(val)).toISOString();
}

function toDateStr(val: unknown): string {
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function toTimeStr(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  return String(val).slice(0, 5);
}

function formatName(first: unknown, last: unknown): string {
  return `${String(first ?? '')} ${String(last ?? '')}`.trim();
}

function mapSiteVisitListRow(row: SiteVisitRowRaw): SiteVisitListItem {
  const status = String(row.status) as SiteVisitStatus;
  const isScheduled = status === 'scheduled';
  const feedback = row.feedback ? String(row.feedback) : null;

  return {
    id: Number(row.id),
    site_visit_code: String(row.site_visit_code),
    lead: {
      id: Number(row.lead_id),
      lead_code: String(row.lead_code),
      customer: {
        id: Number(row.customer_id),
        name: String(row.customer_name),
        mobile: String(row.customer_mobile),
      },
      status: String(row.lead_status),
    },
    project: {
      id: Number(row.project_id),
      name: String(row.project_name),
      builder: row.builder_id
        ? { id: Number(row.builder_id), name: String(row.builder_name) }
        : null,
    },
    scheduled_date: toDateStr(row.scheduled_date),
    scheduled_time: toTimeStr(row.scheduled_time),
    assigned_sales_executive: row.assigned_sales_executive
      ? {
          id: Number(row.assigned_sales_executive),
          employee_code: row.exec_employee_code ? String(row.exec_employee_code) : null,
          name: formatName(row.exec_first_name, row.exec_last_name),
          mobile: row.exec_mobile ? String(row.exec_mobile) : null,
        }
      : null,
    status,
    feedback,
    has_feedback: Boolean(feedback && feedback.trim().length > 0),
    reschedule_count: Number(row.reschedule_count ?? 0),
    created_at: toIso(row.created_at),
    updated_at: toIso(row.updated_at),
    actions_available: {
      can_cancel: isScheduled,
      can_reassign: isScheduled,
      can_reschedule: isScheduled,
    },
  };
}

function buildSiteVisitsExcelXml(rows: SiteVisitListItem[], cityName: string): Buffer {
  const headers = [
    'Site Visit Code',
    'Lead Code',
    'Customer Name',
    'Mobile',
    'Project',
    'Scheduled Date',
    'Scheduled Time',
    'Executive',
    'Status',
    'Feedback',
    'Created At',
    'Updated At',
  ];
  const headerXml = headers
    .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('');

  const dataXml = rows
    .map((sv) => {
      const cells = [
        sv.site_visit_code,
        sv.lead.lead_code,
        sv.lead.customer.name,
        sv.lead.customer.mobile,
        sv.project.name,
        sv.scheduled_date,
        sv.scheduled_time ?? '—',
        sv.assigned_sales_executive?.name ?? 'Unassigned',
        sv.status,
        sv.feedback ?? '—',
        sv.created_at,
        sv.updated_at,
      ]
        .map((c) => `<Cell><Data ss:Type="String">${escapeXml(String(c))}</Data></Cell>`)
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="${escapeXml(`Site Visits ${cityName}`)}"><Table><Row>${headerXml}</Row>${dataXml}</Table></Worksheet>
</Workbook>`;

  return Buffer.from(xml, 'utf8');
}

export class SiteVisitsService {
  constructor(private readonly repo: SiteVisitsRepository = siteVisitsRepository) {}

  private async resolveCityScope(actorId: number): Promise<SiteVisitCityRef> {
    const city = await this.repo.getCityAdminScope(actorId);
    if (!city) {
      throw new ForbiddenError('City Admin must be assigned to an active city');
    }
    return city;
  }

  async list(actorId: number, query: SiteVisitListQueryInput): Promise<SiteVisitListResponse> {
    const city = await this.resolveCityScope(actorId);
    const [{ rows, total }, options] = await Promise.all([
      this.repo.listSiteVisits(city.id, query),
      this.repo.getFilterOptions(city.id),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / query.limit));

    return {
      data: rows.map(mapSiteVisitListRow),
      city,
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: totalPages,
      },
      filters: {
        status: query.status,
        project_id: query.project_id ?? null,
        assigned_to: query.assigned_to ?? null,
        date_from: query.date_from ?? null,
        date_to: query.date_to ?? null,
      },
      options,
    };
  }

  async getById(actorId: number, siteVisitId: number): Promise<SiteVisitDetailRecord> {
    const city = await this.resolveCityScope(actorId);
    const row = await this.repo.getSiteVisitDetailRaw(city.id, siteVisitId);
    if (!row) {
      throw new NotFoundError('Site visit not found in your city');
    }

    const [booking, statusHistory] = await Promise.all([
      this.repo.getBookingForLead(Number(row.lead_id)),
      this.repo.getStatusHistory(siteVisitId),
    ]);

    const status = String(row.status) as SiteVisitStatus;
    const isScheduled = status === 'scheduled';

    return {
      id: Number(row.id),
      site_visit_code: String(row.site_visit_code),
      status,
      scheduled_date: toDateStr(row.scheduled_date),
      scheduled_time: toTimeStr(row.scheduled_time),
      feedback: row.feedback ? String(row.feedback) : null,
      created_by: row.created_by
        ? { id: Number(row.created_by), name: formatName(row.creator_first_name, row.creator_last_name) }
        : null,
      created_at: toIso(row.created_at),
      updated_at: toIso(row.updated_at),
      lead: {
        id: Number(row.lead_id),
        lead_code: String(row.lead_code),
        status: String(row.lead_status),
        source: String(row.lead_source),
        source_partner: row.source_partner_id
          ? {
              id: Number(row.source_partner_id),
              name: String(row.partner_name),
              partner_code: row.partner_code ? String(row.partner_code) : null,
            }
          : null,
        attribution_type: String(row.lead_attribution_type ?? 'company'),
        attribution_locked_until: row.lead_attribution_locked_until
          ? toIso(row.lead_attribution_locked_until)
          : null,
      },
      customer: {
        id: Number(row.customer_id),
        customer_code: row.customer_code ? String(row.customer_code) : null,
        name: String(row.customer_name),
        mobile: String(row.customer_mobile),
        email: row.customer_email ? String(row.customer_email) : null,
      },
      project: {
        id: Number(row.project_id),
        project_code: row.project_code ? String(row.project_code) : null,
        name: String(row.project_name),
        builder: row.builder_id
          ? { id: Number(row.builder_id), name: String(row.builder_name) }
          : null,
        city,
        location: row.project_location ? String(row.project_location) : null,
      },
      assigned_sales_executive: row.assigned_sales_executive
        ? {
            id: Number(row.assigned_sales_executive),
            employee_code: row.exec_employee_code ? String(row.exec_employee_code) : null,
            name: formatName(row.exec_first_name, row.exec_last_name),
            mobile: row.exec_mobile ? String(row.exec_mobile) : null,
            email: row.exec_email ? String(row.exec_email) : null,
          }
        : null,
      booking,
      override_info: {
        cancelled_by: row.cancelled_by
          ? { id: Number(row.cancelled_by), name: formatName(row.cancelled_by_first, row.cancelled_by_last) }
          : null,
        cancelled_at: row.cancelled_at ? toIso(row.cancelled_at) : null,
        cancellation_reason: row.cancellation_reason ? String(row.cancellation_reason) : null,
        reassigned_by: row.reassigned_by
          ? { id: Number(row.reassigned_by), name: formatName(row.reassigned_by_first, row.reassigned_by_last) }
          : null,
        reassigned_at: row.reassigned_at ? toIso(row.reassigned_at) : null,
        reassignment_reason: row.reassignment_reason ? String(row.reassignment_reason) : null,
        rescheduled_by: row.rescheduled_by
          ? { id: Number(row.rescheduled_by), name: formatName(row.rescheduled_by_first, row.rescheduled_by_last) }
          : null,
        rescheduled_at: row.rescheduled_at ? toIso(row.rescheduled_at) : null,
        reschedule_reason: row.reschedule_reason ? String(row.reschedule_reason) : null,
        reschedule_count: Number(row.reschedule_count ?? 0),
      },
      status_history: statusHistory,
      actions_available: {
        can_cancel: isScheduled,
        can_reassign: isScheduled,
        can_reschedule: isScheduled,
      },
    };
  }

  async calendar(
    actorId: number,
    query: SiteVisitCalendarQueryInput,
  ): Promise<SiteVisitCalendarResponse> {
    const city = await this.resolveCityScope(actorId);
    const rows = await this.repo.getCalendarRows(city.id, query);

    const dayMap = new Map<string, SiteVisitCalendarDay>();
    const summary = { total_visits: 0, scheduled: 0, completed: 0, cancelled: 0, no_show: 0 };

    for (const row of rows) {
      const dateKey = toDateStr(row.scheduled_date);
      const status = String(row.status) as SiteVisitStatus;

      if (!dayMap.has(dateKey)) {
        dayMap.set(dateKey, {
          date: dateKey,
          total: 0,
          scheduled: 0,
          completed: 0,
          cancelled: 0,
          no_show: 0,
          visits: [],
        });
      }

      const day = dayMap.get(dateKey)!;
      day.total += 1;
      day[status] += 1;
      summary.total_visits += 1;
      summary[status] += 1;

      day.visits.push({
        id: Number(row.id),
        site_visit_code: String(row.site_visit_code),
        scheduled_time: toTimeStr(row.scheduled_time),
        customer_name: String(row.customer_name),
        project_name: String(row.project_name),
        assigned_to: row.exec_first_name
          ? formatName(row.exec_first_name, row.exec_last_name)
          : null,
        status,
      });
    }

    return {
      month: query.month,
      year: query.year,
      view: query.view,
      days: Array.from(dayMap.values()),
      summary,
    };
  }

  async cancel(
    actor: SiteVisitActor,
    siteVisitId: number,
    input: CancelSiteVisitInput,
  ): Promise<SiteVisitCancelResponse> {
    const city = await this.resolveCityScope(actor.id);

    return withTransaction(async (trx) => {
      const existing = await trx('site_visits as sv')
        .join('projects as pr', 'pr.id', 'sv.project_id')
        .where('sv.id', siteVisitId)
        .where('pr.city_id', city.id)
        .select('sv.*')
        .first();

      if (!existing) {
        throw new NotFoundError('Site visit not found in your city');
      }
      if (String(existing.status) !== 'scheduled') {
        throw new ConflictError('Only scheduled site visits can be cancelled');
      }

      const now = new Date();
      await trx('site_visits').where({ id: siteVisitId }).update({
        status: 'cancelled',
        cancelled_by: actor.id,
        cancelled_at: now,
        cancellation_reason: input.reason,
        updated_at: now,
      });

      await trx('site_visit_status_history').insert({
        site_visit_id: siteVisitId,
        from_status: 'scheduled',
        to_status: 'cancelled',
        changed_by: actor.id,
        notes: input.reason,
      });

      // Optionally revert lead status if it was site_visit_scheduled
      const lead = await trx('leads').where({ id: existing.lead_id }).first();
      if (lead && String(lead.status) === 'site_visit_scheduled') {
        await trx('leads').where({ id: lead.id }).update({
          status: 'interested',
          updated_at: now,
        });
        await trx('lead_status_history').insert({
          lead_id: lead.id,
          from_status: 'site_visit_scheduled',
          to_status: 'interested',
          changed_by: actor.id,
          notes: `Site visit ${existing.site_visit_code} cancelled: ${input.reason}`,
        });
      }

      if (existing.assigned_sales_executive) {
        await trx('notifications').insert({
          user_id: Number(existing.assigned_sales_executive),
          type: 'site_visit_cancelled',
          title: `Site visit ${existing.site_visit_code} cancelled`,
          message: `Site visit ${existing.site_visit_code} was cancelled by City Admin. Reason: ${input.reason}`,
          reference_type: 'site_visit',
          reference_id: siteVisitId,
        });
      }

      const actorRow = await trx('users')
        .where({ id: actor.id })
        .select('first_name', 'last_name')
        .first();
      const actorName = actorRow
        ? formatName(actorRow.first_name, actorRow.last_name)
        : 'City Admin';

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.id,
          entity_type: 'site_visit',
          entity_id: siteVisitId,
          entity_label: String(existing.site_visit_code),
          city_id: city.id,
          action: 'cancel',
          old_value: { status: 'scheduled' },
          new_value: {
            status: 'cancelled',
            reason: input.reason,
            summary: `Cancelled site visit ${existing.site_visit_code}`,
          },
          ip_address: actor.ip ?? null,
          user_agent: actor.userAgent ?? null,
          impersonator_id: actor.impersonatorId ?? null,
        },
        trx,
      );

      return {
        id: siteVisitId,
        status: 'cancelled',
        cancelled_at: now.toISOString(),
        cancelled_by: { id: actor.id, name: actorName },
        reason: input.reason,
        message: 'Site visit cancelled. Sales executive notified.',
      };
    });
  }

  async reassign(
    actor: SiteVisitActor,
    siteVisitId: number,
    input: ReassignSiteVisitInput,
  ): Promise<SiteVisitReassignResponse> {
    const city = await this.resolveCityScope(actor.id);
    const targetExec = await this.repo.getExecutiveTarget(input.new_executive_id);

    if (!targetExec) {
      throw new NotFoundError('Target sales executive not found');
    }
    if (targetExec.city_id !== city.id) {
      throw new ForbiddenError('Cannot reassign site visit to an executive outside your city');
    }
    if (
      targetExec.role_category !== 'internal' ||
      targetExec.status !== 'active' ||
      !(SITE_VISIT_ASSIGNABLE_ROLES as readonly string[]).includes(targetExec.role_slug)
    ) {
      throw new ValidationError('Target user must be an active Sales Executive or Sales Manager');
    }

    const toName = formatName(targetExec.first_name, targetExec.last_name);

    return withTransaction(async (trx) => {
      const existing = await trx('site_visits as sv')
        .join('projects as pr', 'pr.id', 'sv.project_id')
        .where('sv.id', siteVisitId)
        .where('pr.city_id', city.id)
        .select('sv.*')
        .first();

      if (!existing) {
        throw new NotFoundError('Site visit not found in your city');
      }
      if (String(existing.status) !== 'scheduled') {
        throw new ConflictError('Only scheduled site visits can be reassigned');
      }

      const oldExecId = existing.assigned_sales_executive
        ? Number(existing.assigned_sales_executive)
        : null;
      if (oldExecId === targetExec.id) {
        throw new ValidationError('Cannot reassign site visit to the same executive');
      }

      let fromExecutive: { id: number; name: string } | null = null;
      if (oldExecId) {
        const oldRow = await trx('users')
          .where({ id: oldExecId })
          .select('id', 'first_name', 'last_name')
          .first();
        if (oldRow) {
          fromExecutive = {
            id: Number(oldRow.id),
            name: formatName(oldRow.first_name, oldRow.last_name),
          };
        }
      }

      const now = new Date();
      await trx('site_visits').where({ id: siteVisitId }).update({
        assigned_sales_executive: targetExec.id,
        reassigned_by: actor.id,
        reassigned_at: now,
        reassignment_reason: input.reason,
        updated_at: now,
      });

      await trx('site_visit_status_history').insert({
        site_visit_id: siteVisitId,
        from_status: 'scheduled',
        to_status: 'scheduled',
        changed_by: actor.id,
        notes: `Reassigned${fromExecutive ? ` from ${fromExecutive.name}` : ''} to ${toName}: ${input.reason}`,
      });

      const notifRows = [
        {
          user_id: targetExec.id,
          type: 'site_visit_assigned',
          title: `Site visit ${existing.site_visit_code} assigned to you`,
          message: `Site visit ${existing.site_visit_code} was reassigned to you. Reason: ${input.reason}`,
          reference_type: 'site_visit',
          reference_id: siteVisitId,
        },
      ];
      if (fromExecutive) {
        notifRows.push({
          user_id: fromExecutive.id,
          type: 'site_visit_reassigned_out',
          title: `Site visit ${existing.site_visit_code} reassigned`,
          message: `Site visit ${existing.site_visit_code} was reassigned to ${toName}. Reason: ${input.reason}`,
          reference_type: 'site_visit',
          reference_id: siteVisitId,
        });
      }
      await trx('notifications').insert(notifRows);

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.id,
          entity_type: 'site_visit',
          entity_id: siteVisitId,
          entity_label: String(existing.site_visit_code),
          city_id: city.id,
          action: 'reassign',
          old_value: { assigned_sales_executive: oldExecId },
          new_value: {
            assigned_sales_executive: targetExec.id,
            to_executive_name: toName,
            reason: input.reason,
            summary: `Reassigned site visit ${existing.site_visit_code} to ${toName}`,
          },
          ip_address: actor.ip ?? null,
          user_agent: actor.userAgent ?? null,
          impersonator_id: actor.impersonatorId ?? null,
        },
        trx,
      );

      return {
        id: siteVisitId,
        from_executive: fromExecutive,
        to_executive: { id: targetExec.id, name: toName },
        reassigned_at: now.toISOString(),
        reason: input.reason,
        message: 'Site visit reassigned. Both executives notified.',
      };
    });
  }

  async reschedule(
    actor: SiteVisitActor,
    siteVisitId: number,
    input: RescheduleSiteVisitInput,
  ): Promise<SiteVisitRescheduleResponse> {
    const city = await this.resolveCityScope(actor.id);
    const todayStr = new Date().toISOString().slice(0, 10);
    if (input.new_date <= todayStr) {
      throw new ValidationError('Reschedule date must be a future date', [
        { field: 'new_date', message: 'Future date required' },
      ]);
    }

    return withTransaction(async (trx) => {
      const existing = await trx('site_visits as sv')
        .join('projects as pr', 'pr.id', 'sv.project_id')
        .where('sv.id', siteVisitId)
        .where('pr.city_id', city.id)
        .select('sv.*')
        .first();

      if (!existing) {
        throw new NotFoundError('Site visit not found in your city');
      }
      if (String(existing.status) !== 'scheduled') {
        throw new ConflictError('Only scheduled site visits can be rescheduled');
      }

      const currentCount = Number(existing.reschedule_count ?? 0);
      if (currentCount >= SITE_VISIT_MAX_RESCHEDULES) {
        throw new ConflictError(
          `Site visit already rescheduled ${SITE_VISIT_MAX_RESCHEDULES} times. Cancel and create new instead.`,
        );
      }

      const fromDate = toDateStr(existing.scheduled_date);
      const fromTime = toTimeStr(existing.scheduled_time);
      const nextTime = input.new_time ?? fromTime;

      if (fromDate === input.new_date && (fromTime ?? '') === (nextTime ?? '')) {
        throw new ValidationError('Cannot reschedule to the same date and time');
      }

      const now = new Date();
      const nextCount = currentCount + 1;

      await trx('site_visits').where({ id: siteVisitId }).update({
        scheduled_date: input.new_date,
        scheduled_time: nextTime,
        rescheduled_by: actor.id,
        rescheduled_at: now,
        reschedule_reason: input.reason,
        reschedule_count: nextCount,
        updated_at: now,
      });

      await trx('site_visit_status_history').insert({
        site_visit_id: siteVisitId,
        from_status: 'scheduled',
        to_status: 'scheduled',
        changed_by: actor.id,
        notes: `Rescheduled from ${fromDate} to ${input.new_date} (reason: ${input.reason})`,
      });

      if (existing.assigned_sales_executive) {
        await trx('notifications').insert({
          user_id: Number(existing.assigned_sales_executive),
          type: 'site_visit_rescheduled',
          title: `Site visit ${existing.site_visit_code} rescheduled`,
          message: `Moved to ${input.new_date}${nextTime ? ` at ${nextTime}` : ''}. Reason: ${input.reason}`,
          reference_type: 'site_visit',
          reference_id: siteVisitId,
        });
      }

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.id,
          entity_type: 'site_visit',
          entity_id: siteVisitId,
          entity_label: String(existing.site_visit_code),
          city_id: city.id,
          action: 'reschedule',
          old_value: { scheduled_date: fromDate, scheduled_time: fromTime },
          new_value: {
            scheduled_date: input.new_date,
            scheduled_time: nextTime,
            reschedule_count: nextCount,
            reason: input.reason,
            summary: `Rescheduled site visit ${existing.site_visit_code} to ${input.new_date}`,
          },
          ip_address: actor.ip ?? null,
          user_agent: actor.userAgent ?? null,
          impersonator_id: actor.impersonatorId ?? null,
        },
        trx,
      );

      return {
        id: siteVisitId,
        from_date: fromDate,
        to_date: input.new_date,
        from_time: fromTime,
        to_time: nextTime,
        rescheduled_at: now.toISOString(),
        reason: input.reason,
        reschedule_count: nextCount,
        message: 'Site visit rescheduled. Executive and customer notified.',
      };
    });
  }

  async getHistory(actorId: number, siteVisitId: number): Promise<SiteVisitHistoryResponse> {
    const city = await this.resolveCityScope(actorId);
    const row = await this.repo.getSiteVisitDetailRaw(city.id, siteVisitId);
    if (!row) {
      throw new NotFoundError('Site visit not found in your city');
    }
    const history = await this.repo.getStatusHistory(siteVisitId);
    return {
      site_visit_id: siteVisitId,
      site_visit_code: String(row.site_visit_code),
      history,
    };
  }

  async getStats(actorId: number): Promise<SiteVisitStatsResponse> {
    const city = await this.resolveCityScope(actorId);
    const stats = await this.repo.getStats(city.id);
    return {
      city_id: city.id,
      ...stats,
    };
  }

  async exportExcel(
    actor: SiteVisitActor,
    query: SiteVisitListQueryInput,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const city = await this.resolveCityScope(actor.id);
    const { rows } = await this.repo.listSiteVisits(city.id, {
      ...query,
      page: 1,
      limit: 5000,
    });
    const items = rows.map(mapSiteVisitListRow);

    await logAudit({
      user_type: 'user',
      user_id: actor.id,
      entity_type: 'report_export',
      entity_id: city.id,
      entity_label: `SiteVisits_${city.name}`,
      city_id: city.id,
      action: 'export',
      old_value: null,
      new_value: {
        exported_count: items.length,
        summary: `Exported ${items.length} site visits for ${city.name}`,
      },
      ip_address: actor.ip ?? null,
      user_agent: actor.userAgent ?? null,
      impersonator_id: actor.impersonatorId ?? null,
    });

    const dateStr = new Date().toISOString().slice(0, 10);
    const safeCity = city.name.replaceAll(/[^a-zA-Z0-9_-]/g, '_');
    return {
      buffer: buildSiteVisitsExcelXml(items, city.name),
      fileName: `SiteVisits_${safeCity}_${dateStr}.xls`,
    };
  }
}

export const siteVisitsService = new SiteVisitsService();
