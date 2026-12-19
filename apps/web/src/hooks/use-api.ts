import {
  useInfiniteQuery as useTanStackInfiniteQuery,
  useMutation,
  useQuery,
  type QueryKey,
  type UseInfiniteQueryOptions,
  type UseMutationOptions,
  type UseQueryOptions,
} from '@tanstack/react-query';
import type { ApiPaginatedResponse, ApiSuccessResponse } from '@real-estate/shared';
import type { ApiClientError } from '@/lib/api-client';

export function useApiQuery<TData, TSelected = TData>(
  queryKey: QueryKey,
  queryFn: () => Promise<ApiSuccessResponse<TData>>,
  options?: Omit<
    UseQueryOptions<ApiSuccessResponse<TData>, ApiClientError, TSelected>,
    'queryKey' | 'queryFn'
  >,
) {
  return useQuery<ApiSuccessResponse<TData>, ApiClientError, TSelected>({
    queryKey,
    queryFn,
    select: options?.select ?? ((res) => res.data as unknown as TSelected),
    ...options,
  });
}

export function useApiMutation<TData, TVariables = void>(
  mutationFn: (variables: TVariables) => Promise<ApiSuccessResponse<TData>>,
  options?: Omit<
    UseMutationOptions<ApiSuccessResponse<TData>, ApiClientError, TVariables>,
    'mutationFn'
  >,
) {
  return useMutation<ApiSuccessResponse<TData>, ApiClientError, TVariables>({
    mutationFn,
    ...options,
  });
}

export function usePaginatedQuery<TItem>(
  queryKey: QueryKey,
  queryFn: () => Promise<ApiPaginatedResponse<TItem>>,
  options?: Omit<
    UseQueryOptions<ApiPaginatedResponse<TItem>, ApiClientError>,
    'queryKey' | 'queryFn'
  >,
) {
  return useQuery<ApiPaginatedResponse<TItem>, ApiClientError>({
    queryKey,
    queryFn,
    placeholderData: (prev) => prev,
    ...options,
  });
}

export function useApiInfiniteQuery<TItem>(
  queryKey: QueryKey,
  queryFn: (pageParam: number) => Promise<ApiPaginatedResponse<TItem>>,
  options?: Partial<
    Omit<
      UseInfiniteQueryOptions<
        ApiPaginatedResponse<TItem>,
        ApiClientError,
        ApiPaginatedResponse<TItem>,
        QueryKey,
        number
      >,
      'queryKey' | 'queryFn' | 'initialPageParam' | 'getNextPageParam'
    >
  >,
) {
  return useTanStackInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => queryFn(pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasNextPage ? lastPage.meta.page + 1 : undefined,
    ...options,
  });
}
