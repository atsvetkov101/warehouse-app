import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { operationsApi } from '../api/endpoints';
import type { ListOperationsParams } from '../api/endpoints';
import type { OperationInput, TransferInput } from '../types/api';
import { queryKeys } from './query-keys';

export function useOperations(params: ListOperationsParams) {
  return useQuery({
    queryKey: queryKeys.operations(params),
    queryFn: () => operationsApi.listAll(params),
  });
}

type OperationMutationVariables = {
  input: OperationInput;
  idempotencyKey: string;
};

type TransferMutationVariables = {
  input: TransferInput;
  idempotencyKey: string;
};

function useOperationMutation(
  send: (input: OperationInput, idempotencyKey: string) => ReturnType<typeof operationsApi.issue>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ input, idempotencyKey }: OperationMutationVariables) =>
      send(input, idempotencyKey),
    onSuccess: (operation) => {
      void queryClient.invalidateQueries({ queryKey: ['operations'] });
      void queryClient.invalidateQueries({ queryKey: ['product', operation.productId] });
      void queryClient.invalidateQueries({
        queryKey: ['product-operations', operation.productId],
      });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['warehouses'] });
      void queryClient.invalidateQueries({ queryKey: ['warehouse-stocks'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useIssue() {
  return useOperationMutation((input, key) => operationsApi.issue(input, key));
}

export function useReturn() {
  return useOperationMutation((input, key) => operationsApi.ret(input, key));
}

export function useRestock() {
  return useOperationMutation((input, key) => operationsApi.restock(input, key));
}

export function useTransfer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ input, idempotencyKey }: TransferMutationVariables) =>
      operationsApi.transfer(input, idempotencyKey),
    onSuccess: (operation) => {
      void queryClient.invalidateQueries({ queryKey: ['operations'] });
      void queryClient.invalidateQueries({ queryKey: ['product', operation.productId] });
      void queryClient.invalidateQueries({
        queryKey: ['product-operations', operation.productId],
      });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['warehouses'] });
      void queryClient.invalidateQueries({ queryKey: ['warehouse-stocks'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
