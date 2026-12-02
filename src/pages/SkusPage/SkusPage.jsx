import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { IoMdRefreshCircle } from 'react-icons/io';
import { MdFilterAltOff } from 'react-icons/md';
import { FaFileExcel, FaRubleSign, FaTag } from 'react-icons/fa';
import * as XLSX from 'xlsx';

import { selectUser } from '../../redux/slices/authSlice';
import {
  fetchSkusMetrics,
  selectSkusMetricsItems,
  selectSkusMetricsIsLoading,
  selectSkusMetricsRangeKey,
  getDefaultStartDate,
  getDefaultEndDate,
} from '../../entities/sku-metrics';
import {
  fetchSkusMetrics as fetchSkusMetricsRaw,
  fetchSkusMetricsTotal as fetchSkusMetricsTotalRaw,
  fetchSelfprices as fetchSelfpricesRaw,
} from '../../entities/sku-metrics/api/fetchSkusMetrics';
import { fetchTags } from '../../entities/tags';

import '../../app/styles/global.css';
import { SkusTable } from '../../widgets/skus-table';
import { matchesAllColumnFilters } from '../../widgets/skus-table/columnFilters';
import { getStatusMeta } from '../../widgets/promo/PromoTable/statuses';
import { getAbTestStatus } from '../../widgets/ab-tests/lib/abTestStatuses';
import ExportModal from './ExportModal';
import {
  SearchFilter,
  DateRangePicker,
  DropdownFilter,
  SortSelect,
  SwitchFilter,
  TagsManagerModal,
} from '../../shared/ui';
import styles from './SkusPage.module.css';

/** Чисто числовой запрос = поиск по sku, буквенно-числовой = по vendorCode. */
const isNumeric = (query) => /^\d+$/.test(query);

/** Альтернативное лекало: бекенд может прислать ключ в нижнем регистре. */
const patternAltOf = (item) => item.patternAlt ?? item.patternalt;

const matchesQuery = (item, query) => {
  if (!query) return true;
  const q = query.toLowerCase();
  if (isNumeric(query)) {
    return String(item.sku).includes(query);
  }
  return String(item.vendorCode || '')
    .toLowerCase()
    .includes(q);
};

/** Ключ localStorage для сохранённого положения переключателя разбивки. */
const BREAKDOWN_STORAGE_KEY = 'skusPage.withFbsFbwBreakdown';

/** Значение фильтра статуса для артикулов без данных (РК/AB-тест). */
const NONE_STATUS = '__none__';

/** Варианты сортировки по предвычисленным полям артикула. */
const SORT_OPTIONS = [
  // Заказы
  { value: 'ordersSumFbs:asc', label: 'Заказы FBS' },
  { value: 'ordersSumFbs:desc', label: 'Заказы FBS' },
  { value: 'ordersSumFbw:asc', label: 'Заказы FBW' },
  { value: 'ordersSumFbw:desc', label: 'Заказы FBW' },
  { value: 'ordersSum:asc', label: 'Заказы суммарно' },
  { value: 'ordersSum:desc', label: 'Заказы суммарно' },
  // Продажи
  { value: 'salesSumFbs:asc', label: 'Продажи FBS' },
  { value: 'salesSumFbs:desc', label: 'Продажи FBS' },
  { value: 'salesSumFbw:asc', label: 'Продажи FBW' },
  { value: 'salesSumFbw:desc', label: 'Продажи FBW' },
  { value: 'salesSum:asc', label: 'Продажи суммарно' },
  { value: 'salesSum:desc', label: 'Продажи суммарно' },
  // EBITDA/день
  { value: 'ebitdaDayFbs:asc', label: 'EBITDA/день FBS' },
  { value: 'ebitdaDayFbs:desc', label: 'EBITDA/день FBS' },
  { value: 'ebitdaDayFbw:asc', label: 'EBITDA/день FBW' },
  { value: 'ebitdaDayFbw:desc', label: 'EBITDA/день FBW' },
  { value: 'ebitdaDay:asc', label: 'EBITDA/день суммарно' },
  { value: 'ebitdaDay:desc', label: 'EBITDA/день суммарно' },
  // Остатки (последнее значение)
  { value: 'stocksLastFbs:asc', label: 'Остатки FBS' },
  { value: 'stocksLastFbs:desc', label: 'Остатки FBS' },
  { value: 'stocksLastFbw:asc', label: 'Остатки FBW' },
  { value: 'stocksLastFbw:desc', label: 'Остатки FBW' },
  { value: 'stocksLast:asc', label: 'Остатки суммарно' },
  { value: 'stocksLast:desc', label: 'Остатки суммарно' },
  // Заказы переработчику
  { value: 'ordersToProcessors:asc', label: 'Заказы переработчику' },
  { value: 'ordersToProcessors:desc', label: 'Заказы переработчику' },
  // Рекламные расходы
  { value: 'adsCostsSum:asc', label: 'Рекл. расходы' },
  { value: 'adsCostsSum:desc', label: 'Рекл. расходы' },
  // ROI
  { value: 'roi:asc', label: 'ROI' },
  { value: 'roi:desc', label: 'ROI' },
  // Дата старта продаж
  { value: 'startOfRealizationDate:desc', label: 'По дате старта продаж (свежие → старые)' },
  { value: 'startOfRealizationDate:asc', label: 'По дате старта продаж (старые → свежие)' },
];

const SkusPage = () => {
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const items = useSelector(selectSkusMetricsItems);
  const isLoading = useSelector(selectSkusMetricsIsLoading);
  const loadedRangeKey = useSelector(selectSkusMetricsRangeKey);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMainTags, setFilterMainTags] = useState([]);
  const [filterClothTags, setFilterClothTags] = useState([]);
  const [filterOtherTags, setFilterOtherTags] = useState([]);
  const [filterCategory, setFilterCategory] = useState([]);
  const [filterPattern, setFilterPattern] = useState([]);
  const [filterPatternAlt, setFilterPatternAlt] = useState([]);
  const [filterStyle, setFilterStyle] = useState([]);
  const [filterAbcAll, setFilterAbcAll] = useState([]);
  const [filterAbcCat, setFilterAbcCat] = useState([]);
  // Фильтры по статусам колонок «Реклама» и «AB-тест» (режим агрегатов).
  const [filterAdsStatus, setFilterAdsStatus] = useState([]);
  const [filterAbTestStatus, setFilterAbTestStatus] = useState([]);
  // Числовые фильтры колонок таблицы: { [columnId]: фильтр | null }.
  const [columnFilters, setColumnFilters] = useState({});
  // Фильтр по дате старта продаж (null — не задан): { startDate, endDate }.
  const [filterStartSale, setFilterStartSale] = useState(null);
  const [sortValue, setSortValue] = useState('ebitdaDay:desc');
  // Режим таблицы: true — разбивка FBW/FBS (/skus_metrics),
  // false — агрегаты без разбивки (/skus_metrics_total). По умолчанию выключен,
  // выбор сохраняется в localStorage.
  const [withBreakdown, setWithBreakdown] = useState(
    () => localStorage.getItem(BREAKDOWN_STORAGE_KEY) === 'true'
  );
  // Счётчик сброса порядка/видимости колонок таблицы.
  const [resetColumns, setResetColumns] = useState(0);
  // Ключ перезапуска поисковой строки при сбросе фильтров.
  const [searchResetKey, setSearchResetKey] = useState(0);
  // Флаг загрузки выгрузки себестоимостей.
  const [isExporting, setIsExporting] = useState(false);
  // Состояние модалки экспорта Excel: null | 'choose' | 'loading' | 'success'.
  const [exportState, setExportState] = useState(null);
  // Открыто ли окно управления тегами.
  const [tagsModalOpen, setTagsModalOpen] = useState(false);
  // По умолчанию — данные за 2 недели по вчерашний день включительно.
  const [dateRange, setDateRange] = useState(() => {
    const endDate = getDefaultEndDate();
    return { startDate: getDefaultStartDate(endDate), endDate };
  });

  useEffect(() => {
    dispatch(fetchSkusMetrics({ ...dateRange, withBreakdown }));
  }, [dispatch, dateRange, withBreakdown]);

  // Переключение режима разбивки FBW/FBS: сохраняем выбор и сбрасываем
  // сортировку и числовые фильтры колонок — они могли ссылаться на поля
  // FBS/FBW, которых нет в другом режиме. Остальные фильтры сохраняются.
  const handleBreakdownChange = (next) => {
    localStorage.setItem(BREAKDOWN_STORAGE_KEY, String(next));
    setWithBreakdown(next);
    setSortValue('ebitdaDay:desc');
    setColumnFilters({});
    // Фильтры статусов РК/AB-теста существуют только в режиме агрегатов.
    setFilterAdsStatus([]);
    setFilterAbTestStatus([]);
  };

  // В режиме агрегатов сортировок по FBS/FBW нет — только суммарные.
  const sortOptions = useMemo(
    () =>
      withBreakdown
        ? SORT_OPTIONS
        : SORT_OPTIONS.filter((option) => !/Fbs|Fbw/.test(option.value)),
    [withBreakdown]
  );

  // Отдельный запрос всех тегов — нужен дальше для привязки тегов к артикулам.
  useEffect(() => {
    dispatch(fetchTags());
  }, [dispatch]);

  // Значения для фильтров берём только из тегов/категорий/лекал/стилей,
  // уже присутствующих у артикулов.
  const {
    mainTagOptions,
    clothTagOptions,
    otherTagOptions,
    categoryOptions,
    patternOptions,
    patternAltOptions,
    styleOptions,
    abcAllOptions,
    abcCatOptions,
  } = useMemo(() => {
    const collectArray = (field) => [
      ...new Set(items.flatMap((item) => (item[field] || []).map(String))),
    ];
    const collectField = (field) =>
      [...new Set(items.map((item) => String(item[field] || '')))].filter(
        Boolean
      );
    const optionsOf = (values) =>
      values
        .map((value) => ({ value, label: value }))
        .sort((a, b) =>
          a.label.localeCompare(b.label, 'ru', { sensitivity: 'base' })
        );
    return {
      mainTagOptions: optionsOf(collectArray('mainTags')),
      clothTagOptions: optionsOf(collectArray('clothTags')),
      otherTagOptions: optionsOf(collectArray('otherTags')),
      categoryOptions: optionsOf(collectField('category')),
      // Лекало: плюс вариант «Не определено» (пустое значение).
      patternOptions: [
        ...optionsOf(collectField('pattern')),
        { value: '', label: 'Не определено' },
      ],
      // Альтернативное название лекала — также с вариантом «Не определено».
      patternAltOptions: [
        ...optionsOf(
          [...new Set(items.map((item) => String(patternAltOf(item) || '')))]
            .filter(Boolean)
        ),
        { value: '', label: 'Не определено' },
      ],
      styleOptions: optionsOf(collectField('style')),
      abcAllOptions: optionsOf(collectField('abcAmongAllCurrent')),
      abcCatOptions: optionsOf(collectField('abcAmongCategoryCurrent')),
    };
  }, [items]);

  // Варианты фильтров по статусам колонок «Реклама»/«AB-тест» — собираются
  // из статусов, присутствующих у артикулов (только режим агрегатов).
  const { adsStatusOptions, abTestStatusOptions } = useMemo(() => {
    if (withBreakdown) {
      return { adsStatusOptions: [], abTestStatusOptions: [] };
    }
    const adsSeen = new Map();
    const abSeen = new Map();
    items.forEach((item) => {
      const ad = item.activeAd;
      const adKey = ad?.id == null ? NONE_STATUS : String(ad.status);
      if (!adsSeen.has(adKey)) {
        adsSeen.set(adKey, {
          value: adKey,
          label:
            adKey === NONE_STATUS
              ? 'Нет данных'
              : getStatusMeta(Number(ad.status)).label,
        });
      }
      const info = item.abTestInfo;
      const abKey = info?.hasAbTestData
        ? String(info.lastAbTestStatus)
        : NONE_STATUS;
      if (!abSeen.has(abKey)) {
        abSeen.set(abKey, {
          value: abKey,
          label:
            abKey === NONE_STATUS
              ? 'Нет данных'
              : getAbTestStatus(info.lastAbTestStatus)?.label || 'Нет данных',
        });
      }
    });
    const sorted = (map) =>
      [...map.values()].sort((a, b) =>
        a.label.localeCompare(b.label, 'ru', { sensitivity: 'base' })
      );
    return {
      adsStatusOptions: sorted(adsSeen),
      abTestStatusOptions: sorted(abSeen),
    };
  }, [items, withBreakdown]);

  const filteredItems = useMemo(() => {
    const matches = (list, values) =>
      values.length === 0 ||
      values.some(
        (v) => list.includes(v) || String(list).split(',').includes(v)
      );
    return items.filter((item) => {
      if (!matchesQuery(item, searchQuery)) return false;
      if (!matches(item.mainTags || [], filterMainTags)) return false;
      if (!matches(item.clothTags || [], filterClothTags)) return false;
      if (!matches(item.otherTags || [], filterOtherTags)) return false;
      if (
        filterCategory.length > 0 &&
        !filterCategory.includes(String(item.category))
      )
        return false;
      if (
        filterPattern.length > 0 &&
        !filterPattern.some(
          (p) => (p === '' ? !item.pattern : p === String(item.pattern))
        )
      )
        return false;
      if (
        filterPatternAlt.length > 0 &&
        !filterPatternAlt.some(
          (p) =>
            p === '' ? !patternAltOf(item) : p === String(patternAltOf(item))
        )
      )
        return false;
      if (filterStyle.length > 0 && !filterStyle.includes(String(item.style)))
        return false;
      if (
        filterAbcAll.length > 0 &&
        !filterAbcAll.includes(String(item.abcAmongAllCurrent))
      )
        return false;
      if (
        filterAbcCat.length > 0 &&
        !filterAbcCat.includes(String(item.abcAmongCategoryCurrent))
      )
        return false;
      if (!matchesAllColumnFilters(item, columnFilters, withBreakdown)) return false;
      // Фильтры по статусам РК/AB-теста действуют только в режиме агрегатов.
      if (
        filterAdsStatus.length > 0 &&
        !filterAdsStatus.includes(
          item.activeAd?.id == null ? NONE_STATUS : String(item.activeAd.status)
        )
      )
        return false;
      if (
        filterAbTestStatus.length > 0 &&
        !filterAbTestStatus.includes(
          item.abTestInfo?.hasAbTestData
            ? String(item.abTestInfo.lastAbTestStatus)
            : NONE_STATUS
        )
      )
        return false;
      // Дата старта продаж внутри выбранного диапазона (включительно);
      // артикулы без даты при активном фильтре отсекаются.
      if (filterStartSale) {
        const d = String(item.startOfRealizationDate || '');
        if (
          !d ||
          d < filterStartSale.startDate ||
          d > filterStartSale.endDate
        )
          return false;
      }
      return true;
    });
  }, [
    items,
    searchQuery,
    filterMainTags,
    filterClothTags,
    filterOtherTags,
    filterCategory,
    filterPattern,
    filterPatternAlt,
    filterStyle,
    filterAbcAll,
    filterAbcCat,
    columnFilters,
    filterStartSale,
    withBreakdown,
    filterAdsStatus,
    filterAbTestStatus,
  ]);

  // Сортировка по одному выбранному полю.
  const sortedItems = useMemo(() => {
    if (!sortValue) return filteredItems;
    const [field, dir] = sortValue.split(':');
    const mul = dir === 'desc' ? -1 : 1;
    const isDateField = field === 'startOfRealizationDate';
    return [...filteredItems].sort((a, b) => {
      if (isDateField) {
        const va = String(a[field] || '');
        const vb = String(b[field] || '');
        if (va === vb) return 0;
        if (!va) return 1;
        if (!vb) return -1;
        return (va < vb ? -1 : 1) * mul;
      }
      return ((Number(a[field]) || 0) - (Number(b[field]) || 0)) * mul;
    });
  }, [filteredItems, sortValue]);

  // Выставляет кликнутый тег в соответствующий фильтр-список.
  const tagFilterSetters = {
    main: setFilterMainTags,
    cloth: setFilterClothTags,
    others: setFilterOtherTags,
  };
  const handleTagFilter = (tag, type) => {
    const setter = tagFilterSetters[type];
    if (!setter) return;
    setter((prev) => (prev.includes(tag) ? prev : [...prev, tag]));
  };

  // Убирает удалённые теги из выбранных значений фильтров по тегам.
  const handleTagsRemoved = (removed) => {
    const namesByType = { main: [], cloth: [], others: [] };
    removed.forEach(({ tag_name, type }) => {
      if (namesByType[type]) namesByType[type].push(String(tag_name));
    });
    const drop = (prev, list) =>
      list.length ? prev.filter((t) => !list.includes(String(t))) : prev;
    setFilterMainTags((prev) => drop(prev, namesByType.main));
    setFilterClothTags((prev) => drop(prev, namesByType.cloth));
    setFilterOtherTags((prev) => drop(prev, namesByType.others));
  };

  // Выставляет категорию в фильтр «Категория» (добавляет, если ещё не выбран).
  const handleCategoryFilter = (category) => {
    setFilterCategory((prev) =>
      prev.includes(String(category)) ? prev : [...prev, String(category)]
    );
  };

  // Выставляет лекало в фильтр «Лекало» (добавляет, если ещё не выбран).
  const handlePatternFilter = (pattern) => {
    setFilterPattern((prev) =>
      prev.includes(String(pattern)) ? prev : [...prev, String(pattern)]
    );
  };

  // Выставляет значение ABC-плашки в соответствующий фильтр (бренд/категория).
  const handleAbcFilter = (field) => (value) => {
    const setter = field === 'abcAmongAllCurrent' ? setFilterAbcAll : setFilterAbcCat;
    setter((prev) =>
      prev.includes(String(value)) ? prev : [...prev, String(value)]
    );
  };

  // Сброс всех выбранных фильтров (сортировку не трогаем).
  const handleResetFilters = () => {
    setSearchQuery('');
    setSearchResetKey((n) => n + 1);
    setFilterMainTags([]);
    setFilterClothTags([]);
    setFilterOtherTags([]);
    setFilterCategory([]);
    setFilterPattern([]);
    setFilterPatternAlt([]);
    setFilterStyle([]);
    setFilterAbcAll([]);
    setFilterAbcCat([]);
    setFilterAdsStatus([]);
    setFilterAbTestStatus([]);
    setColumnFilters({});
    setFilterStartSale(null);
  };

  // Применение/снятие числового фильтра колонки из её заголовка.
  const handleColumnFilter = (columnId, filter) =>
    setColumnFilters((prev) => ({ ...prev, [columnId]: filter }));

  // Хелперы выгрузки Excel.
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

  // Выгрузка данных в Excel. Для каждого артикула создаётся строка на каждую
  // дату диапазона; поля-словари {дата: значение} берут значение за дату,
  // остальные — дублируются. Поля с тегами выводятся списком через запятую.
  const exportSkusToExcel = async (list) => {
    // Даём React отрисовать состояние «Формирование отчёта…» до начала
    // тяжёлой сборки: без этого yield весь синхронный код ниже блокирует
    // поток раньше, чем браузер успеет показать спиннер.
    await new Promise((resolve) => setTimeout(resolve, 0));

      // Порядок колонок выгрузки. value — функция (item, date) => ячейка.
      // daily: true — значение зависит от даты; остальные колонки считаются
      // один раз на артикул и дублируются во все строки-даты.
      // Набор колонок зависит от режима: в агрегатах нет разбивки FBS/FBW,
      // дневных кликов/корзин и ABC по дням — CR приходят готовыми рядами,
      // ABC берём из текущих значений.
      const COLUMNS = withBreakdown
      ? [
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
      ]
      : [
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
      const DAILY_FIELDS = withBreakdown
      ? [
        'ordersFbw', 'ordersFbs', 'salesFbw', 'salesFbs', 'stocksFbw',
        'stocksFbs', 'totalEbitdaFbw', 'totalEbitdaFbs', 'price', 'ebitda',
        'adsCosts', 'buyoutPercent', 'clicks', 'addingsToCart',
        'abcAmongAll', 'abcAmongCategory', 'cpo', 'cps',
      ]
      : [
        'orders', 'sales', 'stocks', 'totalEbitda', 'price', 'ebitda',
        'adsCosts', 'buyoutPercent', 'clickToCartCR', 'cartToOrderCR',
        'clickToOrderCR', 'cpo', 'cps',
      ];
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

  // Выбор в модалке экспорта: все данные или отфильтрованные артикулы.
  // «Все данные» берём из стора, если режим и диапазон совпадают (их показывает
  // таблица) — повторный запрос к API не нужен.
  const handleExportChoice = async (scope) => {
    setExportState('loading');
    try {
      const rangeKey = `${withBreakdown ? 'split' : 'total'}::${dateRange.startDate}::${dateRange.endDate}`;
      const list =
        scope === 'filtered'
          ? filteredItems
          : loadedRangeKey === rangeKey && items.length > 0
          ? items
          : withBreakdown
          ? await fetchSkusMetricsRaw(dateRange)
          : await fetchSkusMetricsTotalRaw(dateRange);
      if (!Array.isArray(list) || list.length === 0) {
        setExportState(null);
        return;
      }
      await exportSkusToExcel(list);
      setExportState('success');
      // Через полторы секунды закрываем модалку и возвращаем на начальный экран.
      setTimeout(() => setExportState(null), 1500);
    } catch {
      setExportState(null);
    }
  };

  // Выгрузка себестоимостей: один запрос get_db_data/selfprices, результат
  // не храним — сразу строим Excel. На каждый артикул приходит словарь
  // баркодов, поэтому для каждого баркода создаём отдельную строку,
  // а SKU/Артикул/Категория в ней повторяются.
  const handleExportSelfprices = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const list = await fetchSelfpricesRaw();
      if (!Array.isArray(list) || list.length === 0) return;

      const rows = [];
      list.forEach((item) => {
        Object.entries(item.barcodes || {}).forEach(([barcode, prices]) => {
          rows.push({
            'SKU': item.sku,
            'Артикул': item.vendorcode,
            'Категория': item.category,
            'Баркод': barcode,
            'Себестоимость с НДС': prices?.selfpriceWithNds ?? '',
            'Себестоимость без НДС': prices?.selfpriceWithoutNds ?? '',
          });
        });
      });

      const sheet = XLSX.utils.json_to_sheet(rows);
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, 'Себестоимость');
      const today = new Date();
      const dd = String(today.getDate()).padStart(2, '0');
      const mm = String(today.getMonth() + 1).padStart(2, '0');
      const yyyy = today.getFullYear();
      XLSX.writeFile(
        book,
        `Себестоимости_STD_${dd}.${mm}.${yyyy}.xlsx`,
        { compression: true }
      );
    } finally {
      setIsExporting(false);
    }
  };

  if (
    user?.permissions?.is_admin !== true &&
    user?.permissions?.vendorcodes !== true
  ) {
    return (
      <div className={`page ${styles.root}`}>
        <p className={styles.forbidden}>Для доступа не достаточно прав.</p>
      </div>
    );
  }

  return (
    <div className={`page ${styles.root}`}>
      <header className="pageHeader">
        <h1 className="pageTitle">Товары</h1>
        <div className={styles.headerActions}>
          <SwitchFilter
            label="С разбивкой FBS/FBW"
            checked={withBreakdown}
            onChange={handleBreakdownChange}
            disabled={isLoading}
          />
          {user?.permissions?.is_admin === true ||
          user?.permissions?.tags_create === true ? (
            <button
              type="button"
              className={styles.headerBtn}
              onClick={() => setTagsModalOpen(true)}
              disabled={isLoading}
            >
              <FaTag className={styles.headerBtnIcon} />
              Управление тегами
            </button>
          ) : null}
          <button
            type="button"
            className={styles.headerBtn}
            onClick={() => setExportState('choose')}
            disabled={isLoading || exportState !== null}
          >
            <FaFileExcel className={styles.headerBtnIcon} />
            Экспорт
          </button>
          <button
            type="button"
            className={styles.headerBtn}
            onClick={handleExportSelfprices}
            disabled={isExporting || isLoading}
          >
            <FaRubleSign className={styles.headerBtnIcon} />
            Себестоимости
          </button>
          <DateRangePicker
            value={dateRange}
            onChange={setDateRange}
            minDate="2024-07-01"
            maxDate={getDefaultEndDate()}
            disabled={isLoading}
          />
        </div>
      </header>

      {isLoading ? (
        <div className={styles.skeleton}>
          <div className={styles.skeletonFilters}>
            <div className={styles.skeletonActions}>
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={`${styles.skeletonBlock} ${styles.skeletonBtn}`}
                />
              ))}
            </div>
            <span
              className={`${styles.skeletonBlock} ${styles.skeletonDate}`}
            />
            <span
              className={`${styles.skeletonBlock} ${styles.skeletonSearch}`}
            />
            <span
              className={`${styles.skeletonBlock} ${styles.skeletonSort}`}
            />
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <span
                key={i}
                className={`${styles.skeletonBlock} ${styles.skeletonSelect}`}
              />
            ))}
          </div>
          <div className={styles.skeletonTable}>
            <div
              className={`${styles.skeletonBlock} ${styles.skeletonTableBody}`}
            />
          </div>
        </div>
      ) : (
        <div className={styles.content}>
          <div className={styles.filtersRow}>
            {/* Левая часть — кнопки действий и фильтры; при нехватке
                места скроллится по горизонтали. */}
            <div className={styles.filtersLeft}>
              <div className={styles.actionsButtons}>
                <button
                  type="button"
                  className={styles.refreshColsBtn}
                  title="Вернуть скрытые колонки и сбросить порядок"
                  onClick={() => setResetColumns((n) => n + 1)}
                >
                  <IoMdRefreshCircle />
                </button>
                <button
                  type="button"
                  className={styles.resetFiltersBtn}
                  title="Сбросить все фильтры"
                  onClick={handleResetFilters}
                >
                  <MdFilterAltOff />
                </button>
              </div>
              <TagsManagerModal
                open={tagsModalOpen}
                onClose={() => setTagsModalOpen(false)}
                onTagsRemoved={handleTagsRemoved}
                skuList={items.map((it) => String(it.sku))}
              />
              <SearchFilter
                key={searchResetKey}
                placeholder="Поиск по артикулу…"
                onSearch={setSearchQuery}
                disabled={isLoading}
              />
              <DateRangePicker
                value={filterStartSale}
                onChange={setFilterStartSale}
                onClear={() => setFilterStartSale(null)}
                placeholder="Старт продаж"
                disabled={isLoading}
              />
              <DropdownFilter
                title="Категория"
                options={categoryOptions}
                selected={filterCategory}
                onApply={setFilterCategory}
                disabled={isLoading}
              />
              <DropdownFilter
                title="Лекало"
                options={patternOptions}
                selected={filterPattern}
                onApply={setFilterPattern}
                disabled={isLoading}
              />
              <DropdownFilter
                title="Лекало (альт.)"
                options={patternAltOptions}
                selected={filterPatternAlt}
                onApply={setFilterPatternAlt}
                disabled={isLoading}
              />
              <DropdownFilter
                title="Стиль"
                options={styleOptions}
                selected={filterStyle}
                onApply={setFilterStyle}
                disabled={isLoading}
              />
              <DropdownFilter
                title="ABC (бренд)"
                options={abcAllOptions}
                selected={filterAbcAll}
                onApply={setFilterAbcAll}
                disabled={isLoading}
              />
              <DropdownFilter
                title="ABC (кат.)"
                options={abcCatOptions}
                selected={filterAbcCat}
                onApply={setFilterAbcCat}
                disabled={isLoading}
              />
            </div>
            {/* Правая часть — сортировки, прижаты к правому краю
                страницы (под календарём). */}
            <div className={styles.filtersRight}>
              <SortSelect
                options={sortOptions}
                value={sortValue}
                onChange={setSortValue}
                disabled={isLoading}
              />
            </div>
          </div>

          <div className={styles.tableArea}>
            <SkusTable
              items={sortedItems}
              footerItems={filteredItems}
              withBreakdown={withBreakdown}
              onTagFilter={handleTagFilter}
              onCategoryFilter={handleCategoryFilter}
              onPatternFilter={handlePatternFilter}
              onAbcAllFilter={handleAbcFilter('abcAmongAllCurrent')}
              onAbcCategoryFilter={handleAbcFilter('abcAmongCategoryCurrent')}
              columnFilters={columnFilters}
              onColumnFilter={handleColumnFilter}
              tagsFilters={{
                tags: {
                  options: mainTagOptions,
                  selected: filterMainTags,
                  onApply: setFilterMainTags,
                },
                tagsCloth: {
                  options: clothTagOptions,
                  selected: filterClothTags,
                  onApply: setFilterClothTags,
                },
                tagsAdditional: {
                  options: otherTagOptions,
                  selected: filterOtherTags,
                  onApply: setFilterOtherTags,
                },
                // Фильтры по статусам (рендерятся только в режиме агрегатов —
                // колонок activeAd/abTest в режиме разбивки нет).
                activeAd: {
                  options: adsStatusOptions,
                  selected: filterAdsStatus,
                  onApply: setFilterAdsStatus,
                  title: 'Фильтр по статусу РК',
                },
                abTest: {
                  options: abTestStatusOptions,
                  selected: filterAbTestStatus,
                  onApply: setFilterAbTestStatus,
                  title: 'Фильтр по статусу AB-теста',
                },
              }}
              resetTrigger={resetColumns}
            />
            <ExportModal
              state={exportState}
              onClose={() => setExportState(null)}
              onExport={handleExportChoice}
            />
            {isExporting && (
              <div className={styles.exportOverlay}>
                <div className={styles.exportBar}>
                  <span className={styles.exportSpinner} />
                  <span className={styles.exportText}>
                    Формирование отчёта…
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SkusPage;
