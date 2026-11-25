import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchIncomeAndBuyoutData,
  selectDashboardDates,
  selectIncomeAndBuyoutData,
  selectIncomeAndBuyoutIsLoading,
} from '../../../entities/dashboard';
import { hostName } from '../../../utils/host';
import { endpoints } from '../../../api/endpoints';
import DonutChart from '../DonutChart/DonutChart';
import styles from './IncomeAndBuyoutWidget.module.css';

const IncomeAndBuyoutWidget = () => {
  const data = useSelector(selectIncomeAndBuyoutData);
  const dates = useSelector(selectDashboardDates);
  const isLoading = useSelector(selectIncomeAndBuyoutIsLoading);
  const dispatch = useDispatch();

  useEffect(() => {
    if (dates.startDate && dates.endDate) {
      dispatch(
        fetchIncomeAndBuyoutData(
          `${hostName}${endpoints.dashboards.incomeAndBuyout}?start_date=${dates.startDate}&end_date=${dates.endDate}`
        )
      );
    }
  }, [dates]);

  return (
    <div className={styles.row}>
      <div className={styles.chartCell}>
        <DonutChart
          data={data}
          isLoading={isLoading}
          title="Выручка и выкупы"
        />
      </div>
    </div>
  );
};

export default IncomeAndBuyoutWidget;
