import { useWarehouses } from '../hooks/use-warehouses';
import type { Warehouse } from '../types/api';

type WarehouseSelectProps = {
  value: string;
  onChange: (value: string) => void;
  id?: string | undefined;
  disabled?: boolean | undefined;
  /** Добавить опцию «Все склады» (значение — пустая строка). */
  includeAll?: boolean | undefined;
  /** Исключить склад (например, источник при перемещении). */
  excludeId?: string | undefined;
  /** Внешний список складов (иначе компонент загружает активные склады сам). */
  warehouses?: Warehouse[] | undefined;
};

/**
 * Переиспользуемый селектор склада (specs/v2/03-frontend.md).
 * Работает как controlled-компонент; в формах подключается через RHF `Controller`.
 */
export function WarehouseSelect({
  value,
  onChange,
  id,
  disabled,
  includeAll = false,
  excludeId,
  warehouses,
}: WarehouseSelectProps) {
  const query = useWarehouses({ pageSize: 100, isActive: true });
  const source = warehouses ?? query.data?.items ?? [];
  const options = excludeId ? source.filter((warehouse) => warehouse.id !== excludeId) : source;
  const isDisabled = disabled ?? (warehouses === undefined && query.isLoading);

  return (
    <select
      id={id}
      className="select"
      value={value}
      disabled={isDisabled}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{includeAll ? 'Все склады' : '— выберите склад —'}</option>
      {options.map((warehouse) => (
        <option key={warehouse.id} value={warehouse.id}>
          {warehouse.name} ({warehouse.code})
        </option>
      ))}
    </select>
  );
}
