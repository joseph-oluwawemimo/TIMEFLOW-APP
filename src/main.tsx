import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/inter/900.css';
import { App } from './App';
import './index.css';

// Normalize hostname from 127.0.0.1 to localhost so all windows share single-origin BroadcastChannel and localStorage
if (typeof window !== 'undefined' && window.location.hostname === '127.0.0.1') {
  window.location.replace(window.location.href.replace('//127.0.0.1:', '//localhost:'));
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
