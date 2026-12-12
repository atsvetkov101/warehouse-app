import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '../api/endpoints';
import type { DashboardPeriod } from '../types/api';
import { queryKeys } from './query-keys';

export function useDashboardSummary() {
  return useQuery({
    queryKey: queryKeys.dashboardSummary(),
    queryFn: () => dashboardApi.summary(),
  });
}

export function useTopIssued(period: DashboardPeriod) {
  return useQuery({
    queryKey: queryKeys.dashboardTopIssued(period),
    queryFn: () => dashboardApi.topIssued(period),
  });
}

export function useActivity(period: DashboardPeriod) {
  return useQuery({
    queryKey: queryKeys.dashboardActivity(period),
    queryFn: () => dashboardApi.activity(period),
  });
}
