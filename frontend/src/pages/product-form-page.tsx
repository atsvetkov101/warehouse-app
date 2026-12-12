import { useNavigate, useParams } from 'react-router';
import { ProductForm } from '../features/product-form';
import { useProduct } from '../hooks/use-products';

type ProductFormPageProps = {
  mode: 'create' | 'edit';
};

export function ProductFormPage({ mode }: ProductFormPageProps) {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const productQuery = useProduct(mode === 'edit' ? id : '');

  if (mode === 'edit') {
    if (productQuery.isLoading) return <div className="loading">Загрузка…</div>;
    if (productQuery.isError || !productQuery.data) {
      return <div className="empty error-text">Товар не найден</div>;
    }
  }

  return (
    <div>
      <div className="page__header">
        <h1 className="page__title">
          {mode === 'create' ? 'Новый товар' : 'Редактирование товара'}
        </h1>
      </div>
      <div className="table-wrap" style={{ padding: 20, maxWidth: 560 }}>
        <ProductForm
          mode={mode}
          product={mode === 'edit' ? productQuery.data : undefined}
          onSuccess={() => navigate(mode === 'edit' ? `/products/${id}` : '/')}
          onCancel={() => navigate(-1)}
        />
      </div>
    </div>
  );
}
