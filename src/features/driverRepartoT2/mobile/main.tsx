import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {DeliveryMobileQaPage} from './DeliveryMobileQaPage';
import './style.css';

/** Entrada local de AVZ-RUT-01: solo datos ficticios, receptor simulado y almacén IndexedDB del propio navegador. No se publica. */
createRoot(document.getElementById('root')!).render(<StrictMode><DeliveryMobileQaPage/></StrictMode>);
