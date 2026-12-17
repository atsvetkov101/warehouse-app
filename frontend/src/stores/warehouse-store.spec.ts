import { beforeEach, describe, expect, it } from 'vitest';
import { useWarehouseStore } from './warehouse-store';

describe('warehouse-store — активный склад', () => {
  beforeEach(() => {
    localStorage.clear();
    useWarehouseStore.setState({ warehouseId: null });
  });

  it('по умолчанию активны «Все склады» (null)', () => {
    expect(useWarehouseStore.getState().warehouseId).toBeNull();
  });

  it('смена склада обновляет глобальный фильтр каталога', () => {
    useWarehouseStore.getState().setWarehouseId('w2');
    expect(useWarehouseStore.getState().warehouseId).toBe('w2');

    useWarehouseStore.getState().setWarehouseId(null);
    expect(useWarehouseStore.getState().warehouseId).toBeNull();
  });
});
