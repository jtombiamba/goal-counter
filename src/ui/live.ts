import { db } from '../db/client';
import { navigate } from './router';
import { h } from './dom';
import { activeGame, setActiveGame } from '../state/activeGame';
import {
  isWakeLockSupported,
  setWakeLockEnabled
} from '../wakeLock';
import type { Game, GameDetail, TeamSide } from '../db/types';

export async function renderLive(id: number): Promise<HTMLElement> {
  let game: GameDetail = await db.getGame(id);

  const el = h(`
    <div class="screen live">
      <div class="scoreboard">
        <div class="score-col">
          <span class="team-label">Team A</span>
          <span class="score" id="score-a">${game.team_a_score}</span>
        </div>
        <span class="vs">vs</span>
        <div class="score-col">
          <span class="team-label">Team B</span>
          <span class="score" id="score-b">${game.team_b_score}</span>
        </div>
      </div>

      <div class="controls">
        <div class="team-controls">
          <button class="btn btn-score btn-minus" id="minus-a" data-team="A">−</button>
          <button class="btn btn-score btn-plus" id="plus-a" data-team="A">+</button>
        </div>
        <div class="team-controls">
          <button class="btn btn-score btn-plus" id="plus-b" data-team="B">+</button>
          <button class="btn btn-score btn-minus" id="minus-b" data-team="B">−</button>
        </div>
      </div>

      <div class="rosters">
        <div class="roster" id="roster-a"></div>
        <div class="roster" id="roster-b"></div>
      </div>

      <div class="wakelock">
        <span id="wl-status" class="wl-status"></span>
        <label class="wl-toggle">
          <input type="checkbox" id="wl-checkbox" />
          <span>Keep screen on</span>
        </label>
      </div>

      <div class="bottom">
        <button class="btn" id="reset">Reset Score</button>
        <button class="btn btn-danger" id="end">End Game</button>
      </div>
    </div>
  `);

  const scoreA = el.querySelector('#score-a') as HTMLElement;
  const scoreB = el.querySelector('#score-b') as HTMLElement;
  const minusA = el.querySelector('#minus-a') as HTMLButtonElement;
  const minusB = el.querySelector('#minus-b') as HTMLButtonElement;

  renderRoster(el.querySelector('#roster-a') as HTMLElement, 'Team A', game.teamA);
  renderRoster(el.querySelector('#roster-b') as HTMLElement, 'Team B', game.teamB);

  const update = (g: Game) => {
    scoreA.textContent = String(g.team_a_score);
    scoreB.textContent = String(g.team_b_score);
    minusA.disabled = g.team_a_score === 0;
    minusB.disabled = g.team_b_score === 0;
  };
  update(game);

  const goal = async (team: TeamSide, delta: number) => {
    try {
      game = (await db.recordGoal(id, team, delta)) as GameDetail;
      update(game);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  };

  el.querySelector('#plus-a')!.addEventListener('click', () => goal('A', 1));
  el.querySelector('#minus-a')!.addEventListener('click', () => goal('A', -1));
  el.querySelector('#plus-b')!.addEventListener('click', () => goal('B', 1));
  el.querySelector('#minus-b')!.addEventListener('click', () => goal('B', -1));

  el.querySelector('#reset')!.addEventListener('click', async () => {
    if (!confirm('Reset the score to 0–0?')) return;
    try {
      game = (await db.resetScore(id)) as GameDetail;
      update(game);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  });

  el.querySelector('#end')!.addEventListener('click', async () => {
    if (!confirm('End the game?')) return;
    await setWakeLockEnabled(false);
    setActiveGame(null);
    try {
      await db.endGame(id);
      navigate(`#/summary/${id}`);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  });

  setupWakeLock(el);

  return el;
}

function renderRoster(
  container: HTMLElement,
  title: string,
  members: { name: string; is_substitute: number }[]
): void {
  const starters = members.filter((m) => !m.is_substitute);
  const subs = members.filter((m) => m.is_substitute);

  const list = h(`<div class="roster-inner"></div>`);
  list.innerHTML = `
    <h2>${title}</h2>
    <ul>${starters.map((m) => `<li>${escapeHtml(m.name)}</li>`).join('')}</ul>
    ${
      subs.length
        ? `<p class="muted">Subs</p><ul>${subs
            .map((m) => `<li>${escapeHtml(m.name)}</li>`)
            .join('')}</ul>`
        : ''
    }
  `;
  container.replaceChildren(list);
}

function setupWakeLock(el: HTMLElement): void {
  const status = el.querySelector('#wl-status') as HTMLElement;
  const checkbox = el.querySelector('#wl-checkbox') as HTMLInputElement;

  if (!isWakeLockSupported()) {
    status.textContent = 'Screen may dim on this browser';
    checkbox.disabled = true;
    return;
  }

  checkbox.checked = activeGame.keepScreenOn;
  if (activeGame.keepScreenOn) {
    void setWakeLockEnabled(true).then((held) => setStatus(held));
  } else {
    setStatus(false);
  }

  checkbox.addEventListener('change', () => {
    activeGame.keepScreenOn = checkbox.checked;
    void setWakeLockEnabled(checkbox.checked).then((held) => setStatus(held));
  });

  function setStatus(held: boolean) {
    status.textContent = held ? '● Screen stays on' : 'Screen may dim';
    status.classList.toggle('held', held);
  }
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
