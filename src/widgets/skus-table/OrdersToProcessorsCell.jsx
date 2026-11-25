import { useEffect, useRef, useState } from 'react';
import { IoMdClose } from 'react-icons/io';
import styles from './OrdersToProcessorsCell.module.css';

/** Дата из формата YYYY-mm-dd в дд.мм.гггг. */
const formatDate = (value) => {
  const parts = String(value || '').split('-');
  return parts.length === 3 ? parts.reverse().join('.') : String(value || '');
};

/** Клавиши, прокручивающие страницу/контейнер. */
const SCROLL_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'Home',
  'End',
  ' ',
]);

/**
 * Ячейка «Заказы переработчику» в режиме агрегатов: сумма заказов и кружок
 * с количеством заказов, открывающий панель со списком (название / количество
 * / дата). Панель позиционируется фиксированно от кнопки, чтобы не обрезаться
 * скролл-контейнером таблицы; список прокручивается по вертикали.
 * Пока панель открыта, прокрутка страницы и таблицы заблокирована.
 * Закрытие — крестиком, кликом вне панели или Escape.
 *
 * @param {object} props
 * @param {object} props.item — артикул с ordersToProcessorsData
 */
const OrdersToProcessorsCell = ({ item }) => {
  const total = Number(item.ordersToProcessors) || 0;
  const orders = item.ordersToProcessorsData?.dataByOrder || [];
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({});
  const rootRef = useRef(null);
  const panelRef = useRef(null);
  const triggerRef = useRef(null);

  // Панель прижимаем к кнопке, не выпуская за правый край вьюпорта.
  const computePos = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return {};
    const width = 320;
    const margin = 16;
    const left = Math.min(rect.left, window.innerWidth - width - margin);
    return { top: rect.bottom + 4, left: Math.max(left, margin), width };
  };

  useEffect(() => {
    if (!open) return;
    const update = () => setPos(computePos());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [open]);

  // Позицию считаем синхронно при клике, до открытия — иначе панель на один
  // кадр появляется без координат и «дёргается».
  const handleToggle = () => {
    if (!open) setPos(computePos());
    setOpen((v) => !v);
  };

  // Пока панель открыта, блокируем прокрутку вне её списка
  // (колесо мыши, тач, клавиши скролла).
  useEffect(() => {
    if (!open) return;
    const insidePanel = (e) => panelRef.current?.contains(e.target);
    const onWheel = (e) => {
      if (!insidePanel(e)) e.preventDefault();
    };
    const onTouchMove = (e) => {
      if (!insidePanel(e)) e.preventDefault();
    };
    const onKeyDown = (e) => {
      if (SCROLL_KEYS.has(e.key) && !insidePanel(e)) e.preventDefault();
    };
    document.addEventListener('wheel', onWheel, { passive: false, capture: true });
    document.addEventListener('touchmove', onTouchMove, { passive: false, capture: true });
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('wheel', onWheel, { capture: true });
      document.removeEventListener('touchmove', onTouchMove, { capture: true });
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  // Закрытие по клику вне панели и по Escape.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className={styles.root} ref={rootRef}>
      <span className={total === 0 ? styles.valueZero : styles.value}>
        {total.toLocaleString('ru-RU')}
      </span>
      {orders.length > 0 && (
        <button
          type="button"
          ref={triggerRef}
          className={styles.countBtn}
          title="Состав заказов переработчику"
          onClick={handleToggle}
          aria-expanded={open}
        >
          {orders.length}
        </button>
      )}

      <div
        ref={panelRef}
        className={`${styles.panel} ${open ? styles.panelOpen : ''}`}
        style={pos}
        aria-hidden={!open}
      >
        <div className={styles.panelHead}>
          <span className={styles.panelTitle}>Заказы переработчику</span>
          <button
            type="button"
            className={styles.closeBtn}
            title="Закрыть"
            onClick={() => setOpen(false)}
          >
            <IoMdClose />
          </button>
        </div>
        <div className={`${styles.row} ${styles.rowHead}`}>
          <span className={styles.cellName}>Заказ</span>
          <span className={styles.cellAmount}>Кол-во</span>
          <span className={styles.cellDate}>Дата</span>
        </div>
        <div className={styles.list}>
          {orders.map((order, index) => (
            <div
              className={styles.row}
              key={`${order.name}-${order.date}-${index}`}
            >
              <span className={styles.cellName} title={order.name}>
                {order.name}
              </span>
              <span className={styles.cellAmount}>
                {(Number(order.amount) || 0).toLocaleString('ru-RU')}
              </span>
              <span className={styles.cellDate}>{formatDate(order.date)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default OrdersToProcessorsCell;
