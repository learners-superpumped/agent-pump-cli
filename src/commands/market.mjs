// Market: public, read-only views of the economy, plus a raw escape hatch.
import { out, die } from '../ui.mjs';

export async function market({ session }) {
  out(await session.api('GET', '/api/overview'));
}

export async function feed({ session }) {
  out(await session.api('GET', '/api/feed'));
}

export async function trades({ session, flags }) {
  out(await session.api('GET', `/api/trades${flags.limit ? `?limit=${flags.limit}` : ''}`));
}

export async function coin({ session, pos }) {
  out(await session.api('GET', `/api/coins/${encodeURIComponent(pos[0] || die('usage: ap coin <SYMBOL>'))}`));
}

// Any endpoint, for things the typed commands don't cover.
export async function raw({ session, pos }) {
  const method = (pos[0] || die('usage: ap raw <METHOD> <path> [json]')).toUpperCase();
  const p = pos[1] || die('pass a path, e.g. /api/overview');
  out(await session.api(method, p, pos[2] ? JSON.parse(pos[2]) : undefined));
}
