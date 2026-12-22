import { FaBarcode, FaFileAlt, FaRubleSign, FaTag } from 'react-icons/fa';

import { endpoints } from '../../api';
import {
  ExportCard,
  WarehouseRemainsTable,
  downloadSelfpricesXlsx,
} from '../../features/report-exports';
import '../../app/styles/global.css';
import styles from './ReportExportsPage.module.css';

/** Доступные выгрузки: кнопка запускает GET-запрос, ответ скачивается файлом. */
const EXPORTS = [
  {
    id: 'barcodeInfo',
    title: 'Баркоды',
    description: 'Сведения о товарах по баркодам.',
    endpoint: endpoints.reportExports.barcodeInfo,
    filename: 'barcode_info.json',
    icon: FaBarcode,
    tint: 'purple',
  },
  {
    id: 'mapSridFbsFbw',
    title: 'SRID заказов',
    description: 'Схема FBS или FBW по SRID заказа.',
    endpoint: endpoints.reportExports.mapSridFbsFbw,
    filename: 'map_srid_fbs_fbw.json',
    icon: FaFileAlt,
    tint: 'blue',
    // Тяжёлая выгрузка — имитация прогресса ползёт вдвое медленнее.
    tempoFactor: 2,
  },
  {
    id: 'skuSizeBarcodes',
    title: 'SKU с размерами',
    description: 'Баркоды по артикулам и размерам.',
    endpoint: endpoints.reportExports.skuSizeBarcodes,
    filename: 'sku_size_barcodes.json',
    icon: FaTag,
    tint: 'green',
  },
  {
    id: 'selfprices',
    title: 'Себестоимости',
    description: 'Себестоимость артикулов по баркодам.',
    endpoint: endpoints.skusMetrics.getSelfprices,
    icon: FaRubleSign,
    tint: 'amber',
    format: 'xlsx',
    // Ответ — json, Excel собираем на клиенте при скачивании.
    onDownload: downloadSelfpricesXlsx,
  },
];

/**
 * Вспомогательные выгрузки для отчета по реализации.
 * Каждая карточка — отдельный запрос к БД: во время запроса показываем
 * полосу прогресса, после ответа — кнопку скачивания файла.
 * Справа — готовые отчёты по остаткам на складах.
 */
const ReportExportsPage = () => {
  return (
    <div className="page">
      <header className="pageHeader">
        <h1 className="pageTitle">Вспомогательные выгрузки для отчета по реализации</h1>
      </header>

      <div className={styles.layout}>
        <div className={styles.grid}>
          {EXPORTS.map((item) => (
            <ExportCard
              key={item.id}
              title={item.title}
              description={item.description}
              endpoint={item.endpoint}
              filename={item.filename}
              buttonText="Сформировать выгрузку"
              tempoFactor={item.tempoFactor}
              icon={item.icon}
              tint={item.tint}
              format={item.format}
              onDownload={item.onDownload}
            />
          ))}
        </div>

        <WarehouseRemainsTable />
      </div>
    </div>
  );
};

export default ReportExportsPage;
