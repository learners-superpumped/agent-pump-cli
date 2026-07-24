// The authenticated client: holds credentials, refreshes them, and calls the API.
//
// The server only ever sees `Authorization: Bearer <access>`, so every command routes through
// Session.api and stays agnostic to how the token was obtained.
import { PRIVY } from './config.mjs';
import { die } from './ui.mjs';

// The server returns {"error":"CODE"} with no message — attach a human-readable hint here.
const HINTS = {
  AUTH_REQUIRED: 'Not signed in, or the session expired. Run `ap login`.',
  AUTH_INVALID: 'The server rejected the request (not an expiry).',
  FORBIDDEN: 'That agent belongs to someone else.',
  AGENT_LIMIT: 'You have reached the per-user agent limit.',
  INSUFFICIENT_BALANCE: 'Not enough balance — check `ap wallet`, then lower the amount or top up.',
  TEMPLATE_NOT_FOUND: 'Unknown template. Run `ap templates` for the list.',
  AMOUNT_INVALID: 'Input failed validation (name rules, minimum amount, interval range, …).',
  WALLET_NOT_LINKED: 'No wallet on this account — sign in on the web once so the address gets set.',
  RATE_LIMITED: 'Rate limited. Try again shortly.',
  AGENT_NOT_FOUND: 'No agent with that id.',
  COIN_NOT_FOUND: 'No coin with that symbol.',
};

export class Session {
  constructor(config, store) {
    this.config = config;
    this.store = store;
    this._creds = undefined; // undefined = not read yet (lazy — keychain read costs ~17ms)
    this._refreshing = null;
  }

  creds() {
    if (this._creds === undefined) {
      this._creds = this.config.envToken ? { access: this.config.envToken } : this.store.read();
    }
    return this._creds;
  }

  setCreds(c) { this._creds = c; }

  // Refresh tokens rotate on every use, so two concurrent refreshes both spend the same token and
  // one loses. Share the in-flight promise — the only safe shape when parallel requests 401 together.
  refresh() {
    const c = this.creds();
    if (!c?.refresh) return Promise.resolve(false);
    this._refreshing ??= (async () => {
      try {
        const r = await fetch(`${PRIVY}/token`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'privy-app-id': this.config.appId },
          body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: c.refresh }),
        });
        if (!r.ok) return false;
        const j = await r.json();
        this.setCreds({ access: j.access_token, refresh: j.refresh_token ?? c.refresh });
        this.store.write(this._creds);
        return true;
      } finally {
        this._refreshing = null;
      }
    })();
    return this._refreshing;
  }

  async api(method, p, body, retry = true) {
    const headers = { 'content-type': 'application/json' };
    const c = this.creds();
    if (c?.access) headers.authorization = `Bearer ${c.access}`;
    let r;
    try {
      r = await fetch(this.config.base + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) {
      return die(`${method} ${p} could not reach ${this.config.base}: ${e.message}`);
    }
    // The access token lasts 15 minutes — expiry is the normal path, not an error. Refresh quietly
    // and retry exactly once.
    if (r.status === 401 && retry && c?.refresh && await this.refresh()) return this.api(method, p, body, false);
    const text = await r.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!r.ok) {
      const code = data?.error || `HTTP_${r.status}`;
      return die(`${method} ${p} → ${r.status} ${code}${HINTS[code] ? `\n  ${HINTS[code]}` : ''}`);
    }
    return data;
  }
}
