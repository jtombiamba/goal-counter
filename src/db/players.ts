import type { Db, Player } from './types';

export function listPlayers(db: Db): Player[] {
  return db.selectObjects(
    'SELECT id, name, created_at FROM players ORDER BY name COLLATE NOCASE'
  ) as unknown as Player[];
}

export function addPlayer(db: Db, name: string): Player {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Player name is required');

  db.exec('INSERT INTO players (name) VALUES (?)', { bind: [trimmed] });
  const id = Number(db.selectValue('SELECT last_insert_rowid()'));

  return db.selectObject('SELECT id, name, created_at FROM players WHERE id = ?', [
    id
  ]) as unknown as Player;
}

export function renamePlayer(db: Db, id: number, name: string): Player {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Player name is required');

  db.exec('UPDATE players SET name = ? WHERE id = ?', { bind: [trimmed, id] });
  return db.selectObject('SELECT id, name, created_at FROM players WHERE id = ?', [
    id
  ]) as unknown as Player;
}

export function deletePlayer(db: Db, id: number): void {
  db.exec('DELETE FROM players WHERE id = ?', { bind: [id] });
}
