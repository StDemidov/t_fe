import { apiClient } from '../../../api';
import { endpoints } from '../../../api/endpoints';

/**
 * Список всех лекал с альтернативными названиями.
 * Ответ уже готовый список — без дополнительной нормализации.
 *
 * @returns {Promise<Array<{ id: number, name: string, altName: string|null }>>}
 */
export const fetchPatterns = async () => {
  const res = await apiClient.get(endpoints.patterns.getPatterns);
  return res.data || [];
};
