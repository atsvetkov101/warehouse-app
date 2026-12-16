import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/toast';
import { useAuthStore } from '../stores/auth-store';
import { useWarehouseStore } from '../stores/warehouse-store';
import { jsonResponse } from '../test/http';
import { ProductDetailPage } from './product-detail-page';

const WAREHOUSES = {
  items: [
    {
      id: 'w1',
      name: 'Основной',
      code: 'MAIN',
      address: null,
      isActive: true,
      totalStockUnits: 10,
      productCount: 1,
      createdAt: '2026-12-12T00:00:00Z',
      updatedAt: '2026-12-12T00:00:00Z',
    },
    {
      id: 'w2',
      name: 'Резервный',
      code: 'RES',
      address: null,
      isActive: true,
      totalStockUnits: 5,
      productCount: 1,
      createdAt: '2026-12-12T00:00:00Z',
      updatedAt: '2026-12-12T00:00:00Z',
    },
  ],
  meta: { page: 1, pageSize: 100, total: 2, totalPages: 1 },
};

const EMPTY_PAGED = { items: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } };

function makeProduct(overrides: Record<string, unknown>) {
  return {
    id: 'p1',
    name: 'Винт М6',
    sku: 'VT-M6',
    unit: 'шт',
    category: { id: 'c1', name: 'Крепёж' },
    stockCount: 0,
    isActive: true,
    totalStock: 0,
    stocks: [],
    totals: { issued: 10, returned: 0, restocked: 0, transferredOut: 0, transferredIn: 0 },
    createdAt: '2026-12-12T00:00:00Z',
    updatedAt: '2026-12-12T00:00:00Z',
    ...overrides,
  };
}

const PRODUCT_EMPTY = makeProduct({});
const PRODUCT_STOCKED = makeProduct({
  stockCount: 15,
  totalStock: 15,
  stocks: [
    { warehouse: { id: 'w1', name: 'Основной', code: 'MAIN' }, quantity: 10, initialQuantity: 10 },
    { warehouse: { id: 'w2', name: 'Резервный', code: 'RES' }, quantity: 5, initialQuantity: 5 },
  ],
});

function fetchMock(product: unknown) {
  return vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes('/warehouses')) return jsonResponse(200, WAREHOUSES);
    if (url.includes('/operations')) return jsonResponse(200, EMPTY_PAGED);
    return jsonResponse(200, product);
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

function setUser(role: 'admin' | 'employee') {
  useAuthStore.setState({
    user: { id: 'u1', username: 'u1', displayName: 'Пользователь', role },
    accessToken: 't',
    refreshToken: 'r',
    isInitializing: false,
  });
}

describe('ProductDetailPage — кнопки операций по роли', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    useWarehouseStore.setState({ warehouseId: null });
  });

  it('employee: «Выдать» недоступна при нулевом остатке, «Дозагрузить» скрыта', async () => {
    setUser('employee');
    vi.stubGlobal('fetch', fetchMock(PRODUCT_EMPTY));

    renderPage();

    const issue = await screen.findByRole('button', { name: 'Выдать' });
    expect(issue).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Вернуть' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Дозагрузить' })).toBeNull();
  });

  it('admin: видит «Дозагрузить» и сводку по операциям', async () => {
    setUser('admin');
    vi.stubGlobal('fetch', fetchMock(PRODUCT_EMPTY));

    renderPage();

    expect(await screen.findByRole('button', { name: 'Дозагрузить' })).toBeInTheDocument();
    expect(screen.getByText('Суммарный остаток')).toBeInTheDocument();
  });

  it('employee: остатки по складам и «Переместить» при ≥2 активных складах', async () => {
    setUser('employee');
    vi.stubGlobal('fetch', fetchMock(PRODUCT_STOCKED));

    renderPage();

    const transfer = await screen.findByRole('button', { name: 'Переместить' });
    expect(transfer).toBeEnabled();
    expect(screen.getByText('Основной (MAIN)')).toBeInTheDocument();
    expect(screen.getByText('Резервный (RES)')).toBeInTheDocument();
    expect(screen.getByText('Выдать')).toBeInTheDocument();
  });
});
