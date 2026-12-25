import { ForbiddenError, UnauthorizedError } from '../../core/errors/index.js';
import { db } from '../../core/database/index.js';
import type { FastifyRequest } from 'fastify';

export interface SmScope {
  managerId: number;
  managerName: string;
  employeeCode: string;
  role: string;
  cityId: number;
  cityName: string;
  stateCode: string | null;
}

export async function resolveSmScope(authUser: { sub: string; role: string }): Promise<SmScope> {
  const userId = Number(authUser.sub);
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new ForbiddenError('Invalid user session');
  }
  if (authUser.role !== 'sales_manager') {
    throw new ForbiddenError('Only Sales Managers can access this workspace');
  }
  const row = await db('users as u')
    .leftJoin('cities as c', 'c.id', 'u.city_id')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .where('u.id', userId)
    .whereNull('u.deleted_at')
    .select(
      'u.id',
      'u.employee_code',
      'u.first_name',
      'u.last_name',
      'u.role_slug',
      'u.city_id',
      'u.status',
      'c.name as city_name',
      'c.status as city_status',
      's.code as state_code',
    )
    .first();

  if (!row || row.status !== 'active') {
    throw new ForbiddenError('Sales Manager account is not active');
  }
  if (row.city_id === null || row.city_id === undefined || row.city_status !== 'active') {
    throw new ForbiddenError('Account must be assigned to an active city');
  }

  return {
    managerId: Number(row.id),
    managerName: `${String(row.first_name ?? '')} ${String(row.last_name ?? '')}`.trim() || 'Sales Manager',
    employeeCode: String(row.employee_code ?? ''),
    role: String(row.role_slug ?? authUser.role),
    cityId: Number(row.city_id),
    cityName: String(row.city_name ?? 'Assigned City'),
    stateCode: row.state_code ? String(row.state_code) : null,
  };
}

export async function getSmScopeFromRequest(request: FastifyRequest): Promise<SmScope> {
  if (!request.authUser?.sub || !request.authUser?.role) {
    throw new UnauthorizedError('Authentication required');
  }
  return resolveSmScope({ sub: request.authUser.sub, role: request.authUser.role });
}

export function getSmAuditMeta(request: FastifyRequest) {
  return {
    ipAddress: request.ip ?? null,
    userAgent: request.headers['user-agent'] ?? null,
  };
}

export function escapeSmXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildSmXlsx(sheetName: string, headers: string[], rows: string[][]): Buffer {
  const headerRow = `<Row>${headers.map((h) => `<Cell><Data ss:Type="String">${escapeSmXml(h)}</Data></Cell>`).join('')}</Row>`;
  const bodyRows = rows
    .map((vals) => `<Row>${vals.map((v) => `<Cell><Data ss:Type="String">${escapeSmXml(v)}</Data></Cell>`).join('')}</Row>`)
    .join('');
  const xml =
    `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>` +
    `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">` +
    `<Worksheet ss:Name="${escapeSmXml(sheetName)}"><Table>${headerRow}${bodyRows}</Table></Worksheet></Workbook>`;
  return Buffer.from(xml, 'utf-8');
}
