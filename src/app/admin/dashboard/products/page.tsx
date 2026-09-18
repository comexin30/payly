import { ProductsManager } from '@/components/admin/ProductsManager';

export const metadata = { title: 'Subscriptions', robots: { index: false, follow: false } };

export default function AdminProductsPage() {
  return <ProductsManager />;
}
