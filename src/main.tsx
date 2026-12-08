import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { pingAppwrite } from './appwrite';
import './index.css';

// Run one connection check when the application starts.
void pingAppwrite();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
