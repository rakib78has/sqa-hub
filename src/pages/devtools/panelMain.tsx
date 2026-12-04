import React from 'react';
import ReactDOM from 'react-dom/client';
import '../../shared/styles/global.css';
import { PanelApp } from './PanelApp';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <PanelApp />
  </React.StrictMode>
);
