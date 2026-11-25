import { useEffect } from 'react';

/**
 * Пока открыта панель (open=true), блокирует горизонтальную прокрутку
 * страницы и скролл-контейнеров: горизонтальный жест тачпада (deltaX),
 * колесо с Shift и клавиши «влево»/«вправо». Вертикальная прокрутка и
 * события внутри самой панели не блокируются.
 *
 * @param {boolean} open — панель открыта
 * @param {React.RefObject} [panelRef] — панель, внутри которой скролл разрешён
 */
export const useHorizontalScrollLock = (open, panelRef) => {
  useEffect(() => {
    if (!open) return undefined;
    const insidePanel = (e) =>
      panelRef?.current ? panelRef.current.contains(e.target) : false;
    const onWheel = (e) => {
      if (insidePanel(e)) return;
      // Горизонтальный скролл: жест тачпада по X или колесо с Shift.
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
        e.preventDefault();
      }
    };
    const onKeyDown = (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (insidePanel(e)) return;
      // Не мешаем вводу в полях ввода.
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
    };
    document.addEventListener('wheel', onWheel, { passive: false, capture: true });
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('wheel', onWheel, { capture: true });
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, panelRef]);
};
