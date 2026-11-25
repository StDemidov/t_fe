import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchInvestedAndStocksData,
  selectInvestedAndStocksData,
  selectInvestedAndStocksIsLoading,
} from '../../../entities/dashboard';
import { hostName } from '../../../utils/host';
import { endpoints } from '../../../api/endpoints';
import DonutChart from '../DonutChart/DonutChart';

const InvestedAndStocksWidget = () => {
  const data = useSelector(selectInvestedAndStocksData);
  const isLoading = useSelector(selectInvestedAndStocksIsLoading);
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch(
      fetchInvestedAndStocksData(
        `${hostName}${endpoints.dashboards.investedAndStocks}`
      )
    );
  }, []);

  return (
    <DonutChart
      data={data}
      isLoading={isLoading}
      title="Остатки и замороженные средства"
    />
  );
};

export default InvestedAndStocksWidget;
