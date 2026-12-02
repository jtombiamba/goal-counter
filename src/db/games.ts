import type {
  Db,
  Game,
  GameDetail,
  GamePlayerWithName,
  GoalEvent,
  TeamSelection,
  TeamSide
} from './types';

const GAME_COLS =
  'id, started_at, ended_at, status, team_a_score, team_b_score';

function rowToGame(row: Record<string, unknown>): Game {
  return row as unknown as Game;
}

function insertTeam(
  db: Db,
  gameId: number,
  team: TeamSide,
  selection: TeamSelection
): void {
  for (const playerId of selection.starters) {
    db.exec(
      'INSERT INTO game_players (game_id, player_id, team, is_substitute) VALUES (?, ?, ?, 0)',
      { bind: [gameId, playerId, team] }
    );
  }
  for (const playerId of selection.subs) {
    db.exec(
      'INSERT INTO game_players (game_id, player_id, team, is_substitute) VALUES (?, ?, ?, 1)',
      { bind: [gameId, playerId, team] }
    );
  }
}

export function createGame(
  db: Db,
  teamA: TeamSelection,
  teamB: TeamSelection
): number {
  if (teamA.starters.length === 0 || teamB.starters.length === 0) {
    throw new Error('Each team needs at least one starter');
  }
  if (teamA.subs.length > 2 || teamB.subs.length > 2) {
    throw new Error('Each team can have at most 2 substitutes');
  }

  db.exec('BEGIN');
  try {
    db.exec("INSERT INTO games (status) VALUES ('in_progress')");
    const gameId = Number(db.selectValue('SELECT last_insert_rowid()'));
    insertTeam(db, gameId, 'A', teamA);
    insertTeam(db, gameId, 'B', teamB);
    db.exec('COMMIT');
    return gameId;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function endGame(db: Db, id: number): Game {
  db.exec(
    "UPDATE games SET status = 'finished', ended_at = datetime('now') WHERE id = ?",
    { bind: [id] }
  );
  return getGameRow(db, id);
}

export function listGames(db: Db): Game[] {
  return db
    .selectObjects(`SELECT ${GAME_COLS} FROM games ORDER BY started_at DESC`)
    .map(rowToGame);
}

export function getActiveGame(db: Db): Game | null {
  const row = db.selectObject(
    `SELECT ${GAME_COLS} FROM games WHERE status = 'in_progress' ORDER BY id DESC LIMIT 1`
  );
  return row ? rowToGame(row) : null;
}

export function getGameRow(db: Db, id: number): Game {
  const row = db.selectObject(`SELECT ${GAME_COLS} FROM games WHERE id = ?`, [id]);
  if (!row) throw new Error('Game not found');
  return rowToGame(row);
}

export function getGame(db: Db, id: number): GameDetail {
  const game = getGameRow(db, id);

  const teamA = db.selectObjects(
    `SELECT gp.player_id, p.name, gp.team, gp.is_substitute
     FROM game_players gp
     JOIN players p ON p.id = gp.player_id
     WHERE gp.game_id = ? AND gp.team = 'A'
     ORDER BY gp.is_substitute ASC, p.name COLLATE NOCASE`,
    [id]
  ) as unknown as GamePlayerWithName[];

  const teamB = db.selectObjects(
    `SELECT gp.player_id, p.name, gp.team, gp.is_substitute
     FROM game_players gp
     JOIN players p ON p.id = gp.player_id
     WHERE gp.game_id = ? AND gp.team = 'B'
     ORDER BY gp.is_substitute ASC, p.name COLLATE NOCASE`,
    [id]
  ) as unknown as GamePlayerWithName[];

  const events = db.selectObjects(
    'SELECT id, game_id, team, delta, player_id, event_type, created_at FROM goal_events WHERE game_id = ? ORDER BY created_at ASC, id ASC',
    [id]
  ) as unknown as GoalEvent[];

  return { ...game, teamA, teamB, events };
}
