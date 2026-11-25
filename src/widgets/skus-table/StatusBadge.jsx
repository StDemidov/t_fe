import styles from './StatusBadge.module.css';

const TONE_CLASS = {
  neutral: styles.toneNeutral,
  wait: styles.toneWait,
  success: styles.toneSuccess,
  attention: styles.toneAttention,
  error: styles.toneError,
  info: styles.toneInfo,
};

/**
 * Плашка статуса в таблице товаров (рекламная кампания, AB-тест).
 * Цвет — по смыслу статуса, тона повторяют плашки страницы рекламы.
 *
 * @param {object} props
 * @param {string} props.label — короткий текст плашки
 * @param {string} [props.tone='neutral'] — семантическая группа цвета
 * @param {string} [props.title] — полное описание (всплывает при наведении)
 */
const StatusBadge = ({ label, tone = 'neutral', title }) => (
  <span
    className={`${styles.badge} ${TONE_CLASS[tone] || styles.toneNeutral}`}
    title={title}
  >
    {label}
  </span>
);

export default StatusBadge;
