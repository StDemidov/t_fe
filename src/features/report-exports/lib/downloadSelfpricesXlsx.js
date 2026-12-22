import * as XLSX from 'xlsx';

/**
 * Скачивание себестоимостей: собирает Excel из «сырого» ответа
 * get_db_data/selfprices (текст JSON). На каждый артикул приходит словарь
 * баркодов, поэтому для каждого баркода создаём отдельную строку,
 * а SKU/Артикул/Категория в ней повторяются.
 *
 * @param {string} payload — ответ бэкенда текстом
 */
export const downloadSelfpricesXlsx = (payload) => {
  let list;
  try {
    list = JSON.parse(payload);
  } catch {
    return;
  }
  if (!Array.isArray(list) || list.length === 0) return;

  const rows = [];
  list.forEach((item) => {
    Object.entries(item.barcodes || {}).forEach(([barcode, prices]) => {
      rows.push({
        'SKU': item.sku,
        'Артикул': item.vendorcode,
        'Категория': item.category,
        'Баркод': barcode,
        'Себестоимость с НДС': prices?.selfpriceWithNds ?? '',
        'Себестоимость без НДС': prices?.selfpriceWithoutNds ?? '',
      });
    });
  });

  const sheet = XLSX.utils.json_to_sheet(rows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Себестоимость');
  const today = new Date();
  const dd = String(today.getDate()).padStart(2, '0');
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const yyyy = today.getFullYear();
  XLSX.writeFile(
    book,
    `Себестоимости_STD_${dd}.${mm}.${yyyy}.xlsx`,
    { compression: true }
  );
};
