import { NavLink } from 'react-router-dom';
import { useSelector } from 'react-redux';

import { selectUser } from '../../redux/slices/authSlice';
import styles from './ToolsPage.module.css';

const ToolsPage = () => {
  const currentUser = useSelector(selectUser);
  return (
    <section className={styles.toolsSection}>
      {(currentUser.permissions.tags_create ||
        currentUser.permissions.images_upload ||
        currentUser.permissions.regroup ||
        currentUser.permissions.is_admin) && (
        <>
          <h2 className={styles.blockName}>Товары</h2>
          <hr className={styles.line} />
          <div className={styles.tasksBox}>
            {(currentUser.permissions.images_upload ||
              currentUser.permissions.is_admin) && (
              <NavLink to="upload_photo" className={styles.link}>
                <div className={styles.card}>
                  <div className={styles.cardContent}>
                    <p className={styles.cardTitle}>Загрузка фото в карточки</p>
                    <p className={styles.cardPara}>
                      Массовое добавление фото для заданных артикулов на
                      заданную позицию.
                    </p>
                  </div>
                </div>
              </NavLink>
            )}
            {/* Перераспределение карточек (regroup) — инструмент будет
            переделан, карточку вернуть после переноса на новую структуру.
            {(currentUser.permissions.regroup ||
              currentUser.permissions.is_admin) && (
              <NavLink to="regroup" className={styles.link}>
                <div className={styles.card}>
                  <div className={styles.cardContent}>
                    <p className={styles.cardTitle}>
                      Перераспределение карточек
                    </p>
                    <p className={styles.cardPara}>
                      Перераспределяет товары в карточках по принципу "сильные
                      со слабыми" по кликабельности
                    </p>
                  </div>
                </div>
              </NavLink>
            )} */}
            {(currentUser.permissions.is_admin ||
              currentUser.permissions.vendorcodes) && (
              <NavLink to="cards" className={styles.link}>
                <div className={styles.card}>
                  <div className={styles.cardContent}>
                    <p className={styles.cardTitle}>Карточки товаров</p>
                    <p className={styles.cardPara}>
                      Холст с карточками товаров и свободными товарами
                    </p>
                  </div>
                </div>
              </NavLink>
            )}
            {(currentUser.permissions.is_admin ||
              currentUser.permissions.vendorcodes) && (
              <NavLink to="patterns" className={styles.link}>
                <div className={styles.card}>
                  <div className={styles.cardContent}>
                    <p className={styles.cardTitle}>Управление лекалами</p>
                    <p className={styles.cardPara}>
                      Добавление альтернативных имен лекалам
                    </p>
                  </div>
                </div>
              </NavLink>
            )}
          </div>
        </>
      )}
      <h2 className={styles.blockName}>Отчеты</h2>
      <hr className={styles.line} />
      <div className={styles.tasksBox}>
        <NavLink to="report_exports" className={styles.link}>
          <div className={styles.card}>
            <div className={styles.cardContent}>
              <p className={styles.cardTitle}>
                Вспомогательные выгрузки для отчета по реализации
              </p>
              <p className={styles.cardPara}>
                Выгрузка данных из БД для сведения отчетов.
              </p>
            </div>
          </div>
        </NavLink>
      </div>
    </section>
  );
};

export default ToolsPage;
