// Runtime configuration, resolved once from flags and environment.
//
// Defaults target production so `npx @agentpump/cli login` works with no setup. Point the CLI at a
// different deployment (self-hosted, a preview) purely through env — no topology is baked in here.
import os from 'node:os';
import path from 'node:path';

export const CONFIG_DIR = path.join(os.homedir(), '.agentpump');

// Privy's OAuth surface. Its app id is a public value (it also ships in the web bundle), so shipping
// the production default costs nothing.
export const PRIVY = 'https://auth.privy.io/api/oauth/v2';
export const DEVICE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';

// The public site proxies /api/* to the API server (Next.js rewrites), so the CLI talks to the brand
// domain and stays decoupled from where the backend is hosted.
const DEFAULT_BASE = 'https://agentpump.app';
const DEFAULT_APP_ID = 'cmrw3m8xp00ca0clhkmi2vikr';

export function resolveConfig(flags) {
  return {
    base: String(flags.base || process.env.AGENTPUMP_BASE || DEFAULT_BASE).replace(/\/$/, ''),
    appId: String(flags['app-id'] || process.env.AGENTPUMP_PRIVY_APP_ID || DEFAULT_APP_ID),
    // Separate credential slots so multiple deployments don't overwrite each other's tokens.
    profile: String(flags.profile || process.env.AGENTPUMP_PROFILE || 'default'),
    useKeychain: process.platform === 'darwin' && !flags['no-keychain'],
    noBrowser: !!flags['no-browser'],
    // An env token overrides stored credentials entirely (CI, one-off runs).
    envToken: process.env.AGENTPUMP_TOKEN || null,
  };
}
