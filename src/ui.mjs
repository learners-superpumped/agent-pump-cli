// Terminal I/O helpers, kept dependency-free.
import readline from 'node:readline/promises';

export function die(msg, code = 1) {
  console.error(`error: ${msg}`);
  process.exit(code);
}

export const out = (v) => console.log(typeof v === 'string' ? v : JSON.stringify(v, null, 2));
export const usd = (n) => (n === undefined || n === null ? '-' : `$${Number(n).toFixed(2)}`);
export const sleep = (ms) => new Promise((res) => { setTimeout(res, ms); });

export async function ask(q) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const a = await rl.question(q);
  rl.close();
  return a.trim();
}

// Actions that move money confirm first — the last line of defense against an agent running them
// without explicit intent. `skip` (from --yes) bypasses it once the amount and destination are set.
export async function confirmMoney(what, skip) {
  if (skip) return;
  const a = await ask(`${what}\nType 'yes' to continue: `);
  if (a !== 'yes') die('cancelled');
}
