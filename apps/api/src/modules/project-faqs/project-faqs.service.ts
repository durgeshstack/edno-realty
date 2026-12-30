import { env } from '../../config/env.js';
import { db } from '../../core/database/index.js';
import { emailService } from '../../core/email/index.js';
import { ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { notificationService } from '../../core/notifications/index.js';
import {
  findFaqById,
  findFaqsForAdmin,
  findFaqsForBuilder,
  findPublicFaqsByProject,
  insertProjectFaq,
  updateProjectFaq,
} from './project-faqs.repository.js';
import type {
  AnswerFaqInput,
  CreateQuestionInput,
  ListFaqsQuery,
  UpdateFaqInput,
} from './project-faqs.schema.js';
import type {
  ManageProjectFaqDto,
  ProjectFaqAnswerRole,
  ProjectFaqRow,
  PublicProjectFaqDto,
} from './project-faqs.types.js';

function toIso(v: string | Date | null | undefined): string | null {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toPublicDto(r: ProjectFaqRow): PublicProjectFaqDto {
  return {
    id: Number(r.id),
    project_id: Number(r.project_id),
    asker_name: String(r.asker_name),
    question: String(r.question),
    answer: String(r.answer ?? ''),
    answered_by_type: r.answered_by_type,
    answered_by_name: r.answered_by_name ? String(r.answered_by_name) : null,
    answered_at: toIso(r.answered_at),
    created_at: toIso(r.created_at) ?? new Date().toISOString(),
  };
}

function toManageDto(r: ProjectFaqRow): ManageProjectFaqDto {
  return {
    id: Number(r.id),
    project_id: Number(r.project_id),
    project_name: String(r.project_name ?? ''),
    city_id: Number(r.city_id),
    city_name: String(r.city_name ?? ''),
    builder_id: Number(r.builder_id),
    builder_name: String(r.builder_name ?? ''),
    asker_name: String(r.asker_name),
    asker_email: String(r.asker_email),
    asker_mobile: r.asker_mobile ? String(r.asker_mobile) : null,
    question: String(r.question),
    answer: r.answer ? String(r.answer) : null,
    answered_by_type: r.answered_by_type,
    answered_by_name: r.answered_by_name ? String(r.answered_by_name) : null,
    answered_at: toIso(r.answered_at),
    status: r.status,
    is_public: Boolean(r.is_public),
    created_at: toIso(r.created_at) ?? new Date().toISOString(),
    updated_at: toIso(r.updated_at) ?? new Date().toISOString(),
  };
}

async function notifyNewQuestionRecipients(params: {
  faqId: number;
  projectId: number;
  projectName: string;
  cityId: number;
  builderId: number;
  askerName: string;
  question: string;
}): Promise<void> {
  const baseUrl = env.CORS_ORIGIN.split(',')[0]?.trim() || 'http://localhost:3000';
  const shortQ = params.question.length > 140 ? `${params.question.slice(0, 140)}…` : params.question;

  // 1. Notify Builder (in-app + email)
  try {
    const builder = await db('builders')
      .where({ id: params.builderId })
      .select('id', 'name', 'contact_email', 'login_email')
      .first();

    if (builder) {
      await notificationService.sendNow({
        recipientType: 'builder',
        recipientId: Number(builder.id),
        type: 'project_faq_question',
        title: `New question on ${params.projectName}`,
        message: `${params.askerName}: "${shortQ}"`,
        referenceType: 'project_faq',
        referenceId: params.faqId,
        link: '/builder/faqs',
        channels: ['in_app'],
      });

      const builderEmail = String(builder.contact_email || builder.login_email || '').trim();
      if (builderEmail) {
        await emailService.queueEmailSafe({
          to: builderEmail,
          subject: `New Buyer Question on ${params.projectName} — EDNO Realty`,
          html: `
            <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0F2C4C">
              <h2 style="margin:0 0 12px">New Question on ${escapeHtml(params.projectName)}</h2>
              <p style="margin:0 0 12px"><strong>${escapeHtml(params.askerName)}</strong> asked:</p>
              <blockquote style="margin:0 0 20px;padding:12px 16px;background:#FAF9F6;border-left:4px solid #C89B3C;border-radius:4px">
                ${escapeHtml(params.question)}
              </blockquote>
              <a href="${baseUrl}/builder/faqs" style="display:inline-block;padding:10px 20px;background:#0F2C4C;color:#FFFFFF;text-decoration:none;border-radius:6px;font-weight:600">
                Reply in Builder Portal
              </a>
            </div>
          `,
          text: `New question on ${params.projectName} from ${params.askerName}: "${params.question}". Reply at ${baseUrl}/builder/faqs`,
        });
      }
    }
  } catch (err) {
    logger.warn({ err, faqId: params.faqId }, 'Failed to notify builder of new FAQ');
  }

  // 2. Notify City Admin(s) assigned to this project's city (in-app + email)
  try {
    const cityAdmins = await db('city_admins as ca')
      .join('users as u', 'u.id', 'ca.user_id')
      .where('ca.city_id', params.cityId)
      .whereNull('u.deleted_at')
      .select('u.id', 'u.email', 'u.full_name');

    for (const admin of cityAdmins) {
      await notificationService.sendNow({
        recipientType: 'user',
        recipientId: Number(admin.id),
        type: 'project_faq_question',
        title: `New question on ${params.projectName}`,
        message: `${params.askerName}: "${shortQ}"`,
        referenceType: 'project_faq',
        referenceId: params.faqId,
        link: '/city-admin/faqs',
        channels: ['in_app'],
      });

      if (admin.email) {
        await emailService.queueEmailSafe({
          to: String(admin.email),
          subject: `New Buyer Question on ${params.projectName} — EDNO Realty`,
          html: `
            <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0F2C4C">
              <h2 style="margin:0 0 12px">New Question on ${escapeHtml(params.projectName)}</h2>
              <p style="margin:0 0 12px"><strong>${escapeHtml(params.askerName)}</strong> asked:</p>
              <blockquote style="margin:0 0 20px;padding:12px 16px;background:#FAF9F6;border-left:4px solid #C89B3C;border-radius:4px">
                ${escapeHtml(params.question)}
              </blockquote>
              <a href="${baseUrl}/city-admin/faqs" style="display:inline-block;padding:10px 20px;background:#0F2C4C;color:#FFFFFF;text-decoration:none;border-radius:6px;font-weight:600">
                Reply in City Admin Portal
              </a>
            </div>
          `,
          text: `New question on ${params.projectName} from ${params.askerName}: "${params.question}". Reply at ${baseUrl}/city-admin/faqs`,
        });
      }
    }
  } catch (err) {
    logger.warn({ err, faqId: params.faqId }, 'Failed to notify city admins of new FAQ');
  }
}

async function notifyCustomerOfAnswer(faq: ProjectFaqRow, answer: string, responderLabel: string): Promise<void> {
  try {
    const baseUrl = env.CORS_ORIGIN.split(',')[0]?.trim() || 'http://localhost:3000';
    const projectUrl = `${baseUrl}/projects/${Number(faq.project_id)}#project-faqs`;
    const projectName = String(faq.project_name ?? 'your selected project');

    await emailService.queueEmailSafe({
      to: String(faq.asker_email),
      subject: `Your question on ${projectName} has been answered — EDNO Realty`,
      html: `
        <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#0F2C4C">
          <h2 style="margin:0 0 12px">Your Question Has Been Answered</h2>
          <p style="margin:0 0 8px">Hi ${escapeHtml(String(faq.asker_name))},</p>
          <p style="margin:0 0 16px"><strong>${escapeHtml(responderLabel)}</strong> replied to your question on <strong>${escapeHtml(projectName)}</strong>:</p>
          <div style="margin:0 0 12px;padding:12px 16px;background:#F3F4F6;border-radius:6px">
            <p style="margin:0 0 4px;font-size:12px;color:#64748B;text-transform:uppercase;font-weight:700">Your Question</p>
            <p style="margin:0">${escapeHtml(String(faq.question))}</p>
          </div>
          <div style="margin:0 0 20px;padding:12px 16px;background:#FAF9F6;border-left:4px solid #C89B3C;border-radius:4px">
            <p style="margin:0 0 4px;font-size:12px;color:#8B641E;text-transform:uppercase;font-weight:700">Answer (${escapeHtml(responderLabel)})</p>
            <p style="margin:0">${escapeHtml(answer)}</p>
          </div>
          <a href="${projectUrl}" style="display:inline-block;padding:10px 20px;background:#0F2C4C;color:#FFFFFF;text-decoration:none;border-radius:6px;font-weight:600">
            View on Project Page
          </a>
        </div>
      `,
      text: `Hi ${faq.asker_name}, ${responderLabel} answered your question on ${projectName}.\n\nQuestion: ${faq.question}\nAnswer: ${answer}\n\nView: ${projectUrl}`,
    });
  } catch (err) {
    logger.warn({ err, faqId: Number(faq.id) }, 'Failed to send FAQ answer email to customer');
  }
}

export async function getPublicProjectFaqs(projectId: number): Promise<PublicProjectFaqDto[]> {
  const rows = await findPublicFaqsByProject(projectId);
  return rows.map(toPublicDto);
}

export async function submitPublicProjectQuestion(
  projectId: number,
  input: CreateQuestionInput,
  customerId: number | null,
): Promise<{ id: number; status: 'pending' }> {
  const project = await db('projects')
    .where({ id: projectId })
    .whereNull('deleted_at')
    .select('id', 'name', 'city_id', 'builder_id')
    .first();
  if (!project) throw new NotFoundError('Project not found.');

  const faqId = await insertProjectFaq({
    project_id: Number(project.id),
    city_id: Number(project.city_id),
    builder_id: Number(project.builder_id),
    customer_id: customerId,
    asker_name: input.asker_name,
    asker_email: input.asker_email.toLowerCase(),
    asker_mobile: input.asker_mobile || null,
    question: input.question,
  });

  // Fire-and-forget notifications to Builder + City Admin(s)
  void notifyNewQuestionRecipients({
    faqId,
    projectId: Number(project.id),
    projectName: String(project.name),
    cityId: Number(project.city_id),
    builderId: Number(project.builder_id),
    askerName: input.asker_name,
    question: input.question,
  });

  return { id: faqId, status: 'pending' };
}

export async function listBuilderFaqs(
  builderId: number,
  query: ListFaqsQuery,
): Promise<ManageProjectFaqDto[]> {
  const rows = await findFaqsForBuilder(builderId, query);
  return rows.map(toManageDto);
}

export async function listAdminFaqs(
  cityId: number | null,
  query: ListFaqsQuery,
): Promise<ManageProjectFaqDto[]> {
  const rows = await findFaqsForAdmin(cityId, query);
  return rows.map(toManageDto);
}

export async function answerFaq(params: {
  faqId: number;
  input: AnswerFaqInput;
  role: ProjectFaqAnswerRole;
  actorId: number;
  actorName: string;
  scopedBuilderId?: number;
  scopedCityId?: number | null;
}): Promise<ManageProjectFaqDto> {
  const faq = await findFaqById(params.faqId);
  if (!faq) throw new NotFoundError('Question not found.');

  if (params.role === 'builder' && Number(faq.builder_id) !== params.scopedBuilderId) {
    throw new ForbiddenError('You can only answer questions for your own projects.');
  }
  if (params.role === 'city_admin' && params.scopedCityId !== null && Number(faq.city_id) !== params.scopedCityId) {
    throw new ForbiddenError('You can only answer questions for projects in your city.');
  }

  const wasUnanswered = faq.status === 'pending' || !faq.answer;
  await updateProjectFaq(params.faqId, {
    answer: params.input.answer,
    answered_by_type: params.role,
    answered_by_id: params.actorId,
    answered_by_name: params.actorName,
    answered_at: new Date(),
    status: 'answered',
    is_public: params.input.is_public,
  });

  const updated = await findFaqById(params.faqId);
  if (wasUnanswered && updated) {
    const responderLabel =
      params.role === 'builder'
        ? String(updated.builder_name ?? params.actorName)
        : params.role === 'city_admin'
          ? `EDNO Realty ${String(updated.city_name ?? '')} Team`.trim()
          : 'EDNO Realty Support';
    void notifyCustomerOfAnswer(updated, params.input.answer, responderLabel);
  }

  return toManageDto(updated!);
}

export async function moderateFaq(params: {
  faqId: number;
  input: UpdateFaqInput;
  role: ProjectFaqAnswerRole;
  scopedBuilderId?: number;
  scopedCityId?: number | null;
}): Promise<ManageProjectFaqDto> {
  const faq = await findFaqById(params.faqId);
  if (!faq) throw new NotFoundError('Question not found.');

  if (params.role === 'builder' && Number(faq.builder_id) !== params.scopedBuilderId) {
    throw new ForbiddenError('You can only update questions for your own projects.');
  }
  if (params.role === 'city_admin' && params.scopedCityId !== null && Number(faq.city_id) !== params.scopedCityId) {
    throw new ForbiddenError('You can only update questions for projects in your city.');
  }

  await updateProjectFaq(params.faqId, {
    ...(params.input.answer !== undefined ? { answer: params.input.answer } : {}),
    ...(params.input.status !== undefined ? { status: params.input.status } : {}),
    ...(params.input.is_public !== undefined ? { is_public: params.input.is_public } : {}),
  });

  const updated = await findFaqById(params.faqId);
  return toManageDto(updated!);
}
