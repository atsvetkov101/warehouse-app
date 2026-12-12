import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../components/toast';
import { jsonResponse } from '../test/http';
import { OperationType } from '../types/api';
import { OperationForm } from './operation-form';

const OPERATION = {
  id: 'op1',
  idempotencyKey: 'k1',
  type: 'issue',
  productId: 'p1',
  userId: 'u1',
  recipientName: 'Иванов',
  quantity: 1,
  comment: null,
  createdAt: '2026-12-12T00:00:00Z',
};

function renderForm() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <OperationForm
          kind={OperationType.Issue}
          productId="p1"
          productName="Винт М6"
          onClose={() => undefined}
        />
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
    let resolveFetch: (value: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    });
    const fetchMock = vi.fn().mockReturnValue(pending);
    vi.stubGlobal('fetch', fetchMock);

    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText('Получатель'), 'Иванов');
    const button = screen.getByRole('button', { name: 'Выдать' });

    await user.click(button);
    await user.click(button);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();

    resolveFetch(jsonResponse(201, OPERATION));
    await waitFor(() => expect(button).not.toBeDisabled());
  });
});
