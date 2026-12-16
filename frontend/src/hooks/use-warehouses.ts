import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { warehousesApi } from '../api/endpoints';
import type { ListWarehousesParams, ListWarehouseStocksParams } from '../api/endpoints';
import type { WarehouseInput } from '../types/api';
import { queryKeys } from './query-keys';

export function useWarehouses(params: ListWarehousesParams = {}) {
  return useQuery({
    queryKey: queryKeys.warehouses(params),
    queryFn: () => warehousesApi.list(params),
  });
}

export function useWarehouseStocks(warehouseId: string, params: ListWarehouseStocksParams = {}) {
  return useQuery({
    queryKey: queryKeys.warehouseStocks(warehouseId, params),
    queryFn: () => warehousesApi.stocks(warehouseId, params),
    enabled: warehouseId.length > 0,
  });
}

export function useCreateWarehouse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: WarehouseInput) => warehousesApi.create(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['warehouses'] });
    },
  });
}

export function useUpdateWarehouse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: WarehouseInput }) =>
      warehousesApi.update(id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['warehouses'] });
    },
  });
}

export function useDeleteWarehouse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => warehousesApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['warehouses'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
