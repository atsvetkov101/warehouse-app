import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/toast';
import { useAuthStore } from '../stores/auth-store';
import { jsonResponse } from '../test/http';
import { ProductDetailPage } from './product-detail-page';

const PRODUCT = {
  id: 'p1',
  name: 'Винт М6',
  sku: 'VT-M6',
  unit: 'шт',
  category: { id: 'c1', name: 'Крепёж' },
  stockCount: 0,
  initialStock: 10,
  isActive: true,
  totals: { issued: 10, returned: 0, restocked: 0 },
  createdAt: '2026-12-12T00:00:00Z',
  updatedAt: '2026-12-12T00:00:00Z',
};

function fetchMock() {
  return vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes('/operations')) {
      return jsonResponse(200, {
        items: [],
        meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      });
    }
    return jsonResponse(200, PRODUCT);
  });
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/products/p1']}>
          <Routes>
            <Route path="/products/:id" element={<ProductDetailPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('ProductDetailPage — кнопки операций по роли', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('employee: «Выдать» недоступна при нулевом остатке, «Дозагрузить» скрыта', async () => {
    useAuthStore.setState({
      user: { id: 'u1', username: 'e1', displayName: 'Сотрудник', role: 'employee' },
      accessToken: 't',
      refreshToken: 'r',
      isInitializing: false,
    });
    vi.stubGlobal('fetch', fetchMock());

    renderPage();

    const issue = await screen.findByRole('button', { name: 'Выдать' });
    expect(issue).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Вернуть' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Дозагрузить' })).toBeNull();
  });

  it('admin: видит «Дозагрузить» и блок totals', async () => {
    useAuthStore.setState({
      user: { id: 'a1', username: 'admin', displayName: 'Админ', role: 'admin' },
      accessToken: 't',
      refreshToken: 'r',
      isInitializing: false,
    });
    vi.stubGlobal('fetch', fetchMock());

    renderPage();

    expect(await screen.findByRole('button', { name: 'Дозагрузить' })).toBeInTheDocument();
    expect(screen.getByText('Начальный остаток')).toBeInTheDocument();
  });
});
