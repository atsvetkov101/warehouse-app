import { useQuery } from '@tanstack/react-query';
import { productsApi } from '../api/endpoints';
import { useAuthStore } from '../stores/auth-store';

export function CatalogPage() {
  const user = useAuthStore((s) => s.user);
  const { data, isError, isLoading } = useQuery({
    queryKey: ['products'],
    queryFn: () => productsApi.list({ page: 1, pageSize: 20 }),
  });

  return (
    <div style={{ padding: 24 }}>
      <h1>Каталог товаров</h1>
      {user && (
        <p>
          Вход: {user.displayName} ({user.role})
        </p>
      )}
      {isLoading && <p>Загрузка…</p>}
      {isError && <p style={{ color: 'crimson' }}>Не удалось загрузить товары</p>}
      {data && (
        <table border={1} cellPadding={6}>
          <thead>
            <tr>
              <th>Название</th>
              <th>Артикул</th>
              <th>Категория</th>
              <th>Остаток</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td>{p.sku ?? '—'}</td>
                <td>{p.category.name}</td>
                <td>{p.stockCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
