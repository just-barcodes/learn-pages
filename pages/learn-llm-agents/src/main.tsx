import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Self-hosted fonts: only the latin subset and the faces the page renders. The
// symbols2 file holds the block caret (U+258B) of the hero. Its CSS has no
// unicode-range, so it comes first: the latin face declared after it is tried first.
import '@fontsource/ibm-plex-mono/symbols2-400.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import '@fontsource/space-grotesk/latin-400.css';
import '@fontsource/space-grotesk/latin-600.css';
import '@fontsource/space-grotesk/latin-700.css';
import { App } from './App.tsx';
import './styles/global.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
