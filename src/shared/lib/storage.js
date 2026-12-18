/**
 * Безопасная работа с localStorage: в приватном режиме Safari
 * и при переполнении квоты доступ к хранилищу кидает исключения —
 * гасим их, чтобы интерфейс не падал.
 */

/** Читает и парсит JSON из localStorage; при любой ошибке — fallback. */
export const readStorage = (key, fallback = null) => {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
};

/** Пишет JSON в localStorage; ошибки игнорируются. */
export const writeStorage = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* нет доступа к хранилищу — просто не сохраняем */
  }
};

/** Удаляет ключ из localStorage; ошибки игнорируются. */
export const removeStorage = (key) => {
  try {
    localStorage.removeItem(key);
  } catch {
    /* нет доступа к хранилищу */
  }
};
