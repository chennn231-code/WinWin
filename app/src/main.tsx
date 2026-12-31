import {restoreFormalCaseRoute} from './core-mvp/formalStaticRouting';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import './styles.css';

if(import.meta.env.VITE_WINWIN_FORMAL_ONLY==='true')restoreFormalCaseRoute();

if(!window.__winwinFormalRedirect)createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <App />
    </BrowserRouter>
  </StrictMode>
);
