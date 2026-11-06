import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

export interface Job {
  id: number;
  role_title: string;
  company_name: string;
  location: string;
  salary_min_lpa: number | string | null;
  salary_max_lpa: number | string | null;
  posted_at: string | null;
  source: string;
  match_score: number | string | null;
  skills: string[];
  is_saved: boolean;
  is_applied: boolean;
  is_queued: boolean;
}

export interface JobsResponse {
  jobs: Job[];
  count: number;
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
}

export interface JobsFilters {
  q?: string;
  location?: string;
  salary_min?: number;
  salary_max?: number;
  source?: string[];
  min_match?: number;
  hide_applied?: boolean;
  page?: number;
  per_page?: number;
  sort_by?: 'match' | 'salary' | 'recent';
}

export interface DiscoveryRequest {
  query: string;
  providers: string[];
  boards: Record<string, string[]>;
  max_results?: number;
}

export interface DiscoveryResponse {
  discovered: number;
  providers: { source: string; status: string; count: number }[];
}

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly payload: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

async function throwApiError(response: Response, fallback: string): Promise<never> {
  let payload: Record<string, unknown> = {};
  try {
    const parsed: unknown = await response.json();
    if (parsed && typeof parsed === 'object') payload = parsed as Record<string, unknown>;
  } catch {
    payload = {};
  }
  throw new ApiRequestError(
    typeof payload.error === 'string' ? payload.error : fallback,
    response.status,
    payload,
  );
}

export function useJobs(filters: JobsFilters, enabled = true) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      if (Array.isArray(value)) {
        value.forEach(v => params.append(`${key}[]`, v));
      } else {
        params.append(key, String(value));
      }
    }
  });

  return useQuery<JobsResponse>({
    queryKey: ['jobs', filters],
    queryFn: async () => {
      const response = await fetch(`/api/v1/jobs?${params.toString()}`, { cache: 'no-store' });
      if (!response.ok) {
        await throwApiError(response, 'Failed to fetch jobs');
      }
      return response.json();
    },
    placeholderData: keepPreviousData,
    enabled,
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

export function useSaveJob() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ jobId, saved }: { jobId: number; saved: boolean }) => {
      const response = await fetch(`/api/v1/jobs/${jobId}/save`, {
        method: saved ? 'DELETE' : 'POST',
      });
      if (!response.ok) {
        await throwApiError(response, 'Failed to save job');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    },
  });
}

export function useQueueJob() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (jobId: number) => {
      const response = await fetch(`/api/v1/jobs/${jobId}/queue`, {
        method: 'POST',
      });
      if (!response.ok) {
        await throwApiError(response, 'Failed to queue job');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useDiscoverJobs() {
  const queryClient = useQueryClient();

  return useMutation<DiscoveryResponse, ApiRequestError, DiscoveryRequest>({
    mutationFn: async (request) => {
      const response = await fetch('/api/v1/jobs/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });
      if (!response.ok) {
        await throwApiError(response, 'Job discovery failed');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
