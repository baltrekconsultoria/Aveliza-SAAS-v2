import {createRoot} from 'react-dom/client';
import '../../../src/qaDemo/style.css';
import LiveApp from '../../../src/f2Live/LiveApp';

/** Entrada local de QA: las mismas pantallas de la aplicación contra el entorno sintético. main.tsx solo admite el proyecto alojado. */
createRoot(document.getElementById('root')!).render(<LiveApp/>);
