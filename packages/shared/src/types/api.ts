/**
 * Standard API response envelopes shared between backend and frontend.
 */

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface ApiSuccessResponse<TData = unknown, TMeta = Record<string, unknown>> {
  success: true;
  message: string;
  data: TData;
  meta?: TMeta;
}

export interface ApiPaginatedResponse<TItem = unknown> extends ApiSuccessResponse<
  TItem[],
  PaginationMeta
> {
  meta: PaginationMeta;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
  code?: string;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  errors: ApiErrorDetail[];
  code: string;
  requestId?: string;
}

export type ApiResponse<TData = unknown, TMeta = Record<string, unknown>> =
  ApiSuccessResponse<TData, TMeta> | ApiErrorResponse;

export type SortDirection = 'asc' | 'desc';

export interface SortParams {
  sortBy?: string;
  sortOrder?: SortDirection;
}

export interface PaginationParams {
  page?: number;
  limit?: number;
}

export interface ListQueryParams extends PaginationParams, SortParams {
  search?: string;
}
