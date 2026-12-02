import { db } from '../db/client';
import { navigate } from './router';
import { h } from './dom';
import type { Player } from '../db/types';

export async function renderPlayers(): Promise<HTMLElement> {
  const el = h(`
    <div class="screen">
      <div class="topbar">
        <button class="btn btn-back" id="back">← Back</button>
        <h1>Players</h1>
      </div>
      <form id="add-form" class="add-form">
        <input id="name" type="text" placeholder="Add player" autocomplete="off" />
        <button type="submit" class="btn btn-primary">Add</button>
      </form>
      <ul id="list" class="player-list"></ul>
    </div>
  `);

  el.querySelector('#back')!.addEventListener('click', () => navigate('#/'));
  el.querySelector('#add-form')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = el.querySelector('#name') as HTMLInputElement;
    try {
      await db.addPlayer(input.value);
      input.value = '';
      await refreshList(el);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  });

  await refreshList(el);
  return el;
}

async function refreshList(el: HTMLElement): Promise<void> {
  const list = el.querySelector('#list') as HTMLElement;
  const players = await db.listPlayers();

  if (players.length === 0) {
    list.innerHTML = `<li class="empty">No players yet. Add some to start a game.</li>`;
    return;
  }

  list.replaceChildren(
    ...players.map((player) => playerRow(player, el))
  );
}

function playerRow(player: Player, root: HTMLElement): HTMLElement {
  const li = h(`
    <li class="player-row">
      <span class="player-name"></span>
      <button class="btn btn-small" data-action="rename">Rename</button>
      <button class="btn btn-small btn-danger" data-action="delete">Delete</button>
    </li>
  `);

  (li.querySelector('.player-name') as HTMLElement).textContent = player.name;

  li.querySelector('[data-action="rename"]')!.addEventListener('click', async () => {
    const name = prompt('Rename player', player.name);
    if (name == null) return;
    try {
      await db.renamePlayer(player.id, name);
      await refreshList(root);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  });

  li.querySelector('[data-action="delete"]')!.addEventListener('click', async () => {
    if (!confirm(`Delete ${player.name}?`)) return;
    try {
      await db.deletePlayer(player.id);
      await refreshList(root);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  });

  return li;
}
