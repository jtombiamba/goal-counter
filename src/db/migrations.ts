import type { Db } from './types';

const MIGRATIONS: string[] = [
  `
  CREATE TABLE players (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT    NOT NULL UNIQUE,
    created_at TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE games (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at   TEXT    NOT NULL DEFAULT (datetime('now')),
    ended_at     TEXT,
    status       TEXT    NOT NULL DEFAULT 'in_progress',
    team_a_score INTEGER NOT NULL DEFAULT 0,
    team_b_score INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE game_players (
    game_id       INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    player_id     INTEGER NOT NULL REFERENCES players(id),
    team          TEXT    NOT NULL CHECK (team IN ('A','B')),
    is_substitute INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (game_id, player_id)
  );

  CREATE TABLE goal_events (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id    INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    team       TEXT    NOT NULL CHECK (team IN ('A','B')),
    delta      INTEGER NOT NULL,
    player_id  INTEGER REFERENCES players(id),
    event_type TEXT    NOT NULL DEFAULT 'goal',
    created_at TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX idx_events_game ON goal_events(game_id, created_at);
  CREATE INDEX idx_games_started ON games(started_at DESC);
  `
];

export function migrate(db: Db): void {
  const current = Number(db.selectValue('PRAGMA user_version') ?? 0);
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}
