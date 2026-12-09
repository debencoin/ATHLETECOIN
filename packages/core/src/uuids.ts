// Bluetooth LE identifiers.
//
// WRISTBAND: your existing AthleteCoin wristband firmware uses the Nordic UART
// Service (NUS). These UUIDs were taken from the shipped AthleteCoin/WristBand apps,
// so the new apps talk to the band you already own without a firmware change.
export const WRISTBAND = {
  service: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
  /** phone -> band (write) */
  rx: '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
  /** band -> phone (notify) */
  tx: '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
} as const;

// ISO-LINK: the Bluetooth protocol for the isokinetic machines. Your current
// Isokinetics app talks to the machine over Wi-Fi/TCP only (no Bluetooth). The
// ESP32 bridge firmware in /firmware/iso-ble-bridge exposes the machine over BLE
// with this service so ISO Connect and AthleteCoin can connect from a phone.
export const ISO_LINK = {
  service: '4a7c0001-8f6e-4d2a-9b1c-5e3f2a1b0c9d',
  /** phone -> machine: UTF-8 commands (START, STOP, SPEED ...) */
  command: '4a7c0002-8f6e-4d2a-9b1c-5e3f2a1b0c9d',
  /** machine -> phone: 16-byte binary telemetry frames, notify @ up to 100 Hz */
  telemetry: '4a7c0003-8f6e-4d2a-9b1c-5e3f2a1b0c9d',
  /** machine -> phone: newline-terminated JSON (status + signed set summaries) */
  events: '4a7c0004-8f6e-4d2a-9b1c-5e3f2a1b0c9d',
} as const;

export const DEVICE_NAME_PREFIX = {
  iso: 'ATHX-ISO',
} as const;

export type DeviceKind = 'wristband' | 'iso';

export function kindFromServices(serviceUUIDs: string[] | null | undefined, name?: string | null): DeviceKind | null {
  const s = (serviceUUIDs ?? []).map((u) => u.toLowerCase());
  if (s.includes(ISO_LINK.service) || name?.startsWith(DEVICE_NAME_PREFIX.iso)) return 'iso';
  if (s.includes(WRISTBAND.service)) return 'wristband';
  return null;
}
