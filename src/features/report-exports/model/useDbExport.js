import { useCallback, useEffect, useRef, useState } from 'react';

import { apiClient } from '../../../api';

/** Как часто обновляем имитацию прогресса, мс. */
const TICK_MS = 200;
/** Потолок имитации: выше не ползём, пока не пришёл ответ бэкенда. */
const FAKE_LIMIT = 90;

/**
 * Выгрузка данных из БД одним GET-запросом.
 *
 * Бэкенд не сообщает реальный прогресс, поэтому полоса имитируется:
 * плавно ползёт до 90% (замедляясь ближе к потолку) и докручивается
 * до 100% при получении ответа. Ответ забираем текстом — файл отдаём
 * пользователю в том виде, в каком его прислал бэкенд.
 *
 * @param {{ tempoFactor?: number }} options во сколько раз растянуть
 * имитацию прогресса относительно базовой скорости (2 = вдвое медленнее).
 */
export const useDbExport = ({ tempoFactor = 1 } = {}) => {
  // idle | loading | ready | error
  const [state, setState] = useState('idle');
  const [progress, setProgress] = useState(0);
  const [payload, setPayload] = useState(null);
  const timerRef = useRef(null);

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => stopTimer, []);

  const start = useCallback(async (url) => {
    stopTimer();
    setState('loading');
    setProgress(0);
    setPayload(null);

    timerRef.current = setInterval(() => {
      setProgress((current) => {
        if (current >= FAKE_LIMIT) return current;
        // Чем ближе к потолку, тем медленнее ползём.
        const step = Math.max(1, Math.round((FAKE_LIMIT - current) / 10));
        return Math.min(FAKE_LIMIT, current + step);
      });
    }, TICK_MS * tempoFactor);

    try {
      const response = await apiClient.get(url, { responseType: 'text' });
      stopTimer();
      setPayload(response.data);
      setProgress(100);
      setState('ready');
    } catch {
      stopTimer();
      setState('error');
    }
  }, [tempoFactor]);

  /** Отдаёт полученный от бэкенда текст пользователю как json-файл. */
  const download = useCallback(
    (filename) => {
      if (payload == null) return;
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
    },
    [payload]
  );

  const reset = useCallback(() => {
    stopTimer();
    setState('idle');
    setProgress(0);
    setPayload(null);
  }, []);

  return { state, progress, start, download, reset, payload };
};
