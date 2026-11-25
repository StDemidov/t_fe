import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchTopItems,
  selectDashboardDates,
  selectTopItemsData,
  selectTopItemsIsLoading,
} from '../../../entities/dashboard';
import { hostName } from '../../../utils/host';
import { endpoints } from '../../../api/endpoints';
import TopItemsTable from '../TopItemsTable/TopItemsTable';

// Таблица ждёт endDate Date-объектом: подписи дат строит от него.
const toDate = (str) => (str ? new Date(`${str}T00:00:00`) : null);

const TopItemsWidget = () => {
  const data = useSelector(selectTopItemsData);
  const dates = useSelector(selectDashboardDates);
  const isLoading = useSelector(selectTopItemsIsLoading);
  const dispatch = useDispatch();

  useEffect(() => {
    if (dates.startDate && dates.endDate) {
      dispatch(
        fetchTopItems(
          `${hostName}${endpoints.dashboards.topItems}?start_date=${dates.startDate}&end_date=${dates.endDate}`
        )
      );
    }
  }, [dates]);

  return (
    <TopItemsTable
      data={data}
      endDate={toDate(dates.endDate)}
      isLoading={isLoading}
    />
  );
};

export default TopItemsWidget;
