import { lazy, Suspense } from 'react';
import { Route } from 'react-router-dom';

/**
 * Маршруты новых фич — добавляйте сюда, не трогая legacy-маршруты в App.jsx.
 *
 * Пример:
 *
 * const MyFeaturePage = lazy(() =>
 *   import('../../pages/MyFeaturePage/MyFeaturePage')
 * );
 *
 * <Route
 *   path="tools/my-feature"
 *   element={withSuspense(MyFeaturePage)}
 * />
 */
const withSuspense = (LazyComponent) => (
  <Suspense fallback={null}>
    <LazyComponent />
  </Suspense>
);

const ProductCardsPage = lazy(() => import('../../pages/ProductCardsPage'));
const MainDashboardPage = lazy(() => import('../../pages/MainDashboardPage'));
const SkusPage = lazy(() => import('../../pages/SkusPage'));
const SkuDetailPage = lazy(() => import('../../pages/SkuDetailPage'));
const CategoriesPage = lazy(() => import('../../pages/CategoriesPage'));
const OrdersToProcessorsPage = lazy(() => import('../../pages/OrdersToProcessorsPage'));
const AbTestsPage = lazy(() => import('../../pages/AbTestsPage'));
const PromoPage = lazy(() => import('../../pages/PromoPage'));
const PromoCreatePage = lazy(() => import('../../pages/PromoCreatePage'));
const PromoDetailPage = lazy(() => import('../../pages/PromoDetailPage'));
const PatternsPage = lazy(() => import('../../pages/PatternsPage'));

export function NewAppRoutes() {
  return (
    <>
      <Route
        index
        element={withSuspense(MainDashboardPage)}
      />
      <Route
        path="tools/cards"
        element={withSuspense(ProductCardsPage)}
      />
      <Route
        path="skus"
        element={withSuspense(SkusPage)}
      />
      <Route
        path="skus/:sku"
        element={withSuspense(SkuDetailPage)}
      />
      <Route
        path="categories_new"
        element={withSuspense(CategoriesPage)}
      />
      <Route
        path="categories"
        element={withSuspense(CategoriesPage)}
      />
      <Route
        path="tools/orders_to_processors"
        element={withSuspense(OrdersToProcessorsPage)}
      />
      <Route
        path="tools/ab_tests"
        element={withSuspense(AbTestsPage)}
      />
      <Route
        path="promo"
        element={withSuspense(PromoPage)}
      />
      <Route
        path="promo/create"
        element={withSuspense(PromoCreatePage)}
      />
      <Route
        path="promo/:id"
        element={withSuspense(PromoDetailPage)}
      />
      <Route
        path="tools/patterns"
        element={withSuspense(PatternsPage)}
      />
      {/* Новые маршруты — ниже */}
    </>
  );
}

export { withSuspense, lazy };
