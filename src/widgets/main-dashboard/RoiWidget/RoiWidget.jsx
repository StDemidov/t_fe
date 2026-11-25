import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchRoiByCategory,
  selectDashboardDates,
  selectRoiData,
  selectRoiIsLoading,
} from '../../../entities/dashboard';
import { hostName } from '../../../utils/host';
import { endpoints } from '../../../api/endpoints';
import RoiChart from '../RoiChart/RoiChart';

const RoiWidget = () => {
  const data = useSelector(selectRoiData);
  const dates = useSelector(selectDashboardDates);
  const isLoading = useSelector(selectRoiIsLoading);
  const dispatch = useDispatch();

  useEffect(() => {
    if (dates.startDate && dates.endDate) {
      dispatch(
        fetchRoiByCategory(
          `${hostName}${endpoints.dashboards.roiByCategories}?start_date=${dates.startDate}&end_date=${dates.endDate}`
        )
      );
    }
  }, [dates]);

  return <RoiChart data={data} isLoading={isLoading} title="ROI по категориям" />;
};

export default RoiWidget;
