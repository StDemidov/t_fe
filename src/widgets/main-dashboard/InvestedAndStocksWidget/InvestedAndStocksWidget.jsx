import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchInvestedAndStocksData,
  selectInvestedAndStocksData,
  selectInvestedAndStocksIsLoading,
} from '../../../entities/dashboard';
import { hostName } from '../../../utils/host';
import { endpoints } from '../../../api/endpoints';
import { DropdownFilter } from '../../../shared/ui';
import DonutChart from '../DonutChart/DonutChart';

// Слагаемые, из которых складывается сумма на графике
const PART_OPTIONS = [
  { value: 'warehouse', label: 'Склад' },
  { value: 'toWarehouse', label: 'В пути на склад' },
  { value: 'toClient', label: 'В пути к клиенту (с учетом % выкупа)' },
];
const ALL_PARTS = PART_OPTIONS.map((p) => p.value);

// Суммируем выбранные слагаемые: деньги -> invested, штуки -> stocks
const sumParts = (src, selected) => ({
  invested:
    (selected.includes('warehouse') ? src?.invested ?? 0 : 0) +
    (selected.includes('toWarehouse') ? src?.investedOnWayToWarehouse ?? 0 : 0) +
    (selected.includes('toClient') ? src?.investedOnWayToClientWithBuyout ?? 0 : 0),
  stocks:
    (selected.includes('warehouse') ? src?.stocks ?? 0 : 0) +
    (selected.includes('toWarehouse') ? src?.quantityOnWayToWarehouse ?? 0 : 0) +
    (selected.includes('toClient') ? src?.quantityOnWayToClientWithBuyout ?? 0 : 0),
});

const InvestedAndStocksWidget = () => {
  const data = useSelector(selectInvestedAndStocksData);
  const isLoading = useSelector(selectInvestedAndStocksIsLoading);
  const dispatch = useDispatch();
  const [selectedParts, setSelectedParts] = useState(ALL_PARTS);

  useEffect(() => {
    dispatch(
      fetchInvestedAndStocksData(
        `${hostName}${endpoints.dashboards.investedAndStocks}`
      )
    );
  }, []);

  const chartData = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(data).map(([name, v]) => [
          name,
          sumParts(v, selectedParts),
        ])
      ),
    [data, selectedParts]
  );

  return (
    <DonutChart
      data={chartData}
      isLoading={isLoading}
      title="Остатки и замороженные средства"
      headerExtra={
        <DropdownFilter
          title="Состав суммы"
          options={PART_OPTIONS}
          selected={selectedParts}
          onApply={(values) => {
            // Пустой выбор не применяем — графику нужно хотя бы одно слагаемое
            if (values.length > 0) setSelectedParts(values);
          }}
        />
      }
    />
  );
};

export default InvestedAndStocksWidget;
