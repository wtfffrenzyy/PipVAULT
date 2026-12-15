import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './styles/appearanceGlass.css';
import App from './App.tsx';
import { AppearanceProvider } from './context/AppearanceContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { PreferencesProvider } from './contexts/PreferencesContext';
import { NotificationProvider } from './contexts/NotificationContext';
import {
  applyAppearanceTuning,
  detectDocumentThemeMode,
  loadAppearanceTuning,
} from './utils/appearanceTuning';

if (typeof document !== 'undefined') {
  applyAppearanceTuning(loadAppearanceTuning(), detectDocumentThemeMode());
}

// Intercept benign browser/iframe lifecycle and popup closure exceptions
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const msg = String(reason?.message || reason || '').toLowerCase();
    const code = String(reason?.code || '');

    // Ignore benign IndexedDB closing/hidden transitions during tab hide/unload/reload
    if (
      msg.includes('database is closing') ||
      msg.includes('database is closed') ||
      msg.includes('database is closing/hidden') ||
      msg.includes('idbdatabase is closing') ||
      msg.includes('the database connection is closing') ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      msg.includes('popup-closed-by-user') ||
      msg.includes('popup window closed')
    ) {
      event.preventDefault();
      console.info('[PipVault Lifecycle] Intercepted benign browser/DB transition:', reason?.message || reason);
    }
  });

  window.addEventListener('error', (event) => {
    const msg = String(event?.message || '').toLowerCase();
    if (
      msg.includes('database is closing') ||
      msg.includes('database is closed') ||
      msg.includes('database is closing/hidden') ||
      msg.includes('idbdatabase is closing') ||
      msg.includes('the database connection is closing')
    ) {
      event.preventDefault();
      console.info('[PipVault Lifecycle] Intercepted benign IDB error event:', event.message);
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>
      <PreferencesProvider>
        <NotificationProvider>
          <AppearanceProvider>
            <App />
          </AppearanceProvider>
        </NotificationProvider>
      </PreferencesProvider>
    </LanguageProvider>
  </StrictMode>,
);
