import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { IoMdRefreshCircle } from 'react-icons/io';
import { MdFilterAltOff } from 'react-icons/md';
import { FaFileExcel, FaRubleSign, FaTag } from 'react-icons/fa';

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
} from '../../entities/sku-metrics/api/fetchSkusMetrics';
import { fetchTags } from '../../entities/tags';

import '../../app/styles/global.css';
import { SkusTable } from '../../widgets/skus-table';
import { matchesAllColumnFilters } from '../../widgets/skus-table/columnFilters';
import { getStatusMeta } from '../../widgets/promo/PromoTable/statuses';
import { getAbTestStatus } from '../../widgets/ab-tests/lib/abTestStatuses';
import { exportSkusToExcel, exportSelfprices } from '../../features/skus-export';
import { readStorage, writeStorage } from '../../shared/lib';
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

/** Ключ localStorage для состояния страницы (фильтры, поиск, сортировка, даты). */
const STATE_STORAGE_KEY = 'skusPage.state';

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

  // Сохранённое состояние страницы (читается один раз при маунте).
  const [savedState] = useState(() => readStorage(STATE_STORAGE_KEY) || {});

  const [searchQuery, setSearchQuery] = useState(savedState.searchQuery ?? '');
  const [filterMainTags, setFilterMainTags] = useState(savedState.filterMainTags ?? []);
  const [filterClothTags, setFilterClothTags] = useState(savedState.filterClothTags ?? []);
  const [filterOtherTags, setFilterOtherTags] = useState(savedState.filterOtherTags ?? []);
  const [filterCategory, setFilterCategory] = useState(savedState.filterCategory ?? []);
  const [filterPattern, setFilterPattern] = useState(savedState.filterPattern ?? []);
  const [filterPatternAlt, setFilterPatternAlt] = useState(savedState.filterPatternAlt ?? []);
  const [filterStyle, setFilterStyle] = useState(savedState.filterStyle ?? []);
  const [filterAbcAll, setFilterAbcAll] = useState(savedState.filterAbcAll ?? []);
  const [filterAbcCat, setFilterAbcCat] = useState(savedState.filterAbcCat ?? []);
  // Фильтры по статусам колонок «Реклама» и «AB-тест» (режим агрегатов).
  const [filterAdsStatus, setFilterAdsStatus] = useState(savedState.filterAdsStatus ?? []);
  const [filterAbTestStatus, setFilterAbTestStatus] = useState(savedState.filterAbTestStatus ?? []);
  // Числовые фильтры колонок таблицы: { [columnId]: фильтр | null }.
  const [columnFilters, setColumnFilters] = useState(savedState.columnFilters ?? {});
  // Фильтр по дате старта продаж (null — не задан): { startDate, endDate }.
  const [filterStartSale, setFilterStartSale] = useState(savedState.filterStartSale ?? null);
  const [sortValue, setSortValue] = useState(savedState.sortValue ?? 'ebitdaDay:desc');
  // Режим таблицы: true — разбивка FBW/FBS (/skus_metrics),
  // false — агрегаты без разбивки (/skus_metrics_total). По умолчанию выключен,
  // выбор сохраняется в localStorage.
  const [withBreakdown, setWithBreakdown] = useState(
    () => readStorage(BREAKDOWN_STORAGE_KEY) === true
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
    if (
      savedState.dateRange &&
      /^\d{4}-\d{2}-\d{2}$/.test(savedState.dateRange.startDate) &&
      /^\d{4}-\d{2}-\d{2}$/.test(savedState.dateRange.endDate)
    ) {
      return savedState.dateRange;
    }
    const endDate = getDefaultEndDate();
    return { startDate: getDefaultStartDate(endDate), endDate };
  });

  // Сохраняем состояние страницы — при перезагрузке/возврате всё восстановится.
  useEffect(() => {
    writeStorage(STATE_STORAGE_KEY, {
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
      filterAdsStatus,
      filterAbTestStatus,
      columnFilters,
      filterStartSale,
      sortValue,
      dateRange,
    });
  }, [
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
    filterAdsStatus,
    filterAbTestStatus,
    columnFilters,
    filterStartSale,
    sortValue,
    dateRange,
  ]);

  useEffect(() => {
    dispatch(fetchSkusMetrics({ ...dateRange, withBreakdown }));
  }, [dispatch, dateRange, withBreakdown]);

  // Переключение режима разбивки FBW/FBS: сохраняем выбор и сбрасываем
  // сортировку и числовые фильтры колонок — они могли ссылаться на поля
  // FBS/FBW, которых нет в другом режиме. Остальные фильтры сохраняются.
  const handleBreakdownChange = (next) => {
    writeStorage(BREAKDOWN_STORAGE_KEY, next);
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
      await exportSkusToExcel(list, { withBreakdown, dateRange });
      setExportState('success');
      // Через полторы секунды закрываем модалку и возвращаем на начальный экран.
      setTimeout(() => setExportState(null), 1500);
    } catch {
      setExportState(null);
    }
  };

  // Выгрузка себестоимостей: логика в features/skus-export.
  const handleExportSelfprices = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      await exportSelfprices();
    } finally {
      setIsExporting(false);
    }
  };

  // Счётчик активных фильтров: непустые списки + поиск + фильтр даты старта
  // + числовые фильтры колонок. Нужен для бейджа на кнопке сброса.
  const activeFiltersCount =
    (searchQuery ? 1 : 0) +
    [
      filterMainTags,
      filterClothTags,
      filterOtherTags,
      filterCategory,
      filterPattern,
      filterPatternAlt,
      filterStyle,
      filterAbcAll,
      filterAbcCat,
      filterAdsStatus,
      filterAbTestStatus,
    ].reduce((n, list) => n + (list.length > 0 ? 1 : 0), 0) +
    Object.values(columnFilters).filter(Boolean).length +
    (filterStartSale ? 1 : 0);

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

      {/* Полный скелетон — только при первой загрузке, когда данных ещё нет.
          При повторных запросах (смена дат/режима) таблица остаётся на месте,
          а сверху показываем тонкую полосу обновления. */}
      {isLoading && items.length === 0 ? (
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
          {isLoading && (
            <div className={styles.refetchBar}>
              <div className={styles.refetchBarInner} />
            </div>
          )}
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
                  {activeFiltersCount > 0 && (
                    <span className={styles.filtersBadge}>
                      {activeFiltersCount}
                    </span>
                  )}
                </button>
                {filteredItems.length !== items.length && (
                  <span className={styles.foundCounter}>
                    Найдено {filteredItems.length} из {items.length}
                  </span>
                )}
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
                active={Boolean(searchQuery)}
              />
              <DateRangePicker
                value={filterStartSale}
                onChange={setFilterStartSale}
                onClear={() => setFilterStartSale(null)}
                placeholder="Старт продаж"
                disabled={isLoading}
                active={Boolean(filterStartSale)}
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
