/*
  AthleteCoin ISO BLE Bridge  (ESP32)
  ------------------------------------
  Makes an isokinetic machine connect to phones over Bluetooth LE using the
  ISO-Link protocol (docs/PROTOCOL.md), so ISO Connect / AthleteCoin can run it
  with no PC. Every finished set is summarised and HMAC-SHA256 signed with this
  machine's secret, so the rewards server can trust the watts it pays ATHX for.

  Board: any ESP32 (ESP32-WROOM DevKit is fine). Arduino-ESP32 core 2.x or 3.x.
*/
#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <WiFi.h>
#include <sys/time.h>
#include "mbedtls/md.h"
#include "config.h"
#if __has_include("secrets.h")
#include "secrets.h"
#else
#warning "secrets.h missing: using an insecure demo identity. Copy secrets.h.example to secrets.h"
#define DEVICE_ID "ATHX-ISO-UNREG"
#define DEVICE_SECRET_HEX "0000000000000000000000000000000000000000000000000000000000000000"
#endif

#define FW_VERSION "1.0.0"
static const char* SVC_UUID = "4a7c0001-8f6e-4d2a-9b1c-5e3f2a1b0c9d";
static const char* CMD_UUID = "4a7c0002-8f6e-4d2a-9b1c-5e3f2a1b0c9d";
static const char* TLM_UUID = "4a7c0003-8f6e-4d2a-9b1c-5e3f2a1b0c9d";
static const char* EVT_UUID = "4a7c0004-8f6e-4d2a-9b1c-5e3f2a1b0c9d";

BLEServer* server;
BLECharacteristic *cmdChar, *tlmChar, *evtChar;
volatile bool phoneConnected = false;
uint16_t mtuPayload = 20;

// ---------------- session state ----------------
enum Phase : uint8_t { IDLE = 0, CONCENTRIC = 1, ECCENTRIC = 2, ISOMETRIC = 3 };
struct SetCfg { String mode = "isokinetic"; int speed = 60; char side = 'R'; String ex = "knee_ext_flex"; int reps = 10; };
SetCfg cfg;
bool running = false;
uint32_t setStartMs = 0;
uint32_t setStartUnix = 0;
uint8_t seq = 0;
uint16_t reps = 0;
double workJ = 0, activeS = 0;
float peakW = 0, peakNm = 0, minAng = 1e9, maxAng = -1e9;
char sid[17];

// rep detection
int strokeDir = 0; float strokeStart = 0; bool sawExtension = false;

// latest sample
float torqueNm = 0, velDps = 0, angleDeg = 0, powerW = 0;
Phase phase = IDLE;

void zeroSensors();
void forwardToMachine(const String& cmd);

// ---------------- helpers ----------------
void sendEvent(const String& json) {
  if (!phoneConnected) return;
  String line = json + "\n";
  for (size_t i = 0; i < line.length(); i += mtuPayload) {
    String chunk = line.substring(i, i + mtuPayload);
    evtChar->setValue((uint8_t*)chunk.c_str(), chunk.length());
    evtChar->notify();
    delay(4);
  }
}

void sendStatus(const char* state, const char* msg = nullptr) {
  String j = String("{\"t\":\"status\",\"state\":\"") + state + "\",\"mode\":\"" + cfg.mode + "\",\"speed\":" + cfg.speed;
  if (msg) j += String(",\"msg\":\"") + msg + "\"";
  sendEvent(j + "}");
}

void sendHello() {
  sendEvent(String("{\"t\":\"hello\",\"id\":\"") + DEVICE_ID + "\",\"fw\":\"" FW_VERSION "\",\"model\":\"ISO bridge\",\"signed\":true}");
}

uint32_t nowUnix() {
  struct timeval tv; gettimeofday(&tv, nullptr);
  return (uint32_t)tv.tv_sec;
}

void hexToBytes(const char* hex, uint8_t* out, size_t n) {
  for (size_t i = 0; i < n; i++) { char b[3] = { hex[2 * i], hex[2 * i + 1], 0 }; out[i] = strtoul(b, nullptr, 16); }
}

String hmacHex(const String& msg) {
  uint8_t key[32]; hexToBytes(DEVICE_SECRET_HEX, key, 32);
  uint8_t mac[32];
  mbedtls_md_context_t ctx; mbedtls_md_init(&ctx);
  mbedtls_md_setup(&ctx, mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), 1);
  mbedtls_md_hmac_starts(&ctx, key, 32);
  mbedtls_md_hmac_update(&ctx, (const uint8_t*)msg.c_str(), msg.length());
  mbedtls_md_hmac_finish(&ctx, mac);
  mbedtls_md_free(&ctx);
  char out[65]; for (int i = 0; i < 32; i++) sprintf(out + 2 * i, "%02x", mac[i]);
  return String(out);
}

// ---------------- set lifecycle ----------------
void startSet() {
  running = true; setStartMs = millis(); setStartUnix = nowUnix();
  reps = 0; workJ = 0; activeS = 0; peakW = 0; peakNm = 0; minAng = 1e9; maxAng = -1e9;
  strokeDir = 0; sawExtension = false;
  for (int i = 0; i < 8; i++) sprintf(sid + 2 * i, "%02x", (uint8_t)esp_random());
  sendStatus("running");
}

void finishSet() {
  if (!running) return;
  running = false;
  uint32_t durMs = millis() - setStartMs;
  long work = lround(workJ);
  long peakDw = lround(peakW * 10), avgDw = activeS > 0 ? lround((workJ / activeS) * 10) : 0;
  long peakDnm = lround(peakNm * 10), romDd = maxAng > minAng ? lround((maxAng - minAng) * 10) : 0;
  // MUST match canonicalSummary() in packages/core/src/protocols/isolink.ts
  String canon = String("1|") + DEVICE_ID + "|" + sid + "|" + cfg.ex + "|" + cfg.mode + "|" + cfg.side + "|" + cfg.speed + "|" +
                 setStartUnix + "|" + durMs + "|" + reps + "|" + work + "|" + peakDw + "|" + avgDw + "|" + peakDnm + "|" + romDd;
  String j = String("{\"t\":\"set\",\"v\":1,\"dev\":\"") + DEVICE_ID + "\",\"sid\":\"" + sid + "\",\"ex\":\"" + cfg.ex +
             "\",\"mode\":\"" + cfg.mode + "\",\"side\":\"" + cfg.side + "\",\"speed\":" + cfg.speed + ",\"start\":" + setStartUnix +
             ",\"dur_ms\":" + durMs + ",\"reps\":" + reps + ",\"work_j\":" + work + ",\"peak_dw\":" + peakDw + ",\"avg_dw\":" + avgDw +
             ",\"peak_dnm\":" + peakDnm + ",\"rom_dd\":" + romDd + ",\"sig\":\"" + hmacHex(canon) + "\"}";
  sendEvent(j);
  sendStatus("done");
  Serial.println(j);
}

void handleCommand(String line) {
  line.trim();
  Serial.printf("cmd: %s\n", line.c_str());
  if (line.startsWith("TIME ")) {
    struct timeval tv = { (time_t)line.substring(5).toInt(), 0 }; settimeofday(&tv, nullptr);
  } else if (line == "HELLO") {
    sendHello(); sendStatus(running ? "running" : "idle");
  } else if (line.startsWith("START")) {
    // START <mode> <speed> <side> <exercise> <reps>
    char mode[16] = "isokinetic", side[2] = "R", ex[32] = "knee_ext_flex"; int sp = 60, rp = 10;
    sscanf(line.c_str(), "START %15s %d %1s %31s %d", mode, &sp, side, ex, &rp);
    cfg.mode = mode; cfg.speed = constrain(sp, 0, 600); cfg.side = side[0] == 'L' ? 'L' : 'R'; cfg.ex = ex; cfg.reps = constrain(rp, 1, 100);
    if (nowUnix() < 1600000000) sendStatus("fault", "clock not set");
    forwardToMachine(line);
    startSet();
  } else if (line == "STOP") {
    forwardToMachine(line);
    finishSet();
    sendStatus("idle");
  } else if (line.startsWith("SPEED ")) {
    cfg.speed = constrain(line.substring(6).toInt(), 0, 600); forwardToMachine(line);
  } else if (line == "ZERO") {
    zeroSensors();
  }
}

// ---------------- data sources ----------------
#if DATA_SOURCE == SOURCE_DIRECT_SENSORS
volatile long encCount = 0; long hxOffset = 0;
void IRAM_ATTR encISR() { bool a = digitalRead(PIN_ENC_A), b = digitalRead(PIN_ENC_B); encCount += (a == b) ? 1 : -1; }
long hxRead() {
  while (digitalRead(PIN_HX711_DOUT)) delayMicroseconds(10);
  long v = 0;
  for (int i = 0; i < 24; i++) { digitalWrite(PIN_HX711_SCK, 1); delayMicroseconds(1); v = (v << 1) | digitalRead(PIN_HX711_DOUT); digitalWrite(PIN_HX711_SCK, 0); delayMicroseconds(1); }
  digitalWrite(PIN_HX711_SCK, 1); delayMicroseconds(1); digitalWrite(PIN_HX711_SCK, 0);
  if (v & 0x800000) v |= ~0xFFFFFF;
  return v;
}
void sourceBegin() {
  pinMode(PIN_HX711_DOUT, INPUT); pinMode(PIN_HX711_SCK, OUTPUT);
  pinMode(PIN_ENC_A, INPUT_PULLUP); pinMode(PIN_ENC_B, INPUT_PULLUP);
  attachInterrupt(PIN_ENC_A, encISR, CHANGE);
  zeroSensors();
}
void zeroSensors() { long s = 0; for (int i = 0; i < 10; i++) s += hxRead(); hxOffset = s / 10; }
float lastAngle = 0; uint32_t lastT = 0;
bool sourceRead(float& tq, float& vel, float& ang) {
  float force = (hxRead() - hxOffset) / HX711_COUNTS_PER_NEWTON;
  tq = force * LEVER_ARM_M;
  ang = encCount * 360.0f / ENCODER_COUNTS_PER_REV + ANGLE_OFFSET_DEG;
  uint32_t t = micros(); float dt = lastT ? (t - lastT) / 1e6f : 0.01f; lastT = t;
  float raw = dt > 0 ? (ang - lastAngle) / dt : 0; lastAngle = ang;
  vel = 0.7f * vel + 0.3f * raw;  // light low-pass
  return true;
}
void forwardToMachine(const String&) {}

#elif DATA_SOURCE == SOURCE_TCP_RELAY || DATA_SOURCE == SOURCE_SNIFF
WiFiClient machine; String rx;
void sourceBegin() {
  WiFi.mode(WIFI_STA); WiFi.begin(MACHINE_WIFI_SSID, MACHINE_WIFI_PASS);
  Serial.printf("Joining machine Wi-Fi %s", MACHINE_WIFI_SSID);
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) { delay(250); Serial.print('.'); }
  Serial.println(WiFi.status() == WL_CONNECTED ? " ok" : " FAILED");
}
void zeroSensors() { if (machine.connected()) machine.print("ZERO\n"); }
void ensureMachine() {
  if (machine.connected() || WiFi.status() != WL_CONNECTED) return;
  if (machine.connect(MACHINE_HOST, MACHINE_PORT)) Serial.println("Connected to machine controller");
}
bool sourceRead(float& tq, float& vel, float& ang) {
  ensureMachine();
  bool got = false;
  while (machine.available()) {
    char c = machine.read();
#if DATA_SOURCE == SOURCE_SNIFF
    Serial.printf("%02X ", (uint8_t)c); if (c == '\n') Serial.println();
#endif
    if (c == '\n') {
      // Accepts "torque,velocity,angle" or "T:12.3,V:60,A:45" — adjust after sniffing.
      float a = 0, b = 0, d = 0; const char* s = rx.c_str();
      while (*s && !(isdigit(*s) || *s == '-' || *s == '.')) s++;
      if (sscanf(s, "%f%*[^-0-9.]%f%*[^-0-9.]%f", &a, &b, &d) == 3) { tq = a; vel = b; ang = d; got = true; }
      rx = "";
    } else if (rx.length() < 200) rx += c;
  }
  return got;
}
void forwardToMachine(const String& cmd) { if (machine.connected()) machine.print(cmd + "\n"); }

#elif DATA_SOURCE == SOURCE_SERIAL
String rx;
void sourceBegin() { Serial2.begin(MACHINE_UART_BAUD, SERIAL_8N1, PIN_UART_RX, PIN_UART_TX); }
void zeroSensors() { Serial2.print("ZERO\n"); }
bool sourceRead(float& tq, float& vel, float& ang) {
  bool got = false;
  while (Serial2.available()) {
    char c = Serial2.read();
    if (c == '\n') { float a, b, d; if (sscanf(rx.c_str(), "%f,%f,%f", &a, &b, &d) == 3) { tq = a; vel = b; ang = d; got = true; } rx = ""; }
    else if (rx.length() < 200) rx += c;
  }
  return got;
}
void forwardToMachine(const String& cmd) { Serial2.print(cmd + "\n"); }

#elif DATA_SOURCE == SOURCE_ANALOG
float anZero[3] = {0, 0, 0};
float machineVolts(int pin) { return (analogReadMilliVolts(pin) / 1000.0f - AN_MID_V) * AN_DIVIDER_GAIN; }
void sourceBegin() { analogSetAttenuation(ADC_11db); zeroSensors(); }
void zeroSensors() {  // tare torque & velocity offsets with the machine at rest
  float t = 0, v = 0;
  for (int i = 0; i < 32; i++) { t += machineVolts(PIN_AN_TORQUE); v += machineVolts(PIN_AN_VELOCITY); delay(2); }
  anZero[0] = t / 32; anZero[1] = v / 32;
}
bool sourceRead(float& tq, float& vel, float& ang) {
  float t = 0, v = 0, p = 0;
  for (int i = 0; i < 4; i++) { t += machineVolts(PIN_AN_TORQUE); v += machineVolts(PIN_AN_VELOCITY); p += machineVolts(PIN_AN_POSITION); }
  tq = (t / 4 - anZero[0]) * AN_TORQUE_NM_PER_V;
  vel = (v / 4 - anZero[1]) * AN_VEL_DPS_PER_V;
  ang = (p / 4) * AN_POS_DEG_PER_V;
  return true;
}
void forwardToMachine(const String&) {}  // the licensed software controls the machine

#else  // SOURCE_SIMULATED
float simAng = 95; int simDir = -1; uint32_t simPause = 0;
void sourceBegin() {}
void zeroSensors() {}
bool sourceRead(float& tq, float& vel, float& ang) {
  float dt = 1.0f / SAMPLE_HZ;
  if (!running) { tq = 0; vel = 0; ang = simAng; return true; }
  if (simPause) { simPause--; tq = 0; vel = 0; ang = simAng; return true; }
  float sp = cfg.speed > 0 ? cfg.speed : 60;
  simAng += simDir * sp * dt;
  float pos = (95 - simAng) / 95.0f; float bell = sinf(constrain(simDir < 0 ? pos : 1 - pos, 0.0f, 1.0f) * PI);
  float base = 220.0f / (1 + sp / 260.0f) * max(0.6f, 1 - reps * 0.025f);
  tq = simDir < 0 ? base * bell : -0.55f * base * bell; vel = sp * -simDir; ang = simAng;
  if (simAng <= 0) { simAng = 0; simDir = 1; simPause = 12; }
  else if (simAng >= 95) { simAng = 95; simDir = -1; simPause = 25; }
  return true;
}
void forwardToMachine(const String&) {}
#endif

// ---------------- processing ----------------
void processSample(float dt) {
  float omega = fabsf(velDps) * PI / 180.0f;
  powerW = fabsf(torqueNm) * omega;
  bool moving = fabsf(velDps) > MOVE_THRESHOLD_DPS;
  if (cfg.mode == "isometric") phase = fabsf(torqueNm) > 5 ? ISOMETRIC : IDLE;
  else phase = !moving ? IDLE : (velDps > 0 ? CONCENTRIC : ECCENTRIC);

  if (!running) return;
  workJ += powerW * dt;
  if (phase != IDLE) { activeS += dt; minAng = min(minAng, angleDeg); maxAng = max(maxAng, angleDeg); }
  peakW = max(peakW, powerW); peakNm = max(peakNm, fabsf(torqueNm));

  // Rep = an extension stroke followed by a return stroke, each ≥ MIN_REP_ROM_DEG.
  int dir = moving ? (velDps > 0 ? 1 : -1) : 0;
  if (dir != strokeDir) {
    if (strokeDir != 0 && fabsf(angleDeg - strokeStart) >= MIN_REP_ROM_DEG) {
      if (strokeDir > 0) sawExtension = true;
      else if (sawExtension) { reps++; sawExtension = false; }
    }
    if (dir != 0) strokeStart = angleDeg;
    strokeDir = dir;
  }
  if (reps >= cfg.reps) finishSet();
}

void sendFrame() {
  uint8_t f[18];
  uint32_t t = running ? millis() - setStartMs : 0;
  int16_t tq = constrain(lroundf(torqueNm * 10), -32768, 32767), v = constrain(lroundf(velDps * 10), -32768, 32767), a = constrain(lroundf(angleDeg * 10), -32768, 32767);
  uint16_t p = constrain(lroundf(powerW * 10), 0, 65535);
  f[0] = 0xA1; f[1] = seq++;
  memcpy(f + 2, &t, 4); memcpy(f + 6, &tq, 2); memcpy(f + 8, &v, 2); memcpy(f + 10, &a, 2); memcpy(f + 12, &p, 2); memcpy(f + 14, &reps, 2);
  f[16] = phase; f[17] = (cfg.side == 'R' ? 1 : 0);
  tlmChar->setValue(f, sizeof f);
  tlmChar->notify();
}

// ---------------- BLE ----------------
class ServerCb : public BLEServerCallbacks {
  void onConnect(BLEServer* s) override { phoneConnected = true; }
  void onDisconnect(BLEServer* s) override { phoneConnected = false; delay(200); BLEDevice::startAdvertising(); }
};
class CmdCb : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* c) override {
    String v = String(c->getValue().c_str());
    int start = 0;
    while (start < (int)v.length()) {
      int nl = v.indexOf('\n', start); if (nl < 0) nl = v.length();
      String line = v.substring(start, nl); if (line.length()) handleCommand(line);
      start = nl + 1;
    }
  }
};

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.printf("\nAthleteCoin ISO BLE Bridge %s  id=%s  source=%d\n", FW_VERSION, DEVICE_ID, DATA_SOURCE);
  sourceBegin();
  BLEDevice::init(DEVICE_ID);
  BLEDevice::setMTU(247);
  mtuPayload = 180;
  server = BLEDevice::createServer();
  server->setCallbacks(new ServerCb());
  BLEService* svc = server->createService(SVC_UUID);
  cmdChar = svc->createCharacteristic(CMD_UUID, BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR);
  cmdChar->setCallbacks(new CmdCb());
  tlmChar = svc->createCharacteristic(TLM_UUID, BLECharacteristic::PROPERTY_NOTIFY);
  tlmChar->addDescriptor(new BLE2902());
  evtChar = svc->createCharacteristic(EVT_UUID, BLECharacteristic::PROPERTY_NOTIFY | BLECharacteristic::PROPERTY_READ);
  evtChar->addDescriptor(new BLE2902());
  svc->start();
  BLEAdvertising* adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(SVC_UUID);
  adv->setScanResponse(true);
  BLEDevice::startAdvertising();
  Serial.println("Advertising. Open ISO Connect and tap Scan.");
}

void loop() {
  static uint32_t lastSample = 0, n = 0;
  uint32_t now = micros();
  if (now - lastSample < 1000000UL / SAMPLE_HZ) return;
  float dt = lastSample ? (now - lastSample) / 1e6f : 1.0f / SAMPLE_HZ;
  lastSample = now;
  if (sourceRead(torqueNm, velDps, angleDeg)) processSample(dt);
  if (phoneConnected && running && (++n % (SAMPLE_HZ / NOTIFY_HZ) == 0)) sendFrame();
}
