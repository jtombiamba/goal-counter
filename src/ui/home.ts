import { db } from '../db/client';
import { navigate } from './router';
import { h } from './dom';

export async function renderHome(): Promise<HTMLElement> {
  const el = h(`
    <div class="screen">
      <h1>Goal Counter</h1>
      <p class="muted">5v5 football score tracker</p>
      <div id="active" class="active-card"></div>
      <div class="button-stack">
        <button data-nav="#/setup" class="btn btn-primary">New Game</button>
        <button data-nav="#/players" class="btn">Players</button>
        <button data-nav="#/history" class="btn">History</button>
        <button data-nav="#/share" class="btn">Share / Install</button>
      </div>
    </div>
  `);

  el.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.getAttribute('data-nav')!));
  });

  const activeBox = el.querySelector('#active') as HTMLElement;
  try {
    const active = await db.getActiveGame();
    if (active) {
      activeBox.innerHTML = `
        <p class="muted">Active game</p>
        <div class="active-score">
          <span>Team A <strong>${active.team_a_score}</strong></span>
          <span class="vs">vs</span>
          <span><strong>${active.team_b_score}</strong> Team B</span>
        </div>
        <button class="btn btn-primary btn-block" id="resume">Resume Game</button>
      `;
      activeBox.querySelector('#resume')!.addEventListener('click', () => {
        navigate(`#/live/${active.id}`);
      });
    }
  } catch {
    activeBox.textContent = '';
  }

  return el;
}
