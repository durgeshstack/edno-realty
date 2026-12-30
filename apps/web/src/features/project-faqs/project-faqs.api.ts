import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export type ProjectFaqStatus = 'pending' | 'answered' | 'hidden';
export type ProjectFaqAnswerRole = 'builder' | 'city_admin' | 'super_admin';

export interface PublicProjectFaq {
  id: number;
  project_id: number;
  asker_name: string;
  question: string;
  answer: string;
  answered_by_type: ProjectFaqAnswerRole | null;
  answered_by_name: string | null;
  answered_at: string | null;
  created_at: string;
}

export interface ManageProjectFaq {
  id: number;
  project_id: number;
  project_name: string;
  city_id: number;
  city_name: string;
  builder_id: number;
  builder_name: string;
  asker_name: string;
  asker_email: string;
  asker_mobile: string | null;
  question: string;
  answer: string | null;
  answered_by_type: ProjectFaqAnswerRole | null;
  answered_by_name: string | null;
  answered_at: string | null;
  status: ProjectFaqStatus;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}

export interface AskQuestionPayload {
  asker_name: string;
  asker_email: string;
  asker_mobile?: string | null;
  question: string;
}

export async function fetchPublicProjectFaqs(projectId: number): Promise<PublicProjectFaq[]> {
  try {
    const res = await apiClient.get<ApiSuccessResponse<PublicProjectFaq[]>>(
      `/public/projects/${projectId}/faqs`,
      { skipAuth: true },
    );
    return Array.isArray(res.data) ? res.data : [];
  } catch {
    return [];
  }
}

export async function submitPublicProjectQuestion(
  projectId: number,
  payload: AskQuestionPayload,
): Promise<{ id: number; status: 'pending' }> {
  const res = await apiClient.post<ApiSuccessResponse<{ id: number; status: 'pending' }>>(
    `/public/projects/${projectId}/faqs`,
    payload,
    { skipAuth: true },
  );
  return res.data;
}

export async function fetchManagedFaqs(
  scope: 'builder' | 'admin',
  status: string = 'all',
): Promise<ManageProjectFaq[]> {
  const base = scope === 'builder' ? '/builder/faqs' : '/admin/faqs';
  const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  const res = await apiClient.get<ApiSuccessResponse<ManageProjectFaq[]>>(`${base}${qs}`);
  return Array.isArray(res.data) ? res.data : [];
}

export async function answerManagedFaq(
  scope: 'builder' | 'admin',
  id: number,
  answer: string,
  is_public = true,
): Promise<ManageProjectFaq> {
  const base = scope === 'builder' ? '/builder/faqs' : '/admin/faqs';
  const res = await apiClient.post<ApiSuccessResponse<ManageProjectFaq>>(`${base}/${id}/answer`, {
    answer,
    is_public,
  });
  return res.data;
}

export async function updateManagedFaq(
  scope: 'builder' | 'admin',
  id: number,
  payload: { answer?: string; status?: ProjectFaqStatus; is_public?: boolean },
): Promise<ManageProjectFaq> {
  const base = scope === 'builder' ? '/builder/faqs' : '/admin/faqs';
  const res = await apiClient.patch<ApiSuccessResponse<ManageProjectFaq>>(`${base}/${id}`, payload);
  return res.data;
}
