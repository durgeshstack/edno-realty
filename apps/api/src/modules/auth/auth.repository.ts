import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import type { UserWithRoleRow } from './auth.types.js';

export class AuthRepository {
  async findUserByEmail(email: string, trx?: Knex.Transaction): Promise<UserWithRoleRow | undefined> {
    const conn = trx ?? db;
    return conn('users')
      .join('roles', 'users.role_id', 'roles.id')
      .select(
        'users.id',
        'users.employee_code',
        'users.email',
        'users.mobile',
        'users.password_hash',
        'users.first_name',
        'users.last_name',
        'users.role_id',
        'roles.slug as role_slug',
        'roles.role_category',
        'users.city_id',
        'users.status',
        'users.email_verified_at',
        'users.last_login_at',
        'users.created_at',
        'users.updated_at',
      )
      .whereRaw('LOWER(users.email) = ?', [email.toLowerCase()])
      .whereNull('users.deleted_at')
      .first();
  }

  async findUserById(userId: string, trx?: Knex.Transaction): Promise<UserWithRoleRow | undefined> {
    const conn = trx ?? db;
    return conn('users')
      .join('roles', 'users.role_id', 'roles.id')
      .select(
        'users.id',
        'users.employee_code',
        'users.email',
        'users.mobile',
        'users.password_hash',
        'users.first_name',
        'users.last_name',
        'users.role_id',
        'roles.slug as role_slug',
        'roles.role_category',
        'users.city_id',
        'users.status',
        'users.email_verified_at',
        'users.last_login_at',
        'users.created_at',
        'users.updated_at',
      )
      .where('users.id', userId)
      .whereNull('users.deleted_at')
      .first();
  }

  async getPermissionsForRole(roleId: string, trx?: Knex.Transaction): Promise<string[]> {
    const conn = trx ?? db;
    const rows = await conn('role_permissions')
      .join('permissions', 'role_permissions.permission_id', 'permissions.id')
      .where('role_permissions.role_id', roleId)
      .select('permissions.module', 'permissions.action');
    return rows.map((row: { module: string; action: string }) => `${row.module}:${row.action}`);
  }

  async findRoleBySlug(
    slug: string,
    trx?: Knex.Transaction,
  ): Promise<{ id: string; slug: string; role_category: string } | undefined> {
    const conn = trx ?? db;
    return conn('roles').where({ slug }).select('id', 'slug', 'role_category').first();
  }

  async createUser(
    input: {
      employeeCode: string;
      email: string;
      mobile: string;
      passwordHash: string;
      firstName: string;
      lastName: string;
      roleId: string;
      roleSlug: string;
      roleCategory: string;
    },
    trx?: Knex.Transaction,
  ): Promise<string> {
    const conn = trx ?? db;
    const [row] = await conn('users')
      .insert({
        employee_code: input.employeeCode,
        email: input.email.toLowerCase(),
        mobile: input.mobile,
        password_hash: input.passwordHash,
        first_name: input.firstName,
        last_name: input.lastName,
        role_id: input.roleId,
        role_slug: input.roleSlug,
        role_category: input.roleCategory,
        status: 'active',
      })
      .returning('id');
    return String(row.id);
  }

  async updateLastLogin(userId: string, ipAddress?: string): Promise<void> {
    await db('users').where({ id: userId }).update({
      last_login_at: new Date(),
      last_login_ip: ipAddress ?? null,
      failed_login_attempts: 0,
      updated_at: new Date(),
    });
  }

  async saveSession(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    await db('user_sessions').insert({
      user_id: input.userId,
      token_hash: input.tokenHash,
      expires_at: input.expiresAt,
      ip_address: input.ipAddress ?? null,
      user_agent: input.userAgent ?? null,
    });
  }

  async findActiveSession(tokenHash: string) {
    return db('user_sessions')
      .where({ token_hash: tokenHash })
      .whereNull('revoked_at')
      .where('expires_at', '>', new Date())
      .first();
  }

  async revokeSession(tokenHash: string): Promise<void> {
    await db('user_sessions').where({ token_hash: tokenHash }).update({
      revoked_at: new Date(),
    });
  }
}

export const authRepository = new AuthRepository();
