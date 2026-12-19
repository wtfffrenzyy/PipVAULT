import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './styles/appearanceGlass.css';
import App from './App.tsx';
import { AppearanceProvider } from './context/AppearanceContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { PreferencesProvider } from './contexts/PreferencesContext';
import { NotificationProvider } from './contexts/NotificationContext';
import { AuthProvider } from './contexts/AuthContext';
import {
  DEFAULT_APPEARANCE_TUNING,
  applyAppearanceTuning,
  detectDocumentThemeMode,
} from './utils/appearanceTuning';
import { purgeLegacyCustomBackgroundCache } from './utils/localMediaStore';

if (typeof document !== 'undefined') {
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  const hashView = window.location.hash.replace('#', '').split('?')[0].trim().toLowerCase();
  const isLegalPath =
    path === '/privacy' ||
    path === '/terms' ||
    path === '/refund-policy' ||
    path === '/contact';
  const isLandingPath =
    ((path === '' || path === '/') && !hashView) ||
    path === '/pricing' ||
    path === '/checkout' ||
    path === '/auth/magic-login' ||
    path === '/auth/action';
  if (isLandingPath || isLegalPath) {
    const html = document.documentElement;
    html.setAttribute('data-pv-surface', 'landing');
    html.classList.add('dark');
    html.classList.remove('light');
    html.setAttribute('data-theme', 'dark');
    html.setAttribute('data-theme-mode', 'dark');
    html.setAttribute('data-bg-mode', 'default');
    html.setAttribute('data-bg-type', 'default');
    html.style.colorScheme = 'dark';
  } else {
    document.documentElement.setAttribute('data-pv-surface', 'app');
    applyAppearanceTuning(DEFAULT_APPEARANCE_TUNING, detectDocumentThemeMode(), 'default');
  }
  void purgeLegacyCustomBackgroundCache();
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
    <AuthProvider>
      <LanguageProvider>
        <PreferencesProvider>
          <NotificationProvider>
            <AppearanceProvider>
              <App />
            </AppearanceProvider>
          </NotificationProvider>
        </PreferencesProvider>
      </LanguageProvider>
    </AuthProvider>
  </StrictMode>,
);
