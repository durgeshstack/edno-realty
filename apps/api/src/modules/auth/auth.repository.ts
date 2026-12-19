import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import type { UserWithRoleRow } from './auth.types.js';

export class AuthRepository {
  async findUserByEmail(
    email: string,
    trx?: Knex.Transaction,
  ): Promise<UserWithRoleRow | undefined> {
    const conn = trx ?? db;
    return conn('users')
      .join('roles', 'users.role_id', 'roles.id')
      .select(
        'users.id',
        'users.email',
        'users.password_hash',
        'users.first_name',
        'users.last_name',
        'users.role_id',
        'roles.name as role_name',
        'users.is_active',
        'users.email_verified_at',
        'users.last_login_at',
        'users.created_at',
        'users.updated_at',
      )
      .where('users.email', email.toLowerCase())
      .whereNull('users.deleted_at')
      .first();
  }

  async findUserById(userId: string, trx?: Knex.Transaction): Promise<UserWithRoleRow | undefined> {
    const conn = trx ?? db;
    return conn('users')
      .join('roles', 'users.role_id', 'roles.id')
      .select(
        'users.id',
        'users.email',
        'users.password_hash',
        'users.first_name',
        'users.last_name',
        'users.role_id',
        'roles.name as role_name',
        'users.is_active',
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
      .select('permissions.name');
    return rows.map((row: { name: string }) => row.name);
  }

  async findRoleByName(
    name: string,
    trx?: Knex.Transaction,
  ): Promise<{ id: string; name: string } | undefined> {
    const conn = trx ?? db;
    return conn('roles').where({ name }).select('id', 'name').first();
  }

  async createUser(
    input: {
      email: string;
      passwordHash: string;
      firstName: string;
      lastName: string;
      roleId: string;
    },
    trx?: Knex.Transaction,
  ): Promise<string> {
    const conn = trx ?? db;
    const [row] = await conn('users')
      .insert({
        email: input.email.toLowerCase(),
        password_hash: input.passwordHash,
        first_name: input.firstName,
        last_name: input.lastName,
        role_id: input.roleId,
      })
      .returning('id');
    return row.id as string;
  }

  async updateLastLogin(userId: string): Promise<void> {
    await db('users').where({ id: userId }).update({
      last_login_at: new Date(),
      updated_at: new Date(),
    });
  }

  async saveRefreshToken(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    await db('refresh_tokens').insert({
      user_id: input.userId,
      token_hash: input.tokenHash,
      expires_at: input.expiresAt,
      ip_address: input.ipAddress ?? null,
      user_agent: input.userAgent ?? null,
    });
  }

  async findActiveRefreshToken(tokenHash: string) {
    return db('refresh_tokens')
      .where({ token_hash: tokenHash })
      .whereNull('revoked_at')
      .where('expires_at', '>', new Date())
      .first();
  }

  async revokeRefreshToken(tokenHash: string): Promise<void> {
    await db('refresh_tokens').where({ token_hash: tokenHash }).update({
      revoked_at: new Date(),
      updated_at: new Date(),
    });
  }
}

export const authRepository = new AuthRepository();
