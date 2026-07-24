// Best-effort browser opener for the login flow.
//
// The caller always prints the URL and code first, so this is pure convenience: it never throws and
// never blocks. If it can't (or shouldn't) open, the user just copies the link.
import { spawn } from 'node:child_process';

// Don't auto-open when it would be useless or land on the wrong machine:
//   - opted out (--no-browser, NO_BROWSER, or BROWSER='')
//   - not an interactive terminal (CI, piped output)
//   - a remote session — a browser would open on the remote host, not the user's screen
//   - headless Linux (no display server)
function shouldOpen(disabled) {
  const env = process.env;
  if (disabled || env.NO_BROWSER || env.BROWSER === '') return false;
  if (!process.stdout.isTTY) return false;
  if (env.SSH_CONNECTION || env.SSH_TTY) return false;
  if (process.platform === 'linux' && !env.DISPLAY && !env.WAYLAND_DISPLAY) return false;
  return true;
}

function opener(url) {
  if (process.platform === 'darwin') return ['open', [url]];
  // The empty title arg keeps `start` from treating a quoted URL as the window title.
  if (process.platform === 'win32') return ['cmd', ['/c', 'start', '', url]];
  const browser = process.env.BROWSER;
  return browser ? [browser, [url]] : ['xdg-open', [url]];
}

// Returns true only if we actually spawned an opener — the caller uses that to word its message.
export function openBrowser(url, { disabled = false } = {}) {
  if (!shouldOpen(disabled)) return false;
  const [cmd, args] = opener(url);
  try {
    const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
    child.on('error', () => {}); // e.g. xdg-open not installed — stay silent, URL is already shown
    child.unref();
    return true;
  } catch {
    return false;
  }
}
