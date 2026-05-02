import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { SessionProvider } from './context/SessionContext';
import { ErrorBoundary } from './ErrorBoundary';
import App from './App';
import './index.css';

const el = document.getElementById('root');
if (!el) {
  throw new Error('NABIZ PANEL: #root bulunamadı.');
}

createRoot(el).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <SessionProvider>
          <App />
        </SessionProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);
