# AthleteCoin Platform (ATHX)

Three apps, one Bluetooth layer, and one rewards server. Athletes earn **ATHX** from real, measured work: **watts** on isokinetic machines, plus sprints and steps from the wearable.

| | What it is | Folder |
|---|---|---|
| **AthleteCoin** | The main app from the Figma: onboarding, feed, Train & Earn, challenges, leaderboard, marketplace preview, wallet + claim, device connection | `apps/athletecoin` |
| **ISO Connect** | Replaces the PC software. Bluetooth control of the isokinetic machine with live watts, a torque–angle curve, a velocity profile, per-rep analysis, a limb symmetry index and earning ATHX from power. Built for sport and for rehab | `apps/iso-connect` |
| **ATHX Wear** | The wearable app: timed sprints (10/30/40 yd, 100 m), speed, steps and jumps. Works with your **current band** with no firmware change | `apps/wearable` |
| **Web app** | ISO Connect + AthleteCoin in the browser (Chrome/Edge). Uses Web Bluetooth to reach machines and bands, plus an **Import** tab for clinic PCs | `apps/*` (web build) |
| **PC Agent** | Watches the export folder of your **licensed isokinetic software** (Biodex, Humac, Cybex…) and uploads each set, so athletes earn ATHX from those machines too | `tools/pc-agent` |
| **Rewards server** | Accounts, verified sessions, watts → ATHX, daily caps and on-chain ATHX payouts. The only place the treasury key lives | `server` |
| **ISO BLE Bridge** | ESP32 firmware that gives the isokinetic machine Bluetooth and signs every set | `firmware/iso-ble-bridge` |
| Shared | Protocols, reward engine, theme (`@athx/core`), plus the BLE hub, hooks and UI kit (`@athx/mobile-kit`) | `packages/*` |

```
  ISO machine ──(ESP32 bridge, BLE "ISO-Link", signed sets)──┐
                                                             ├──► ISO Connect ─┐
  AthleteCoin band ──(BLE Nordic UART, same as before)───────┼──► ATHX Wear ───┼──► Rewards server ──► ATHX (Ethereum)
                                                             └──► AthleteCoin ─┘     (verifies, caps,      treasury → athlete
                                                                                       pays on claim)
```

All three apps sign into the **same account**, so ATHX earned in any of them lands in one wallet.

**ISO Connect**: connect, set up, live watts + torque–angle, set summary
![ISO Connect](docs/screenshots/iso-connect.png)

**AthleteCoin**: onboarding, home, Train & Earn, marketplace
![AthleteCoin](docs/screenshots/athletecoin.png)

**ATHX Wear**: timed 40-yd dash and steps
![ATHX Wear](docs/screenshots/wearable.png)

**One account across apps**: a set earned in ISO Connect shows up in the AthleteCoin wallet
![Earn to wallet](docs/screenshots/earn-to-wallet.png)

## ⚠️ Read first

The old AthleteCoin and WristBand APKs shipped the treasury wallet's **private key**. See [docs/SECURITY.md](docs/SECURITY.md) and move those funds before launch.

## Try it in 2 minutes (no hardware)

```bash
npm install
npm test                    # protocol + rewards + server tests
UNSIGNED_MULTIPLIER=1 npm run server:dev   # local server; lets DEMO sets pay ATHX
cd apps/iso-connect && EXPO_PUBLIC_API_URL=http://localhost:8080 npx expo start --web
```

Every app has a **DEMO machine / DEMO band** that sends byte-for-byte the same data as the real hardware. You can try the whole flow (connect → train → watts → ATHX → claim) in a browser.

## Run on phones (real Bluetooth)

Bluetooth needs a native build. It doesn't work in Expo Go.

```bash
npm i -g eas-cli && eas login
cd apps/iso-connect            # or apps/athletecoin, apps/wearable
EXPO_PUBLIC_API_URL=https://<your-server> eas build -p android --profile preview
```

That gives you an installable APK link. For iOS, use `-p ios` (needs an Apple Developer account). You can also run the **Build installable apps** GitHub Action after adding the `EXPO_TOKEN` secret and the `EXPO_PUBLIC_API_URL` variable.

## Deploy the rewards server

**Live now:** https://athx-rewards.onrender.com (health check: `/health`). All three apps use it by default; set `EXPO_PUBLIC_API_URL` to point a build somewhere else. It's on Render's free plan, so it sleeps when idle and its data resets on redeploy. Move it to Starter with a disk (as `render.yaml` sets up) before real users.


- **Render:** New → Blueprint → pick this repo (uses `render.yaml`). Then set `ETH_RPC_URL`, `TREASURY_PRIVATE_KEY` (a **new** wallet) and `DEVICE_KEYS`.
- **Anywhere with Docker:** `docker build -f server/Dockerfile -t athx . && docker run -p 8080:8080 -v athx:/data --env-file server/.env athx`

Every setting is listed in `server/.env.example`. With no treasury key set, everything works and rewards accrue as *pending* until you switch payouts on.

## Connect your isokinetic machines over Bluetooth

See [firmware/iso-ble-bridge/README.md](firmware/iso-ble-bridge/README.md). In short, flash an ESP32, run `npm run device:new -w @athx/server`, put the secret in the bridge and the server, then scan from ISO Connect.

## Machines that run licensed PC software

You keep running Biodex, Humac, Cybex or similar software. There are three ways to connect those machines to AthleteCoin:

1. **Web app → Import tab:** export the set's raw data and drop the file in. Power and work are recomputed from torque × angular velocity, and the athlete is credited.
2. **PC Agent (automatic):** run `tools/pc-agent` on the clinic PC, pointed at the export folder. Each new export uploads on its own.
3. **Live over Bluetooth at the same time:** wire the ESP32 bridge in `SOURCE_ANALOG` mode to the dynamometer's analog-output port. The licensed software keeps control of the machine while the phone or web app shows live watts.

Each clinic PC gets a **station key** (`POST /admin/stations`), and the server only accepts imports signed with it.

![Web import](docs/screenshots/web-import.png)

## How ATHX is earned

| Source | Rule (server-enforced, tunable) |
|---|---|
| ISO machine | **2 ATHX per kJ** of work (∫ watts dt). Only for machine-signed sets. Max 60/set |
| 40-yd dash | Original table: ≤4.30 s = 100 … ≤6.00 s = 0.25. Max 6 sprint rewards/day |
| 30 yd / 100 m | Scaled speed bands |
| Steps | 1 ATHX per 1,000 steps, max 20/day |
| All sources | Daily cap 300 ATHX; claim to wallet at ≥ 10 ATHX |

Protocol details: [docs/PROTOCOL.md](docs/PROTOCOL.md).

## Repo scripts

| | |
|---|---|
| `npm test` | core + server tests |
| `npm run typecheck` | all packages and apps |
| `npm run server:dev` | rewards server with reload |
| `npm run app` / `npm run iso` / `npm run wearable` | start an app (dev client) |
