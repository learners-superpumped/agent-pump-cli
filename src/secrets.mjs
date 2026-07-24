// Token storage: macOS keychain when available, otherwise a 0600 file.
//
// Privy's docs forbid storing tokens in a plaintext file and recommend the OS keychain. When the
// platform isn't darwin or `security` fails, we fall back to a file but say so — silently writing
// plaintext is the worst option.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { CONFIG_DIR } from './config.mjs';

export class SecretStore {
  constructor({ profile, useKeychain }) {
    this.service = profile === 'default' ? 'agentpump' : `agentpump-${profile}`;
    this.account = os.userInfo().username;
    this.useKeychain = useKeychain;
    this.file = path.join(CONFIG_DIR, `creds-${profile}.json`);
  }

  read() {
    if (this.useKeychain) {
      const r = spawnSync('security', ['find-generic-password', '-a', this.account, '-s', this.service, '-w'], { encoding: 'utf8' });
      if (r.status === 0) { try { return JSON.parse(r.stdout.trim()); } catch { /* corrupt — fall back to file */ } }
    }
    try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { return null; }
  }

  write(obj) {
    const json = JSON.stringify(obj);
    if (this.useKeychain) {
      // -U updates in place. Passing -w exposes the value in argv, but spawnSync bypasses the shell
      // so it never lands in shell history.
      const r = spawnSync('security', ['add-generic-password', '-a', this.account, '-s', this.service, '-w', json, '-U'], { encoding: 'utf8' });
      if (r.status === 0) return 'keychain';
    }
    fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
    fs.writeFileSync(this.file, json, { mode: 0o600 });
    fs.chmodSync(this.file, 0o600);
    return 'file';
  }

  clear() {
    if (this.useKeychain) spawnSync('security', ['delete-generic-password', '-a', this.account, '-s', this.service], { encoding: 'utf8' });
    try { fs.unlinkSync(this.file); } catch { /* nothing to remove */ }
  }
}
