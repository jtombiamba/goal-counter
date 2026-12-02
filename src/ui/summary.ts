import { db } from '../db/client';
import { navigate } from './router';
import { h } from './dom';

export async function renderSummary(id: number): Promise<HTMLElement> {
  const game = await db.getGame(id);

  const events = game.events
    .map((ev) => {
      const time = formatTime(ev.created_at);
      if (ev.event_type === 'reset') {
        return `<li class="event event-reset"><span>${time}</span> Reset to 0–0</li>`;
      }
      const team = ev.team === 'A' ? 'Team A' : 'Team B';
      const action = ev.delta > 0 ? `+${ev.delta} goal` : `${ev.delta} (undo)`;
      return `<li class="event"><span>${time}</span> ${team}: ${action}</li>`;
    })
    .join('');

  const el = h(`
    <div class="screen">
      <div class="topbar">
        <button class="btn btn-back" id="back">← Back</button>
        <h1>Summary</h1>
      </div>
      <div class="final-score">
        <div class="score-col">
          <span class="team-label">Team A</span>
          <span class="score">${game.team_a_score}</span>
        </div>
        <span class="vs">vs</span>
        <div class="score-col">
          <span class="team-label">Team B</span>
          <span class="score">${game.team_b_score}</span>
        </div>
      </div>
      <p class="muted">${game.ended_at ? formatDateTime(game.ended_at) : ''}</p>
      <div class="rosters">
        <div class="roster">${rosterHtml('Team A', game.teamA)}</div>
        <div class="roster">${rosterHtml('Team B', game.teamB)}</div>
      </div>
      <h2>Events</h2>
      <ul class="event-list">${events || '<li class="empty">No goals scored.</li>'}</ul>
      <div class="button-stack">
        <button class="btn btn-primary" id="new">New Game</button>
        <button class="btn" id="home">Back to Home</button>
      </div>
    </div>
  `);

  el.querySelector('#back')!.addEventListener('click', () => navigate('#/history'));
  el.querySelector('#new')!.addEventListener('click', () => navigate('#/setup'));
  el.querySelector('#home')!.addEventListener('click', () => navigate('#/'));

  return el;
}

function rosterHtml(
  title: string,
  members: { name: string; is_substitute: number }[]
): string {
  const starters = members.filter((m) => !m.is_substitute);
  const subs = members.filter((m) => m.is_substitute);
  const list = starters.map((m) => `<li>${escapeHtml(m.name)}</li>`).join('');
  const subList = subs.map((m) => `<li>${escapeHtml(m.name)}</li>`).join('');
  return `
    <h2>${title}</h2>
    <ul>${list}</ul>
    ${subs.length ? `<p class="muted">Subs</p><ul>${subList}</ul>` : ''}
  `;
}

function formatTime(value: string): string {
  const d = new Date(`${value.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateTime(value: string): string {
  const d = new Date(`${value.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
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
