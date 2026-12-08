import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { addDays, format, subDays } from 'date-fns';

import api from '../../../utils/host';
import { clearCredentials } from '../../../redux/slices/authSlice';
import { setError } from '../../../redux/slices/errorSlice';

// Период по умолчанию: последние 14 дней, конец — вчера (как на странице товаров).
const toStr = (date) => format(date, 'yyyy-MM-dd');
const defaultEndDate = toStr(subDays(new Date(), 1));
const defaultStartDate = toStr(subDays(new Date(), 14));

/** Ключи дат диапазона YYYY-MM-DD включительно. */
const buildDateKeys = (startDate, endDate) => {
  if (!startDate || !endDate) return [];
  const keys = [];
  let current = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  while (current <= end) {
    keys.push(format(current, 'yyyy-MM-dd'));
    current = addDays(current, 1);
  }
  return keys;
};

/** { 'YYYY-MM-DD': число } -> массив значений по ключам дат, пустые даты = 0. */
const dailyToArray = (daily, keys) => keys.map((k) => daily?.[k] ?? 0);

// Ответы бекенда ({ categories: [...], total: {...} }) приводим к виду,
// который ждут графики: объект по имени категории + ключ 'Всего'.

const mapIncomeAndBuyout = (res) => {
  const out = {
    Всего: {
      income: res?.total?.income ?? 0,
      buyout: res?.total?.buyout ?? 0,
    },
  };
  (res?.categories ?? []).forEach((c) => {
    out[c.category] = { income: c.income ?? 0, buyout: c.buyout ?? 0 };
  });
  return out;
};

const mapInvestedAndStocks = (res) => {
  const pick = (src) => ({
    invested: src?.invested ?? 0,
    stocks: src?.stocks ?? 0,
    quantityOnWayToClient: src?.quantityOnWayToClient ?? 0,
    investedOnWayToClient: src?.investedOnWayToClient ?? 0,
    quantityOnWayToClientWithBuyout: src?.quantityOnWayToClientWithBuyout ?? 0,
    investedOnWayToClientWithBuyout: src?.investedOnWayToClientWithBuyout ?? 0,
    quantityOnWayToWarehouse: src?.quantityOnWayToWarehouse ?? 0,
    investedOnWayToWarehouse: src?.investedOnWayToWarehouse ?? 0,
  });
  const out = { Всего: pick(res?.total) };
  (res?.categories ?? []).forEach((c) => {
    out[c.category] = pick(c);
  });
  return out;
};

const mapRoi = (res) => {
  const out = { Всего: res?.total?.roi ?? 0 };
  (res?.categories ?? []).forEach((c) => {
    out[c.category] = c.roi ?? 0;
  });
  return out;
};

// Суточные объекты { дата: число } вытягиваем в массивы по дням диапазона —
// график AdsChart работает с массивами и сам подписывает даты от endDate.
const mapAds = (res, dates) => {
  const keys = buildDateKeys(dates.startDate, dates.endDate);
  const mapSeries = (src) => ({
    ads_costs: dailyToArray(src?.adsCosts, keys),
    cpo: dailyToArray(src?.cpo, keys),
    cps: dailyToArray(src?.cps, keys),
  });
  const out = { Всего: mapSeries(res?.total) };
  (res?.categories ?? []).forEach((c) => {
    out[c.category] = mapSeries(c);
  });
  return out;
};

// Топ-артикулы: массивы бекенда -> объекты по sku, ряды — массивы по дням.
const mapTopItems = (res, dates) => {
  const keys = buildDateKeys(dates.startDate, dates.endDate);
  const mapList = (list) =>
    Object.fromEntries(
      (list ?? []).map((item) => [
        item.sku,
        {
          vendorCode: item.vendorCode,
          image: item.image,
          sales: dailyToArray(item.sales, keys),
          ebitda: dailyToArray(item.totalEbitda, keys),
          prices: dailyToArray(item.price, keys),
          sales_percent: item.salesPercent ?? 0,
          ebitda_percent: item.totalEbitdaPercent ?? 0,
          roi: item.roi ?? 0,
        },
      ])
    );
  return {
    top_10_by_sales: mapList(res?.topBySales),
    top_10_by_ebitda: mapList(res?.topByTotalEbitda),
    top_10_by_roi: mapList(res?.topByRoi),
  };
};

const initialState = {
  data: {
    incomeAndBuyoutData: {},
    investedAndStocksData: {},
    roiData: {},
    adsStatsData: {},
    topItemsData: {},
  },
  loading: {
    incomeAndBuyoutIsLoading: false,
    investedAndStocksIsLoading: false,
    roiIsLoading: false,
    adsStatsIsLoading: false,
    topItemsIsLoading: false,
  },
  filters: {
    dates: {
      startDate: defaultStartDate,
      endDate: defaultEndDate,
    },
    category: '', // '' = показывать данные "Всего"
  },
};

const makeThunk = (name) =>
  createAsyncThunk(name, async (url, thunkAPI) => {
    try {
      const res = await api.get(url);
      return res.data;
    } catch (error) {
      if (error.request.status === 401) {
        thunkAPI.dispatch(clearCredentials());
        thunkAPI.dispatch(setError('Повторите вход!'));
      } else {
        thunkAPI.dispatch(setError('Ошибка на сервере'));
      }
    }
  });

export const fetchIncomeAndBuyoutData = makeThunk(
  'mainDashboard/fetchIncomeAndBuyoutData'
);
export const fetchInvestedAndStocksData = makeThunk(
  'mainDashboard/fetchInvestedAndStocksData'
);
export const fetchRoiByCategory = makeThunk('mainDashboard/fetchRoiByCategory');
export const fetchAdsData = makeThunk('mainDashboard/fetchAdsData');
export const fetchTopItems = makeThunk('mainDashboard/fetchTopItems');

const mainDashboardSlice = createSlice({
  name: 'mainDashboard',
  initialState,
  reducers: {
    setDashboardDates: (state, action) => {
      state.filters.dates = action.payload;
    },
    setDashboardCategory: (state, action) => {
      state.filters.category = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(fetchIncomeAndBuyoutData.pending, (s) => {
      s.loading.incomeAndBuyoutIsLoading = true;
    });
    builder.addCase(fetchIncomeAndBuyoutData.fulfilled, (state, action) => {
      state.loading.incomeAndBuyoutIsLoading = false;
      if (action.payload) {
        state.data.incomeAndBuyoutData = mapIncomeAndBuyout(action.payload);
      }
    });

    builder.addCase(fetchInvestedAndStocksData.pending, (s) => {
      s.loading.investedAndStocksIsLoading = true;
    });
    builder.addCase(fetchInvestedAndStocksData.fulfilled, (state, action) => {
      state.loading.investedAndStocksIsLoading = false;
      if (action.payload) {
        state.data.investedAndStocksData = mapInvestedAndStocks(action.payload);
      }
    });

    builder.addCase(fetchRoiByCategory.pending, (s) => {
      s.loading.roiIsLoading = true;
    });
    builder.addCase(fetchRoiByCategory.fulfilled, (state, action) => {
      state.loading.roiIsLoading = false;
      if (action.payload) state.data.roiData = mapRoi(action.payload);
    });

    builder.addCase(fetchAdsData.pending, (s) => {
      s.loading.adsStatsIsLoading = true;
    });
    builder.addCase(fetchAdsData.fulfilled, (state, action) => {
      state.loading.adsStatsIsLoading = false;
      if (action.payload) {
        state.data.adsStatsData = mapAds(action.payload, state.filters.dates);
      }
    });

    builder.addCase(fetchTopItems.pending, (s) => {
      s.loading.topItemsIsLoading = true;
    });
    builder.addCase(fetchTopItems.fulfilled, (state, action) => {
      state.loading.topItemsIsLoading = false;
      if (action.payload) {
        state.data.topItemsData = mapTopItems(action.payload, state.filters.dates);
      }
    });
  },
});

export const { setDashboardDates, setDashboardCategory } =
  mainDashboardSlice.actions;

export const selectIncomeAndBuyoutData = (s) =>
  s.mainDashboard.data.incomeAndBuyoutData;
export const selectIncomeAndBuyoutIsLoading = (s) =>
  s.mainDashboard.loading.incomeAndBuyoutIsLoading;
export const selectInvestedAndStocksData = (s) =>
  s.mainDashboard.data.investedAndStocksData;
export const selectInvestedAndStocksIsLoading = (s) =>
  s.mainDashboard.loading.investedAndStocksIsLoading;
export const selectDashboardDates = (s) => s.mainDashboard.filters.dates;
export const selectRoiData = (s) => s.mainDashboard.data.roiData;
export const selectRoiIsLoading = (s) => s.mainDashboard.loading.roiIsLoading;
export const selectAdsStatsData = (s) => s.mainDashboard.data.adsStatsData;
export const selectAdsStatsIsLoading = (s) =>
  s.mainDashboard.loading.adsStatsIsLoading;
export const selectTopItemsData = (s) => s.mainDashboard.data.topItemsData;
export const selectTopItemsIsLoading = (s) =>
  s.mainDashboard.loading.topItemsIsLoading;
export const selectDashboardCategory = (s) => s.mainDashboard.filters.category;

export default mainDashboardSlice.reducer;
