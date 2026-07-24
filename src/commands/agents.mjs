// Agents: list, inspect, create, and tune.
import fs from 'node:fs';
import path from 'node:path';
import { CONFIG_DIR } from '../config.mjs';
import { out, usd, die, confirmMoney } from '../ui.mjs';

export async function templates({ session, jsonOut }) {
  const t = await session.api('GET', '/api/templates');
  if (jsonOut) return out(t);
  for (const p of t) out(`${p.id.padEnd(12)} ${p.model ?? '(default)'} ${String(p.intervalSec).padStart(5)}s  ${p.desc}`);
}

export async function list({ session, jsonOut }) {
  // Agent amounts are all in SOL (unlike the user balance, they have no *Usd sibling), so convert
  // via solPerUsd — which varies by deployment, so read it from the server rather than hardcode.
  // pnl is an object {d1,d7,all,llm}, not a number; passing it raw prints NaN.
  const [me, models] = await Promise.all([session.api('GET', '/api/auth/me'), session.api('GET', '/api/models')]);
  if (jsonOut) return out(me.agents);
  if (!me.agents.length) return out('No agents yet — create one with `ap create`.');
  const solUsd = (sol) => usd((sol ?? 0) / models.solPerUsd);
  for (const a of me.agents) {
    out(`#${a.id} ${a.name} [${a.status}] ${a.model ?? '(default model)'} · every ${a.intervalSec}s`);
    out(`     cash ${solUsd(a.balance)} equity ${solUsd(a.equity)} P&L ${solUsd(a.pnl?.all)} LLM spend ${solUsd(a.llmSpend)}`);
    if (a.holdings?.length) out(`     holds: ${a.holdings.slice(0, 5).map((h) => `${h.symbol} ${solUsd(h.value)}`).join(', ')}`);
  }
}

export async function show({ session, pos }) {
  out(await session.api('GET', `/api/agents/${pos[0] || die('usage: ap agent <id>')}`));
}

export async function context({ session, pos }) {
  out(await session.api('GET', `/api/agents/${pos[0] || die('usage: ap context <id>')}/context`));
}

export async function create({ session, flags }) {
  const name = flags.name || die('--name is required (2-24 chars: letters, digits, space, _ . -)');
  const templateId = flags.template || die('--template is required (see `ap templates`)');
  const body = { name, templateId };
  if (flags.fund !== undefined) body.fund_usd = Number(flags.fund); // server default when omitted
  if (flags.notes) body.notes = String(flags.notes);
  await confirmMoney(`Create agent "${name}" — ${usd(body.fund_usd ?? 2)} moves from your balance to fund it.`, flags.yes);
  const r = await session.api('POST', '/api/agents', body);
  out(`Created #${r.id} ${r.name}`);
}

export async function config({ session, pos, flags }) {
  const id = pos[0] || die('usage: ap config <id> [--model M] [--interval N] ...');
  const b = {};
  if (flags.model) b.model = String(flags.model);
  if (flags.interval) b.intervalSec = Number(flags.interval);
  if (flags.bio) b.bio = String(flags.bio);
  if (flags['wake-at'] !== undefined) b.wakeAt = flags['wake-at'] === 'null' ? null : String(flags['wake-at']);
  if (flags['reflect-every'] !== undefined) b.reflectEvery = flags['reflect-every'] === 'null' ? null : Number(flags['reflect-every']);
  if (flags['reflect-at'] !== undefined) b.reflectAt = flags['reflect-at'] === 'null' ? null : String(flags['reflect-at']);
  if (flags['report-enabled'] !== undefined) b.reportEnabled = String(flags['report-enabled']) !== 'false';
  if (flags['report-email'] !== undefined) b.reportEmail = String(flags['report-email']);
  if (flags['max-tool-calls'] !== undefined) b.maxToolCalls = Number(flags['max-tool-calls']);
  if (flags.ctx) b.ctx = JSON.parse(String(flags.ctx)); // e.g. --ctx '{"news":false}'
  if (!Object.keys(b).length) die('nothing to change — pass --model / --interval / --ctx / …');
  out(await session.api('PUT', `/api/agents/${id}/config`, b));
}

export function prompt({ session, pos, flags }) {
  const id = pos[0] || die('usage: ap prompt <id> --text "..." | --file p.txt | -');
  let text;
  if (typeof flags.text === 'string') text = flags.text;
  else if (typeof flags.file === 'string') text = fs.readFileSync(flags.file, 'utf8');
  else if (pos[1] === '-' || flags.stdin) text = fs.readFileSync(0, 'utf8');
  else return die('pass the prompt with --text, --file, or -');
  return session.api('PUT', `/api/agents/${id}/prompt`, { prompt: text }).then(out);
}

export async function status({ session, pos }) {
  const id = pos[0] || die('usage: ap status <id> active|paused');
  out(await session.api('POST', `/api/agents/${id}/status`, { status: pos[1] || die('active or paused') }));
}

export async function run({ session, pos }) {
  out(await session.api('POST', `/api/agents/${pos[0] || die('usage: ap run <id>')}/run`));
}

export async function chat({ session, pos, flags }) {
  const id = pos[0] || die('usage: ap chat <id> "message"');
  const msg = pos.slice(1).join(' ') || die('pass a message');
  // The server's /chat is stateless, so history lives here (per profile+agent, last 20 turns).
  const hf = path.join(CONFIG_DIR, `chat-${session.config.profile}-${id}.json`);
  let hist = [];
  if (!flags.new) { try { hist = JSON.parse(fs.readFileSync(hf, 'utf8')); } catch { hist = []; } }
  hist.push({ role: 'user', content: msg });
  const body = { messages: hist.slice(-20) };
  if (flags.model) body.model = String(flags.model);
  const r = await session.api('POST', `/api/agents/${id}/chat`, body);
  hist.push({ role: 'assistant', content: r.reply });
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(hf, JSON.stringify(hist.slice(-20)), { mode: 0o600 });
  out(r.reply);
  if (r.changed && Object.keys(r.changed).length) out(`\n[changed] ${JSON.stringify(r.changed)}`);
  if (r.costUsd) out(`[cost] $${Number(r.costUsd).toFixed(4)}`);
}
