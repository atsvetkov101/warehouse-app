import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * Активный склад — глобальный контекст интерфейса (specs/v2/03-frontend.md).
 * `null` означает «Все склады» (суммарно). Влияет на каталог, карточку, журнал и дашборд.
 */
type WarehouseState = {
  /** Активный склад или `null` — «Все склады». */
  warehouseId: string | null;
  setWarehouseId: (warehouseId: string | null) => void;
};

export const useWarehouseStore = create<WarehouseState>()(
  persist(
    (set) => ({
      warehouseId: null,
      setWarehouseId: (warehouseId) => set({ warehouseId }),
    }),
    {
      name: 'warehouse-active',
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
