import { configureStore } from '@reduxjs/toolkit';
import storage from 'redux-persist/lib/storage';
import errorReducer from './slices/errorSlice';
import notificationReducer from './slices/notificationSlice';
import userReducer from './slices/authSlice';
import systemReducer from './slices/systemSlice';
import upcomingReducer from './slices/basePrints';
import regorupReducer from './slices/regroupSlice';
import mainDashboardReducer from '../entities/dashboard/model/mainDashboardSlice';
import productCardsReducer from '../entities/product-card/model/productCardsSlice';
import skusMetricsReducer from '../entities/sku-metrics/model/skusMetricsSlice';
import skuDetailReducer from '../entities/sku-detail/model/skuDetailSlice';
import tagsReducer from '../entities/tags/model/tagsSlice';
import ordersToProcessorsReducer from '../entities/orders-to-processors/model/ordersToProcessorsSlice';
import abTestsNewReducer from '../entities/ab-tests/model/abTestsSlice';
import promoReducer from '../entities/promo/model/promoSlice';

import { persistReducer, persistStore } from 'redux-persist';
import { combineReducers } from '@reduxjs/toolkit';

const authPersistConfig = {
  key: 'auth',
  storage,
  whitelist: ['user'],
};

const ordersToProcessorsPersistConfig = {
  key: 'ordersToProcessors',
  storage,
  // Персистим только пользовательские вводы — не большой список items.
  whitelist: ['extraOrders', 'startCalcDates'],
};

const authReducer = persistReducer(authPersistConfig, userReducer);
const persistedOrdersToProcessorsReducer = persistReducer(
  ordersToProcessorsPersistConfig,
  ordersToProcessorsReducer
);

const rootReducer = combineReducers({
  error: errorReducer,
  notification: notificationReducer,
  auth: authReducer,
  system: systemReducer,
  upcoming: upcomingReducer,
  regroup: regorupReducer,
  mainDashboard: mainDashboardReducer,
  productCards: productCardsReducer,
  skusMetrics: skusMetricsReducer,
  skuDetail: skuDetailReducer,
  tags: tagsReducer,
  ordersToProcessors: persistedOrdersToProcessorsReducer,
  abTestsNew: abTestsNewReducer,
  promo: promoReducer,
});

const store = configureStore({
  reducer: rootReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false,
    }),
});

const persistor = persistStore(store);

export { store, persistor };
