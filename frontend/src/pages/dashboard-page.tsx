import { useState } from 'react';
import { Badge } from '../components/badge';
import { DataTable, type Column } from '../components/data-table';
import { useActivity, useDashboardSummary, useTopIssued } from '../hooks/use-dashboard';
import { useWarehouseStore } from '../stores/warehouse-store';
import { OperationType } from '../types/api';
import type { DashboardPeriod, Operation, TopIssuedItem } from '../types/api';

const PERIOD_OPTIONS: { value: DashboardPeriod; label: string }[] = [
  { value: '24h', label: '24 часа' },
  { value: '7d', label: '7 дней' },
  { value: '30d', label: '30 дней' },
  { value: 'all', label: 'Всё время' },
];

const TYPE_LABELS: Record<OperationType, string> = {
  [OperationType.Issue]: 'Выдача',
  [OperationType.Return]: 'Возврат',
  [OperationType.Restock]: 'Дозагрузка',
  [OperationType.Transfer]: 'Перемещение',
};

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString('ru-RU');
}

export function DashboardPage() {
  const [topPeriod, setTopPeriod] = useState<DashboardPeriod>('7d');
  const [activityPeriod, setActivityPeriod] = useState<DashboardPeriod>('7d');
  const warehouseId = useWarehouseStore((state) => state.warehouseId);

  const summaryQuery = useDashboardSummary(warehouseId ?? undefined);
  const topQuery = useTopIssued(topPeriod, warehouseId ?? undefined);
  const activityQuery = useActivity(activityPeriod, warehouseId ?? undefined);

  const summary = summaryQuery.data;

  const topColumns: Column<TopIssuedItem>[] = [
    { key: 'name', header: 'Товар', render: (row) => row.name },
    { key: 'issued', header: 'Выдано', align: 'right', render: (row) => row.issuedTotal },
    { key: 'returned', header: 'Возвращено', align: 'right', render: (row) => row.returnTotal },
  ];

  const activityColumns: Column<Operation>[] = [
    { key: 'date', header: 'Дата', render: (row) => formatDateTime(row.createdAt) },
    { key: 'product', header: 'Товар', render: (row) => row.product?.name ?? '—' },
    {
      key: 'type',
      header: 'Тип',
      render: (row) => <Badge variant={row.type}>{TYPE_LABELS[row.type]}</Badge>,
    },
    { key: 'quantity', header: 'Кол-во', align: 'right', render: (row) => row.quantity },
    { key: 'user', header: 'Пользователь', render: (row) => row.user?.displayName ?? '—' },
  ];

  return (
    <div>
      <div className="page__header">
        <h1 className="page__title">Дашборд</h1>
      </div>

      {summaryQuery.isLoading ? <div className="loading">Загрузка…</div> : null}
      {summaryQuery.isError ? (
        <div className="empty error-text">Не удалось загрузить сводку</div>
      ) : null}

      {summary ? (
        <>
          <div className="cards">
            <div className="card">
              <div className="card__label">Всего товаров</div>
              <div className="card__value">{summary.totalProducts}</div>
            </div>
            <div className="card">
              <div className="card__label">Активных</div>
              <div className="card__value">{summary.activeProducts}</div>
            </div>
            <div className="card">
              <div className="card__label">Складов</div>
              <div className="card__value">{summary.totalWarehouses}</div>
            </div>
            <div className="card">
              <div className="card__label">Сумма остатков</div>
              <div className="card__value">{summary.totalStockUnits}</div>
            </div>
            <div className="card">
              <div className="card__label">Нет в наличии</div>
              <div className="card__value">{summary.outOfStock}</div>
            </div>
          </div>

          <div className="cards">
            <div className="card">
              <div className="card__label">Выдач</div>
              <div className="card__value">{summary.operationsByType.issue}</div>
            </div>
            <div className="card">
              <div className="card__label">Возвратов</div>
              <div className="card__value">{summary.operationsByType.return}</div>
            </div>
            <div className="card">
              <div className="card__label">Дозагрузок</div>
              <div className="card__value">{summary.operationsByType.restock}</div>
            </div>
            <div className="card">
              <div className="card__label">Перемещений</div>
              <div className="card__value">{summary.operationsByType.transfer}</div>
            </div>
            <div className="card">
              <div className="card__label">Обновлено</div>
              <div className="card__value" style={{ fontSize: 16 }}>
                {formatDateTime(summary.lastUpdatedAt)}
              </div>
            </div>
          </div>
        </>
      ) : null}

      <div className="page__header">
        <h2 className="section-title" style={{ margin: 0 }}>
          Топ выдачи
        </h2>
        <div className="page__actions">
          <select
            className="select"
            style={{ width: 160 }}
            value={topPeriod}
            onChange={(event) => setTopPeriod(event.target.value as DashboardPeriod)}
          >
            {PERIOD_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <DataTable
        columns={topColumns}
        rows={topQuery.data?.items ?? []}
        rowKey={(row) => row.productId}
        isLoading={topQuery.isLoading}
        error={topQuery.isError ? 'Не удалось загрузить топ выдачи' : null}
        emptyText="Нет данных за период"
      />

      <div className="page__header">
        <h2 className="section-title" style={{ margin: 0 }}>
          Лента активности
        </h2>
        <div className="page__actions">
          <select
            className="select"
            style={{ width: 160 }}
            value={activityPeriod}
            onChange={(event) => setActivityPeriod(event.target.value as DashboardPeriod)}
          >
            {PERIOD_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <DataTable
        columns={activityColumns}
        rows={activityQuery.data?.items ?? []}
        rowKey={(row) => row.id}
        isLoading={activityQuery.isLoading}
        error={activityQuery.isError ? 'Не удалось загрузить активность' : null}
        emptyText="Операций за период нет"
      />
    </div>
  );
}
