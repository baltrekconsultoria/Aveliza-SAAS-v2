import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './features/auth';
import { AppRouter } from './features/routing';
import { CreationSuccessProvider } from './components/creationSuccess/CreationSuccessProvider';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <CreationSuccessProvider>
          <AppRouter />
        </CreationSuccessProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
