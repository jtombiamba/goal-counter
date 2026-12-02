import { db } from '../db/client';
import { navigate } from './router';
import { h } from './dom';
import { setActiveGame } from '../state/activeGame';

type Pick = 'none' | 'starter' | 'sub';

const teamA = new Map<number, Pick>();
const teamB = new Map<number, Pick>();

export async function renderSetup(): Promise<HTMLElement> {
  teamA.clear();
  teamB.clear();

  const players = await db.listPlayers();

  const el = h(`
    <div class="screen">
      <div class="topbar">
        <button class="btn btn-back" id="back">← Back</button>
        <h1>New Game</h1>
      </div>
      <p class="muted">Pick 5 starters and up to 2 substitutes per team.</p>
      <div class="teams">
        <div class="team" id="team-a"></div>
        <div class="team" id="team-b"></div>
      </div>
      <button class="btn btn-primary btn-block" id="start">Start Game</button>
    </div>
  `);

  el.querySelector('#back')!.addEventListener('click', () => navigate('#/'));

  const a = el.querySelector('#team-a') as HTMLElement;
  const b = el.querySelector('#team-b') as HTMLElement;

  a.append(...buildTeamPanel('Team A', players, teamA));
  b.append(...buildTeamPanel('Team B', players, teamB));

  el.querySelector('#start')!.addEventListener('click', async () => {
    const err = validate();
    if (err) {
      alert(err);
      return;
    }

    try {
      const gameId = await db.createGame(toSelection(teamA), toSelection(teamB));
      setActiveGame(gameId);
      navigate(`#/live/${gameId}`);
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  });

  return el;
}

function buildTeamPanel(
  title: string,
  players: { id: number; name: string }[],
  picks: Map<number, Pick>
): HTMLElement[] {
  if (players.length === 0) {
    return [
      h(`
        <div class="team-panel">
          <h2>${title}</h2>
          <p class="empty">No players. Add players first.</p>
        </div>
      `)
    ];
  }

  const panel = h(`<div class="team-panel"><h2>${title}</h2></div>`);
  const rows = players.map((player) => {
    const row = h(`
      <label class="pick-row">
        <span>${escapeHtml(player.name)}</span>
        <select>
          <option value="none">—</option>
          <option value="starter">Starter</option>
          <option value="sub">Sub</option>
        </select>
      </label>
    `);
    picks.set(player.id, 'none');
    const select = row.querySelector('select') as HTMLSelectElement;
    select.addEventListener('change', () => {
      picks.set(player.id, select.value as Pick);
    });
    return row;
  });

  panel.append(...rows);
  return [panel];
}

function toSelection(picks: Map<number, Pick>) {
  const starters: number[] = [];
  const subs: number[] = [];
  for (const [id, pick] of picks) {
    if (pick === 'starter') starters.push(id);
    else if (pick === 'sub') subs.push(id);
  }
  return { starters, subs };
}

function validate(): string | null {
  const a = toSelection(teamA);
  const b = toSelection(teamB);

  if (a.starters.length !== 5 || b.starters.length !== 5) {
    return 'Each team needs exactly 5 starters.';
  }
  if (a.subs.length > 2 || b.subs.length > 2) {
    return 'Each team can have at most 2 substitutes.';
  }
  const aIds = new Set([...a.starters, ...a.subs]);
  const bIds = new Set([...b.starters, ...b.subs]);
  for (const id of aIds) {
    if (bIds.has(id)) return 'A player cannot be on both teams.';
  }
  return null;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    };
    return map[c];
  });
}
