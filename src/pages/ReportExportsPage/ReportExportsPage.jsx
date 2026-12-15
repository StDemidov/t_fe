import { endpoints } from '../../api';
import { ExportCard } from '../../features/report-exports';
import '../../app/styles/global.css';
import styles from './ReportExportsPage.module.css';

/** Доступные выгрузки: кнопка запускает GET-запрос, ответ скачивается как json. */
const EXPORTS = [
  {
    id: 'barcodeInfo',
    title: 'Баркоды',
    description: 'Сведения о товарах по баркодам.',
    endpoint: endpoints.reportExports.barcodeInfo,
    filename: 'barcode_info.json',
  },
  {
    id: 'mapSridFbsFbw',
    title: 'SRID заказов',
    description: 'Схема FBS или FBW по SRID заказа.',
    endpoint: endpoints.reportExports.mapSridFbsFbw,
    filename: 'map_srid_fbs_fbw.json',
    // Тяжёлая выгрузка — имитация прогресса ползёт вдвое медленнее.
    tempoFactor: 2,
  },
  {
    id: 'skuSizeBarcodes',
    title: 'SKU с размерами',
    description: 'Баркоды по артикулам и размерам.',
    endpoint: endpoints.reportExports.skuSizeBarcodes,
    filename: 'sku_size_barcodes.json',
  },
];

/**
 * Вспомогательные выгрузки для отчета по реализации.
 * Каждая карточка — отдельный запрос к БД: во время запроса показываем
 * полосу прогресса, после ответа — кнопку скачивания json-файла.
 */
const ReportExportsPage = () => {
  return (
    <div className="page">
      <header className="pageHeader">
        <h1 className="pageTitle">Вспомогательные выгрузки для отчета по реализации</h1>
      </header>

      <div className={`card ${styles.info}`}>
        <p className={styles.infoText}>
          Выгрузка данных из БД для сведения отчетов. Нажмите кнопку нужной
          выгрузки — запрос может занять некоторое время. Когда данные будут
          готовы, появится кнопка скачивания: файл сохраняется в формате JSON
          в том виде, в каком его вернул бэкенд.
        </p>
      </div>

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
          />
        ))}
      </div>
    </div>
  );
};

export default ReportExportsPage;
