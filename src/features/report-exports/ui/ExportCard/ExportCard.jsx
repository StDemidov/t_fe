import { FaDownload, FaRedo } from 'react-icons/fa';
import { animated, useTransition } from 'react-spring';

import { useDbExport } from '../../model/useDbExport';
import styles from './ExportCard.module.css';

/**
 * Карточка выгрузки: кнопка запуска, полоса прогресса во время запроса
 * и плашка «Готово к скачиванию» с кнопкой после ответа бэкенда.
 *
 * Состояния сменяются с анимацией: текущее уползает вверх с затуханием,
 * следующее выплывает снизу. Высота блока зафиксирована, поэтому
 * карточка при переходах не прыгает.
 */
const ExportCard = ({
  title,
  description,
  endpoint,
  filename,
  buttonText,
  tempoFactor,
}) => {
  const { state, progress, start, download, reset } = useDbExport({
    tempoFactor,
  });

  const transitions = useTransition(state, {
    from: { opacity: 0, transform: 'translateY(8px)' },
    enter: { opacity: 1, transform: 'translateY(0px)' },
    leave: { opacity: 0, transform: 'translateY(-8px)' },
    config: { tension: 300, friction: 24 },
    exitBeforeEnter: true,
  });

  return (
    <div className={`card ${styles.card}`}>
      <div className={styles.texts}>
        <h3 className={styles.title}>{title}</h3>
        <p className={styles.description}>{description}</p>
      </div>

      <div className={styles.controls}>
        {transitions((animStyle, current) => (
          <animated.div style={{ ...animStyle, width: '100%' }}>
            {current === 'idle' && (
              <button
                type="button"
                className={styles.runBtn}
                onClick={() => start(endpoint)}
              >
                {buttonText}
              </button>
            )}

            {current === 'loading' && (
              <div className={styles.progressBox}>
                <div className={styles.progressTrack}>
                  <div
                    className={styles.progressFill}
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <span className={styles.progressLabel}>
                  Загрузка… {progress}%
                </span>
              </div>
            )}

            {current === 'ready' && (
              <div className={styles.actionsBox}>
                <span className={styles.readyBadge}>Готово к скачиванию</span>
                <div className={styles.actionsRow}>
                  <button
                    type="button"
                    className={styles.downloadBtn}
                    onClick={() => download(filename)}
                  >
                    <FaDownload className={styles.btnIcon} />
                    Скачать JSON
                  </button>
                  <button
                    type="button"
                    className={styles.againBtn}
                    onClick={reset}
                  >
                    <FaRedo className={styles.btnIcon} />
                    Заново
                  </button>
                </div>
              </div>
            )}

            {current === 'error' && (
              <div className={styles.actionsBox}>
                <span className={styles.errorBadge}>
                  Не удалось получить данные
                </span>
                <button type="button" className={styles.againBtn} onClick={reset}>
                  <FaRedo className={styles.btnIcon} />
                  Попробовать ещё раз
                </button>
              </div>
            )}
          </animated.div>
        ))}
      </div>
    </div>
  );
};

export default ExportCard;
