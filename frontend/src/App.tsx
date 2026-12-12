import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router';
import { LoginPage } from './pages/login-page';
import { CatalogPage } from './pages/catalog-page';

const queryClient = new QueryClient();

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<CatalogPage />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
