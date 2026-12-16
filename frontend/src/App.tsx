import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { ApiErrorClass } from './api/client';
import { AuthBootstrap, ProtectedRoute, RoleRoute } from './components/guards';
import { Layout } from './components/layout';
import { ToastProvider } from './components/toast';
import { CategoriesPage } from './pages/categories-page';
import { CatalogPage } from './pages/catalog-page';
import { DashboardPage } from './pages/dashboard-page';
import { LoginPage } from './pages/login-page';
import { OperationsPage } from './pages/operations-page';
import { ProductDetailPage } from './pages/product-detail-page';
import { ProductFormPage } from './pages/product-form-page';
import { WarehousesPage } from './pages/warehouses-page';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (error instanceof ApiErrorClass && error.status < 500) return false;
        return failureCount < 2;
      },
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <AuthBootstrap>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<ProtectedRoute />}>
                <Route element={<Layout />}>
                  <Route path="/" element={<CatalogPage />} />
                  <Route path="/products/:id" element={<ProductDetailPage />} />
                  <Route path="/operations" element={<OperationsPage />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route element={<RoleRoute role="admin" />}>
                    <Route path="/products/new" element={<ProductFormPage mode="create" />} />
                    <Route path="/products/:id/edit" element={<ProductFormPage mode="edit" />} />
                    <Route path="/warehouses" element={<WarehousesPage />} />
                    <Route path="/categories" element={<CategoriesPage />} />
                  </Route>
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AuthBootstrap>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}
