import { db } from '../db/client';
import { navigate } from './router';
import { h } from './dom';
import type { Game } from '../db/types';

export async function renderHistory(): Promise<HTMLElement> {
  const games = await db.listGames();

  const el = h(`
    <div class="screen">
      <div class="topbar">
        <button class="btn btn-back" id="back">← Back</button>
        <h1>History</h1>
      </div>
      <ul id="list" class="history-list"></ul>
    </div>
  `);

  el.querySelector('#back')!.addEventListener('click', () => navigate('#/'));

  const list = el.querySelector('#list') as HTMLElement;
  if (games.length === 0) {
    list.innerHTML = `<li class="empty">No games yet.</li>`;
    return el;
  }

  list.replaceChildren(...games.map((game) => gameRow(game)));

  return el;
}

function gameRow(game: Game): HTMLElement {
  const li = h(`
    <li class="history-row">
      <div class="history-info">
        <span class="history-date">${formatDate(game.started_at)}</span>
        <span class="history-status">${game.status === 'finished' ? 'Finished' : 'In progress'}</span>
      </div>
      <div class="history-score">
        <strong>${game.team_a_score}</strong> : <strong>${game.team_b_score}</strong>
      </div>
    </li>
  `);

  li.addEventListener('click', () => {
    navigate(`#/summary/${game.id}`);
  });

  return li;
}

function formatDate(value: string): string {
  const d = new Date(`${value.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}
