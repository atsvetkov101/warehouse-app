import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '../api/endpoints';
import type { DashboardPeriod } from '../types/api';
import { queryKeys } from './query-keys';

export function useDashboardSummary(warehouseId?: string) {
  return useQuery({
    queryKey: queryKeys.dashboardSummary(warehouseId),
    queryFn: () => dashboardApi.summary(warehouseId),
  });
}

export function useTopIssued(period: DashboardPeriod, warehouseId?: string) {
  return useQuery({
    queryKey: queryKeys.dashboardTopIssued(period, warehouseId),
    queryFn: () => dashboardApi.topIssued(period, 10, warehouseId),
  });
}

export function useActivity(period: DashboardPeriod, warehouseId?: string) {
  return useQuery({
    queryKey: queryKeys.dashboardActivity(period, warehouseId),
    queryFn: () => dashboardApi.activity(period, 20, warehouseId),
  });
}
