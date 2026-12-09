// ===================== ISO BLE Bridge configuration =====================
// Pick how the bridge gets data from the isokinetic machine.
//
//  SOURCE_DIRECT_SENSORS  ESP32 reads a load cell (HX711) on the lever arm and a
//                         quadrature encoder on the axis. Works on any machine.
//  SOURCE_TCP_RELAY       ESP32 joins the machine controller's Wi-Fi (the network your
//                         old Isokinetics app used) and re-publishes its stream over BLE.
//  SOURCE_SERIAL          Machine controller sends CSV lines over UART to the ESP32.
//  SOURCE_SNIFF           Capture mode: connects like TCP_RELAY and dumps the machine's
//                         raw bytes to USB serial so the exact format can be mapped.
//  SOURCE_SIMULATED       No hardware: generates realistic sets (for bench testing).
//  SOURCE_ANALOG          Taps the dynamometer's ANALOG OUTPUT port (torque / velocity /
//                         position voltages, e.g. Biodex ±5 V outputs). Your licensed PC
//                         software keeps running the machine; the phone/web app gets the
//                         same live data over Bluetooth at the same time.
#pragma once

#define SOURCE_DIRECT_SENSORS 1
#define SOURCE_TCP_RELAY 2
#define SOURCE_SERIAL 3
#define SOURCE_SNIFF 4
#define SOURCE_SIMULATED 5
#define SOURCE_ANALOG 6

#ifndef DATA_SOURCE
#define DATA_SOURCE SOURCE_SIMULATED
#endif

// ---- timing ----
#define SAMPLE_HZ 100      // sensor sampling
#define NOTIFY_HZ 50       // BLE telemetry frames per second

// ---- direct sensors ----
#define PIN_HX711_DOUT 16
#define PIN_HX711_SCK 17
#define PIN_ENC_A 18
#define PIN_ENC_B 19
#define HX711_COUNTS_PER_NEWTON 2280.0f  // calibrate: raw counts per newton at the pad
#define LEVER_ARM_M 0.30f                // axis → force pad distance (metres)
#define ENCODER_COUNTS_PER_REV 4096.0f   // quadrature counts per axis revolution
#define ANGLE_OFFSET_DEG 0.0f            // set so full knee extension reads 0°

// ---- TCP relay / sniff (values from the old Isokinetics app) ----
#define MACHINE_WIFI_SSID "ISOKINETIC"      // the machine's Wi-Fi network name
#define MACHINE_WIFI_PASS ""                // its password, if any
#define MACHINE_HOST "192.168.4.1"          // controller address seen in the old app
#define MACHINE_PORT 8080                   // CONFIRM with SOURCE_SNIFF before relying on it

// ---- serial source ----
#define MACHINE_UART_BAUD 115200
#define PIN_UART_RX 26
#define PIN_UART_TX 27

// ---- rep detection ----
#define MOVE_THRESHOLD_DPS 8.0f   // |velocity| above this = moving
#define MIN_REP_ROM_DEG 15.0f     // ignore twitches smaller than this

// ---- analog outputs (SOURCE_ANALOG) ----
// Machine outputs are usually ±5 V or ±10 V. ESP32 ADC reads 0–3.3 V, so each signal
// goes through a resistor offset divider (see README): machineV = (adcV - AN_MID_V) * AN_DIVIDER_GAIN.
#define PIN_AN_TORQUE 34     // ADC1 pins only (34, 35, 32, 33, 36, 39) — ADC2 conflicts with BLE/Wi-Fi
#define PIN_AN_VELOCITY 35
#define PIN_AN_POSITION 32
#define AN_MID_V 1.34f        // ADC volts when the machine outputs 0 V (22k/10k/10k divider)
#define AN_DIVIDER_GAIN 5.4f  // machine volts per ADC volt (±5 V → 0.42–2.27 V)
// Scale factors from your dynamometer manual's analog-output section (units per machine volt):
#define AN_TORQUE_NM_PER_V 100.0f   // e.g. 5 V = 500 N·m
#define AN_VEL_DPS_PER_V 100.0f     // e.g. 5 V = 500 °/s
#define AN_POS_DEG_PER_V 36.0f      // e.g. 5 V = 180°
