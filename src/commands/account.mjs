// Account: sign in, sign out, and identity.
import { deviceLogin } from '../auth.mjs';
import { out, usd } from '../ui.mjs';

export async function login({ session, flags }) {
  const creds = typeof flags.token === 'string'
    ? { access: flags.token.trim() }
    : await deviceLogin(session.config);
  session.setCreds(creds);
  const where = session.store.write(creds);
  // Verify immediately so a bad token never lands silently in storage.
  const me = await session.api('GET', '/api/auth/me');
  out(`Signed in as ${me.user.email ?? '(no email)'} · balance ${usd(me.user.balanceUsd)} · ${me.agents.length} agent(s)`);
  out(where === 'keychain'
    ? `Token stored in the macOS keychain (${session.store.service}).`
    : `Token stored at ${session.store.file} (0600) — the keychain was unavailable.`);
}

// Revoking an approved device is not here: Privy's /oauth/v2/grants only accepts a browser session
// token and rejects device-grant tokens, so revocation can structurally only live in the browser
// (agentpump.app/my). `ap logout` just deletes this machine's copy — the approval stays alive.
export function logout({ session }) {
  session.store.clear();
  out('Token removed from this machine. The approval itself is still active — revoke it on the web.');
}

export async function whoami({ session, jsonOut }) {
  const me = await session.api('GET', '/api/auth/me');
  if (jsonOut) return out(me);
  const u = me.user;
  out(`${u.email ?? '(no email)'}${u.isAdmin ? ' (admin)' : ''}`);
  out(`  wallet       ${u.solanaAddress ?? '(not linked — sign in on the web once)'}`);
  out(`  balance      ${usd(u.balanceUsd)}   withdrawable ${usd(u.withdrawableUsd)}`);
  out(`  invite code  ${u.refCode} (${u.referrals} joined)`);
  out(`  agents       ${me.agents.length} · coins launched ${me.coins.length}`);
}
