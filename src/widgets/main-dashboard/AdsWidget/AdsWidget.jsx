import { useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchAdsData,
  selectAdsStatsData,
  selectAdsStatsIsLoading,
  selectDashboardDates,
  selectDashboardCategory,
  setDashboardCategory,
} from '../../../entities/dashboard';
import { hostName } from '../../../utils/host';
import { endpoints } from '../../../api/endpoints';
import AdsChart from '../AdsChart/AdsChart';
import CategoryFilter from '../CategoryFilter/CategoryFilter';

// AdsChart ждёт Date-объекты: даты подписей генерит сам от endDate.
const toDate = (str) => (str ? new Date(`${str}T00:00:00`) : null);

const AdsWidget = () => {
  const data = useSelector(selectAdsStatsData);
  const dates = useSelector(selectDashboardDates);
  const isLoading = useSelector(selectAdsStatsIsLoading);
  const category = useSelector(selectDashboardCategory);
  const dispatch = useDispatch();

  useEffect(() => {
    if (dates.startDate && dates.endDate) {
      dispatch(
        fetchAdsData(
          `${hostName}${endpoints.dashboards.adsCostsCpoAndCps}?start_date=${dates.startDate}&end_date=${dates.endDate}`
        )
      );
    }
  }, [dates]);

  // Все категории кроме "Всего", по алфавиту
  const categories = useMemo(
    () =>
      Object.keys(data)
        .filter((k) => k !== 'Всего')
        .sort((a, b) => a.localeCompare(b, 'ru')),
    [data]
  );

  // '' → показываем "Всего"
  const activeKey = category || 'Всего';
  const chartData = data[activeKey] ?? {};

  const filterSlot = (
    <CategoryFilter
      categories={categories}
      value={category}
      onChange={(val) => dispatch(setDashboardCategory(val))}
    />
  );

  return (
    <AdsChart
      data={chartData}
      isLoading={isLoading}
      title={`Рек. расходы, CPO и CPS${category ? ` — ${category}` : ''}`}
      startDate={toDate(dates.startDate)}
      endDate={toDate(dates.endDate)}
      filterSlot={filterSlot}
    />
  );
};

export default AdsWidget;
