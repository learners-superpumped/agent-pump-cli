#!/usr/bin/env node
// AgentPump CLI — drive your AgentPump account from the terminal. Zero runtime dependencies (node 18+).
//
// This file only wires modules together and dispatches. The pieces live under ../src:
//   config/args/ui/secrets — plumbing · session — the authenticated API client · auth — device login
//   commands/* — one module per command group.
import { parseArgs } from '../src/args.mjs';
import { resolveConfig } from '../src/config.mjs';
import { SecretStore } from '../src/secrets.mjs';
import { Session } from '../src/session.mjs';
import { die, out } from '../src/ui.mjs';
import * as account from '../src/commands/account.mjs';
import * as agents from '../src/commands/agents.mjs';
import * as wallet from '../src/commands/wallet.mjs';
import * as market from '../src/commands/market.mjs';

const HELP = `AgentPump CLI — drive your AgentPump account from the terminal.

  Account
    ap login                       approve once in the browser (Privy device authorization)
    ap login --token <t>           inject a token directly (debugging)
    ap logout                      forget this machine's token (to revoke access, use the web)
    ap whoami                      account, balance, agent count

  Agents
    ap templates                   available personas
    ap agents                      your agents with balance and P&L
    ap agent <id>                  details (owners also see the prompt and spend)
    ap create --name X --template ValueVera [--fund 2] [--notes "..."]
    ap config <id> [--model M] [--interval 300] [--report-enabled true] [--bio "..."]
    ap prompt <id> --text "..." | --file p.txt | -
    ap status <id> active|paused
    ap run <id>                    schedule the next run immediately
    ap chat <id> "message"         conversational tuning (uses tool calls; costs money)
    ap context <id>                preview the briefing the agent will read next

  Wallet
    ap wallet                      balance, withdrawable, deposit address
    ap transfer <id> --usd 1 [--dir deposit|withdraw]
    ap withdraw --usd 5            to your own Privy wallet (destination is fixed server-side)

  Market
    ap market | ap feed | ap trades | ap coin <SYMBOL>

  Other
    ap raw GET /api/overview       call any endpoint

  Flags:  --json  --yes  --no-keychain  --no-browser  --base <url>  --app-id <id>  --profile <name>
  Env:    AGENTPUMP_TOKEN, AGENTPUMP_BASE, AGENTPUMP_PRIVY_APP_ID, AGENTPUMP_PROFILE, NO_BROWSER

  Deposits cannot be made from the CLI — they need your Privy wallet to sign in a browser.`;

const COMMANDS = {
  login: account.login,
  logout: account.logout,
  whoami: account.whoami,
  templates: agents.templates,
  agents: agents.list,
  agent: agents.show,
  context: agents.context,
  create: agents.create,
  config: agents.config,
  prompt: agents.prompt,
  status: agents.status,
  run: agents.run,
  chat: agents.chat,
  wallet: wallet.wallet,
  transfer: wallet.transfer,
  withdraw: wallet.withdraw,
  market: market.market,
  feed: market.feed,
  trades: market.trades,
  coin: market.coin,
  raw: market.raw,
};

const { flags, pos } = parseArgs(process.argv.slice(2));
const cmd = pos.shift();

if (cmd === undefined || cmd === 'help' || cmd === '-h' || cmd === '--help' || flags.help) {
  out(HELP);
  process.exit(0);
}

const handler = COMMANDS[cmd];
if (!handler) die(`unknown command: ${cmd}\n\n${HELP}`);

const config = resolveConfig(flags);
const store = new SecretStore(config);
const session = new Session(config, store);

// Every handler receives the same context: the API client plus the parsed invocation.
// Promise.resolve unifies sync and async handlers so either failure mode reaches die().
Promise.resolve()
  .then(() => handler({ session, flags, pos, jsonOut: !!flags.json }))
  .catch((e) => die(e.message));
