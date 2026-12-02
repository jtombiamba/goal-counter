import type { Database } from '@sqlite.org/sqlite-wasm';

export type Db = Database;

export interface Player {
  id: number;
  name: string;
  created_at: string;
}

export type TeamSide = 'A' | 'B';

export interface Game {
  id: number;
  started_at: string;
  ended_at: string | null;
  status: 'in_progress' | 'finished';
  team_a_score: number;
  team_b_score: number;
}

export interface GamePlayer {
  game_id: number;
  player_id: number;
  team: TeamSide;
  is_substitute: number;
}

export interface GamePlayerWithName {
  player_id: number;
  name: string;
  team: TeamSide;
  is_substitute: number;
}

export type EventType = 'goal' | 'reset';

export interface GoalEvent {
  id: number;
  game_id: number;
  team: TeamSide;
  delta: number;
  player_id: number | null;
  event_type: EventType;
  created_at: string;
}

export interface TeamSelection {
  starters: number[];
  subs: number[];
}

export interface GameDetail extends Game {
  teamA: GamePlayerWithName[];
  teamB: GamePlayerWithName[];
  events: GoalEvent[];
}
