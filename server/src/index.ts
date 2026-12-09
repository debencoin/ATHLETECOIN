import { loadConfig } from './config';
import { Store } from './store';
import { Chain } from './chain';
import { createApp } from './app';

const cfg = loadConfig();
const store = new Store(cfg.dataDir);
const chain = new Chain(cfg);
const app = createApp(cfg, store, chain);

const server = app.listen(cfg.port, () => {
  console.log(`ATHX rewards server on :${cfg.port}`);
  console.log(`  payouts: ${chain.payoutsEnabled ? `ON from ${chain.treasuryAddress}` : 'OFF (set ETH_RPC_URL + TREASURY_PRIVATE_KEY)'}`);
  console.log(`  registered machines (env): ${Object.keys(cfg.deviceKeys).length}`);
});

const shutdown = () => {
  store.flush();
  server.close(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
