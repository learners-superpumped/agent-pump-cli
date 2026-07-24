// Privy device authorization (RFC 8628) — the login flow.
//
// No app secret is involved, which is why this package is safe to publish: approval lives entirely
// in the user's browser, and the CLI only ever receives its own tokens.
import { PRIVY, DEVICE_GRANT } from './config.mjs';
import { die, sleep } from './ui.mjs';
import { openBrowser } from './browser.mjs';

export async function deviceLogin(config) {
  const H = { 'content-type': 'application/json', 'privy-app-id': config.appId };
  const dr = await fetch(`${PRIVY}/device_authorization`, { method: 'POST', headers: H, body: '{}' });
  if (!dr.ok) {
    return die(`device authorization failed (${dr.status}): ${(await dr.text()).slice(0, 300)}`);
  }
  const d = await dr.json();
  const url = d.verification_uri_complete;
  console.log(`\nApprove this device in your browser:\n  ${url}\n\n  Code: ${d.user_code}\n`);
  // Best-effort convenience — the URL is already shown, so this only ever helps.
  if (openBrowser(url, { disabled: config.noBrowser })) console.log('Opened your browser.\n');
  process.stdout.write('Waiting for approval...');

  let interval = (d.interval || 5) * 1000;
  const deadline = Date.now() + (d.expires_in || 600) * 1000;
  for (;;) {
    if (Date.now() > deadline) return die('\ntimed out — run `ap login` again.');
    await sleep(interval);
    process.stdout.write('.');
    const r = await fetch(`${PRIVY}/token`, {
      method: 'POST', headers: H, body: JSON.stringify({ grant_type: DEVICE_GRANT, device_code: d.device_code }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { console.log(''); return { access: j.access_token, refresh: j.refresh_token }; }
    if (j.error === 'authorization_pending') continue;
    if (j.error === 'slow_down') { interval += 5000; continue; } // RFC 8628: back off by 5s
    if (j.error === 'access_denied') return die('\ndenied in the browser.');
    if (j.error === 'expired_token') return die('\nthe code expired — run `ap login` again.');
    return die(`\nunexpected response ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
  }
}
