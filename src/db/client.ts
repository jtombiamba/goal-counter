import type {
  Game,
  GameDetail,
  Player,
  TeamSelection,
  TeamSide
} from './types';
import DbWorker from './worker?worker';

interface WorkerMessage {
  id?: number;
  type?: string;
  ok?: boolean;
  result?: unknown;
  error?: string;
}

const worker = new DbWorker();
let seq = 0;
const pending = new Map<
  number,
  { resolve: (v: unknown) => void; reject: (e: Error) => void }
>();

let markReady!: () => void;
const ready = new Promise<void>((resolve) => {
  markReady = resolve;
});

worker.onmessage = (ev: MessageEvent) => {
  const msg = ev.data as WorkerMessage;

  if (msg.type === 'ready') {
    markReady();
    return;
  }

  if (msg.type === 'error') {
    rejectAll(new Error(msg.error ?? 'Database failed to initialize'));
    return;
  }

  if (msg.id != null) {
    const entry = pending.get(msg.id);
    if (!entry) return;
    pending.delete(msg.id);
    if (msg.ok) entry.resolve(msg.result);
    else entry.reject(new Error(msg.error ?? 'Unknown error'));
  }
};

function rejectAll(err: Error): void {
  for (const [, entry] of pending) entry.reject(err);
  pending.clear();
}

function call<T>(method: string, args?: Record<string, unknown>): Promise<T> {
  return ready.then(
    () =>
      new Promise<T>((resolve, reject) => {
        const id = ++seq;
        pending.set(id, {
          resolve: resolve as (v: unknown) => void,
          reject
        });
        worker.postMessage({ id, method, args });
      })
  );
}

export const db = {
  listPlayers: () => call<Player[]>('listPlayers'),
  addPlayer: (name: string) => call<Player>('addPlayer', { name }),
  renamePlayer: (id: number, name: string) =>
    call<Player>('renamePlayer', { id, name }),
  deletePlayer: (id: number) => call<void>('deletePlayer', { id }),

  createGame: (teamA: TeamSelection, teamB: TeamSelection) =>
    call<number>('createGame', { teamA, teamB }),
  endGame: (id: number) => call<Game>('endGame', { id }),
  listGames: () => call<Game[]>('listGames'),
  getGame: (id: number) => call<GameDetail>('getGame', { id }),
  getActiveGame: () => call<Game | null>('getActiveGame'),

  recordGoal: (id: number, team: TeamSide, delta: number) =>
    call<Game>('recordGoal', { id, team, delta }),
  resetScore: (id: number) => call<Game>('resetScore', { id })
};
