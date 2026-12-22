import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaChevronLeft, FaChevronRight } from 'react-icons/fa6';
import styles from './DateRangePicker.module.css';

/** Дни недели с понедельника. */
const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const MONTHS = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];

const toDate = (str) => {
  if (!str) return new Date();
  const [y, m, d] = str.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? new Date() : date;
};

const formatDate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const addMonths = (date, delta) =>
  new Date(date.getFullYear(), date.getMonth() + delta, 1);

const isInRange = (date, start, end) =>
  !!start && !!end && date >= start && date <= end;

const fmtForButton = (value) =>
  value ? value.split('-').reverse().join('.') : '';

/**
 * Применяет ограничения min/max к дате; возвращает null, если вне границ.
 */
const clampDate = (dateStr, minDate, maxDate) => {
  if (!dateStr) return null;
  if (minDate && dateStr < minDate) return null;
  if (maxDate && dateStr > maxDate) return null;
  return dateStr;
};

/** Заготовленные периоды: отсчёт всегда от максимально доступной даты. */
const PRESETS = [
  { label: 'Неделя', days: 6 },
  { label: '2 недели', days: 13 },
  { label: 'Месяц', days: 30 },
  { label: '2 месяца', days: 60 },
];

/**
 * Календарь выбора дат (как выпадающий фильтр).
 *
 * По умолчанию закрыт; раскрывается по клику. Позволяет выбрать диапазон дат
 * (первый клик — начало, второй — конец) либо одну дату (клик по уже
 * выбранной точке). При одной дате startDate === endDate.
 *
 * Выбранные даты накапливаются во внутреннем «чертеже» (draft) и применяются
 * только по кнопке «Применить» — тогда вызывается onChange и календарь
 * закрывается. Кнопка «Закрыть» просто сворачивает календарь без применения.
 *
 * Справа от сетки — панель заготовленных периодов (неделя, 2 недели, месяц,
 * 2 месяца): каждый отсчитывается от максимально доступной даты (maxDate)
 * и применяется сразу по клику. В режиме single панель скрыта.
 *
 * Выпадашка рендерится в портал и позиционируется по кнопке — чтобы её не
 * обрезал контейнер фильтров с overflow.
 *
 * @param {object} props
 * @param {{ startDate: string, endDate: string }} props.value — даты YYYY-mm-dd
 * @param {(range: { startDate: string, endDate: string }) => void} props.onChange
 * @param {string} [props.minDate] — минимально допустимая дата YYYY-mm-dd
 * @param {string} [props.maxDate] — максимально допустимая дата YYYY-mm-dd
 * @param {boolean} [props.single=false] — выбрать одну дату вместо диапазона
 * @param {boolean} [props.iconOnly=false] — показывать только иконку календаря
 * @param {boolean} [props.disabled=false]
 * @param {string} [props.placeholder='Выбрать даты'] — текст кнопки, когда
 *   даты не выбраны (для режима фильтра)
 * @param {() => void} [props.onClear] — если передан, в календаре появляется
 *   кнопка «Сброс» (снять выбор дат, напр. для фильтра)
 * @param {boolean} [props.active=false] — подсветить кнопку акцентным цветом
 *   (сигнал, что фильтр применён)
 * @param {string} [props.triggerClassName] — доп. класс кнопки-триггера
 */
const DateRangePicker = ({
  value,
  onChange,
  minDate,
  maxDate,
  single = false,
  iconOnly = false,
  disabled = false,
  placeholder = 'Выбрать даты',
  onClear,
  active = false,
  triggerClassName = '',
}) => {
  const { startDate: initialStart = '', endDate: initialEnd = '' } = value || {};
  const [open, setOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(initialStart);
  const [draftEnd, setDraftEnd] = useState(initialEnd);
  const [pickingStart, setPickingStart] = useState(true);
  const [viewMonth, setViewMonth] = useState(
    () => toDate(initialEnd || initialStart) || new Date()
  );
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);

  useEffect(() => {
    setDraftStart(initialStart);
    setDraftEnd(initialEnd);
  }, [initialStart, initialEnd]);

  // После открытия зажимаем позицию выпадашки в пределы вьюпорта:
  // кнопка у правого края экрана не должна уводить календарь за край.
  useEffect(() => {
    if (!open || !popoverRef.current) return;
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = popoverRef.current.offsetWidth;
    const margin = 8;
    const left = Math.min(rect.left, window.innerWidth - width - margin);
    setPos({ top: rect.bottom + 6, left: Math.max(left, margin) });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const handleScroll = () => setOpen(false);
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open]);

  const toggle = () => {
    if (disabled) return;
    if (!open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setPos({ top: rect.bottom + 6, left: rect.left });
    }
    setOpen((o) => !o);
  };

  const handleSelect = (dateStr) => {
    if (clampDate(dateStr, minDate, maxDate) === null) return;

    if (single) {
      apply(dateStr, dateStr);
      return;
    }

    // Если диапазон уже готов — этот клик начинает новый выбор.
    const myPickingStart = Boolean(draftStart && draftEnd) ? true : pickingStart;

    // Выбор одной даты: клик по уже выбранной точке.
    const isPoint = draftStart === dateStr && draftEnd === dateStr;
    if (isPoint && !myPickingStart) {
      setDraftEnd(dateStr);
      return;
    }

    if (myPickingStart) {
      setDraftStart(dateStr);
      setDraftEnd('');
      setPickingStart(false);
    } else {
      // Кликнули раньше начала — новый диапазон.
      if (dateStr < draftStart) {
        setDraftStart(dateStr);
        setDraftEnd('');
      } else {
        setDraftEnd(dateStr);
      }
    }
  };

  const apply = (start, end) => {
    setPickingStart(true);
    onChange?.({ startDate: start, endDate: end });
    setOpen(false);
  };

  const handleApply = () => {
    apply(draftStart, draftEnd);
  };

  // Диапазон пресета: конец — максимально доступная дата, начало — минус
  // заданное число дней (с зажимом к minDate).
  const presetRange = (days) => {
    const base = toDate(maxDate);
    const end = formatDate(base);
    let start = formatDate(
      new Date(base.getFullYear(), base.getMonth(), base.getDate() - days)
    );
    if (minDate && start < minDate) start = minDate;
    return { start, end };
  };

  const isPresetActive = (days) => {
    if (!initialStart || !initialEnd) return false;
    const { start, end } = presetRange(days);
    return initialStart === start && initialEnd === end;
  };

  const handlePreset = (days) => {
    const { start, end } = presetRange(days);
    apply(start, end);
  };

  const handleClose = () => {
    setPickingStart(true);
    setOpen(false);
  };

  // Сброс выбора (режим фильтра): чистим черновик и сообщаем родителю.
  const handleClear = () => {
    setDraftStart('');
    setDraftEnd('');
    setPickingStart(true);
    setOpen(false);
    onClear?.();
  };

  const monthDays = buildMonthCells(viewMonth);

  const popover = open ? (
    createPortal(
      <div
        ref={popoverRef}
        className={styles.popover}
        style={{ top: pos.top, left: pos.left }}
      >
        <div className={styles.body}>
          <div className={styles.calendar}>
            <div className={styles.nav}>
              <button
                type="button"
                className={styles.navButton}
                onClick={() => setViewMonth((m) => addMonths(m, -1))}
              >
                <FaChevronLeft />
              </button>
              <span className={styles.monthLabel}>
                {MONTHS[viewMonth.getMonth()]} {viewMonth.getFullYear()}
              </span>
              <button
                type="button"
                className={styles.navButton}
                onClick={() => setViewMonth((m) => addMonths(m, 1))}
              >
                <FaChevronRight />
              </button>
            </div>

            <div className={styles.gridHeader}>
              {WEEKDAYS.map((d) => (
                <span key={d} className={styles.weekday}>{d}</span>
              ))}
            </div>

            <div className={styles.grid}>
              {monthDays.map((cell, i) => {
                const { dateStr, inMonth } = cell;
                if (!dateStr) {
                  return <span key={`empty-${i}`} className={styles.empty} />;
                }
                const disabledDay = clampDate(dateStr, minDate, maxDate) === null;
                const date = toDate(dateStr);
                const isStart = draftStart && dateStr === draftStart;
                const isEnd = draftEnd && dateStr === draftEnd;
                const inRange = isInRange(
                  date,
                  draftStart ? toDate(draftStart) : null,
                  draftEnd ? toDate(draftEnd) : null
                );
                return (
                  <button
                    key={dateStr}
                    type="button"
                    disabled={disabledDay}
                    className={[
                      styles.day,
                      inMonth ? '' : styles.outside,
                      disabledDay ? styles.disabled : '',
                      isStart ? styles.start : '',
                      isEnd ? styles.end : '',
                      isStart && isEnd ? styles.point : '',
                      inRange && !isStart && !isEnd ? styles.inRange : '',
                    ].join(' ')}
                    onClick={() => handleSelect(dateStr)}
                  >
                    {date.getDate()}
                  </button>
                );
              })}
            </div>

            <div className={styles.actions}>
              {onClear ? (
                // В режиме фильтра (есть onClear) «Закрыть» не нужна —
                // календарь закрывается кликом вне и по Escape.
                <button
                  type="button"
                  className={styles.closeButton}
                  onClick={handleClear}
                >
                  Сброс
                </button>
              ) : (
                <button
                  type="button"
                  className={styles.closeButton}
                  onClick={handleClose}
                >
                  Закрыть
                </button>
              )}
              <button
                type="button"
                className={styles.applyButton}
                onClick={handleApply}
                disabled={!draftStart}
              >
                Применить
              </button>
            </div>
          </div>

          {!single && (
            <div className={styles.presets}>
              <span className={styles.presetsTitle}>Период</span>
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className={`${styles.presetButton} ${
                    isPresetActive(preset.days) ? styles.presetButtonActive : ''
                  }`}
                  onClick={() => handlePreset(preset.days)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>,
      document.body
    )
  ) : null;

  return (
    <div className={styles.root}>
      <button
        type="button"
        ref={triggerRef}
        className={`${styles.trigger} ${iconOnly ? styles.iconOnly : ''} ${
          active ? styles.triggerActive : ''
        } ${triggerClassName}`}
        onClick={toggle}
        disabled={disabled}
      >
        <svg className={styles.calendarIcon} viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="2" strokeLinecap="round"
          strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
        {!iconOnly && (
          <span className={styles.triggerText}>
            {initialStart && initialEnd
              ? initialStart === initialEnd
                ? fmtForButton(initialEnd)
                : `${fmtForButton(initialStart)} — ${fmtForButton(initialEnd)}`
              : placeholder}
          </span>
        )}
      </button>

      {popover}
    </div>
  );
};

/**
 * Возвращает массив ячеек месяца для сетки календаря. Пустые строки —
 * заполнители до начала месяца.
 */
const buildMonthCells = (month) => {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const daysInMonth = new Date(
    month.getFullYear(),
    month.getMonth() + 1,
    0
  ).getDate();
  // Смещение начала месяца в сетке (неделя начинается с понедельника).
  const offset = (first.getDay() + 6) % 7;

  const cells = [];
  for (let i = 0; i < offset; i++) cells.push({ dateStr: null, inMonth: false });
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      dateStr: formatDate(new Date(month.getFullYear(), month.getMonth(), d)),
      inMonth: true,
    });
  }
  return cells;
};

export default DateRangePicker;
