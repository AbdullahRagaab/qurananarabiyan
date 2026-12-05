import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './store';
import './styles.css';
import { registerServiceWorker, syncPush } from './push';
import { getToken } from './api';

registerServiceWorker().then(() => {
  // If the phone already allows notifications, keep it subscribed with the current push key.
  if (getToken()) syncPush();
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
