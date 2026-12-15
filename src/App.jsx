import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Provider, useSelector } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';

import { store, persistor } from './redux/store';
import { selectUser } from './redux/slices/authSlice';
import { MainLayout } from './shared/layouts';
import { Error } from './shared/ui';
import { NewAppRoutes } from './app/router';
import LoginPage from './pages/LoginPage';
import TooltipManager from './TooltipManager/TooltipManager';
import './App.css';

// Legacy-инструменты, ожидающие переноса на новую структуру:
// - components/prints_base (База принтов)
// - components/regroup_tool (Перераспределение карточек)

function App() {
  const currentUser = useSelector(selectUser);

  return (
    <Provider store={store}>
      <PersistGate loading={null} persistor={persistor}>
        <BrowserRouter>
          <div className="App">
            {currentUser.token ? (
              <Routes>
                <Route path="/" element={<MainLayout />}>
                  {NewAppRoutes()}
                </Route>
              </Routes>
            ) : (
              <Routes>
                <Route path="*" element={<LoginPage />} />
              </Routes>
            )}
            <Error />
            <TooltipManager />
          </div>
        </BrowserRouter>
      </PersistGate>
    </Provider>
  );
}

export default App;
