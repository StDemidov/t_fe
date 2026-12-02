import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSelector } from 'react-redux';
import {
  FaCheck,
  FaCheckCircle,
  FaFileExcel,
  FaFileUpload,
  FaTimes,
  FaTimesCircle,
} from 'react-icons/fa';
import * as XLSX from 'xlsx';

import { selectUser } from '../../redux/slices/authSlice';
import { fetchPatterns, updatePatternAltNames } from '../../entities/patterns';
import { SearchFilter } from '../../shared/ui';
import '../../app/styles/global.css';
import styles from './PatternsPage.module.css';

/** Колонки шаблона Excel: лекало и новое альтернативное название. */
const TEMPLATE_HEADERS = ['Лекало', 'Альтернативное название'];

/** Текущее значение altName строки: черновик, если есть, иначе значение с бекенда. */
const valueOf = (row, drafts) =>
  drafts[row.id] !== undefined ? drafts[row.id] : String(row.altName ?? '');

/**
 * Управление лекалами: таблица «лекало → альтернативное название».
 *
 * Альтернативные названия редактируются в инпутах таблицы или массово
 * загружаются из Excel (шаблон: колонки «Лекало» и «Альтернативное название»).
 * Изменения накапливаются в черновиках и уходят одним PATCH-запросом
 * по кнопке «Применить изменения» (активна, только пока есть правки).
 * Поиск по названию лекала/альтернативному названию запускается по Enter.
 */
const PatternsPage = () => {
  const user = useSelector(selectUser);

  const [rows, setRows] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  // Черновики правок: { [id]: новое altName }. После успешного PATCH очищаются.
  const [drafts, setDrafts] = useState({});
  // Состояние окна применения изменений: null (закрыто) | 'loading' | 'success' | 'error'.
  const [applyState, setApplyState] = useState(null);
  // Строка поиска: применяется только по Enter/клику на лупу.
  const [search, setSearch] = useState('');
  // Тосты: успех слева внизу, ошибка справа. Появляются и уползают сами.
  const [toast, setToast] = useState(null);
  const [toastVisible, setToastVisible] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    fetchPatterns()
      .then((list) => {
        if (cancelled) return;
        // Сортируем по названию лекала один раз при загрузке.
        setRows(
          [...list].sort((a, b) =>
            String(a.name ?? '').localeCompare(String(b.name ?? ''), 'ru', {
              sensitivity: 'base',
            })
          )
        );
        setLoadError(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Показ тоста: выплывает слева внизу (успех) или справа (ошибка),
  // затем уползает обратно.
  useEffect(() => {
    if (!toast) return;
    const raf = requestAnimationFrame(() => setToastVisible(true));
    const hideTimer = setTimeout(() => setToastVisible(false), 2400);
    const clearTimer = setTimeout(() => {
      setToast(null);
      setToastVisible(false);
    }, 2900);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(hideTimer);
      clearTimeout(clearTimer);
    };
  }, [toast]);

  // Закрытие окна применения по Escape (кроме состояния загрузки).
  useEffect(() => {
    if (!applyState || applyState === 'loading') return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setApplyState(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [applyState]);

  // Строки с изменёнными черновиками — кандидаты на PATCH.
  const changedRows = useMemo(
    () =>
      rows.filter(
        (row) =>
          drafts[row.id] !== undefined &&
          drafts[row.id].trim() !== String(row.altName ?? '').trim()
      ),
    [rows, drafts]
  );

  // Фильтр по строке поиска: по названию лекала и альтернативному названию
  // (учитываем и черновики), без учёта регистра.
  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter(
      (row) =>
        String(row.name ?? '').toLowerCase().includes(query) ||
        valueOf(row, drafts).toLowerCase().includes(query)
    );
  }, [rows, drafts, search]);

  const handleDraftChange = (id, value) =>
    setDrafts((prev) => ({ ...prev, [id]: value }));

  // Применение изменений: PATCH только изменённых лекал. Во время запроса
  // показываем окно со спиннером, затем — успех (закрывается сам) или ошибку.
  // При успехе позитивно применяем значения к таблице и очищаем черновики.
  const handleApply = async () => {
    if (changedRows.length === 0 || applyState !== null) return;
    setApplyState('loading');
    const payload = changedRows.map((row) => ({
      id: row.id,
      alt_name: drafts[row.id].trim(),
    }));
    try {
      await updatePatternAltNames(payload);
      setRows((prev) =>
        prev.map((row) =>
          drafts[row.id] !== undefined
            ? { ...row, altName: drafts[row.id].trim() }
            : row
        )
      );
      setDrafts({});
      setApplyState('success');
      // Через полторы секунды окно успеха закрывается само.
      setTimeout(() => setApplyState(null), 1500);
    } catch {
      setApplyState('error');
    }
  };

  // Скачивание шаблона: xlsx с колонками «Лекало» и «Альтернативное название».
  const downloadTemplate = () => {
    const sheet = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS]);
    sheet['!cols'] = [{ wch: 24 }, { wch: 32 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Шаблон');
    XLSX.writeFile(book, 'ШаблонЛекала.xlsx');
  };

  // Загрузка альтернативных названий из Excel: колонка A — лекало,
  // колонка B — альтернативное название. Найденные лекала уходят в черновики,
  // неизвестные названия пропускаются и показываются в тосте.
  const handleFileChange = async (e) => {
    const file = e.target.files?.[0] || null;
    // Разрешаем повторный выбор того же файла.
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const book = XLSX.read(buf, { type: 'array' });
      const sheet = book.Sheets[book.SheetNames[0]];
      const fileRows = XLSX.utils.sheet_to_json(sheet, {
        header: 1,
        defval: '',
      });

      const byName = new Map(
        rows.map((row) => [String(row.name ?? '').trim().toLowerCase(), row])
      );
      const nextDrafts = { ...drafts };
      let applied = 0;
      const unknown = [];

      fileRows.forEach((fileRow, i) => {
        if (i === 0) return; // Пропускаем шапку
        const name = String(fileRow[0] ?? '').trim();
        const altName = String(fileRow[1] ?? '').trim();
        if (!name) return; // Пустые строки игнорируем.
        const target = byName.get(name.toLowerCase());
        if (!target) {
          unknown.push(name);
          return;
        }
        nextDrafts[target.id] = altName;
        applied += 1;
      });

      setDrafts(nextDrafts);
      if (applied === 0) {
        setToast({
          kind: 'error',
          text:
            unknown.length > 0
              ? `Лекала не найдены: ${unknown.join(', ')}`
              : 'В файле нет строк с данными',
        });
      } else {
        setToast({
          kind: 'success',
          text: `Из файла загружено названий: ${applied}${
            unknown.length > 0 ? `. Не найдено лекал: ${unknown.join(', ')}` : ''
          }. Нажмите «Применить изменения»`,
        });
      }
    } catch {
      setToast({ kind: 'error', text: 'Не удалось прочитать файл' });
    }
  };

  if (
    user?.permissions?.is_admin !== true &&
    user?.permissions?.vendorcodes !== true
  ) {
    return (
      <div className={`page ${styles.root}`}>
        <p className={styles.forbidden}>Для доступа не достаточно прав.</p>
      </div>
    );
  }

  return (
    <div className={`page ${styles.root}`}>
      <header className="pageHeader">
        <h1 className="pageTitle">Управление лекалами</h1>
      </header>

      <div className={styles.content}>
        <div className={`card ${styles.tableArea}`}>
        {isLoading ? (
          <div className={styles.skeletonTable}>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
              <div key={i} className={styles.skeletonRow}>
                <span
                  className={`${styles.skeletonBlock} ${styles.skeletonName}`}
                />
                <span
                  className={`${styles.skeletonBlock} ${styles.skeletonInput}`}
                />
              </div>
            ))}
          </div>
        ) : loadError ? (
          <p className={styles.stateText}>
            Не удалось загрузить лекала. Обновите страницу.
          </p>
        ) : filteredRows.length === 0 ? (
          <p className={styles.stateText}>
            {search.trim() ? 'Ничего не найдено' : 'Список лекал пуст'}
          </p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.th}>Лекало</th>
                <th className={styles.th}>
                  <div className={styles.thInputCol}>Альтернативное название</div>
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row) => {
                const value = valueOf(row, drafts);
                const isChanged =
                  drafts[row.id] !== undefined &&
                  value.trim() !== String(row.altName ?? '').trim();
                return (
                  <tr key={row.id}>
                    <td className={`${styles.td} ${styles.nameCell}`}>
                      {row.name}
                    </td>
                    <td className={styles.td}>
                      <input
                        type="text"
                        className={`${styles.input} ${
                          isChanged ? styles.inputChanged : ''
                        }`}
                        value={value}
                        placeholder="Введите альтернативное название…"
                        onChange={(e) =>
                          handleDraftChange(row.id, e.target.value)
                        }
                        disabled={applyState === 'loading'}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        </div>

        <aside className={styles.sidebar}>
          <SearchFilter
            placeholder="Поиск по лекалу…"
            onSearch={setSearch}
            disabled={isLoading}
          />
          <button
            type="button"
            className={styles.applyBtn}
            onClick={handleApply}
            disabled={changedRows.length === 0 || applyState !== null || isLoading}
          >
            <FaCheck className={styles.btnIcon} />
            {applyState === 'loading'
              ? 'Применение…'
              : `Применить изменения${
                  changedRows.length > 0 ? ` (${changedRows.length})` : ''
                }`}
          </button>
          <label
            className={`${styles.uploadBtn} ${
              isLoading || applyState === 'loading'
                ? styles.uploadBtnDisabled
                : ''
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              className={styles.fileInput}
              onChange={handleFileChange}
              disabled={isLoading || applyState === 'loading'}
            />
            <FaFileUpload className={styles.btnIcon} />
            Загрузить из Excel
          </label>
          <div className={styles.hintBox}>
            <p className={styles.uploadHint}>
              Массовая вставка альтернативных названий из файла Excel. Скачайте{' '}
              <button
                type="button"
                className={styles.linkBtn}
                onClick={downloadTemplate}
              >
                <FaFileExcel className={styles.btnIcon} />
                шаблон
              </button>{' '}
              и заполните его: колонка A — «Лекало», колонка B — «Альтернативное
              название». Строки с неизвестными лекалами будут пропущены. После
              загрузки проверьте значения в таблице и нажмите «Применить
              изменения».
            </p>
          </div>
        </aside>
      </div>

      {applyState &&
        createPortal(
          <div
            className={styles.overlay}
            onClick={
              applyState === 'loading'
                ? undefined
                : () => setApplyState(null)
            }
          >
            <div
              className={styles.modal}
              role="dialog"
              aria-modal="true"
              aria-label="Применение изменений"
              onClick={(e) => e.stopPropagation()}
            >
              <div className={styles.modalHeader}>
                <span className={styles.modalTitle}>
                  Применение изменений
                </span>
                {applyState !== 'loading' && (
                  <button
                    type="button"
                    className={styles.closeBtn}
                    title="Закрыть"
                    aria-label="Закрыть окно"
                    onClick={() => setApplyState(null)}
                  >
                    <FaTimes />
                  </button>
                )}
              </div>
              {applyState === 'loading' && (
                <div className={styles.status}>
                  <span className={styles.spinner} />
                  <span>Применение изменений…</span>
                </div>
              )}
              {applyState === 'success' && (
                <div className={`${styles.status} ${styles.statusSuccess}`}>
                  <FaCheckCircle className={styles.statusIcon} />
                  <span>Изменения успешно применены</span>
                </div>
              )}
              {applyState === 'error' && (
                <div className={`${styles.status} ${styles.statusError}`}>
                  <FaTimesCircle className={styles.statusIcon} />
                  <span>Не удалось применить изменения, повторите попытку</span>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {toast && (
        <div
          className={`${styles.toast} ${
            toast.kind === 'error' ? styles.toastError : styles.toastSuccess
          } ${toast.kind === 'error' ? styles.toastRight : styles.toastLeft} ${
            toastVisible ? styles.toastVisible : ''
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
};

export default PatternsPage;
