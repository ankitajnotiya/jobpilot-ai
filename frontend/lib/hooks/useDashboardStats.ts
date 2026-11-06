import { useQuery } from '@tanstack/react-query';

interface DashboardStats {
  applied_7d: number;
  applied_today: number;
  daily_limit: number;
  shortlisted: number;
  interviews: number;
  waiting_approval: number;
  top_matches: Array<{
    id: number;
    role: string;
    company: string;
    source: string;
    match: number;
  }>;
  daily_applications: Array<{
    date: string;
    count: number;
  }>;
  follow_up_suggestions: Array<{
    id: number;
    role: string;
    company: string;
    source: string;
    days_since_applied: number;
  }>;
}

const EMPTY_DASHBOARD_STATS: DashboardStats = {
  applied_7d: 0,
  applied_today: 0,
  daily_limit: 20,
  shortlisted: 0,
  interviews: 0,
  waiting_approval: 0,
  top_matches: [],
  daily_applications: [],
  follow_up_suggestions: [],
};

export { EMPTY_DASHBOARD_STATS };

export function useDashboardStats() {
  return useQuery<DashboardStats>({
    queryKey: ['dashboard', 'stats'],
    queryFn: async () => {
      const response = await fetch('/api/v1/dashboard/stats', { cache: 'no-store' });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
          ? payload.error
          : `Dashboard request failed (${response.status})`;
        throw new Error(message);
      }
      if (!payload || typeof payload !== 'object') {
        return EMPTY_DASHBOARD_STATS;
      }
      const data = payload as Partial<DashboardStats>;
      return {
        applied_7d: Number(data.applied_7d) || 0,
        applied_today: Number(data.applied_today) || 0,
        daily_limit: Number(data.daily_limit) || 20,
        shortlisted: Number(data.shortlisted) || 0,
        interviews: Number(data.interviews) || 0,
        waiting_approval: Number(data.waiting_approval) || 0,
        top_matches: Array.isArray(data.top_matches) ? data.top_matches : [],
        daily_applications: Array.isArray(data.daily_applications) ? data.daily_applications : [],
        follow_up_suggestions: Array.isArray(data.follow_up_suggestions) ? data.follow_up_suggestions : [],
      };
    },
    staleTime: 3 * 60 * 1000, // 3 minutes cache
    refetchInterval: 60 * 1000, // Refetch every minute instead of 30s
    refetchOnWindowFocus: false, // Don't refetch on window focus to reduce unnecessary calls
  });
}
