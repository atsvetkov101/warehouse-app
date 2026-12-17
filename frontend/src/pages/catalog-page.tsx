import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ApiErrorClass } from '../api/client';
import type { ListProductsParams } from '../api/endpoints';
import { Badge } from '../components/badge';
import { Button } from '../components/button';
import { ConfirmDialog } from '../components/confirm-dialog';
import { DataTable, type Column } from '../components/data-table';
import { Modal } from '../components/modal';
import { Pagination } from '../components/pagination';
import { useToast } from '../components/toast';
import { ProductForm } from '../features/product-form';
import { useCategories } from '../hooks/use-categories';
import { useDeleteProduct, useProducts } from '../hooks/use-products';
import { useAuthStore } from '../stores/auth-store';
import { useWarehouseStore } from '../stores/warehouse-store';
import type { ProductListItem } from '../types/api';

const PAGE_SIZE = 20;

export function CatalogPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'admin';
  const warehouseId = useWarehouseStore((state) => state.warehouseId);

  const [nameDraft, setNameDraft] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [inStock, setInStock] = useState<'' | 'true' | 'false'>('');
  const [page, setPage] = useState(1);
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [deleting, setDeleting] = useState<ProductListItem | null>(null);

  const categoriesQuery = useCategories({ pageSize: 100 });
  const deleteProduct = useDeleteProduct();

  const params: ListProductsParams = {
    page,
    pageSize: PAGE_SIZE,
    ...(name ? { name } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(warehouseId ? { warehouseId } : {}),
    ...(inStock ? { inStock: inStock === 'true' } : {}),
  };

  const productsQuery = useProducts(params);

  function applyName(event: FormEvent) {
    event.preventDefault();
    setName(nameDraft.trim());
    setPage(1);
  }

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await deleteProduct.mutateAsync(deleting.id);
      toast.show('Товар деактивирован', 'success');
      setDeleting(null);
    } catch (error) {
      const message =
        error instanceof ApiErrorClass ? error.body.message : 'Не удалось удалить товар';
      toast.show(message, 'error');
    }
  }

  const columns: Column<ProductListItem>[] = [
    { key: 'name', header: 'Название', render: (product) => product.name },
    { key: 'sku', header: 'Артикул', render: (product) => product.sku ?? '—' },
    { key: 'category', header: 'Категория', render: (product) => product.category.name },
    { key: 'unit', header: 'Ед.', render: (product) => product.unit },
    {
      key: 'stock',
      header: 'Остаток',
      align: 'right',
      render: (product) => (
        <Badge variant={product.stockCount > 0 ? 'success' : 'danger'}>{product.stockCount}</Badge>
      ),
    },
    ...(isAdmin
      ? [
          {
            key: 'status',
            header: 'Статус',
            render: (product: ProductListItem) => (
              <Badge variant={product.isActive ? 'success' : 'muted'}>
                {product.isActive ? 'активен' : 'неактивен'}
              </Badge>
            ),
          },
          {
            key: 'actions',
            header: '',
            align: 'right' as const,
            render: (product: ProductListItem) => (
              <div className="row" onClick={(event) => event.stopPropagation()}>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => navigate(`/products/${product.id}/edit`)}
                >
                  Изменить
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setDeleting(product)}>
                  Удалить
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const meta = productsQuery.data?.meta;

  return (
    <div>
      <div className="page__header">
        <h1 className="page__title">Каталог товаров</h1>
        {isAdmin ? (
          <div className="page__actions">
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              + Товар
            </Button>
          </div>
        ) : null}
      </div>

      <div className="toolbar">
        <form className="row" onSubmit={applyName} style={{ alignItems: 'flex-end' }}>
          <div className="field" style={{ margin: 0 }}>
            <label className="field__label" htmlFor="filter-name">
              Поиск по названию
            </label>
            <input
              id="filter-name"
              className="input"
              value={nameDraft}
              onChange={(event) => setNameDraft(event.target.value)}
            />
          </div>
          <Button type="submit">Найти</Button>
        </form>

        <div className="field" style={{ margin: 0 }}>
          <label className="field__label" htmlFor="filter-category">
            Категория
          </label>
          <select
            id="filter-category"
            className="select"
            value={categoryId}
            onChange={(event) => {
              setCategoryId(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Все категории</option>
            {(categoriesQuery.data?.items ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field" style={{ margin: 0 }}>
          <label className="field__label" htmlFor="filter-stock">
            Наличие
          </label>
          <select
            id="filter-stock"
            className="select"
            value={inStock}
            onChange={(event) => {
              setInStock(event.target.value as '' | 'true' | 'false');
              setPage(1);
            }}
          >
            <option value="">Все</option>
            <option value="true">Есть в наличии</option>
            <option value="false">Нет в наличии</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={productsQuery.data?.items ?? []}
        rowKey={(product) => product.id}
        onRowClick={(product) => navigate(`/products/${product.id}`)}
        isLoading={productsQuery.isLoading}
        error={productsQuery.isError ? 'Не удалось загрузить товары' : null}
        emptyText="Товары не найдены"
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

      {isCreateOpen ? (
        <Modal title="Новый товар" onClose={() => setCreateOpen(false)}>
          <ProductForm
            mode="create"
            onSuccess={() => {
              setCreateOpen(false);
              toast.show('Товар создан', 'success');
            }}
            onCancel={() => setCreateOpen(false)}
          />
        </Modal>
      ) : null}

      {deleting ? (
        <ConfirmDialog
          title="Удаление товара"
          message={
            <>
              Деактивировать товар «{deleting.name}»? Товар перестанет быть доступным для операций.
            </>
          }
          confirmText="Деактивировать"
          isLoading={deleteProduct.isPending}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </div>
  );
}
