import type { Db, Game, TeamSide } from './types';
import { getGameRow } from './games';

export function recordGoal(
  db: Db,
  gameId: number,
  team: TeamSide,
  delta: number
): Game {
  const game = getGameRow(db, gameId);
  if (game.status !== 'in_progress') throw new Error('Game is already finished');

  const a = team === 'A' ? game.team_a_score + delta : game.team_a_score;
  const b = team === 'B' ? game.team_b_score + delta : game.team_b_score;
  if (a < 0 || b < 0) throw new Error('Score cannot go below zero');

  db.exec('BEGIN');
  try {
    db.exec('INSERT INTO goal_events (game_id, team, delta) VALUES (?, ?, ?)', {
      bind: [gameId, team, delta]
    });
    db.exec('UPDATE games SET team_a_score = ?, team_b_score = ? WHERE id = ?', {
      bind: [a, b, gameId]
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { ...game, team_a_score: a, team_b_score: b };
}

export function resetScore(db: Db, gameId: number): Game {
  const game = getGameRow(db, gameId);
  if (game.status !== 'in_progress') throw new Error('Game is already finished');

  db.exec('BEGIN');
  try {
    db.exec(
      "INSERT INTO goal_events (game_id, team, delta, event_type) VALUES (?, 'A', 0, 'reset')",
      { bind: [gameId] }
    );
    db.exec('UPDATE games SET team_a_score = 0, team_b_score = 0 WHERE id = ?', {
      bind: [gameId]
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { ...game, team_a_score: 0, team_b_score: 0 };
}
