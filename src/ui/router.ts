import { renderHome } from './home';
import { renderPlayers } from './players';
import { renderSetup } from './setup';
import { renderLive } from './live';
import { renderSummary } from './summary';
import { renderHistory } from './history';
import { renderShare } from './share';

export type Route =
  | { name: 'home' }
  | { name: 'players' }
  | { name: 'setup' }
  | { name: 'live'; id: number }
  | { name: 'summary'; id: number }
  | { name: 'history' }
  | { name: 'share' };

export function navigate(hash: string): void {
  if (location.hash === hash) {
    void renderRoute();
  } else {
    location.hash = hash;
  }
}

export function parseRoute(): Route {
  const raw = location.hash.replace(/^#/, '') || '/';
  const parts = raw.split('/').filter(Boolean);

  if (parts.length === 0) return { name: 'home' };
  if (parts[0] === 'players') return { name: 'players' };
  if (parts[0] === 'setup') return { name: 'setup' };
  if (parts[0] === 'history') return { name: 'history' };
  if (parts[0] === 'share') return { name: 'share' };
  if (parts[0] === 'live' && parts[1]) return { name: 'live', id: Number(parts[1]) };
  if (parts[0] === 'summary' && parts[1]) {
    return { name: 'summary', id: Number(parts[1]) };
  }
  return { name: 'home' };
}

async function renderRoute(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) return;

  const route = parseRoute();
  let el: HTMLElement;

  switch (route.name) {
    case 'home':
      el = await renderHome();
      break;
    case 'players':
      el = await renderPlayers();
      break;
    case 'setup':
      el = await renderSetup();
      break;
    case 'live':
      el = await renderLive(route.id);
      break;
    case 'summary':
      el = await renderSummary(route.id);
      break;
    case 'history':
      el = await renderHistory();
      break;
    case 'share':
      el = await renderShare();
      break;
  }

  app.replaceChildren(el);
}

export function start(): void {
  window.addEventListener('hashchange', () => {
    void renderRoute();
  });
  void renderRoute();
}
