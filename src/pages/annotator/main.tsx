import React from 'react';
import ReactDOM from 'react-dom/client';
import '../../shared/styles/global.css';
import { AnnotatorApp } from './AnnotatorApp';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AnnotatorApp />
  </React.StrictMode>
);
