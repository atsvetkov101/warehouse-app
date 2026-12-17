import { useState } from 'react';
import type { ListOperationsParams } from '../api/endpoints';
import { Badge } from '../components/badge';
import { DataTable, type Column } from '../components/data-table';
import { Pagination } from '../components/pagination';
import { useOperations } from '../hooks/use-operations';
import { useProducts } from '../hooks/use-products';
import { useWarehouseStore } from '../stores/warehouse-store';
import { OperationType } from '../types/api';
import type { Operation } from '../types/api';

const PAGE_SIZE = 20;

const TYPE_LABELS: Record<OperationType, string> = {
  [OperationType.Issue]: 'Выдача',
  [OperationType.Return]: 'Возврат',
  [OperationType.Restock]: 'Дозагрузка',
  [OperationType.Transfer]: 'Перемещение',
};

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString('ru-RU');
}

function toIso(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function OperationsPage() {
  const [type, setType] = useState<'' | OperationType>('');
  const [productId, setProductId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const warehouseId = useWarehouseStore((state) => state.warehouseId);

  const productsQuery = useProducts({ pageSize: 100 });

  const fromIso = toIso(from);
  const toIsoValue = toIso(to);

  const params: ListOperationsParams = {
    page,
    pageSize: PAGE_SIZE,
    ...(type ? { type } : {}),
    ...(productId ? { productId } : {}),
    ...(warehouseId ? { warehouseId } : {}),
    ...(fromIso ? { from: fromIso } : {}),
    ...(toIsoValue ? { to: toIsoValue } : {}),
  };

  const operationsQuery = useOperations(params);

  function resetAndSet<T>(setter: (value: T) => void) {
    return (value: T) => {
      setter(value);
      setPage(1);
    };
  }

  const columns: Column<Operation>[] = [
    { key: 'date', header: 'Дата', render: (row) => formatDateTime(row.createdAt) },
    { key: 'product', header: 'Товар', render: (row) => row.product?.name ?? '—' },
    {
      key: 'type',
      header: 'Тип',
      render: (row) => <Badge variant={row.type}>{TYPE_LABELS[row.type]}</Badge>,
    },
    { key: 'quantity', header: 'Кол-во', align: 'right', render: (row) => row.quantity },
    { key: 'user', header: 'Пользователь', render: (row) => row.user?.displayName ?? '—' },
    { key: 'warehouse', header: 'Склад', render: (row) => row.warehouse?.name ?? '—' },
    {
      key: 'targetWarehouse',
      header: 'Склад-получатель',
      render: (row) =>
        row.type === OperationType.Transfer ? (row.targetWarehouse?.name ?? '—') : '—',
    },
    { key: 'recipient', header: 'Получатель', render: (row) => row.recipientName ?? '—' },
  ];

  const meta = operationsQuery.data?.meta;

  return (
    <div>
      <div className="page__header">
        <h1 className="page__title">Журнал операций</h1>
      </div>

      <div className="toolbar">
        <div className="field" style={{ margin: 0 }}>
          <label className="field__label" htmlFor="op-filter-type">
            Тип
          </label>
          <select
            id="op-filter-type"
            className="select"
            value={type}
            onChange={(event) =>
              resetAndSet<'' | OperationType>(setType)(event.target.value as '' | OperationType)
            }
          >
            <option value="">Все типы</option>
            <option value={OperationType.Issue}>Выдача</option>
            <option value={OperationType.Return}>Возврат</option>
            <option value={OperationType.Restock}>Дозагрузка</option>
            <option value={OperationType.Transfer}>Перемещение</option>
          </select>
        </div>

        <div className="field" style={{ margin: 0 }}>
          <label className="field__label" htmlFor="op-filter-product">
            Товар
          </label>
          <select
            id="op-filter-product"
            className="select"
            value={productId}
            onChange={(event) => resetAndSet(setProductId)(event.target.value)}
          >
            <option value="">Все товары</option>
            {(productsQuery.data?.items ?? []).map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field" style={{ margin: 0 }}>
          <label className="field__label" htmlFor="op-filter-from">
            С даты
          </label>
          <input
            id="op-filter-from"
            className="input"
            type="datetime-local"
            value={from}
            onChange={(event) => resetAndSet(setFrom)(event.target.value)}
          />
        </div>

        <div className="field" style={{ margin: 0 }}>
          <label className="field__label" htmlFor="op-filter-to">
            По дату
          </label>
          <input
            id="op-filter-to"
            className="input"
            type="datetime-local"
            value={to}
            onChange={(event) => resetAndSet(setTo)(event.target.value)}
          />
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={operationsQuery.data?.items ?? []}
        rowKey={(row) => row.id}
        isLoading={operationsQuery.isLoading}
        error={operationsQuery.isError ? 'Не удалось загрузить операции' : null}
        emptyText="Операций не найдено"
      />

      {meta ? (
        <Pagination
          page={meta.page}
          pageSize={meta.pageSize}
          total={meta.total}
          totalPages={meta.totalPages}
          onPageChange={setPage}
        />
      ) : null}
    </div>
  );
}
