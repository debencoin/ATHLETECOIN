# ISO BLE Bridge (ESP32)

Your current Isokinetics app talks to the machine **over Wi-Fi/TCP only** (no Bluetooth — it was built as `com.wifiapp` and only asks for Wi-Fi permissions). This firmware puts an ESP32 (~$8) on the machine so phones connect to it **directly over Bluetooth**, no PC.

It advertises as `ATHX-ISO-xxxx`, streams live torque / velocity / angle / **watts** at 50 Hz, and signs every finished set with the machine's secret so the rewards server only pays ATHX for real work.

## 1. Pick how the bridge reads the machine

Set `DATA_SOURCE` in `platformio.ini` (or at the top of `config.h`):

| Mode | When to use it | Wiring |
|---|---|---|
| `SOURCE_TCP_RELAY` | Keep the machine exactly as it is. The ESP32 joins the machine's Wi-Fi (same network the old app used, controller at `192.168.4.1`) and relays its data over Bluetooth. | None — just power the ESP32 near the machine |
| `SOURCE_SNIFF` | **Do this first** with TCP relay: it prints the machine's raw data to the USB serial monitor so the exact port and line format can be confirmed. | None |
| `SOURCE_DIRECT_SENSORS` | Machines with no usable controller output. Reads a load cell (HX711) on the lever and an encoder on the axis. | HX711 → GPIO16/17, encoder → GPIO18/19 |
| `SOURCE_SERIAL` | Controller has a UART/RS-232 port that prints `torque,velocity,angle` lines. | RX GPIO26, TX GPIO27 (use an RS-232 level shifter if needed) |
| `SOURCE_ANALOG` | **Keep using your licensed PC software.** Most dynamometers (Biodex System 3/4, Humac, Cybex) have an analog output port with torque, velocity and position voltages. The bridge reads those, so the licensed software runs the machine while ISO Connect gets the same live data over Bluetooth. | 3 signals → GPIO34/35/32 through the divider below |
| `SOURCE_SIMULATED` | Bench test with no machine. | None |

> **Important — confirm the TCP format.** The old app's code is compiled (Hermes bytecode), so the machine's exact port and packet layout couldn't be read out of it. `SOURCE_TCP_RELAY` accepts `torque,velocity,angle` or `T:…,V:…,A:…` lines on port `8080` by default. Run `SOURCE_SNIFF` once and send the serial-monitor output to whoever maintains this repo. Mapping it is a small change in `sourceRead()`.

## 2. Give the machine an identity

```bash
npm run device:new -w @athx/server -- 0001
```

Copy the printed `DEVICE_ID` / `DEVICE_SECRET_HEX` into `secrets.h` (copy from `secrets.h.example`). Add the same pair to the server's `DEVICE_KEYS` environment variable.

## 3. Flash

PlatformIO: `pio run -t upload && pio device monitor`
Arduino IDE: open `iso-ble-bridge.ino`, board **ESP32 Dev Module**, Upload.

Open **ISO Connect** → Scan → `ATHX-ISO-0001` → Train.

## Analog output wiring (SOURCE_ANALOG)

Analog outputs are typically ±5 V, but the ESP32 can only read 0–3.3 V. Put this divider on **each** of the torque, velocity and position signals:

```
machine signal ──[ 22 kΩ ]──┬── ESP32 GPIO (34 / 35 / 32)
                            ├──[ 10 kΩ ]── 3.3 V
                            └──[ 10 kΩ ]── GND        (machine analog GND ↔ ESP32 GND)
```

This maps ±5 V to about 0.42–2.27 V (`AN_MID_V 1.34`, `AN_DIVIDER_GAIN 5.4`). Look up the volts-per-unit for each channel in your dynamometer manual's analog-output section and put them in `AN_TORQUE_NM_PER_V`, `AN_VEL_DPS_PER_V` and `AN_POS_DEG_PER_V`. Sending `ZERO` with the machine at rest tares torque and velocity. If your outputs are ±10 V, use a 47 kΩ input resistor with `AN_MID_V 1.49` and `AN_DIVIDER_GAIN 10.4`.

## Calibration (direct sensors)

1. Lever unloaded → send `ZERO` (ISO Connect does this on request) to tare the load cell.
2. Hang a known mass `m` on the pad, read the raw counts from serial, and set `HX711_COUNTS_PER_NEWTON = counts / (m × 9.81)`.
3. Measure axis → pad distance into `LEVER_ARM_M`.
4. Fully extend the limb and set `ANGLE_OFFSET_DEG` so it reads 0°.

Power is computed as **P = |τ| × |ω|** (N·m × rad/s = W), and work is ∫P dt. ATHX is paid on that work.
