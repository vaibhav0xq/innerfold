import '@fontsource-variable/special-gothic/standard.css';
import './styles/base.css';
import './styles/simple.css';
import './styles/vault.css';
import './styles/site.css';
import './styles/front.css';
import './styles/pages.css';
import './styles/dark.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';

for (const name of ['transitionrun', 'transitionstart', 'transitionend', 'transitioncancel']) {
  window.addEventListener(name, (e) => e.stopPropagation(), true);
}

// An update removes the files of older versions. A tab that was open before it needs a reload.
const RELOADED = 'innerfold.reloaded';
window.addEventListener('vite:preloadError', () => {
  if (!navigator.onLine) return;
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED)) < 60_000) return;
    sessionStorage.setItem(RELOADED, String(Date.now()));
  } catch {
    return;
  }
  location.reload();
});

const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);
