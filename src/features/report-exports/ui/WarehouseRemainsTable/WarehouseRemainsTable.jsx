import { useEffect, useMemo, useState } from 'react';
import { FaDownload, FaFileExcel } from 'react-icons/fa';

import { apiClient, endpoints } from '../../../../api';
import { DateRangePicker } from '../../../../shared/ui';
import styles from './WarehouseRemainsTable.module.css';

/** Локальная дата YYYY-MM-DD со сдвигом на days назад от base. */
const shiftDays = (base, days) => {
  const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() - days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/** Отображение даты создания: 'дд.мм.гггг чч:мм'. */
const formatDateTime = (iso) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${d}.${m}.${date.getFullYear()} ${hh}:${mm}`;
};

/** Имя файла — последний сегмент URL. */
const fileNameOf = (url) => {
  const name = String(url || '').split('/').pop();
  return name || 'report.xlsx';
};

/** Русская плюрализация: 1 файл, 2 файла, 5 файлов. */
const pluralFiles = (n) => {
  const mod100 = n % 100;
  const mod10 = n % 10;
  if (mod100 >= 11 && mod100 <= 14) return 'файлов';
  if (mod10 === 1) return 'файл';
  if (mod10 >= 2 && mod10 <= 4) return 'файла';
  return 'файлов';
};

/**
 * Таблица отчётов по остаткам на складах WB.
 *
 * Список забирается одним GET-запросом при монтировании, сортируется от
 * свежего к старому. Фильтр по дате формирования — по умолчанию последний
 * месяц; сброс фильтра показывает все отчёты. Имя файла — ссылка
 * на скачивание xlsx-файла, который вернул бэкенд.
 */
const WarehouseRemainsTable = () => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  // По умолчанию — последний месяц; null = без фильтра (все отчёты).
  const [dateRange, setDateRange] = useState(() => ({
    startDate: shiftDays(new Date(), 30),
    endDate: shiftDays(new Date(), 0),
  }));

  useEffect(() => {
    let cancelled = false;
    apiClient
      .get(endpoints.reportExports.warehouseRemainsReports)
      .then((response) => {
        if (cancelled) return;
        setReports(Array.isArray(response.data) ? response.data : []);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError(true);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleReports = useMemo(() => {
    const filtered = reports.filter((report) => {
      if (!dateRange) return true;
      const day = String(report.creation_datetime || '').slice(0, 10);
      if (!day) return false;
      return day >= dateRange.startDate && day <= dateRange.endDate;
    });
    // От самого свежего к самому старому.
    return [...filtered].sort((a, b) =>
      String(b.creation_datetime || '').localeCompare(
        String(a.creation_datetime || '')
      )
    );
  }, [reports, dateRange]);

  return (
    <section className={`card ${styles.root}`}>
      <div className={styles.headerRow}>
        <div className={styles.headerTexts}>
          <h2 className={styles.title}>Отчеты по остаткам на складах</h2>
          <p className={styles.subtitle}>
            {visibleReports.length} {pluralFiles(visibleReports.length)} за
            выбранный период
          </p>
        </div>
        <span className={styles.xlsxChip}>
          <FaFileExcel className={styles.chipIcon} />
          XLSX
        </span>
      </div>

      <div className={styles.picker}>
        <DateRangePicker
          value={dateRange}
          onChange={setDateRange}
          onClear={() => setDateRange(null)}
          placeholder="Все даты"
          disabled={loading}
          triggerClassName={styles.pickerTrigger}
        />
      </div>

      {loading ? (
        <div className={styles.stateBox}>Загрузка списка отчётов…</div>
      ) : error ? (
        <div className={styles.stateBox}>
          Не удалось загрузить список отчётов. Обновите страницу.
        </div>
      ) : visibleReports.length === 0 ? (
        <div className={styles.stateBox}>
          За выбранный период отчётов нет.
        </div>
      ) : (
        <div className={styles.tableScroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.th}>Файл</th>
                <th className={`${styles.th} ${styles.thDate}`}>
                  Сформирован
                </th>
                <th className={`${styles.th} ${styles.thAction}`} />
              </tr>
            </thead>
            <tbody>
              {visibleReports.map((report) => (
                <tr key={report.id} className={styles.row}>
                  <td className={styles.td}>
                    <span className={styles.fileName}>
                      <FaFileExcel className={styles.fileIcon} />
                      {fileNameOf(report.url)}
                    </span>
                  </td>
                  <td className={`${styles.td} ${styles.tdDate}`}>
                    {formatDateTime(report.creation_datetime)}
                  </td>
                  <td className={`${styles.td} ${styles.tdAction}`}>
                    <a
                      className={styles.downloadBtn}
                      href={report.url}
                      download
                      target="_blank"
                      rel="noreferrer"
                      title="Скачать отчёт"
                    >
                      <FaDownload />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

export default WarehouseRemainsTable;
