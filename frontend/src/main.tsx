import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App';

import './styles/tema.css';
import './styles/global.css';
import './styles/componentes.css';
import './styles/autenticacao.css';
import './styles/area-autenticada.css';
import './styles/perfil.css';
import './styles/planejamentos.css';
import './styles/coordenacao.css';
import './styles/fluxograma.css';


const elemento = document.getElementById('root');

if (!elemento) {
  throw new Error(
    'Elemento #root não encontrado.'
  );
}

createRoot(elemento).render(
  <StrictMode>
    <App />
  </StrictMode>
);
