import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { db, withTransaction } from '../../core/database/index.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const roleIdParamSchema = z.object({ id: z.coerce.number().int().positive() });

const createRoleSchema = z.object({
  name: z.string().trim().min(2).max(50),
  description: z.string().trim().max(500).optional().default(''),
  copy_from_role_id: z.coerce.number().int().positive().nullable().optional().default(null),
  permissions: z.array(z.string().trim().min(3)).optional().default([]),
});

const updateRoleSchema = z.object({
  name: z.string().trim().min(2).max(50),
  description: z.string().trim().max(500).optional().default(''),
});

const updatePermissionsSchema = z.object({
  permissions: z.array(z.string().trim().min(3)),
});

const toggleStatusSchema = z.object({
  is_active: z.boolean(),
});

const cloneRoleSchema = z.object({
  name: z.string().trim().min(2).max(50),
  description: z.string().trim().max(500).optional().default(''),
});

function toSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'custom_role';
}

function getActorId(request: FastifyRequest): number | null {
  return request.authUser ? Number(request.authUser.sub) || null : null;
}

async function listRolesWithRelations() {
  const [roles, rolePerms, users] = await Promise.all([
    db('roles').select('*').orderBy('id', 'asc'),
    db('role_permissions as rp')
      .join('permissions as p', 'p.id', 'rp.permission_id')
      .select<{ role_id: number; module: string; action: string }[]>('rp.role_id', 'p.module', 'p.action'),
    db('users as u')
      .leftJoin('cities as c', 'c.id', 'u.city_id')
      .whereNull('u.deleted_at')
      .select<
        Array<{
          id: number;
          role_id: number;
          employee_code: string;
          first_name: string | null;
          last_name: string | null;
          email: string;
          city_name: string | null;
          status: string;
          last_login_at: Date | string | null;
        }>
      >(
        'u.id',
        'u.role_id',
        'u.employee_code',
        'u.first_name',
        'u.last_name',
        'u.email',
        'c.name as city_name',
        'u.status',
        'u.last_login_at',
      ),
  ]);

  const permsByRole = new Map<number, string[]>();
  for (const rp of rolePerms) {
    const rid = Number(rp.role_id);
    const list = permsByRole.get(rid) ?? [];
    list.push(`${rp.module}.${rp.action}`);
    permsByRole.set(rid, list);
  }

  const usersByRole = new Map<number, Array<Record<string, unknown>>>();
  for (const u of users) {
    const rid = Number(u.role_id);
    const list = usersByRole.get(rid) ?? [];
    list.push({
      id: Number(u.id),
      employee_code: u.employee_code,
      name: `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || u.email,
      email: u.email,
      city_name: u.city_name ?? null,
      status: u.status === 'active' ? 'active' : 'inactive',
      last_login_at: u.last_login_at instanceof Date ? u.last_login_at.toISOString() : String(u.last_login_at ?? ''),
    });
    usersByRole.set(rid, list);
  }

  return (roles as Array<Record<string, unknown>>).map((r) => {
    const id = Number(r.id);
    return {
      id,
      name: String(r.name),
      slug: String(r.slug),
      description: String(r.description ?? ''),
      role_category: r.role_category === 'internal' ? 'internal' : 'external',
      created_by_type: (r.created_by_type ?? 'system') as 'system' | 'super_admin' | 'city_admin',
      is_system: Boolean(r.is_system),
      is_active: r.is_active !== false,
      permissions: permsByRole.get(id) ?? [],
      users: usersByRole.get(id) ?? [],
      created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      updated_at: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
    };
  });
}

async function listRoleAuditLogs(roleId?: number) {
  const qb = db('audit_logs as al')
    .leftJoin('users as u', 'u.id', 'al.user_id')
    .where('al.entity_type', 'role')
    .select<
      Array<{
        id: number;
        entity_id: number;
        action: string;
        new_value: Record<string, unknown> | string | null;
        actor_name: string | null;
        created_at: Date | string;
      }>
    >(
      'al.id',
      'al.entity_id',
      'al.action',
      'al.new_value',
      db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS actor_name"),
      'al.created_at',
    )
    .orderBy('al.created_at', 'desc')
    .limit(100);

  if (roleId !== undefined) qb.where('al.entity_id', roleId);
  const rows = await qb;
  return rows.map((r) => {
    const val = typeof r.new_value === 'string' ? (JSON.parse(r.new_value) as Record<string, unknown>) : r.new_value;
    return {
      id: String(r.id),
      role_id: Number(r.entity_id),
      action: r.action,
      summary: typeof val?.summary === 'string' ? val.summary : `Role ${r.action}`,
      actor: r.actor_name ?? 'Super Admin',
      timestamp: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      added: Array.isArray(val?.added) ? val.added.map(String) : undefined,
      removed: Array.isArray(val?.removed) ? val.removed.map(String) : undefined,
    };
  });
}

async function ensureUniqueSlug(baseSlug: string, trx: typeof db): Promise<string> {
  let candidate = baseSlug;
  let counter = 2;
  while (await trx('roles').where({ slug: candidate }).first()) {
    candidate = `${baseSlug}_${counter++}`;
  }
  return candidate;
}

async function syncRolePermissions(roleId: number, permKeys: string[], trx: typeof db) {
  await trx('role_permissions').where({ role_id: roleId }).del();
  if (permKeys.length === 0) return;

  const uniqueKeys = Array.from(new Set(permKeys));
  for (const key of uniqueKeys) {
    const [mod, action] = key.split('.');
    if (!mod || !action) continue;
    await trx('permissions')
      .insert({ module: mod, action, description: `${mod} ${action}` })
      .onConflict(['module', 'action'])
      .ignore();
    const perm = await trx('permissions').select<{ id: number }>('id').where({ module: mod, action }).first();
    if (perm) {
      await trx('role_permissions')
        .insert({ role_id: roleId, permission_id: perm.id })
        .onConflict(['role_id', 'permission_id'])
        .ignore();
    }
  }
}

export async function rolesRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];

  app.get('/', { preHandler }, async (_request: FastifyRequest, reply: FastifyReply) => {
    const [roles, auditLogs] = await Promise.all([listRolesWithRelations(), listRoleAuditLogs()]);
    return sendSuccess(reply, { roles, audit_logs: auditLogs }, 'Roles retrieved');
  });

  app.get('/catalog', { preHandler }, async (_request: FastifyRequest, reply: FastifyReply) => {
    const perms = await db('permissions').select('id', 'module', 'action', 'description').orderBy(['module', 'action']);
    return sendSuccess(reply, perms, 'Permission catalog retrieved');
  });

  app.get('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(roleIdParamSchema, request.params);
    const all = await listRolesWithRelations();
    const role = all.find((r) => r.id === id);
    if (!role) throw new NotFoundError('Role not found');
    const auditLogs = await listRoleAuditLogs(id);
    return sendSuccess(reply, { role, audit_logs: auditLogs }, 'Role details retrieved');
  });

  app.post('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(createRoleSchema, request.body);
    const actorId = getActorId(request);

    const createdId = await withTransaction(async (trx) => {
      const dup = await trx('roles')
        .where({ role_category: 'external', created_by_type: 'super_admin' })
        .whereRaw('LOWER(TRIM(name)) = LOWER(TRIM(?))', [input.name])
        .first();
      if (dup) throw new ConflictError(`Role "${input.name}" already exists`);

      let perms = input.permissions;
      if (input.copy_from_role_id) {
        const source = await trx('roles').where({ id: input.copy_from_role_id }).first();
        if (!source) throw new ValidationError('Source role not found');
        const copied = await trx('role_permissions as rp')
          .join('permissions as p', 'p.id', 'rp.permission_id')
          .where('rp.role_id', input.copy_from_role_id)
          .select<{ module: string; action: string }[]>('p.module', 'p.action');
        perms = copied.map((c) => `${c.module}.${c.action}`);
      }

      const slug = await ensureUniqueSlug(toSlug(input.name), trx);
      const [inserted] = await trx('roles')
        .insert({
          name: input.name,
          slug,
          description: input.description,
          role_category: 'external',
          city_id: null,
          created_by: actorId,
          created_by_type: 'super_admin',
          is_system: false,
          is_active: true,
        })
        .returning<{ id: number }[]>('id');

      const roleId = Number(inserted?.id);
      await syncRolePermissions(roleId, perms, trx);

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'role',
        entity_id: roleId,
        action: 'create',
        old_value: null,
        new_value: JSON.stringify({
          name: input.name,
          slug,
          permission_count: perms.length,
          summary: `Created custom role "${input.name}" (${perms.length} permissions)`,
        }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });

      return roleId;
    });

    const roles = await listRolesWithRelations();
    const role = roles.find((r) => r.id === createdId);
    return sendCreated(reply, role, 'Role created successfully');
  });

  app.patch('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(roleIdParamSchema, request.params);
    const input = parseOrThrow(updateRoleSchema, request.body);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const role = await trx('roles').where({ id }).first();
      if (!role) throw new NotFoundError('Role not found');
      if (role.slug === 'super_admin') throw new ForbiddenError('Super Admin role is locked');
      if (role.role_category !== 'external') {
        throw new ForbiddenError('Internal roles are view-only for Super Admin');
      }

      const dup = await trx('roles')
        .where({ role_category: 'external' })
        .whereNot({ id })
        .whereRaw('LOWER(TRIM(name)) = LOWER(TRIM(?))', [input.name])
        .first();
      if (dup) throw new ConflictError(`Role "${input.name}" already exists`);

      await trx('roles').where({ id }).update({
        name: input.name,
        description: input.description,
        updated_at: trx.fn.now(),
      });

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'role',
        entity_id: id,
        action: 'update',
        old_value: JSON.stringify({ name: role.name, description: role.description }),
        new_value: JSON.stringify({
          name: input.name,
          description: input.description,
          summary: `Updated role "${input.name}"`,
        }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    const roles = await listRolesWithRelations();
    return sendSuccess(reply, roles.find((r) => r.id === id), 'Role updated successfully');
  });

  app.patch('/:id/permissions', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(roleIdParamSchema, request.params);
    const input = parseOrThrow(updatePermissionsSchema, request.body);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const role = await trx('roles').where({ id }).first();
      if (!role) throw new NotFoundError('Role not found');
      if (role.slug === 'super_admin') throw new ForbiddenError('Super Admin permissions are locked');
      if (role.role_category !== 'external') {
        throw new ForbiddenError('Internal role permissions are managed by City Admin');
      }

      const currentRows = await trx('role_permissions as rp')
        .join('permissions as p', 'p.id', 'rp.permission_id')
        .where('rp.role_id', id)
        .select<{ module: string; action: string }[]>('p.module', 'p.action');
      const currentSet = new Set(currentRows.map((c) => `${c.module}.${c.action}`));
      const nextSet = new Set(input.permissions);
      const added = Array.from(nextSet).filter((k) => !currentSet.has(k));
      const removed = Array.from(currentSet).filter((k) => !nextSet.has(k));

      await syncRolePermissions(id, Array.from(nextSet), trx);
      await trx('roles').where({ id }).update({ updated_at: trx.fn.now() });

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'role',
        entity_id: id,
        action: 'permission_update',
        old_value: JSON.stringify({ permission_count: currentSet.size }),
        new_value: JSON.stringify({
          permission_count: nextSet.size,
          added,
          removed,
          summary: `Permissions updated (${currentSet.size} → ${nextSet.size})`,
        }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    const roles = await listRolesWithRelations();
    return sendSuccess(reply, roles.find((r) => r.id === id), 'Permissions updated successfully');
  });

  app.patch('/:id/status', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(roleIdParamSchema, request.params);
    const { is_active } = parseOrThrow(toggleStatusSchema, request.body);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const role = await trx('roles').where({ id }).first();
      if (!role) throw new NotFoundError('Role not found');
      if (role.is_system || role.slug === 'super_admin') {
        throw new ForbiddenError('System roles cannot be deactivated');
      }
      if (role.role_category !== 'external') {
        throw new ForbiddenError('Internal roles are managed by City Admin');
      }

      await trx('roles').where({ id }).update({ is_active, updated_at: trx.fn.now() });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'role',
        entity_id: id,
        action: is_active ? 'activate' : 'deactivate',
        old_value: JSON.stringify({ is_active: role.is_active }),
        new_value: JSON.stringify({
          is_active,
          summary: `${is_active ? 'Reactivated' : 'Deactivated'} role "${role.name}"`,
        }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    const roles = await listRolesWithRelations();
    return sendSuccess(reply, roles.find((r) => r.id === id), 'Role status updated');
  });

  app.post('/:id/clone', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(roleIdParamSchema, request.params);
    const input = parseOrThrow(cloneRoleSchema, request.body);
    const actorId = getActorId(request);

    const clonedId = await withTransaction(async (trx) => {
      const source = await trx('roles').where({ id }).first();
      if (!source) throw new NotFoundError('Source role not found');
      if (source.slug === 'super_admin') throw new ForbiddenError('Cannot clone Super Admin role');

      const dup = await trx('roles')
        .where({ role_category: 'external' })
        .whereRaw('LOWER(TRIM(name)) = LOWER(TRIM(?))', [input.name])
        .first();
      if (dup) throw new ConflictError(`Role "${input.name}" already exists`);

      const copied = await trx('role_permissions as rp')
        .join('permissions as p', 'p.id', 'rp.permission_id')
        .where('rp.role_id', id)
        .select<{ module: string; action: string }[]>('p.module', 'p.action');
      const perms = copied.map((c) => `${c.module}.${c.action}`);

      const slug = await ensureUniqueSlug(toSlug(input.name), trx);
      const [inserted] = await trx('roles')
        .insert({
          name: input.name,
          slug,
          description: input.description || `Cloned from ${source.name}`,
          role_category: 'external',
          city_id: null,
          created_by: actorId,
          created_by_type: 'super_admin',
          is_system: false,
          is_active: true,
        })
        .returning<{ id: number }[]>('id');

      const newId = Number(inserted?.id);
      await syncRolePermissions(newId, perms, trx);

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'role',
        entity_id: newId,
        action: 'clone',
        old_value: null,
        new_value: JSON.stringify({
          source_role_id: id,
          name: input.name,
          summary: `Cloned "${source.name}" into "${input.name}"`,
        }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });

      return newId;
    });

    const roles = await listRolesWithRelations();
    return sendCreated(reply, roles.find((r) => r.id === clonedId), 'Role cloned successfully');
  });

  app.delete('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(roleIdParamSchema, request.params);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const role = await trx('roles').where({ id }).first();
      if (!role) throw new NotFoundError('Role not found');
      if (role.is_system) throw new ForbiddenError('System roles cannot be deleted');
      if (role.role_category !== 'external') {
        throw new ForbiddenError('Internal roles cannot be deleted here');
      }

      const userCount = await trx('users').where({ role_id: id }).whereNull('deleted_at').count('* as c').first();
      if (Number(userCount?.c ?? 0) > 0) {
        throw new ConflictError('Cannot delete a role with assigned users');
      }

      await trx('roles').where({ id }).del();
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'role',
        entity_id: id,
        action: 'delete',
        old_value: JSON.stringify({ name: role.name, slug: role.slug }),
        new_value: JSON.stringify({ summary: `Deleted custom role "${role.name}"` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    return sendSuccess(reply, { id }, 'Role deleted successfully');
  });
}
