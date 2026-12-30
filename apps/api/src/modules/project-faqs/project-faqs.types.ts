export type ProjectFaqStatus = 'pending' | 'answered' | 'hidden';
export type ProjectFaqAnswerRole = 'builder' | 'city_admin' | 'super_admin';

export interface ProjectFaqRow {
  id: string | number;
  project_id: string | number;
  project_name?: string | null;
  city_id: string | number;
  city_name?: string | null;
  builder_id: string | number;
  builder_name?: string | null;
  customer_id: string | number | null;
  asker_name: string;
  asker_email: string;
  asker_mobile: string | null;
  question: string;
  answer: string | null;
  answered_by_type: ProjectFaqAnswerRole | null;
  answered_by_id: string | number | null;
  answered_by_name: string | null;
  answered_at: string | Date | null;
  status: ProjectFaqStatus;
  is_public: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

export interface PublicProjectFaqDto {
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

export interface ManageProjectFaqDto {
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
