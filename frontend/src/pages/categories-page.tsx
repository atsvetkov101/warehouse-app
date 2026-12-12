import { useState } from 'react';
import { ApiErrorClass } from '../api/client';
import { Button } from '../components/button';
import { ConfirmDialog } from '../components/confirm-dialog';
import { DataTable, type Column } from '../components/data-table';
import { Modal } from '../components/modal';
import { Pagination } from '../components/pagination';
import { useToast } from '../components/toast';
import { CategoryForm } from '../features/category-form';
import { useCategories, useDeleteCategory } from '../hooks/use-categories';
import type { Category } from '../types/api';

const PAGE_SIZE = 20;

export function CategoriesPage() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);

  const categoriesQuery = useCategories({ page, pageSize: PAGE_SIZE });
  const deleteCategory = useDeleteCategory();

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await deleteCategory.mutateAsync(deleting.id);
      toast.show('Категория удалена', 'success');
      setDeleting(null);
    } catch (error) {
      const message =
        error instanceof ApiErrorClass ? error.body.message : 'Не удалось удалить категорию';
      toast.show(message, 'error');
    }
  }

  const columns: Column<Category>[] = [
    { key: 'name', header: 'Название', render: (category) => category.name },
    { key: 'description', header: 'Описание', render: (category) => category.description ?? '—' },
    {
      key: 'count',
      header: 'Товаров',
      align: 'right',
      render: (category) => category.productCount ?? 0,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (category) => (
        <div className="row">
          <Button size="sm" variant="ghost" onClick={() => setEditing(category)}>
            Изменить
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setDeleting(category)}>
            Удалить
          </Button>
        </div>
      ),
    },
  ];

  const meta = categoriesQuery.data?.meta;

  return (
    <div>
      <div className="page__header">
        <h1 className="page__title">Категории</h1>
        <div className="page__actions">
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            + Категория
          </Button>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={categoriesQuery.data?.items ?? []}
        rowKey={(category) => category.id}
        isLoading={categoriesQuery.isLoading}
        error={categoriesQuery.isError ? 'Не удалось загрузить категории' : null}
        emptyText="Категорий пока нет"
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
        <Modal title="Новая категория" onClose={() => setCreateOpen(false)}>
          <CategoryForm
            mode="create"
            onSuccess={() => {
              setCreateOpen(false);
              toast.show('Категория создана', 'success');
            }}
            onCancel={() => setCreateOpen(false)}
          />
        </Modal>
      ) : null}

      {editing ? (
        <Modal title="Редактирование категории" onClose={() => setEditing(null)}>
          <CategoryForm
            mode="edit"
            category={editing}
            onSuccess={() => {
              setEditing(null);
              toast.show('Категория обновлена', 'success');
            }}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      ) : null}

      {deleting ? (
        <ConfirmDialog
          title="Удаление категории"
          message={
            <>
              Удалить категорию «{deleting.name}»?
              {(deleting.productCount ?? 0) > 0
                ? ' В категории есть товары — удаление будет отклонено.'
                : ''}
            </>
          }
          confirmText="Удалить"
          isLoading={deleteCategory.isPending}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </div>
  );
}
