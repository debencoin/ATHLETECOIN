import { Contract, JsonRpcProvider, Wallet, formatUnits, parseUnits, isAddress } from 'ethers';
import { ERC20_MIN_ABI } from '@athx/core';
import type { ServerConfig } from './config';

/** ATHX on-chain access. Payouts only work when TREASURY_PRIVATE_KEY + ETH_RPC_URL are set. */
export class Chain {
  private provider: JsonRpcProvider | null;
  private token: Contract | null;
  private wallet: Wallet | null;
  private decimals: number | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(cfg: ServerConfig) {
    this.provider = cfg.rpcUrl ? new JsonRpcProvider(cfg.rpcUrl) : null;
    this.wallet = this.provider && cfg.treasuryKey ? new Wallet(cfg.treasuryKey, this.provider) : null;
    this.token = this.provider ? new Contract(cfg.tokenAddress, ERC20_MIN_ABI as unknown as string[], this.wallet ?? this.provider) : null;
  }

  get payoutsEnabled() {
    return !!this.wallet;
  }
  get treasuryAddress() {
    return this.wallet?.address ?? null;
  }

  private async dec(): Promise<number> {
    if (this.decimals === null) this.decimals = Number(await this.token!.decimals());
    return this.decimals;
  }

  async balanceOf(address: string): Promise<number | null> {
    if (!this.token || !isAddress(address)) return null;
    try {
      const [raw, d] = await Promise.all([this.token.balanceOf(address), this.dec()]);
      return Number(formatUnits(raw, d));
    } catch {
      return null;
    }
  }

  /** Sends ATHX from the treasury. Calls are serialized so nonces never collide. */
  transfer(to: string, athx: number): Promise<string> {
    const run = async () => {
      if (!this.wallet || !this.token) throw new Error('Payouts are not configured on this server');
      if (!isAddress(to)) throw new Error('Invalid wallet address');
      const d = await this.dec();
      const amount = parseUnits(athx.toFixed(Math.min(6, d)), d);
      const tx = await this.token.transfer(to, amount);
      await tx.wait(1);
      return tx.hash as string;
    };
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => undefined);
    return p;
  }
}

/** Test/dev double. */
export class FakeChain {
  sent: { to: string; athx: number }[] = [];
  payoutsEnabled = true;
  treasuryAddress = '0x0000000000000000000000000000000000000001';
  async balanceOf() {
    return 0;
  }
  async transfer(to: string, athx: number) {
    this.sent.push({ to, athx });
    return `0xfake${this.sent.length}`;
  }
}

export type ChainLike = Pick<Chain, 'payoutsEnabled' | 'balanceOf' | 'transfer' | 'treasuryAddress'>;
