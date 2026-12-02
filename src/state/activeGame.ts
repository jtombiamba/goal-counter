export const activeGame = {
  gameId: null as number | null,
  keepScreenOn: true
};

export function setActiveGame(gameId: number | null): void {
  activeGame.gameId = gameId;
  activeGame.keepScreenOn = true;
}
