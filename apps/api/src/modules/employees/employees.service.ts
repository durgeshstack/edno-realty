import crypto from 'node:crypto';
import type { Knex } from 'knex';
import {
  CITY_ADMIN_EMPLOYEE_ROLES,
  type EmployeeCityRef,
  type EmployeeDetailRecord,
  type EmployeeListResponse,
  type EmployeeRecord,
  type EmployeeRoleSlug,
} from '@real-estate/shared';
import type {
  CreateEmployeeInput,
  EmployeeListQueryInput,
  UpdateEmployeeInput,
  UpdateEmployeeStatusInput,
} from '@real-estate/validation';
import { withTransaction } from '../../core/database/index.js';
import { emailService, emailTemplates, getAppBaseUrl } from '../../core/email/index.js';
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { hashPassword } from '../../core/security/index.js';
import { logAudit } from '../audit/audit.service.js';
import { employeesRepository, type EmployeesRepository } from './employees.repository.js';

export interface EmployeeActor {
  id: number;
  ip?: string | null;
  userAgent?: string | null;
  impersonatorId?: number | null;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function buildEmployeesExcelXml(rows: EmployeeRecord[]): Buffer {
  const headers = [
    'Employee Code',
    'Name',
    'Email',
    'Mobile',
    'Role',
    'Manager',
    'Status',
    '2FA',
    'Last Login',
    'Created At',
  ];
  const headerXml = headers
    .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('');

  const dataXml = rows
    .map((emp) => {
      const cells = [
        emp.employee_code,
        `${emp.first_name} ${emp.last_name}`.trim(),
        emp.email,
        emp.mobile,
        emp.role.name,
        emp.manager?.name ?? '—',
        emp.status,
        emp.twofa_enabled ? 'Enabled' : 'Disabled',
        emp.last_login_at ?? 'Never',
        emp.created_at,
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
<Worksheet ss:Name="Employees"><Table><Row>${headerXml}</Row>${dataXml}</Table></Worksheet>
</Workbook>`;

  return Buffer.from(xml, 'utf8');
}

export class EmployeesService {
  constructor(private readonly repo: EmployeesRepository = employeesRepository) {}

  private async resolveCityScope(actorId: number): Promise<EmployeeCityRef> {
    const city = await this.repo.getCityAdminScope(actorId);
    if (!city) {
      throw new ForbiddenError('City Admin must be assigned to an active city');
    }
    return city;
  }

  private async invalidateCaches(cityId: number): Promise<void> {
    try {
      await Promise.all([
        cacheInvalidatePattern(`dashboard:city_admin:${cityId}:*`),
        cacheInvalidatePattern('dashboard:super_admin:*'),
      ]);
    } catch (err) {
      logger.warn({ err, cityId }, 'Failed to invalidate dashboard caches after employee change');
    }
  }

  private async validateManagerInCity(
    trx: Knex.Transaction,
    cityId: number,
    managerId: number | null,
    employeeRole: EmployeeRoleSlug,
  ): Promise<void> {
    if (managerId === null) return;
    const manager = await trx('users')
      .where({ id: managerId, city_id: cityId, role_category: 'internal' })
      .whereNull('deleted_at')
      .whereNot('status', 'deleted')
      .first();

    if (!manager) {
      throw new ValidationError('Selected manager does not belong to your city');
    }

    const mgrRole = String(manager.role_slug);
    if (mgrRole !== 'call_center_manager' && mgrRole !== 'sales_manager') {
      throw new ValidationError('Selected manager must have a Manager role');
    }

    if (employeeRole === 'call_center_executive' && mgrRole !== 'call_center_manager') {
      throw new ValidationError('Call Center Executive must report to a Call Center Manager');
    }
    if (employeeRole === 'sales_executive' && mgrRole !== 'sales_manager') {
      throw new ValidationError('Sales Executive must report to a Sales Manager');
    }
  }

  async list(actorId: number, query: EmployeeListQueryInput): Promise<EmployeeListResponse> {
    const city = await this.resolveCityScope(actorId);
    const [{ records, total }, managers] = await Promise.all([
      this.repo.listEmployees(city.id, query),
      this.repo.listManagersInCity(city.id),
    ]);

    return {
      data: records,
      city,
      managers,
      pagination: {
        current_page: query.page,
        per_page: query.limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.limit)),
      },
      filters: {
        search: query.search ?? null,
        role: query.role,
        status: query.status,
        show_deleted: query.show_deleted,
      },
    };
  }

  async getById(actorId: number, employeeId: number): Promise<EmployeeDetailRecord> {
    const city = await this.resolveCityScope(actorId);
    const detail = await this.repo.findEmployeeById(city.id, employeeId);
    if (!detail) {
      throw new NotFoundError('Employee not found in your city');
    }
    return detail;
  }

  async create(
    actor: EmployeeActor,
    input: CreateEmployeeInput,
  ): Promise<{
    employee: EmployeeDetailRecord;
    invite: { sent_to: string; expires_at: string };
  }> {
    const city = await this.resolveCityScope(actor.id);
    if (!CITY_ADMIN_EMPLOYEE_ROLES.includes(input.role)) {
      throw new ForbiddenError('City Admin can only create internal team roles');
    }

    const cleanEmail = input.email.toLowerCase();

    const { userId, inviteToken, expiresAt } = await withTransaction(async (trx) => {
      const dupEmail = await trx('users')
        .whereRaw('LOWER(email) = ?', [cleanEmail])
        .whereNull('deleted_at')
        .first();
      if (dupEmail) {
        throw new ConflictError('An active user with this email already exists');
      }

      const dupMobile = await trx('users')
        .where({ mobile: input.mobile })
        .whereNull('deleted_at')
        .first();
      if (dupMobile) {
        throw new ConflictError('An active user with this mobile number already exists');
      }

      const role = await trx('roles').where({ slug: input.role }).first();
      if (!role) {
        throw new ValidationError(`Role '${input.role}' is not seeded`);
      }

      await this.validateManagerInCity(trx, city.id, input.manager_id, input.role);

      const employeeCode = await this.repo.generateEmployeeCode(trx);
      const tempPasswordHash = await hashPassword(crypto.randomBytes(24).toString('hex'));
      const token = crypto.randomBytes(24).toString('hex');
      const now = new Date();
      const expires = new Date(now.getTime() + input.invite_expiry_hours * 3600 * 1000);

      const [inserted] = await trx('users')
        .insert({
          employee_code: employeeCode,
          first_name: input.first_name,
          last_name: input.last_name,
          email: cleanEmail,
          mobile: input.mobile,
          password_hash: tempPasswordHash,
          role_id: role.id,
          role_slug: input.role,
          role_category: 'internal',
          city_id: city.id,
          role_city_id: city.id,
          manager_id: input.manager_id,
          status: 'pending_setup',
          twofa_enabled: false,
          invite_sent_at: now,
          invite_expires_at: expires,
          invite_resends: 0,
          invite_token: token,
          created_by: actor.id,
        })
        .returning<{ id: number }[]>('id');

      const createdId = Number(inserted?.id);

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.id,
          entity_type: 'user',
          entity_id: createdId,
          entity_label: `${input.first_name} ${input.last_name}`.trim(),
          city_id: city.id,
          action: 'create',
          old_value: null,
          new_value: {
            email: cleanEmail,
            role: input.role,
            city_id: city.id,
            manager_id: input.manager_id,
            summary: `Created ${input.role} ${input.first_name} ${input.last_name}`.trim(),
          },
          ip_address: actor.ip ?? null,
          user_agent: actor.userAgent ?? null,
          impersonator_id: actor.impersonatorId ?? null,
        },
        trx,
      );

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.id,
          entity_type: 'user',
          entity_id: createdId,
          entity_label: cleanEmail,
          city_id: city.id,
          action: 'invite_sent',
          old_value: null,
          new_value: {
            sent_to: cleanEmail,
            expires_at: expires.toISOString(),
            summary: `Invite sent to ${cleanEmail}`,
          },
          ip_address: actor.ip ?? null,
          user_agent: actor.userAgent ?? null,
          impersonator_id: actor.impersonatorId ?? null,
        },
        trx,
      );

      return { userId: createdId, inviteToken: token, expiresAt: expires };
    });

    const appUrl = getAppBaseUrl();
    await emailService.queueEmailSafe({
      to: cleanEmail,
      ...emailTemplates.staffInvite({
        name: `${input.first_name} ${input.last_name}`.trim(),
        role: input.role,
        cityName: city.name,
        inviteUrl: `${appUrl}/invite/${inviteToken}`,
        loginUrl: `${appUrl}/login`,
        expiresHours: input.invite_expiry_hours,
      }),
    });

    await this.invalidateCaches(city.id);
    const employee = await this.repo.findEmployeeById(city.id, userId);
    if (!employee) {
      throw new NotFoundError('Created employee could not be loaded');
    }

    return {
      employee,
      invite: { sent_to: cleanEmail, expires_at: expiresAt.toISOString() },
    };
  }

  async update(
    actor: EmployeeActor,
    employeeId: number,
    input: UpdateEmployeeInput,
  ): Promise<EmployeeDetailRecord> {
    const city = await this.resolveCityScope(actor.id);
    const cleanEmail = input.email.toLowerCase();

    await withTransaction(async (trx) => {
      const existing = await trx('users')
        .where({ id: employeeId, city_id: city.id, role_category: 'internal' })
        .whereIn('role_slug', [...CITY_ADMIN_EMPLOYEE_ROLES])
        .whereNull('deleted_at')
        .first();
      if (!existing) {
        throw new NotFoundError('Employee not found in your city');
      }

      const dupEmail = await trx('users')
        .whereRaw('LOWER(email) = ?', [cleanEmail])
        .whereNot({ id: employeeId })
        .whereNull('deleted_at')
        .first();
      if (dupEmail) {
        throw new ConflictError('Another active user already uses this email');
      }

      const dupMobile = await trx('users')
        .where({ mobile: input.mobile })
        .whereNot({ id: employeeId })
        .whereNull('deleted_at')
        .first();
      if (dupMobile) {
        throw new ConflictError('Another active user already uses this mobile number');
      }

      await this.validateManagerInCity(
        trx,
        city.id,
        input.manager_id,
        String(existing.role_slug) as EmployeeRoleSlug,
      );

      await trx('users').where({ id: employeeId }).update({
        first_name: input.first_name,
        last_name: input.last_name,
        email: cleanEmail,
        mobile: input.mobile,
        manager_id: input.manager_id,
        updated_by: actor.id,
        updated_at: trx.fn.now(),
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.id,
          entity_type: 'user',
          entity_id: employeeId,
          entity_label: `${input.first_name} ${input.last_name}`.trim(),
          city_id: city.id,
          action: 'update',
          old_value: {
            first_name: existing.first_name,
            last_name: existing.last_name,
            email: existing.email,
            mobile: existing.mobile,
            manager_id: existing.manager_id,
          },
          new_value: {
            first_name: input.first_name,
            last_name: input.last_name,
            email: cleanEmail,
            mobile: input.mobile,
            manager_id: input.manager_id,
            summary: `Updated employee ${input.first_name} ${input.last_name}`.trim(),
          },
          ip_address: actor.ip ?? null,
          user_agent: actor.userAgent ?? null,
          impersonator_id: actor.impersonatorId ?? null,
        },
        trx,
      );
    });

    await this.invalidateCaches(city.id);
    return this.getById(actor.id, employeeId);
  }

  async updateStatus(
    actor: EmployeeActor,
    employeeId: number,
    input: UpdateEmployeeStatusInput,
  ): Promise<{ id: number; status: string; sessions_revoked: number; updated_at: string }> {
    const city = await this.resolveCityScope(actor.id);
    if (employeeId === actor.id && input.status !== 'active') {
      throw new ValidationError('You cannot deactivate or suspend your own account');
    }

    const result = await withTransaction(async (trx) => {
      const existing = await trx('users')
        .where({ id: employeeId, city_id: city.id, role_category: 'internal' })
        .whereIn('role_slug', [...CITY_ADMIN_EMPLOYEE_ROLES])
        .whereNull('deleted_at')
        .first();
      if (!existing) {
        throw new NotFoundError('Employee not found in your city');
      }

      await trx('users').where({ id: employeeId }).update({
        status: input.status,
        updated_by: actor.id,
        updated_at: trx.fn.now(),
      });

      let sessionsRevoked = 0;
      if (input.status === 'inactive' || input.status === 'suspended') {
        sessionsRevoked = await trx('user_sessions')
          .where({ user_id: employeeId })
          .whereNull('revoked_at')
          .update({ revoked_at: trx.fn.now() });
      }

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.id,
          entity_type: 'user',
          entity_id: employeeId,
          entity_label: `${existing.first_name} ${existing.last_name ?? ''}`.trim(),
          city_id: city.id,
          action: 'status_change',
          old_value: { status: existing.status },
          new_value: {
            status: input.status,
            reason: input.reason ?? null,
            sessions_revoked: sessionsRevoked,
            summary: `Changed status from ${existing.status} to ${input.status}`,
          },
          ip_address: actor.ip ?? null,
          user_agent: actor.userAgent ?? null,
          impersonator_id: actor.impersonatorId ?? null,
        },
        trx,
      );

      return {
        id: employeeId,
        status: input.status,
        sessions_revoked: sessionsRevoked,
        updated_at: new Date().toISOString(),
      };
    });

    await this.invalidateCaches(city.id);
    return result;
  }

  async softDelete(actor: EmployeeActor, employeeId: number): Promise<{ id: number; deleted: true }> {
    const city = await this.resolveCityScope(actor.id);
    if (employeeId === actor.id) {
      throw new ValidationError('You cannot delete your own account');
    }

    const { activeLeads, activeBookings } = await this.repo.countActiveAssignments(employeeId);
    if (activeLeads > 0 || activeBookings > 0) {
      throw new AppError(
        `Cannot delete: employee has ${activeLeads} active leads and ${activeBookings} active bookings. Reassign or deactivate instead.`,
        {
          statusCode: 409,
          code: 'has_active_assignments',
          errors: [
            { field: 'active_leads', message: String(activeLeads) },
            { field: 'active_bookings', message: String(activeBookings) },
          ],
        },
      );
    }

    await withTransaction(async (trx) => {
      const existing = await trx('users')
        .where({ id: employeeId, city_id: city.id, role_category: 'internal' })
        .whereIn('role_slug', [...CITY_ADMIN_EMPLOYEE_ROLES])
        .whereNull('deleted_at')
        .first();
      if (!existing) {
        throw new NotFoundError('Employee not found in your city');
      }

      await trx('users').where({ id: employeeId }).update({
        status: 'deleted',
        deleted_at: trx.fn.now(),
        deleted_by: String(actor.id),
        updated_by: actor.id,
        updated_at: trx.fn.now(),
      });

      await trx('user_sessions')
        .where({ user_id: employeeId })
        .whereNull('revoked_at')
        .update({ revoked_at: trx.fn.now() });

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.id,
          entity_type: 'user',
          entity_id: employeeId,
          entity_label: `${existing.first_name} ${existing.last_name ?? ''}`.trim(),
          city_id: city.id,
          action: 'delete',
          old_value: { status: existing.status },
          new_value: {
            status: 'deleted',
            summary: `Soft-deleted employee ${existing.employee_code}`,
          },
          ip_address: actor.ip ?? null,
          user_agent: actor.userAgent ?? null,
          impersonator_id: actor.impersonatorId ?? null,
        },
        trx,
      );
    });

    await this.invalidateCaches(city.id);
    return { id: employeeId, deleted: true };
  }

  async resendInvite(
    actor: EmployeeActor,
    employeeId: number,
  ): Promise<{ id: number; sent_to: string; expires_at: string }> {
    const city = await this.resolveCityScope(actor.id);

    const { email, fullName, roleSlug, token, expiresAt } = await withTransaction(async (trx) => {
      const existing = await trx('users')
        .where({ id: employeeId, city_id: city.id, role_category: 'internal' })
        .whereIn('role_slug', [...CITY_ADMIN_EMPLOYEE_ROLES])
        .whereNull('deleted_at')
        .first();
      if (!existing) {
        throw new NotFoundError('Employee not found in your city');
      }
      if (existing.status !== 'pending_setup') {
        throw new ConflictError('Invite has already been completed; account is not pending setup');
      }

      const newToken = crypto.randomBytes(24).toString('hex');
      const now = new Date();
      const expires = new Date(now.getTime() + 48 * 3600 * 1000);

      await trx('users').where({ id: employeeId }).update({
        invite_token: newToken,
        invite_sent_at: now,
        invite_expires_at: expires,
        invite_resends: Number(existing.invite_resends ?? 0) + 1,
        updated_by: actor.id,
        updated_at: trx.fn.now(),
      });

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.id,
          entity_type: 'user',
          entity_id: employeeId,
          entity_label: String(existing.email),
          city_id: city.id,
          action: 'invite_resent',
          old_value: null,
          new_value: {
            sent_to: existing.email,
            expires_at: expires.toISOString(),
            summary: `Resent invite to ${existing.email}`,
          },
          ip_address: actor.ip ?? null,
          user_agent: actor.userAgent ?? null,
          impersonator_id: actor.impersonatorId ?? null,
        },
        trx,
      );

      return {
        email: String(existing.email),
        fullName: `${String(existing.first_name)} ${String(existing.last_name ?? '')}`.trim(),
        roleSlug: String(existing.role_slug) as EmployeeRoleSlug,
        token: newToken,
        expiresAt: expires,
      };
    });

    const appUrl = getAppBaseUrl();
    await emailService.queueEmailSafe({
      to: email,
      ...emailTemplates.staffInvite({
        name: fullName,
        role: roleSlug,
        cityName: city.name,
        inviteUrl: `${appUrl}/invite/${token}`,
        loginUrl: `${appUrl}/login`,
        expiresHours: 48,
        isResend: true,
      }),
    });

    return { id: employeeId, sent_to: email, expires_at: expiresAt.toISOString() };
  }

  async forceLogout(
    actor: EmployeeActor,
    employeeId: number,
  ): Promise<{ id: number; sessions_revoked: number }> {
    const city = await this.resolveCityScope(actor.id);

    return withTransaction(async (trx) => {
      const existing = await trx('users')
        .where({ id: employeeId, city_id: city.id, role_category: 'internal' })
        .whereIn('role_slug', [...CITY_ADMIN_EMPLOYEE_ROLES])
        .whereNull('deleted_at')
        .first();
      if (!existing) {
        throw new NotFoundError('Employee not found in your city');
      }

      const sessionsRevoked = await trx('user_sessions')
        .where({ user_id: employeeId })
        .whereNull('revoked_at')
        .update({ revoked_at: trx.fn.now() });

      await logAudit(
        {
          user_type: 'user',
          user_id: actor.id,
          entity_type: 'user',
          entity_id: employeeId,
          entity_label: `${existing.first_name} ${existing.last_name ?? ''}`.trim(),
          city_id: city.id,
          action: 'force_logout',
          old_value: null,
          new_value: {
            sessions_revoked: sessionsRevoked,
            summary: `Forced logout (${sessionsRevoked} active sessions revoked)`,
          },
          ip_address: actor.ip ?? null,
          user_agent: actor.userAgent ?? null,
          impersonator_id: actor.impersonatorId ?? null,
        },
        trx,
      );

      return { id: employeeId, sessions_revoked: sessionsRevoked };
    });
  }

  async exportExcel(
    actorId: number,
    query: EmployeeListQueryInput,
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const city = await this.resolveCityScope(actorId);
    const { records } = await this.repo.listEmployees(city.id, {
      ...query,
      page: 1,
      limit: 5000,
    });
    const dateStr = new Date().toISOString().slice(0, 10);
    return {
      buffer: buildEmployeesExcelXml(records),
      fileName: `Employees_${dateStr}.xls`,
    };
  }
}

export const employeesService = new EmployeesService();
