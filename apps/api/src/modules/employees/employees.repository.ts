import type { Knex } from 'knex';
import {
  CITY_ADMIN_EMPLOYEE_ROLES,
  calcDashboardPercent,
  type EmployeeAuditLogItem,
  type EmployeeCityRef,
  type EmployeeDetailRecord,
  type EmployeeManagerRef,
  type EmployeePerformanceMetrics,
  type EmployeeRecord,
  type EmployeeRoleSlug,
  type EmployeeSessionItem,
  type EmployeeStatus,
} from '@real-estate/shared';
import type { EmployeeListQueryInput } from '@real-estate/validation';
import { db } from '../../core/database/index.js';

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value ? String(value) : new Date().toISOString();
}

function toNum(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export class EmployeesRepository {
  constructor(private readonly database: Knex = db) {}

  async getCityAdminScope(userId: number): Promise<EmployeeCityRef | null> {
    const row = await this.database('users as u')
      .join('cities as c', 'c.id', 'u.city_id')
      .join('states as s', 's.id', 'c.state_id')
      .where('u.id', userId)
      .whereNull('u.deleted_at')
      .whereNull('c.deleted_at')
      .select('c.id', 'c.name', 's.code as state_code')
      .first<{ id: string | number; name: string; state_code: string } | undefined>();
    if (!row) return null;
    return {
      id: toNum(row.id),
      name: String(row.name),
      state_code: String(row.state_code),
    };
  }

  async listManagersInCity(cityId: number): Promise<EmployeeManagerRef[]> {
    const rows = await this.database('users')
      .where({ city_id: cityId, role_category: 'internal' })
      .whereIn('role_slug', ['call_center_manager', 'sales_manager'])
      .whereNull('deleted_at')
      .whereNot('status', 'deleted')
      .select('id', 'first_name', 'last_name', 'role_slug')
      .orderBy('first_name', 'asc');

    return rows.map((r) => ({
      id: toNum(r.id),
      name: `${String(r.first_name)} ${String(r.last_name ?? '')}`.trim(),
      role_slug: String(r.role_slug) as EmployeeRoleSlug,
    }));
  }

  private baseEmployeeQuery(cityId: number, trx: Knex = this.database) {
    return trx('users as u')
      .join('roles as r', 'r.id', 'u.role_id')
      .join('cities as c', 'c.id', 'u.city_id')
      .join('states as s', 's.id', 'c.state_id')
      .leftJoin('users as mgr', 'mgr.id', 'u.manager_id')
      .leftJoin('users as creator', 'creator.id', 'u.created_by')
      .where('u.city_id', cityId)
      .where('u.role_category', 'internal')
      .whereIn('u.role_slug', [...CITY_ADMIN_EMPLOYEE_ROLES])
      .select(
        'u.id',
        'u.employee_code',
        'u.first_name',
        'u.last_name',
        'u.email',
        'u.mobile',
        'u.role_id',
        'u.role_slug',
        'r.name as role_name',
        'u.manager_id',
        trx.raw(
          "NULLIF(TRIM(COALESCE(mgr.first_name, '') || ' ' || COALESCE(mgr.last_name, '')), '') AS manager_name",
        ),
        'mgr.role_slug as manager_role_slug',
        'c.id as city_id',
        'c.name as city_name',
        's.code as state_code',
        'u.status',
        'u.twofa_enabled',
        'u.email_verified_at',
        'u.last_login_at',
        'u.last_login_ip',
        'u.created_by',
        trx.raw(
          "NULLIF(TRIM(COALESCE(creator.first_name, '') || ' ' || COALESCE(creator.last_name, '')), '') AS created_by_name",
        ),
        'u.invite_sent_at',
        'u.invite_expires_at',
        'u.invite_completed_at',
        'u.invite_resends',
        'u.created_at',
        'u.updated_at',
        'u.deleted_at',
      );
  }

  private mapEmployeeRow(r: Record<string, unknown>): EmployeeRecord {
    return {
      id: toNum(r.id),
      employee_code: String(r.employee_code),
      first_name: String(r.first_name),
      last_name: String(r.last_name ?? ''),
      email: String(r.email),
      mobile: String(r.mobile),
      role: {
        id: toNum(r.role_id),
        slug: String(r.role_slug) as EmployeeRoleSlug,
        name: String(r.role_name),
      },
      manager: r.manager_id
        ? {
            id: toNum(r.manager_id),
            name: String(r.manager_name ?? 'Manager'),
            role_slug: String(r.manager_role_slug ?? 'sales_manager') as EmployeeRoleSlug,
          }
        : null,
      city: {
        id: toNum(r.city_id),
        name: String(r.city_name),
        state_code: String(r.state_code),
      },
      status: (r.deleted_at ? 'deleted' : String(r.status)) as EmployeeStatus,
      twofa_enabled: Boolean(r.twofa_enabled),
      last_login_at: r.last_login_at ? toIso(r.last_login_at) : null,
      created_at: toIso(r.created_at),
    };
  }

  async listEmployees(
    cityId: number,
    query: EmployeeListQueryInput,
  ): Promise<{ records: EmployeeRecord[]; total: number }> {
    const applyFilters = (qb: Knex.QueryBuilder) => {
      if (!query.show_deleted) {
        qb.whereNull('u.deleted_at');
      }
      if (query.role === 'call_center') {
        qb.whereIn('u.role_slug', ['call_center_manager', 'call_center_executive']);
      } else if (query.role === 'sales') {
        qb.whereIn('u.role_slug', ['sales_manager', 'sales_executive']);
      } else if (query.role !== 'all') {
        qb.andWhere('u.role_slug', query.role);
      }
      if (query.status !== 'all') {
        qb.andWhere('u.status', query.status);
      }
      if (query.search) {
        const term = `%${query.search}%`;
        qb.andWhere(function () {
          this.whereRaw("CONCAT(u.first_name, ' ', COALESCE(u.last_name, '')) ILIKE ?", [term])
            .orWhere('u.email', 'ilike', term)
            .orWhere('u.mobile', 'ilike', term)
            .orWhere('u.employee_code', 'ilike', term);
        });
      }
    };

    const countQ = this.database('users as u')
      .where('u.city_id', cityId)
      .where('u.role_category', 'internal')
      .whereIn('u.role_slug', [...CITY_ADMIN_EMPLOYEE_ROLES]);
    applyFilters(countQ);

    const dataQ = this.baseEmployeeQuery(cityId);
    applyFilters(dataQ);

    const sortDir = query.sort_order === 'asc' ? 'asc' : 'desc';
    if (query.sort_by === 'name') {
      dataQ.orderBy('u.first_name', sortDir).orderBy('u.last_name', sortDir);
    } else if (query.sort_by === 'last_login_at') {
      dataQ.orderByRaw(`u.last_login_at ${sortDir.toUpperCase()} NULLS LAST`);
    } else {
      dataQ.orderBy('u.created_at', sortDir);
    }

    const offset = (query.page - 1) * query.limit;
    dataQ.limit(query.limit).offset(offset);

    const [countRes, rows] = await Promise.all([
      countQ.count<{ count: string }>('* as count').first(),
      dataQ,
    ]);

    return {
      records: rows.map((r) => this.mapEmployeeRow(r)),
      total: toNum(countRes?.count),
    };
  }

  async findEmployeeById(cityId: number, employeeId: number): Promise<EmployeeDetailRecord | null> {
    const row = await this.baseEmployeeQuery(cityId).where('u.id', employeeId).first();
    if (!row) return null;

    const base = this.mapEmployeeRow(row);
    const [sessions, auditRows, performance] = await Promise.all([
      this.getActiveSessions(employeeId),
      this.getRecentAuditLogs(employeeId),
      this.getPerformanceMetrics(cityId, employeeId, base.role.slug),
    ]);

    return {
      ...base,
      email_verified_at: row.email_verified_at ? toIso(row.email_verified_at) : null,
      last_login_ip: row.last_login_ip ? String(row.last_login_ip) : null,
      created_by: row.created_by
        ? { id: toNum(row.created_by), name: String(row.created_by_name ?? 'City Admin') }
        : null,
      updated_at: toIso(row.updated_at),
      invite_status: {
        sent_at: row.invite_sent_at ? toIso(row.invite_sent_at) : null,
        expires_at: row.invite_expires_at ? toIso(row.invite_expires_at) : null,
        completed_at: row.invite_completed_at ? toIso(row.invite_completed_at) : null,
        resends: toNum(row.invite_resends),
      },
      active_sessions: sessions,
      performance,
      recent_audit_logs: auditRows,
    };
  }

  async getActiveSessions(userId: number): Promise<EmployeeSessionItem[]> {
    const rows = await this.database('user_sessions')
      .where({ user_id: userId })
      .whereNull('revoked_at')
      .andWhere('expires_at', '>', this.database.fn.now())
      .select('id', 'user_agent', 'ip_address', 'created_at')
      .orderBy('created_at', 'desc');

    return rows.map((s) => ({
      id: String(s.id),
      device: String(s.user_agent ?? 'Web Session').slice(0, 80),
      ip_address: String(s.ip_address ?? '—'),
      last_active_at: toIso(s.created_at),
    }));
  }

  async getRecentAuditLogs(userId: number): Promise<EmployeeAuditLogItem[]> {
    const rows = await this.database('audit_logs as al')
      .leftJoin('users as actor', 'actor.id', 'al.user_id')
      .where('al.entity_type', 'user')
      .andWhere('al.entity_id', userId)
      .select(
        'al.id',
        'al.action',
        'al.new_value',
        this.database.raw(
          "NULLIF(TRIM(COALESCE(actor.first_name, '') || ' ' || COALESCE(actor.last_name, '')), '') AS actor_name",
        ),
        'al.created_at',
      )
      .orderBy('al.created_at', 'desc')
      .limit(20);

    return rows.map((r) => {
      const val =
        typeof r.new_value === 'string'
          ? (JSON.parse(r.new_value) as Record<string, unknown>)
          : (r.new_value as Record<string, unknown> | null);
      return {
        id: toNum(r.id),
        action: String(r.action),
        actor_name: r.actor_name ? String(r.actor_name) : null,
        summary: String(val?.summary ?? r.action),
        created_at: toIso(r.created_at),
      };
    });
  }

  async getPerformanceMetrics(
    cityId: number,
    employeeId: number,
    roleSlug: EmployeeRoleSlug,
  ): Promise<EmployeePerformanceMetrics> {
    const sinceTs = new Date(Date.now() - 30 * 86_400_000).toISOString();

    const isManager = roleSlug === 'sales_manager' || roleSlug === 'call_center_manager';
    let targetIds = [employeeId];
    let teamSize: number | undefined;

    if (isManager) {
      const teamRows = await this.database('users')
        .where({ city_id: cityId, manager_id: employeeId })
        .whereNull('deleted_at')
        .select('id');
      teamSize = teamRows.length;
      targetIds = [employeeId, ...teamRows.map((t) => toNum(t.id))];
    }

    const [leadsRes, convertedRes, svSchedRes, svCompRes, bookingsRes] = await Promise.all([
      this.database('leads')
        .where({ city_id: cityId })
        .whereIn('current_assigned_to', targetIds)
        .whereNull('deleted_at')
        .where('created_at', '>=', sinceTs)
        .count<{ count: string }>('* as count')
        .first(),
      this.database('leads')
        .where({ city_id: cityId })
        .whereIn('current_assigned_to', targetIds)
        .whereIn('status', ['booking_completed', 'booking_verified', 'commission_received', 'partner_paid'])
        .whereNull('deleted_at')
        .where('created_at', '>=', sinceTs)
        .count<{ count: string }>('* as count')
        .first(),
      this.database('site_visits')
        .whereIn('assigned_sales_executive', targetIds)
        .where('created_at', '>=', sinceTs)
        .count<{ count: string }>('* as count')
        .first(),
      this.database('site_visits')
        .whereIn('assigned_sales_executive', targetIds)
        .andWhere('status', 'completed')
        .where('created_at', '>=', sinceTs)
        .count<{ count: string }>('* as count')
        .first(),
      this.database('bookings as b')
        .join('projects as p', 'p.id', 'b.project_id')
        .where('p.city_id', cityId)
        .where(function () {
          this.whereIn('b.sales_exec_id', targetIds).orWhereIn('b.call_center_exec_id', targetIds);
        })
        .andWhere('b.status', 'confirmed')
        .where('b.created_at', '>=', sinceTs)
        .count<{ count: string }>('* as count')
        .first(),
    ]);

    const leads_assigned = toNum(leadsRes?.count);
    const leads_converted = toNum(convertedRes?.count);
    const bookings_confirmed = toNum(bookingsRes?.count);

    return {
      leads_assigned,
      leads_converted,
      site_visits_scheduled: toNum(svSchedRes?.count),
      site_visits_completed: toNum(svCompRes?.count),
      bookings_confirmed,
      conversion_percent: calcDashboardPercent(
        bookings_confirmed > 0 ? bookings_confirmed : leads_converted,
        leads_assigned,
      ),
      ...(teamSize !== undefined ? { team_size: teamSize } : {}),
    };
  }

  async countActiveAssignments(employeeId: number): Promise<{
    activeLeads: number;
    activeBookings: number;
  }> {
    const [leadRes, bookingRes] = await Promise.all([
      this.database('leads')
        .where({ current_assigned_to: employeeId })
        .whereNull('deleted_at')
        .whereNotIn('status', ['lost', 'not_interested', 'cancelled', 'invalid', 'booking_verified'])
        .count<{ count: string }>('* as count')
        .first(),
      this.database('bookings')
        .where(function () {
          this.where('sales_exec_id', employeeId).orWhere('call_center_exec_id', employeeId);
        })
        .whereNotIn('status', ['cancelled', 'rejected'])
        .count<{ count: string }>('* as count')
        .first(),
    ]);

    return {
      activeLeads: toNum(leadRes?.count),
      activeBookings: toNum(bookingRes?.count),
    };
  }

  async generateEmployeeCode(trx: Knex.Transaction): Promise<string> {
    const row = await trx('users')
      .max<{ max_id: string | number }>('id as max_id')
      .first();
    const next = toNum(row?.max_id) + 1;
    return `EMP${String(next).padStart(4, '0')}`;
  }
}

export const employeesRepository = new EmployeesRepository();
