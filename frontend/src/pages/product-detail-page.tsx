import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Badge } from '../components/badge';
import { Button } from '../components/button';
import { DataTable, type Column } from '../components/data-table';
import { Pagination } from '../components/pagination';
import { OperationForm } from '../features/operation-form';
import { useProduct, useProductOperations } from '../hooks/use-products';
import { useAuthStore } from '../stores/auth-store';
import { OperationType } from '../types/api';
import type { Operation } from '../types/api';

const PAGE_SIZE = 20;

const TYPE_LABELS: Record<OperationType, string> = {
  [OperationType.Issue]: 'Выдача',
  [OperationType.Return]: 'Возврат',
  [OperationType.Restock]: 'Дозагрузка',
};

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString('ru-RU');
}

export function ProductDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'admin';

  const [operationKind, setOperationKind] = useState<OperationType | null>(null);
  const [journalType, setJournalType] = useState<'' | OperationType>('');
  const [journalPage, setJournalPage] = useState(1);

  const productQuery = useProduct(id);
  const journalQuery = useProductOperations(id, {
    page: journalPage,
    pageSize: PAGE_SIZE,
    ...(journalType ? { type: journalType } : {}),
  });

  if (productQuery.isLoading) return <div className="loading">Загрузка…</div>;
  if (productQuery.isError || !productQuery.data) {
    return <div className="empty error-text">Товар не найден</div>;
  }

  const product = productQuery.data;
  const canIssue = product.isActive && product.stockCount > 0;
  const canReturn = product.isActive;
  const canRestock = isAdmin && product.isActive;

  const journalColumns: Column<Operation>[] = [
    { key: 'date', header: 'Дата', render: (row) => formatDateTime(row.createdAt) },
    {
      key: 'type',
      header: 'Тип',
      render: (row) => <Badge variant={row.type}>{TYPE_LABELS[row.type]}</Badge>,
    },
    { key: 'quantity', header: 'Кол-во', align: 'right', render: (row) => row.quantity },
    { key: 'user', header: 'Кто', render: (row) => row.user?.displayName ?? '—' },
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
            Артикул: {product.sku ?? '—'} · Категория: {product.category.name} · Ед.:{' '}
            {product.unit}{' '}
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
          <div className="stat__label">Остаток</div>
          <div className="stat__value stat__value--big">{product.stockCount}</div>
        </div>
        {isAdmin ? (
          <>
            <div className="stat">
              <div className="stat__label">Начальный остаток</div>
              <div className="stat__value">{product.initialStock}</div>
            </div>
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
          </>
        ) : null}
      </div>

      <div className="row" style={{ marginBottom: 24 }}>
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
          onClose={() => setOperationKind(null)}
        />
      ) : null}
    </div>
  );
}
