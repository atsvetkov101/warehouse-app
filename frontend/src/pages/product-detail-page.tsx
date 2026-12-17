import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Badge } from '../components/badge';
import { Button } from '../components/button';
import { DataTable, type Column } from '../components/data-table';
import { Pagination } from '../components/pagination';
import { OperationForm } from '../features/operation-form';
import { useProduct, useProductOperations } from '../hooks/use-products';
import { useWarehouses } from '../hooks/use-warehouses';
import { useAuthStore } from '../stores/auth-store';
import { useWarehouseStore } from '../stores/warehouse-store';
import { OperationType } from '../types/api';
import type { Operation, ProductStock } from '../types/api';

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

export function ProductDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'admin';
  const activeWarehouseId = useWarehouseStore((state) => state.warehouseId);

  const [operationKind, setOperationKind] = useState<OperationType | null>(null);
  const [journalType, setJournalType] = useState<'' | OperationType>('');
  const [journalPage, setJournalPage] = useState(1);

  const productQuery = useProduct(id);
  const warehousesQuery = useWarehouses({ pageSize: 100, isActive: true });
  const journalQuery = useProductOperations(id, {
    page: journalPage,
    pageSize: PAGE_SIZE,
    ...(journalType ? { type: journalType } : {}),
    ...(activeWarehouseId ? { warehouseId: activeWarehouseId } : {}),
  });

  if (productQuery.isLoading) return <div className="loading">Загрузка…</div>;
  if (productQuery.isError || !productQuery.data) {
    return <div className="empty error-text">Товар не найден</div>;
  }

  const product = productQuery.data;
  const activeWarehouses = warehousesQuery.data?.items ?? [];
  const selectedStock = activeWarehouseId
    ? (product.stocks.find((stock) => stock.warehouse.id === activeWarehouseId)?.quantity ?? 0)
    : product.totalStock;
  const canIssue = product.isActive && selectedStock > 0;
  const canReturn = product.isActive;
  const canRestock = isAdmin && product.isActive;
  const canTransfer = product.isActive && activeWarehouses.length >= 2;

  const stockColumns: Column<ProductStock>[] = [
    {
      key: 'warehouse',
      header: 'Склад',
      render: (row) => `${row.warehouse.name} (${row.warehouse.code})`,
    },
    { key: 'quantity', header: 'Остаток', align: 'right', render: (row) => row.quantity },
    ...(isAdmin
      ? [
          {
            key: 'initialQuantity',
            header: 'Начальный',
            align: 'right' as const,
            render: (row: ProductStock) => row.initialQuantity,
          },
        ]
      : []),
  ];

  const journalColumns: Column<Operation>[] = [
    { key: 'date', header: 'Дата', render: (row) => formatDateTime(row.createdAt) },
    {
      key: 'type',
      header: 'Тип',
      render: (row) => <Badge variant={row.type}>{TYPE_LABELS[row.type]}</Badge>,
    },
    { key: 'quantity', header: 'Кол-во', align: 'right', render: (row) => row.quantity },
    { key: 'user', header: 'Кто', render: (row) => row.user?.displayName ?? '—' },
    { key: 'warehouse', header: 'Склад', render: (row) => row.warehouse?.name ?? '—' },
    {
      key: 'targetWarehouse',
      header: 'Получатель (склад)',
      render: (row) =>
        row.type === OperationType.Transfer ? (row.targetWarehouse?.name ?? '—') : '—',
    },
    { key: 'recipient', header: 'Получатель', render: (row) => row.recipientName ?? '—' },
    { key: 'comment', header: 'Комментарий', render: (row) => row.comment ?? '—' },
  ];

  const meta = journalQuery.data?.meta;

  return (
    <div>
      <div className="page__header">
        <div>
          <div className="row" style={{ marginBottom: 6 }}>
            <Link to="/">← К каталогу</Link>
          </div>
          <h1 className="page__title">{product.name}</h1>
          <div className="page__subtitle">
            Артикул: {product.sku ?? '—'} · Категория: {product.category.name} · Ед.: {product.unit}{' '}
            <Badge variant={product.isActive ? 'success' : 'muted'}>
              {product.isActive ? 'активен' : 'неактивен'}
            </Badge>
          </div>
        </div>
        {isAdmin ? (
          <div className="page__actions">
            <Button onClick={() => navigate(`/products/${product.id}/edit`)}>Изменить</Button>
          </div>
        ) : null}
      </div>

      <div className="detail-grid">
        <div className="stat">
          <div className="stat__label">Суммарный остаток</div>
          <div className="stat__value stat__value--big">{product.totalStock}</div>
        </div>
        {isAdmin ? (
          <>
            <div className="stat">
              <div className="stat__label">Выдано</div>
              <div className="stat__value">{product.totals.issued}</div>
            </div>
            <div className="stat">
              <div className="stat__label">Возвращено</div>
              <div className="stat__value">{product.totals.returned}</div>
            </div>
            <div className="stat">
              <div className="stat__label">Дозагружено</div>
              <div className="stat__value">{product.totals.restocked}</div>
            </div>
            <div className="stat">
              <div className="stat__label">Перемещено (из)</div>
              <div className="stat__value">{product.totals.transferredOut}</div>
            </div>
            <div className="stat">
              <div className="stat__label">Перемещено (в)</div>
              <div className="stat__value">{product.totals.transferredIn}</div>
            </div>
          </>
        ) : null}
      </div>

      <h2 className="section-title">Остатки по складам</h2>
      <DataTable
        columns={stockColumns}
        rows={product.stocks}
        rowKey={(row) => row.warehouse.id}
        emptyText="Остатков нет"
      />

      <div className="row" style={{ margin: '24px 0' }}>
        <Button
          variant="primary"
          disabled={!canIssue}
          onClick={() => setOperationKind(OperationType.Issue)}
        >
          Выдать
        </Button>
        <Button disabled={!canReturn} onClick={() => setOperationKind(OperationType.Return)}>
          Вернуть
        </Button>
        <Button disabled={!canTransfer} onClick={() => setOperationKind(OperationType.Transfer)}>
          Переместить
        </Button>
        {isAdmin ? (
          <Button disabled={!canRestock} onClick={() => setOperationKind(OperationType.Restock)}>
            Дозагрузить
          </Button>
        ) : null}
      </div>

      <div className="page__header">
        <h2 className="section-title" style={{ margin: 0 }}>
          Журнал операций
        </h2>
        <div className="page__actions">
          <select
            className="select"
            style={{ width: 180 }}
            value={journalType}
            onChange={(event) => {
              setJournalType(event.target.value as '' | OperationType);
              setJournalPage(1);
            }}
          >
            <option value="">Все типы</option>
            <option value={OperationType.Issue}>Выдача</option>
            <option value={OperationType.Return}>Возврат</option>
            <option value={OperationType.Restock}>Дозагрузка</option>
            <option value={OperationType.Transfer}>Перемещение</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={journalColumns}
        rows={journalQuery.data?.items ?? []}
        rowKey={(row) => row.id}
        isLoading={journalQuery.isLoading}
        error={journalQuery.isError ? 'Не удалось загрузить журнал' : null}
        emptyText="Операций пока нет"
      />

      {meta ? (
        <Pagination
          page={meta.page}
          pageSize={meta.pageSize}
          total={meta.total}
          totalPages={meta.totalPages}
          onPageChange={setJournalPage}
        />
      ) : null}

      {operationKind ? (
        <OperationForm
          kind={operationKind}
          productId={product.id}
          productName={product.name}
          defaultWarehouseId={activeWarehouseId}
          onClose={() => setOperationKind(null)}
        />
      ) : null}
    </div>
  );
}
