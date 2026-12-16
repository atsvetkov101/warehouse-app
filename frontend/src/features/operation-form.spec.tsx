import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/toast';
import { jsonResponse } from '../test/http';
import { OperationType } from '../types/api';
import { OperationForm } from './operation-form';

const WAREHOUSES = {
  items: [
    {
      id: 'w1',
      name: 'Основной',
      code: 'MAIN',
      address: null,
      isActive: true,
      totalStockUnits: 0,
      productCount: 0,
      createdAt: '2026-12-12T00:00:00Z',
      updatedAt: '2026-12-12T00:00:00Z',
    },
    {
      id: 'w2',
      name: 'Резервный',
      code: 'RES',
      address: null,
      isActive: true,
      totalStockUnits: 0,
      productCount: 0,
      createdAt: '2026-12-12T00:00:00Z',
      updatedAt: '2026-12-12T00:00:00Z',
    },
  ],
  meta: { page: 1, pageSize: 100, total: 2, totalPages: 1 },
};

const OPERATION = {
  id: 'op1',
  idempotencyKey: 'k1',
  type: 'issue',
  productId: 'p1',
  userId: 'u1',
  warehouseId: 'w1',
  targetWarehouseId: null,
  targetWarehouse: null,
  recipientName: 'Иванов',
  quantity: 1,
  comment: null,
  createdAt: '2026-12-12T00:00:00Z',
};

function renderForm(kind: OperationType) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <OperationForm kind={kind} productId="p1" productName="Винт М6" onClose={() => undefined} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('OperationForm — защита от двойного клика', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('двойной клик отправляет один запрос и блокирует кнопку', async () => {
    let resolveOperation: (value: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => {
      resolveOperation = resolve;
    });
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes('/warehouses')) return jsonResponse(200, WAREHOUSES);
      if (url.includes('/operations/issue')) return pending;
      return jsonResponse(200, {
        items: [],
        meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    renderForm(OperationType.Issue);

    const warehouseSelect = screen.getByLabelText('Склад');
    await waitFor(() => expect(warehouseSelect).toHaveValue('w1'));
    await user.type(screen.getByLabelText('Получатель'), 'Иванов');
    const button = screen.getByRole('button', { name: 'Выдать' });

    await user.click(button);
    await user.click(button);

    const operationCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes('/operations/issue'),
    );
    expect(operationCalls).toHaveLength(1);
    expect(button).toBeDisabled();

    resolveOperation(jsonResponse(201, OPERATION));
    await waitFor(() => expect(button).not.toBeDisabled());
  });
});

describe('OperationForm — перемещение между складами', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('кнопка недоступна без получателя, получатель исключает источник', async () => {
    const fetchMock = vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes('/warehouses')) return jsonResponse(200, WAREHOUSES);
      return jsonResponse(200, {
        items: [],
        meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    renderForm(OperationType.Transfer);

    const sourceSelect = screen.getByLabelText('Склад-источник');
    await waitFor(() => expect(sourceSelect).toHaveValue('w1'));

    const targetSelect = screen.getByLabelText('Склад-получатель');
    const confirm = screen.getByRole('button', { name: 'Переместить' });
    expect(confirm).toBeDisabled();

    // Получатель не содержит источник (w1) в списке опций.
    const targetOptions = within(targetSelect)
      .getAllByRole('option')
      .map((option) => option.getAttribute('value'));
    expect(targetOptions).toContain('w2');
    expect(targetOptions).not.toContain('w1');

    await user.selectOptions(targetSelect, 'w2');
    expect(confirm).toBeEnabled();
  });
});
