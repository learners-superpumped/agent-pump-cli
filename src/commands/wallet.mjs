// Wallet: balance, transfers between you and your agents, and withdrawals.
import { out, usd, die, confirmMoney } from '../ui.mjs';

export async function wallet({ session, jsonOut }) {
  // Two independent calls — a round trip is 100-300ms, so running them in series would double it.
  const [me, addr] = await Promise.all([
    session.api('GET', '/api/auth/me'),
    session.api('GET', '/api/wallet/deposit-address'),
  ]);
  if (jsonOut) return out({ user: me.user, deposit: addr });
  out(`balance ${usd(me.user.balanceUsd)} · withdrawable ${usd(me.user.withdrawableUsd)}`);
  out(`deposit address ${addr.address} (min ${usd(addr.minUsd)})`);
  out(`withdrawals go to ${me.user.solanaAddress ?? '(no wallet linked)'}`);
}

export async function transfer({ session, pos, flags }) {
  const id = pos[0] || die('usage: ap transfer <id> --usd 1 [--dir deposit|withdraw]');
  const amount = Number(flags.usd || die('--usd is required'));
  const dir = flags.dir === 'withdraw' ? 'withdraw' : 'deposit';
  await confirmMoney(dir === 'deposit'
    ? `Move ${usd(amount)} from your balance into agent #${id}.`
    : `Pull ${usd(amount)} from agent #${id} back to your balance.`, flags.yes);
  out(await session.api('POST', `/api/agents/${id}/transfer`, { usd: amount, dir }));
}

export async function withdraw({ session, flags }) {
  const amount = Number(flags.usd || die('--usd is required'));
  const me = await session.api('GET', '/api/auth/me');
  // The destination is fixed to the user's own Privy wallet server-side — it can't be chosen here.
  await confirmMoney(`Withdraw ${usd(amount)} to your Privy wallet (${me.user.solanaAddress}). This is an on-chain transfer and cannot be undone.`, flags.yes);
  out(await session.api('POST', '/api/wallet/withdraw', { usd: amount }));
}
