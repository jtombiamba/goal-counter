import { navigate } from './router';
import { h } from './dom';
import {
  canInstall,
  promptInstall,
  detectPlatform,
  onInstallStateChange,
  type Platform
} from './install';

export async function renderShare(): Promise<HTMLElement> {
  const url = window.location.origin;
  const platform = detectPlatform();

  const el = h(`
    <div class="screen">
      <div class="topbar">
        <button class="btn btn-back" id="back">← Back</button>
        <h1>Share / Install</h1>
      </div>

      <p class="muted">Anyone with this link can open and install the app on their own phone.</p>
      <div class="url-box">${escapeHtml(url)}</div>

      <div class="button-stack">
        <button class="btn btn-primary" id="share">Share</button>
        <button class="btn" id="copy">Copy Link</button>
        <button class="btn" id="install" hidden>Install App</button>
      </div>

      <div class="install-guide">
        <h2>How to install</h2>
        ${installGuideHtml(platform)}
      </div>

      <p class="muted small">Each phone keeps its own local stats. Sharing the link shares the app, not the game data.</p>
    </div>
  `);

  el.querySelector('#back')!.addEventListener('click', () => navigate('#/'));

  el.querySelector('#share')!.addEventListener('click', async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Goal Counter',
          text: 'Track our 5v5 scores',
          url
        });
      } catch {
        // User cancelled.
      }
    } else {
      await copy(url);
      flash(el, 'Link copied');
    }
  });

  el.querySelector('#copy')!.addEventListener('click', async () => {
    await copy(url);
    flash(el, 'Link copied');
  });

  const installBtn = el.querySelector('#install') as HTMLButtonElement;
  const refreshInstall = () => {
    installBtn.hidden = !canInstall();
  };
  refreshInstall();
  const unsubscribe = onInstallStateChange(refreshInstall);
  installBtn.addEventListener('click', async () => {
    const ok = await promptInstall();
    if (!ok) flash(el, 'Install was dismissed');
  });

  el.addEventListener('DOMNodeRemoved', () => unsubscribe(), { once: true });

  return el;
}

function installGuideHtml(platform: Platform): string {
  switch (platform) {
    case 'ios':
      return `<ol>
        <li>Tap the <strong>Share</strong> button in Safari.</li>
        <li>Choose <strong>Add to Home Screen</strong>.</li>
        <li>Tap <strong>Add</strong> to finish.</li>
      </ol>`;
    case 'android':
      return `<ol>
        <li>Use the <strong>Install App</strong> button above, or</li>
        <li>Open the <strong>⋮</strong> menu in Chrome.</li>
        <li>Choose <strong>Install app</strong>.</li>
      </ol>`;
    default:
      return `<p>Click the install icon in the address bar, or use <strong>⋮ → Install Goal Counter</strong>.</p>`;
  }
}

async function copy(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
}

function flash(el: HTMLElement, message: string): void {
  const box = h(`<div class="flash">${escapeHtml(message)}</div>`);
  el.prepend(box);
  setTimeout(() => box.remove(), 2000);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    };
    return map[c];
  });
}
