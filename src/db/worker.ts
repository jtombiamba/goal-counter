import { initDb, getDb } from './init';
import type { Db, TeamSelection, TeamSide } from './types';
import * as players from './players';
import * as games from './games';
import * as events from './events';

type Args = Record<string, unknown>;
type Handler = (db: Db, args: Args) => unknown;

const handlers: Record<string, Handler> = {
  listPlayers: (db) => players.listPlayers(db),
  addPlayer: (db, args) => players.addPlayer(db, String(args.name ?? '')),
  renamePlayer: (db, args) =>
    players.renamePlayer(db, Number(args.id), String(args.name ?? '')),
  deletePlayer: (db, args) => players.deletePlayer(db, Number(args.id)),

  createGame: (db, args) =>
    games.createGame(
      db,
      args.teamA as TeamSelection,
      args.teamB as TeamSelection
    ),
  endGame: (db, args) => games.endGame(db, Number(args.id)),
  listGames: (db) => games.listGames(db),
  getGame: (db, args) => games.getGame(db, Number(args.id)),
  getActiveGame: (db) => games.getActiveGame(db),

  recordGoal: (db, args) =>
    events.recordGoal(db, Number(args.id), args.team as TeamSide, Number(args.delta)),
  resetScore: (db, args) => events.resetScore(db, Number(args.id))
};

interface WorkerScope {
  onmessage: ((ev: MessageEvent) => void) | null;
  postMessage(message: unknown): void;
}

const ctx = self as unknown as WorkerScope;

ctx.onmessage = (ev: MessageEvent) => {
  const { id, method, args } = ev.data as {
    id: number;
    method: string;
    args: Args;
  };

  const handler = handlers[method];
  if (!handler) {
    ctx.postMessage({ id, ok: false, error: `Unknown method: ${method}` });
    return;
  }

  try {
    const result = handler(getDb(), args ?? {});
    ctx.postMessage({ id, ok: true, result });
  } catch (err) {
    ctx.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err)
    });
  }
};

initDb()
  .then(() => ctx.postMessage({ type: 'ready' }))
  .catch((err) => {
    ctx.postMessage({
      type: 'error',
      error: err instanceof Error ? err.message : String(err)
    });
  });
