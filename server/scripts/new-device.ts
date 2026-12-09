// Generates an id + HMAC secret for a new ISO bridge.
//   npm run device:new -w @athx/server -- 1A2B
// Put the secret in firmware/iso-ble-bridge/secrets.h AND in the server's DEVICE_KEYS.
import { randomBytes } from 'node:crypto';

const suffix = (process.argv[2] ?? randomBytes(2).toString('hex')).toUpperCase();
const id = `ATHX-ISO-${suffix}`;
const secret = randomBytes(32).toString('hex');

console.log(`\nDevice id:  ${id}\nSecret:     ${secret}\n`);
console.log('firmware/iso-ble-bridge/secrets.h:');
console.log(`  #define DEVICE_ID "${id}"\n  #define DEVICE_SECRET_HEX "${secret}"\n`);
console.log('Server env (merge into DEVICE_KEYS):');
console.log(`  DEVICE_KEYS={"${id}":"${secret}"}\n`);
