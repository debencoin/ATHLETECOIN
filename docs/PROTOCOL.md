# Device protocols

All three apps share one Bluetooth layer (`packages/mobile-kit/src/ble/DeviceHub.ts`) and one set of parsers (`packages/core`). Both protocols below are covered by unit tests in `packages/core/test`.

## Wristband (your existing band, unchanged)

Recovered from the shipped AthleteCoin and WristBand Android apps. The band uses the **Nordic UART Service**:

| | UUID |
|---|---|
| Service | `6e400001-b5a3-f393-e0a9-e50e24dcca9e` |
| RX (phone → band, write) | `6e400002-b5a3-f393-e0a9-e50e24dcca9e` |
| TX (band → phone, notify) | `6e400003-b5a3-f393-e0a9-e50e24dcca9e` |

Phone → band (UTF-8):

| Command | Meaning |
|---|---|
| `distance,9` / `distance,27` / `distance,37` / `distance,100` | arm a timed run of 10 yd / 30 yd / 40 yd / 100 m (meters) |
| `speed` | stream speed |
| `steps_count` | stream step count |
| `jump` | stream jumps |
| `{"cmd":"SET_ALARM",…}` | alarm (not used by the new apps) |

Band → phone (UTF-8):

| Message | Meaning |
|---|---|
| `D:12.34m` | distance so far. The clock starts at the first value > 0 |
| `37.00m,done` | finish line reached; clock stops |
| `Speed:4.21` | speed in m/s (× 2.23694 = mph) |
| `1532` | steps (in steps mode) |

## ISO-Link (isokinetic machines, via the ESP32 bridge)

| | UUID | Properties |
|---|---|---|
| Service | `4a7c0001-8f6e-4d2a-9b1c-5e3f2a1b0c9d` | advertised; device name `ATHX-ISO-xxxx` |
| Command | `4a7c0002-…` | write (UTF-8, newline-terminated) |
| Telemetry | `4a7c0003-…` | notify, 18-byte frames, 50 Hz |
| Events | `4a7c0004-…` | notify, newline-terminated JSON (may span packets) |

### Commands

```
TIME <unix seconds>          set bridge clock (sent automatically on connect)
HELLO                        → hello + status events
START <mode> <deg/s> <L|R> <exercise> <reps>
                             mode = isokinetic | isotonic | isometric | passive
STOP
SPEED <deg/s>
ZERO                         tare load cell
```

### Telemetry frame (little-endian, 18 bytes)

| Offset | Type | Field | Unit |
|---|---|---|---|
| 0 | u8 | type | `0xA1` |
| 1 | u8 | seq | wraps; gaps = dropped frames |
| 2 | u32 | t | ms since set start |
| 6 | i16 | torque | 0.1 N·m |
| 8 | i16 | velocity | 0.1 °/s (+ = extension) |
| 10 | i16 | angle | 0.1 ° |
| 12 | u16 | power | 0.1 W = \|τ\| × \|ω rad/s\| |
| 14 | u16 | reps | completed |
| 16 | u8 | phase | 0 idle, 1 concentric, 2 eccentric, 3 isometric |
| 17 | u8 | flags | bit0 right side, bit1 safety stop, bit2 calibrating |

### Events

```json
{"t":"hello","id":"ATHX-ISO-0001","fw":"1.0.0","signed":true}
{"t":"status","state":"idle|armed|running|paused|done|fault","msg":"…"}
{"t":"set","v":1,"dev":"ATHX-ISO-0001","sid":"9f2c…","ex":"knee_ext_flex","mode":"isokinetic",
 "side":"R","speed":60,"start":1765270000,"dur_ms":35240,"reps":10,"work_j":2596,
 "peak_dw":1910,"avg_dw":820,"peak_dnm":1820,"rom_dd":950,"sig":"<64 hex>"}
```

All summary numbers are integers so the signature is byte-identical in C and TypeScript.

**Signature:** `sig = HMAC-SHA256(deviceSecret, canonical)`, where `canonical` is the fields
`v|dev|sid|ex|mode|side|speed|start|dur_ms|reps|work_j|peak_dw|avg_dw|peak_dnm|rom_dd` joined by `|`.
The server looks up the secret by `dev` (env `DEVICE_KEYS` or `POST /admin/devices`), checks the signature, rejects replays (`dev`+`sid`), and runs physics checks before paying.

## Watts → ATHX

```
work (J) = Σ power × Δt          (machine integrates at 100 Hz)
ATHX     = work_kJ × ATHX_PER_KJ (default 2), max 60 per set, max 300 per day
```

A typical 10-rep knee set is 1.5–2.6 kJ, which pays 3–5 ATHX. Tune this with the server env vars `ATHX_PER_KJ`, `MAX_ATHX_PER_SET` and `DAILY_CAP_ATHX`.

The server rejects a set when:

- peak power is over 3,000 W or average power is over 1,500 W
- the reported work is more than peak power × duration
- the set is shorter than 5 s or longer than 20 min
- the set has no completed reps
