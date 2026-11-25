import { useDispatch, useSelector } from 'react-redux';

import {
  selectDashboardDates,
  setDashboardDates,
} from '../../entities/dashboard';
import { getDefaultEndDate } from '../../entities/sku-metrics/api/fetchSkusMetrics';
import { DateRangePicker } from '../../shared/ui';
import '../../app/styles/global.css';
import IncomeAndBuyoutWidget from '../../widgets/main-dashboard/IncomeAndBuyoutWidget/IncomeAndBuyoutWidget';
import InvestedAndStocksWidget from '../../widgets/main-dashboard/InvestedAndStocksWidget/InvestedAndStocksWidget';
import RoiWidget from '../../widgets/main-dashboard/RoiWidget/RoiWidget';
import AdsWidget from '../../widgets/main-dashboard/AdsWidget/AdsWidget';
import TopItemsWidget from '../../widgets/main-dashboard/TopItemsWidget/TopItemsWidget';
import styles from './MainDashboardPage.module.css';

const MainDashboardPage = () => {
  const dates = useSelector(selectDashboardDates);
  const dispatch = useDispatch();

  return (
    <section className={styles.section}>
      <header className={`pageHeader ${styles.header}`}>
        <h1 className="pageTitle">Главная</h1>
        <DateRangePicker
          value={dates}
          onChange={(range) => dispatch(setDashboardDates(range))}
          minDate="2024-07-01"
          maxDate={getDefaultEndDate()}
        />
      </header>

      {/* ── Верхний ряд: [Donut «Выручка и выкупы» | Donut «Остатки»] ── */}
      <div className={styles.dashboardRow}>
        <div className={styles.chartCell}>
          <IncomeAndBuyoutWidget />
        </div>

        <div className={styles.chartCell}>
          <InvestedAndStocksWidget />
        </div>
      </div>

      {/* ── Нижний ряд: [ROI | Реклама] ── */}
      <div className={styles.bottomRow}>
        <div className={styles.bottomCell}>
          <RoiWidget />
        </div>
        <div className={styles.bottomCell}>
          <AdsWidget />
        </div>
      </div>

      {/* ── Таблица топ-артикулов — на всю ширину ── */}
      <div className={styles.tableRow}>
        <TopItemsWidget />
      </div>
    </section>
  );
};

export default MainDashboardPage;
