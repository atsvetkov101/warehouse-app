import { useState } from 'react';
import { ApiErrorClass } from '../api/client';
import { Badge } from '../components/badge';
import { Button } from '../components/button';
import { ConfirmDialog } from '../components/confirm-dialog';
import { DataTable, type Column } from '../components/data-table';
import { Modal } from '../components/modal';
import { Pagination } from '../components/pagination';
import { useToast } from '../components/toast';
import { WarehouseForm } from '../features/warehouse-form';
import { useDeleteWarehouse, useWarehouses } from '../hooks/use-warehouses';
import { useWarehouseStore } from '../stores/warehouse-store';
import type { Warehouse } from '../types/api';

const PAGE_SIZE = 20;

export function WarehousesPage() {
  const toast = useToast();
  const activeWarehouseId = useWarehouseStore((state) => state.warehouseId);
  const setWarehouseId = useWarehouseStore((state) => state.setWarehouseId);
  const [page, setPage] = useState(1);
  const [isActive, setIsActive] = useState<'true' | 'false'>('true');
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Warehouse | null>(null);
  const [deleting, setDeleting] = useState<Warehouse | null>(null);

  const warehousesQuery = useWarehouses({
    page,
    pageSize: PAGE_SIZE,
    isActive: isActive === 'true',
  });
  const deleteWarehouse = useDeleteWarehouse();

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await deleteWarehouse.mutateAsync(deleting.id);
      if (activeWarehouseId === deleting.id) setWarehouseId(null);
      toast.show('Склад деактивирован', 'success');
      setDeleting(null);
    } catch (error) {
      const message =
        error instanceof ApiErrorClass
          ? error.body.error === 'warehouse_not_empty'
            ? 'Нельзя деактивировать склад с ненулевым остатком'
            : error.body.message
          : 'Не удалось деактивировать склад';
      toast.show(message, 'error');
    }
  }

  const columns: Column<Warehouse>[] = [
    { key: 'name', header: 'Название', render: (warehouse) => warehouse.name },
    { key: 'code', header: 'Код', render: (warehouse) => warehouse.code },
    { key: 'address', header: 'Адрес', render: (warehouse) => warehouse.address ?? '—' },
    {
      key: 'totalStockUnits',
      header: 'Единиц',
      align: 'right',
      render: (warehouse) => warehouse.totalStockUnits,
    },
    {
      key: 'productCount',
      header: 'Товаров',
      align: 'right',
      render: (warehouse) => warehouse.productCount,
    },
    {
      key: 'status',
      header: 'Статус',
      render: (warehouse) => (
        <Badge variant={warehouse.isActive ? 'success' : 'muted'}>
          {warehouse.isActive ? 'активен' : 'неактивен'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (warehouse) => (
        <div className="row">
          <Button size="sm" variant="ghost" onClick={() => setEditing(warehouse)}>
            Изменить
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!warehouse.isActive}
            onClick={() => setDeleting(warehouse)}
          >
            Деактивировать
          </Button>
        </div>
      ),
    },
  ];

  const meta = warehousesQuery.data?.meta;

  return (
    <div>
      <div className="page__header">
        <h1 className="page__title">Склады</h1>
        <div className="page__actions">
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            + Склад
          </Button>
        </div>
      </div>

      <div className="toolbar">
        <div className="field" style={{ margin: 0 }}>
          <label className="field__label" htmlFor="warehouse-filter-status">
            Статус
          </label>
          <select
            id="warehouse-filter-status"
            className="select"
            value={isActive}
            onChange={(event) => {
              setIsActive(event.target.value as 'true' | 'false');
              setPage(1);
            }}
          >
            <option value="true">Активные</option>
            <option value="false">Неактивные</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={warehousesQuery.data?.items ?? []}
        rowKey={(warehouse) => warehouse.id}
        isLoading={warehousesQuery.isLoading}
        error={warehousesQuery.isError ? 'Не удалось загрузить склады' : null}
        emptyText="Складов пока нет"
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
        <Modal title="Новый склад" onClose={() => setCreateOpen(false)}>
          <WarehouseForm
            mode="create"
            onSuccess={() => {
              setCreateOpen(false);
              toast.show('Склад создан', 'success');
            }}
            onCancel={() => setCreateOpen(false)}
          />
        </Modal>
      ) : null}

      {editing ? (
        <Modal title="Редактирование склада" onClose={() => setEditing(null)}>
          <WarehouseForm
            mode="edit"
            warehouse={editing}
            onSuccess={() => {
              setEditing(null);
              toast.show('Склад обновлён', 'success');
            }}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      ) : null}

      {deleting ? (
        <ConfirmDialog
          title="Деактивация склада"
          message={
            <>
              Деактивировать склад «{deleting.name}»?
              {deleting.totalStockUnits > 0
                ? ' На складе есть ненулевой остаток — деактивация будет отклонена.'
                : ''}
            </>
          }
          confirmText="Деактивировать"
          isLoading={deleteWarehouse.isPending}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </div>
  );
}
