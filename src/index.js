import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/bricolage-grotesque/600.css';
import '@fontsource/bricolage-grotesque/700.css';
import './index.css';
import App from './App';

// Offline support and "install as an app" (production builds only; not when running tests or dev).
if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${process.env.PUBLIC_URL}/sw.js`).catch(() => {});
  });
}
// The browser offers installing only once, early on, so keep the offer for the Settings button.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.xcelpayInstall = e;
  window.dispatchEvent(new Event('xcelpay-installable'));
});

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
