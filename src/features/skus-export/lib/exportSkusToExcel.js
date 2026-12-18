import * as XLSX from 'xlsx';

// ─── Хелперы сборки выгрузки ────────────────────────────────────────────────

// Значение из словаря {дата: значение} за конкретную дату.
const at = (item, date, key) => {
  const v = item[key];
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const raw = v[date];
    return raw === null || raw === undefined ? null : raw;
  }
  return v === null || v === undefined ? null : v;
};

// Сумма значений нескольких полей за дату.
const byDate = (item, date, ...keys) =>
  keys.reduce((sum, k) => sum + (Number(at(item, date, k)) || 0), 0);

// Процент numerator / denominator (×100); пусто при делении на 0.
const ratio = (num, den) => {
  if (num === null || num === undefined || den === null || den === undefined)
    return '';
  const d = Number(den);
  if (d === 0) return '';
  return Math.round((Number(num) / d) * 10000) / 100;
};

// Список тегов через запятую.
const joinTags = (tags) =>
  Array.isArray(tags) ? tags.filter(Boolean).join(', ') : '';

// Медианное значение по дням (для ROI).
const medianDailyExcel = (daily) => {
  if (!daily) return 0;
  const vals = Object.values(daily)
    .map(Number)
    .filter((v) => Number.isFinite(v));
  if (vals.length === 0) return 0;
  const sorted = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
};

// ROI артикула в процентах — как в таблице:
// (avgEbitda − avgCps) / себестоимость без НДС, ×100, два знака.
const roiPercentOf = (it) => {
  const ordersByDate = {};
  for (const date of new Set([
    ...Object.keys(it.ordersFbs || {}),
    ...Object.keys(it.ordersFbw || {}),
  ])) {
    ordersByDate[date] =
      (Number(it.ordersFbs[date]) || 0) + (Number(it.ordersFbw[date]) || 0);
  }
  const totalOrders = Object.values(ordersByDate).reduce(
    (s, v) => s + (Number(v) || 0),
    0
  );
  const totalAdsCosts = Object.values(it.adsCosts || {}).reduce(
    (s, v) => s + (Number(v) || 0),
    0
  );
  const avgCpo =
    totalOrders !== 0 ? Math.round(totalAdsCosts / totalOrders) : 0;
  const buyoutByDate = {};
  for (const date of Object.keys(it.buyoutPercent || {})) {
    const raw = Number(it.buyoutPercent[date]);
    buyoutByDate[date] = Number.isFinite(raw) ? raw / 100 : null;
  }
  const medianBuyout = medianDailyExcel(buyoutByDate);
  const avgCps =
    medianBuyout !== 0 ? Math.round(avgCpo / medianBuyout) : 0;
  const ebitdaVals = Object.values(it.ebitda || {});
  const avgEbitda = ebitdaVals.length
    ? ebitdaVals.reduce((s, v) => s + (Number(v) || 0), 0) /
      ebitdaVals.length
    : 0;
  const cost = Number(it.selfpriceWithoutNds);
  if (
    !Number.isFinite(Number(avgEbitda)) ||
    !Number.isFinite(Number(avgCps)) ||
    !Number.isFinite(cost) ||
    cost === 0
  ) {
    return null;
  }
  return Math.round(((avgEbitda - avgCps) / cost) * 100 * 100) / 100;
};

// Ячейка: null/undefined/NaN → пустая строка.
const cell = (value) => {
  if (value === null || value === undefined) return '';
  const num = Number(value);
  return Number.isFinite(num) ? num : value;
};

// ─── Колонки выгрузки ───────────────────────────────────────────────────────

// Порядок колонок выгрузки. value — функция (item, date) => ячейка.
// daily: true — значение зависит от даты; остальные колонки считаются
// один раз на артикул и дублируются во все строки-даты.
// Набор колонок зависит от режима: в агрегатах нет разбивки FBS/FBW,
// дневных кликов/корзин и ABC по дням — CR приходят готовыми рядами,
// ABC берём из текущих значений.
const COLUMNS_SPLIT = [
  { label: 'SKU', value: (it) => it.sku },
  { label: 'Старт продаж', value: (it) => it.startOfRealizationDate },
  { label: 'Артикул', value: (it) => it.vendorCode },
  { label: 'Дата', daily: true, value: (_it, date) => date },
  { label: 'Категория', value: (it) => it.category },
  { label: 'Стиль', value: (it) => it.style },
  { label: 'Страна', value: (it) => it.countryOfOrigin },
  { label: 'Лекало', value: (it) => it.pattern },
  { label: 'Заказы (всего)', daily: true, value: (it, d) => byDate(it, d, 'ordersFbw', 'ordersFbs') },
  { label: 'Заказы FBS', daily: true, value: (it, d) => at(it, d, 'ordersFbs') },
  { label: 'Заказы FBW', daily: true, value: (it, d) => at(it, d, 'ordersFbw') },
  { label: 'Продажи (всего)', daily: true, value: (it, d) => byDate(it, d, 'salesFbw', 'salesFbs') },
  { label: 'Продажи FBS', daily: true, value: (it, d) => at(it, d, 'salesFbs') },
  { label: 'Продажи FBW', daily: true, value: (it, d) => at(it, d, 'salesFbw') },
  { label: 'Остатки (всего)', daily: true, value: (it, d) => byDate(it, d, 'stocksFbw', 'stocksFbs') },
  { label: 'Остатки FBS', daily: true, value: (it, d) => at(it, d, 'stocksFbs') },
  { label: 'Остатки FBW', daily: true, value: (it, d) => at(it, d, 'stocksFbw') },
  {
    label: 'Товары в пути',
    value: (it) =>
      (Number(it.quantityOnWayToClientCurrent) || 0) +
      (Number(it.quantityOnWayToWarehouseCurrent) || 0),
  },
  { label: 'Заказы переработчику', value: (it) => it.ordersToProcessors },
  {
    label: 'EBITDA/День (всего)',
    daily: true,
    value: (it, d) => byDate(it, d, 'totalEbitdaFbw', 'totalEbitdaFbs'),
  },
  { label: 'EBITDA/день FBS', daily: true, value: (it, d) => at(it, d, 'totalEbitdaFbs') },
  { label: 'EBITDA/день FBW', daily: true, value: (it, d) => at(it, d, 'totalEbitdaFbw') },
  { label: 'Цена до СПП', daily: true, value: (it, d) => at(it, d, 'price') },
  { label: 'EBITDA', daily: true, value: (it, d) => at(it, d, 'ebitda') },
  { label: 'Рекламные расходы', daily: true, value: (it, d) => at(it, d, 'adsCosts') },
  { label: 'Процент выкупа', daily: true, value: (it, d) => at(it, d, 'buyoutPercent') },
  { label: 'Клики', daily: true, value: (it, d) => at(it, d, 'clicks') },
  { label: 'Добавления в корзину', daily: true, value: (it, d) => at(it, d, 'addingsToCart') },
  {
    label: 'CR из клика в корзину',
    daily: true,
    value: (it, d) =>
      ratio(at(it, d, 'addingsToCart'), at(it, d, 'clicks')),
  },
  {
    label: 'CR из корзины в заказ',
    daily: true,
    value: (it, d) =>
      ratio(byDate(it, d, 'ordersFbw', 'ordersFbs'), at(it, d, 'addingsToCart')),
  },
  {
    label: 'CR из клика в заказ',
    daily: true,
    value: (it, d) =>
      ratio(byDate(it, d, 'ordersFbw', 'ordersFbs'), at(it, d, 'clicks')),
  },
  { label: 'ABC (бренд)', daily: true, value: (it, d) => at(it, d, 'abcAmongAll') },
  { label: 'ABC (категория)', daily: true, value: (it, d) => at(it, d, 'abcAmongCategory') },
  { label: 'CPO', daily: true, value: (it, d) => at(it, d, 'cpo') },
  { label: 'CPS', daily: true, value: (it, d) => at(it, d, 'cps') },
  { label: 'ROI (%)', value: (it) => roiPercentOf(it) },
  { label: 'Себестоимость с НДС', value: (it) => it.selfpriceWithNds },
  { label: 'Себестоимость без НДС', value: (it) => it.selfpriceWithoutNds },
  { label: 'Теги (основные)', value: (it) => joinTags(it.mainTags) },
  { label: 'Теги (ткань)', value: (it) => joinTags(it.clothTags) },
  { label: 'Теги (доп)', value: (it) => joinTags(it.otherTags) },
];

const COLUMNS_TOTAL = [
  { label: 'SKU', value: (it) => it.sku },
  { label: 'Старт продаж', value: (it) => it.startOfRealizationDate },
  { label: 'Артикул', value: (it) => it.vendorCode },
  { label: 'Дата', daily: true, value: (_it, date) => date },
  { label: 'Категория', value: (it) => it.category },
  { label: 'Стиль', value: (it) => it.style },
  { label: 'Страна', value: (it) => it.countryOfOrigin },
  { label: 'Лекало', value: (it) => it.pattern },
  { label: 'Заказы', daily: true, value: (it, d) => at(it, d, 'orders') },
  { label: 'Продажи', daily: true, value: (it, d) => at(it, d, 'sales') },
  { label: 'Остатки', daily: true, value: (it, d) => at(it, d, 'stocks') },
  {
    label: 'Товары в пути',
    value: (it) =>
      (Number(it.quantityOnWayToClientCurrent) || 0) +
      (Number(it.quantityOnWayToWarehouseCurrent) || 0),
  },
  {
    label: 'Заказы переработчику',
    value: (it) =>
      it.ordersToProcessors ??
      it.ordersToProcessorsData?.ordersToProcessorsTotal ??
      0,
  },
  { label: 'EBITDA/День', daily: true, value: (it, d) => at(it, d, 'totalEbitda') },
  { label: 'Цена до СПП', daily: true, value: (it, d) => at(it, d, 'price') },
  { label: 'EBITDA', daily: true, value: (it, d) => at(it, d, 'ebitda') },
  { label: 'Рекламные расходы', daily: true, value: (it, d) => at(it, d, 'adsCosts') },
  { label: 'Процент выкупа', daily: true, value: (it, d) => at(it, d, 'buyoutPercent') },
  { label: 'CR из клика в корзину', daily: true, value: (it, d) => at(it, d, 'clickToCartCR') },
  { label: 'CR из корзины в заказ', daily: true, value: (it, d) => at(it, d, 'cartToOrderCR') },
  { label: 'CR из клика в заказ', daily: true, value: (it, d) => at(it, d, 'clickToOrderCR') },
  { label: 'ABC (бренд)', value: (it) => it.abcAmongAllCurrent },
  { label: 'ABC (категория)', value: (it) => it.abcAmongCategoryCurrent },
  { label: 'CPO', daily: true, value: (it, d) => at(it, d, 'cpo') },
  { label: 'CPS', daily: true, value: (it, d) => at(it, d, 'cps') },
  // ROI: roiPercent — исходные проценты бекенда (в обогащённых элементах
  // roi хранится в долях), в сырых данных roi уже в процентах.
  { label: 'ROI (%)', value: (it) => it.roiPercent ?? it.roi },
  { label: 'Себестоимость с НДС', value: (it) => it.selfpriceWithNds },
  { label: 'Себестоимость без НДС', value: (it) => it.selfpriceWithoutNds },
  { label: 'Оборачиваемость (склад, по заказам)', value: (it) => it.turnoverWarehouseOrders },
  { label: 'Оборачиваемость (склад, по выкупам)', value: (it) => it.turnoverWarehouseSales },
  { label: 'Оборачиваемость (с учётом в пути, по заказам)', value: (it) => it.turnoverWithOnWayOrders },
  { label: 'Оборачиваемость (с учётом в пути, по выкупам)', value: (it) => it.turnoverWithOnWaySales },
  { label: 'Теги (основные)', value: (it) => joinTags(it.mainTags) },
  { label: 'Теги (ткань)', value: (it) => joinTags(it.clothTags) },
  { label: 'Теги (доп)', value: (it) => joinTags(it.otherTags) },
];

// Дневные поля, из которых собирается набор дат артикула.
const DAILY_FIELDS_SPLIT = [
  'ordersFbw', 'ordersFbs', 'salesFbw', 'salesFbs', 'stocksFbw',
  'stocksFbs', 'totalEbitdaFbw', 'totalEbitdaFbs', 'price', 'ebitda',
  'adsCosts', 'buyoutPercent', 'clicks', 'addingsToCart',
  'abcAmongAll', 'abcAmongCategory', 'cpo', 'cps',
];

const DAILY_FIELDS_TOTAL = [
  'orders', 'sales', 'stocks', 'totalEbitda', 'price', 'ebitda',
  'adsCosts', 'buyoutPercent', 'clickToCartCR', 'cartToOrderCR',
  'clickToOrderCR', 'cpo', 'cps',
];

/**
 * Выгрузка метрик артикулов в Excel. Для каждого артикула создаётся строка
 * на каждую дату диапазона; поля-словари {дата: значение} берут значение
 * за дату, остальные — дублируются. Поля с тегами выводятся списком через
 * запятую.
 *
 * @param {object[]} list артикулы (обогащённые или сырые — см. режимы выше)
 * @param {object} options
 * @param {boolean} options.withBreakdown режим разбивки FBW/FBS
 * @param {{ startDate: string, endDate: string }} options.dateRange диапазон
 *   выгрузки — попадает в имя файла
 */
export const exportSkusToExcel = async (list, { withBreakdown, dateRange }) => {
  // Даём React отрисовать состояние «Формирование отчёта…» до начала
  // тяжёлой сборки: без этого yield весь синхронный код ниже блокирует
  // поток раньше, чем браузер успеет показать спиннер.
  await new Promise((resolve) => setTimeout(resolve, 0));

  const COLUMNS = withBreakdown ? COLUMNS_SPLIT : COLUMNS_TOTAL;
  const DAILY_FIELDS = withBreakdown ? DAILY_FIELDS_SPLIT : DAILY_FIELDS_TOTAL;

  // Отсортированный набор дат из дневных полей артикула.
  const collectDates = (item) => {
    const seen = new Set();
    for (const k of DAILY_FIELDS) {
      const v = item[k];
      if (!v || typeof v !== 'object') continue;
      for (const d of Object.keys(v)) seen.add(d);
    }
    return [...seen].sort();
  };

  // Плоский массив массивов (первая строка — заголовки): быстрее и
  // компактнее по памяти, чем объекты на каждую строку.
  const aoa = [COLUMNS.map((col) => col.label)];
  // Собираем строки порциями, отдавая управление браузеру между ними,
  // чтобы интерфейс и оверлей загрузки не зависали на больших выгрузках
  // (тот же подход, что enrichChunked в skusMetricsSlice).
  const CHUNK = 100;
  for (let start = 0; start < list.length; start += CHUNK) {
    const end = Math.min(start + CHUNK, list.length);
    for (let j = start; j < end; j += 1) {
      const item = list[j];
      const dates = collectDates(item);
      // Скалярные колонки (включая ROI) считаем один раз на артикул.
      const statics = COLUMNS.map((col) =>
        col.daily ? null : cell(col.value(item))
      );
      dates.forEach((date) => {
        aoa.push(
          COLUMNS.map((col, i) =>
            col.daily ? cell(col.value(item, date)) : statics[i]
          )
        );
      });
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'SKU');
  const fname = `skus_metrics_${dateRange.startDate}_${dateRange.endDate}.xlsx`;
  // compression: включает DEFLATE внутри xlsx — файл в разы меньше.
  XLSX.writeFile(book, fname, { compression: true });
};
