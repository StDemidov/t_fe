import {
  FaBolt,
  FaClock,
  FaCode,
  FaDownload,
  FaFileExcel,
  FaRedo,
} from 'react-icons/fa';
import { animated, useTransition } from 'react-spring';

import { useDbExport } from '../../model/useDbExport';
import styles from './ExportCard.module.css';

/**
 * Карточка выгрузки: иконка, JSON-чип, название с описанием и внизу
 * кнопка запуска; во время запроса — полоса прогресса, после ответа —
 * плашка «Готово к скачиванию» с кнопками.
 *
 * Состояния сменяются с анимацией: текущее уползает вверх с затуханием,
 * следующее выплывает снизу. Высота блока контролов зафиксирована,
 * поэтому карточка при переходах не прыгает.
 *
 * @param {object} props
 * @param {import('react-icons').IconType} props.icon — иконка выгрузки
 * @param {'purple'|'blue'|'green'|'amber'} [props.tint='purple'] — цвет плашки иконки
 * @param {'json'|'xlsx'} [props.format='json'] — формат файла (чип и кнопка)
 * @param {(payload: string) => void} [props.onDownload] — кастомная
 *   обработка скачивания (получает «сырой» ответ бэкенда текстом);
 *   без неё payload отдаётся пользователю как json-файл
 */
const ExportCard = ({
  title,
  description,
  endpoint,
  filename,
  buttonText,
  tempoFactor,
  icon: Icon,
  tint = 'purple',
  format = 'json',
  onDownload,
}) => {
  const { state, progress, start, download, reset, payload } = useDbExport({
    tempoFactor,
  });

  const handleDownload = () => {
    if (onDownload) {
      onDownload(payload);
    } else {
      download(filename);
    }
  };

  const transitions = useTransition(state, {
    from: { opacity: 0, transform: 'translateY(8px)' },
    enter: { opacity: 1, transform: 'translateY(0px)' },
    leave: { opacity: 0, transform: 'translateY(-8px)' },
    config: { tension: 300, friction: 24 },
    exitBeforeEnter: true,
  });

  return (
    <div className={`card ${styles.card}`}>
      <div className={styles.topRow}>
        {Icon && (
          <span className={`${styles.iconBadge} ${styles[`tint_${tint}`]}`}>
            <Icon />
          </span>
        )}
        <span
          className={`${styles.formatChip} ${
            format === 'xlsx' ? styles.chipXlsx : styles.chipJson
          }`}
        >
          {format === 'xlsx' ? (
            <FaFileExcel className={styles.chipIcon} />
          ) : (
            <FaCode className={styles.chipIcon} />
          )}
          {format.toUpperCase()}
        </span>
      </div>

      <div className={styles.texts}>
        <h3 className={styles.title}>{title}</h3>
        <p className={styles.description}>{description}</p>
      </div>

      <div className={styles.controls}>
        {transitions((animStyle, current) => (
          <animated.div style={{ ...animStyle, width: '100%' }}>
            {current === 'idle' && (
              <div className={styles.idleRow}>
                <span className={styles.hint}>
                  <FaClock className={styles.hintIcon} />
                  до нескольких минут
                </span>
                <button
                  type="button"
                  className={styles.runBtn}
                  onClick={() => start(endpoint)}
                >
                  <FaBolt className={styles.btnIcon} />
                  {buttonText}
                </button>
              </div>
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
              <div className={styles.readyRow}>
                <span className={styles.readyBadge}>Готово к скачиванию</span>
                <div className={styles.actionsRow}>
                  <button
                    type="button"
                    className={styles.downloadBtn}
                    onClick={handleDownload}
                  >
                    <FaDownload className={styles.btnIcon} />
                    Скачать {format.toUpperCase()}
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
