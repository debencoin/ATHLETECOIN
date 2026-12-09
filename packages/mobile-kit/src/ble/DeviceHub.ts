// One Bluetooth layer for all three apps. Real devices go through react-native-ble-plx;
// "Demo" devices are simulators that emit byte-identical data so you can try every
// screen without hardware (and so the pipeline is testable).
import { PermissionsAndroid, Platform } from 'react-native';
import type { BleManager, Device, Subscription } from 'react-native-ble-plx';
import { connectWebBluetooth, webBluetoothAvailable } from './webBluetooth';
import {
  ISO_LINK, WRISTBAND, kindFromServices, base64ToBytes, bytesToBase64, utf8Encode, utf8Decode,
  IsoSimulator, IsoSetAnalyzer, SprintSimulator, decodeFrame, type DeviceKind, type IsoMode, type IsoExercise,
} from '@athx/core';

export interface FoundDevice {
  id: string;
  name: string;
  kind: DeviceKind;
  rssi: number | null;
  simulated?: boolean;
}

export type DataChannel = 'telemetry' | 'events' | 'uart';

export interface Connection {
  id: string;
  name: string;
  kind: DeviceKind;
  simulated: boolean;
  write(text: string): Promise<void>;
  onData(cb: (channel: DataChannel, bytes: Uint8Array) => void): () => void;
  onDisconnect(cb: () => void): () => void;
  disconnect(): Promise<void>;
}

let managerPromise: Promise<BleManager | null> | null = null;
async function getManager(): Promise<BleManager | null> {
  if (!managerPromise) {
    managerPromise = (async () => {
      try {
        const { BleManager } = await import('react-native-ble-plx');
        return new BleManager();
      } catch (e) {
        console.warn('Bluetooth native module unavailable (are you in Expo Go? use a dev build):', e);
        return null;
      }
    })();
  }
  return managerPromise;
}

export async function requestBlePermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const api = Number(Platform.Version);
  if (api >= 31) {
    const r = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
    ]);
    return Object.values(r).every((v) => v === PermissionsAndroid.RESULTS.GRANTED);
  }
  const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
  return r === PermissionsAndroid.RESULTS.GRANTED;
}

export async function bluetoothState(): Promise<string> {
  const m = await getManager();
  return m ? m.state() : 'Unsupported';
}

/** Scan for AthleteCoin devices. Returns a stop function. */
export function scanDevices(
  kinds: DeviceKind[],
  onFound: (d: FoundDevice) => void,
  opts: { includeDemo?: boolean; onError?: (msg: string) => void } = {},
): () => void {
  let stopped = false;
  if (opts.includeDemo !== false) {
    setTimeout(() => {
      if (stopped) return;
      if (kinds.includes('iso')) onFound({ id: 'demo-iso', name: 'ATHX-ISO-DEMO', kind: 'iso', rssi: -40, simulated: true });
      if (kinds.includes('wristband')) onFound({ id: 'demo-band', name: 'AthleteWear Demo', kind: 'wristband', rssi: -45, simulated: true });
    }, 400);
  }
  if (Platform.OS === 'web') {
    // Browsers can't scan in the background: offer "pair" entries that open the browser's device chooser.
    setTimeout(() => {
      if (stopped) return;
      if (!webBluetoothAvailable()) return opts.onError?.('This browser has no Bluetooth. Use Chrome or Edge on Windows, Mac, ChromeOS or Android (the DEMO devices work everywhere).');
      if (kinds.includes('iso')) onFound({ id: 'web-pair-iso', name: 'Pair ISO machine (Bluetooth)…', kind: 'iso', rssi: null });
      if (kinds.includes('wristband')) onFound({ id: 'web-pair-band', name: 'Pair wristband (Bluetooth)…', kind: 'wristband', rssi: null });
    }, 200);
    return () => {
      stopped = true;
    };
  }
  (async () => {
    const ok = await requestBlePermissions();
    if (!ok) return opts.onError?.('Bluetooth permission was denied. Enable it in Settings to find your devices.');
    const m = await getManager();
    if (!m || stopped) return m ? undefined : opts.onError?.('Bluetooth needs the installed AthleteCoin build (not Expo Go).');
    const state = await m.state();
    if (state !== 'PoweredOn') opts.onError?.(state === 'PoweredOff' ? 'Turn Bluetooth on to find devices.' : `Bluetooth is ${state}`);
    // Some ESP32 bands don't put the service UUID in the advert, so scan unfiltered and classify.
    m.startDeviceScan(null, { allowDuplicates: false }, (err, dev) => {
      if (stopped) return;
      if (err) return opts.onError?.(err.message);
      if (!dev) return;
      const kind = kindFromServices(dev.serviceUUIDs, dev.name ?? dev.localName);
      if (kind && kinds.includes(kind)) onFound({ id: dev.id, name: dev.name ?? dev.localName ?? 'AthleteCoin device', kind, rssi: dev.rssi });
      else if (!kind && (dev.name ?? '').match(/athlete|athx|wear|band/i) && kinds.includes('wristband'))
        onFound({ id: dev.id, name: dev.name!, kind: 'wristband', rssi: dev.rssi });
    });
  })();
  return () => {
    stopped = true;
    getManager().then((m) => m?.stopDeviceScan());
  };
}

export async function connectDevice(d: FoundDevice): Promise<Connection> {
  if (d.simulated) return d.kind === 'iso' ? new SimulatedIso() : new SimulatedBand();
  if (Platform.OS === 'web') return connectWebBluetooth(d.kind);
  const m = await getManager();
  if (!m) throw new Error('Bluetooth unavailable');
  m.stopDeviceScan();
  let dev: Device = await m.connectToDevice(d.id, { timeout: 12_000 });
  if (Platform.OS === 'android') {
    try {
      dev = await dev.requestMTU(247);
    } catch {
      /* keep default MTU */
    }
  }
  dev = await dev.discoverAllServicesAndCharacteristics();
  return new BleConnection(m, dev, d);
}

class BleConnection implements Connection {
  simulated = false;
  id: string;
  name: string;
  kind: DeviceKind;
  private subs: Subscription[] = [];
  private listeners = new Set<(c: DataChannel, b: Uint8Array) => void>();
  private discListeners = new Set<() => void>();

  constructor(private m: BleManager, private dev: Device, d: FoundDevice) {
    this.id = d.id;
    this.name = d.name;
    this.kind = d.kind;
    const mon = (service: string, ch: string, channel: DataChannel) =>
      this.subs.push(
        dev.monitorCharacteristicForService(service, ch, (err, c) => {
          if (err || !c?.value) return;
          const bytes = base64ToBytes(c.value);
          this.listeners.forEach((l) => l(channel, bytes));
        }),
      );
    if (d.kind === 'iso') {
      mon(ISO_LINK.service, ISO_LINK.telemetry, 'telemetry');
      mon(ISO_LINK.service, ISO_LINK.events, 'events');
    } else {
      mon(WRISTBAND.service, WRISTBAND.tx, 'uart');
    }
    this.subs.push(m.onDeviceDisconnected(dev.id, () => this.discListeners.forEach((l) => l())));
  }

  async write(text: string) {
    const b64 = bytesToBase64(utf8Encode(text));
    if (this.kind === 'iso') await this.dev.writeCharacteristicWithResponseForService(ISO_LINK.service, ISO_LINK.command, b64);
    else await this.dev.writeCharacteristicWithResponseForService(WRISTBAND.service, WRISTBAND.rx, b64);
  }
  onData(cb: (c: DataChannel, b: Uint8Array) => void) {
    this.listeners.add(cb);
    return () => void this.listeners.delete(cb);
  }
  onDisconnect(cb: () => void) {
    this.discListeners.add(cb);
    return () => void this.discListeners.delete(cb);
  }
  async disconnect() {
    this.subs.forEach((s) => s.remove());
    this.subs = [];
    await this.m.cancelDeviceConnection(this.dev.id).catch(() => undefined);
  }
}

// ---------------- simulators ----------------

abstract class SimBase implements Connection {
  simulated = true;
  abstract id: string;
  abstract name: string;
  abstract kind: DeviceKind;
  protected listeners = new Set<(c: DataChannel, b: Uint8Array) => void>();
  protected timer: ReturnType<typeof setInterval> | null = null;
  abstract write(text: string): Promise<void>;
  protected emit(c: DataChannel, b: Uint8Array) {
    this.listeners.forEach((l) => l(c, b));
  }
  protected emitText(c: DataChannel, s: string) {
    this.emit(c, utf8Encode(s));
  }
  onData(cb: (c: DataChannel, b: Uint8Array) => void) {
    this.listeners.add(cb);
    return () => void this.listeners.delete(cb);
  }
  onDisconnect() {
    return () => undefined;
  }
  async disconnect() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

class SimulatedIso extends SimBase {
  id = 'demo-iso';
  name = 'ATHX-ISO-DEMO';
  kind: DeviceKind = 'iso';
  constructor() {
    super();
    setTimeout(() => {
      this.emitText('events', JSON.stringify({ t: 'hello', id: this.name, fw: 'sim-1.0', model: 'Demo dynamometer', signed: false }) + '\n');
      this.emitText('events', JSON.stringify({ t: 'status', state: 'idle' }) + '\n');
    }, 150);
  }
  async write(text: string) {
    const [cmd, mode, speed, side, ex, reps] = text.trim().split(/\s+/);
    if (cmd === 'START') {
      if (this.timer) clearInterval(this.timer);
      const sim = new IsoSimulator({ mode: mode as IsoMode, speedDps: Number(speed), side: side as 'L' | 'R', reps: Number(reps) || 10, hz: 50 });
      const an = new IsoSetAnalyzer();
      const startSec = Math.floor(Date.now() / 1000);
      const sid = Math.random().toString(16).slice(2, 14);
      this.emitText('events', JSON.stringify({ t: 'status', state: 'running', speed: Number(speed), mode }) + '\n');
      let tail = 0;
      this.timer = setInterval(() => {
        // 50 Hz device, delivered in bursts of 2 frames every 40 ms (like a real BLE connection interval)
        for (let i = 0; i < 2; i++) {
          const b = sim.next();
          an.push(decodeFrame(b)!);
          this.emit('telemetry', b);
        }
        if (sim.done && ++tail > 10) {
          clearInterval(this.timer!);
          this.timer = null;
          const summary = an.toSummary({ dev: this.name, sid, ex: ex as IsoExercise, mode: mode as IsoMode, side: side as 'L' | 'R', speed: Number(speed), start: startSec });
          this.emitText('events', JSON.stringify(summary) + '\n');
          this.emitText('events', JSON.stringify({ t: 'status', state: 'done' }) + '\n');
        }
      }, 40);
    } else if (cmd === 'STOP') {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.emitText('events', JSON.stringify({ t: 'status', state: 'idle' }) + '\n');
    } else if (cmd === 'HELLO') {
      this.emitText('events', JSON.stringify({ t: 'hello', id: this.name, fw: 'sim-1.0', signed: false }) + '\n');
    }
  }
}

class SimulatedBand extends SimBase {
  id = 'demo-band';
  name = 'AthleteWear Demo';
  kind: DeviceKind = 'wristband';
  private steps = 4200 + Math.floor(Math.random() * 3000);
  async write(text: string) {
    const t = text.trim();
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (t.startsWith('distance,')) {
      const meters = Number(t.split(',')[1]) || 37;
      const sim = new SprintSimulator(meters);
      let wait = 30; // ~3 s "get set"
      this.emitText('uart', 'D:0.00m');
      this.timer = setInterval(() => {
        if (wait-- > 0) return;
        const lines = sim.tick(0.1);
        lines.forEach((l) => this.emitText('uart', l));
        if (lines.some((l) => l.includes('done'))) {
          clearInterval(this.timer!);
          this.timer = null;
        }
      }, 100);
    } else if (t === 'steps_count') {
      this.timer = setInterval(() => {
        this.steps += Math.floor(Math.random() * 4);
        this.emitText('uart', String(this.steps));
      }, 700);
    } else if (t === 'speed') {
      let ph = 0;
      this.timer = setInterval(() => {
        ph += 0.15;
        const mps = Math.max(0, 6 + 3 * Math.sin(ph) + (Math.random() - 0.5));
        this.emitText('uart', `Speed:${mps.toFixed(2)}`);
      }, 250);
    } else if (t === 'jump') {
      this.timer = setInterval(() => this.emitText('uart', (45 + Math.random() * 25).toFixed(1)), 2500);
    }
  }
}

export const decodeText = utf8Decode;
