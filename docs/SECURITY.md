# Security notes — read before launch

## 1. The old apps leaked the treasury key (action required)

`AthleteCoin_4.apk` and `WristBand.apk` both contain, in plain text inside `assets/index.android.bundle`:

- the **private key** of the ATHX sending wallet `0x34cbd35050F01638E7324d289a6D959deA6CBa34`
- an Infura project key

Anyone with either APK can extract the key and move everything in that wallet. To fix it:

1. **Now:** from a clean device, send all ATHX and ETH out of `0x34cbd…CBa34` to a **new** wallet that has never been in app code.
2. Stop distributing the old APKs and unpublish them wherever they are listed.
3. Rotate the Infura key: delete it in the Infura dashboard and create a new one.
4. Fund a **separate, small treasury** wallet for payouts. Put its key only in the server's `TREASURY_PRIVATE_KEY`. Top it up regularly so a server breach can't drain everything.

This repo **does not contain** the leaked key or the Infura key.

## 2. How the new system keeps ATHX safe

- **No keys in apps.** Apps only call the rewards server, and the server alone signs the ERC-20 transfers.
- **Machines sign their sets.** Each ISO bridge has a unique HMAC secret. A user can't edit their watts without breaking the signature.
- **Replay protection.** Each `dev` + `sid` (and each sprint `sid`) pays only once.
- **Physics checks and caps.** The server also enforces per-set and per-day caps and limits sprints to 6 per day.
- **Claims are batched.** Rewards accrue as "pending". The athlete claims when they're above `MIN_CLAIM_ATHX`, so you pay gas once per claim, not once per workout.

## 3. Remaining risks to know about

- **The wristband doesn't sign its data.** The original band firmware has no secret, so a modified app could fake a sprint. The 40-yd table, plausibility floor and 6/day cap limit the damage. The real fix is to add the same HMAC signing to the band firmware.
- **The JSON file database is for a pilot.** Move to Postgres before large scale.
- **ATHX transfer behaviour.** The token contract has buy/sell fees and an `EnemyAddress` blacklist. Make sure the payout treasury is excluded from fees (`excludeFromFees`) so athletes receive the full amount.
