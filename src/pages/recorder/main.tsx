import React from 'react';
import ReactDOM from 'react-dom/client';
import '../../shared/styles/global.css';
import { RecorderApp } from './RecorderApp';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RecorderApp />
  </React.StrictMode>
);
