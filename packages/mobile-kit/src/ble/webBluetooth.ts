// Web Bluetooth transport: lets the web app (Chrome / Edge on Windows, macOS,
// ChromeOS, Android) connect straight to the ISO bridge and the wristband.
// Safari/Firefox don't support Web Bluetooth; the web app says so.
import { ISO_LINK, WRISTBAND, utf8Encode, type DeviceKind } from '@athx/core';
import type { Connection, DataChannel } from './DeviceHub';

/* eslint-disable @typescript-eslint/no-explicit-any */
type BtChar = any;
type BtDevice = any;

export function webBluetoothAvailable(): boolean {
  const nav = (globalThis as any).navigator;
  return !!nav?.bluetooth?.requestDevice;
}

export async function connectWebBluetooth(kind: DeviceKind): Promise<Connection> {
  const bt = (globalThis as any).navigator?.bluetooth;
  if (!bt) throw new Error('This browser has no Bluetooth. Use Chrome or Edge on Windows, Mac, ChromeOS or Android.');
  const device: BtDevice =
    kind === 'iso'
      ? await bt.requestDevice({ filters: [{ services: [ISO_LINK.service] }, { namePrefix: 'ATHX-ISO' }], optionalServices: [ISO_LINK.service] })
      : await bt.requestDevice({ acceptAllDevices: true, optionalServices: [WRISTBAND.service] });
  const server = await device.gatt.connect();
  const listeners = new Set<(c: DataChannel, b: Uint8Array) => void>();
  const disc = new Set<() => void>();
  const emit = (c: DataChannel) => (ev: any) => {
    const dv: DataView = ev.target.value;
    const bytes = new Uint8Array(dv.buffer.slice(dv.byteOffset, dv.byteOffset + dv.byteLength));
    listeners.forEach((l) => l(c, bytes));
  };
  let writeChar: BtChar;
  let chunk = 20;
  if (kind === 'iso') {
    const svc = await server.getPrimaryService(ISO_LINK.service);
    writeChar = await svc.getCharacteristic(ISO_LINK.command);
    const tlm = await svc.getCharacteristic(ISO_LINK.telemetry);
    const evt = await svc.getCharacteristic(ISO_LINK.events);
    tlm.addEventListener('characteristicvaluechanged', emit('telemetry'));
    evt.addEventListener('characteristicvaluechanged', emit('events'));
    await tlm.startNotifications();
    await evt.startNotifications();
    chunk = 180;
  } else {
    const svc = await server.getPrimaryService(WRISTBAND.service);
    writeChar = await svc.getCharacteristic(WRISTBAND.rx);
    const tx = await svc.getCharacteristic(WRISTBAND.tx);
    tx.addEventListener('characteristicvaluechanged', emit('uart'));
    await tx.startNotifications();
  }
  device.addEventListener('gattserverdisconnected', () => disc.forEach((d) => d()));

  return {
    id: device.id,
    name: device.name ?? (kind === 'iso' ? 'ATHX-ISO' : 'AthleteCoin band'),
    kind,
    simulated: false,
    async write(text: string) {
      const bytes = utf8Encode(text);
      for (let i = 0; i < bytes.length; i += chunk) {
        const part = bytes.slice(i, i + chunk);
        if (writeChar.writeValueWithResponse) await writeChar.writeValueWithResponse(part);
        else await writeChar.writeValue(part);
      }
    },
    onData(cb) {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    onDisconnect(cb) {
      disc.add(cb);
      return () => void disc.delete(cb);
    },
    async disconnect() {
      try {
        device.gatt.disconnect();
      } catch {
        /* already gone */
      }
    },
  };
}
