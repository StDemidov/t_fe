import { apiClient } from '../../../api';
import { endpoints } from '../../../api/endpoints';

/**
 * Обновляет альтернативные названия лекал.
 *
 * @param {Array<{ id: number, alt_name: string }>} payload
 *   Только лекала с изменёнными альтернативными названиями.
 * @returns {Promise<void>} При успехе — ничего, при ошибке — реджект.
 */
export const updatePatternAltNames = async (payload) => {
  await apiClient.patch(endpoints.patterns.updateAltNames, payload);
};
