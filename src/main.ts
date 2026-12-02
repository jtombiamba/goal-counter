import './styles.css';
import './sw-register';
import { start } from './ui/router';
import { activeGame } from './state/activeGame';
import { acquireWakeLock } from './wakeLock';

start();

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && activeGame.gameId != null) {
    void acquireWakeLock();
  }
});
