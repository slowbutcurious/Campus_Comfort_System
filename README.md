# AI-Based Smart Campus Comfort and Pollution Mapping System

A low-cost, real-time IoT environmental monitoring and comfort-scoring system built for campus micro-zones (classrooms, libraries, labs, canteens, hostels, and parking areas). An **ESP32-S2** sensor node samples temperature, humidity, and gas/air quality, averages readings over 20-second intervals, uploads telemetry to **ThingSpeak**, and streams live charts and a computed **Climate Score** to a custom web dashboard.

**Live Dashboard:** [https://campus.rojgardirect.com](https://campus.rojgardirect.com)

---

## Problem Statement

Campuses lack a low-cost, real-time system that measures, analyses, and maps comfort and pollution at the zone level. City-level AQI and weather apps cannot capture localized heat, humidity, vehicle exhaust, generator smoke, or poor ventilation inside individual campus buildings.

| Problem | Impact on Campus | Gap Addressed |
| :--- | :--- | :--- |
| Uneven indoor and outdoor comfort | Reduced focus, fatigue, energy waste | Zone-wise comfort index |
| Unmonitored air pollution | Respiratory issues, allergies | Live pollutant measurement |
| Manual, occasional readings | Late or no corrective action | Continuous automated sensing (~20 s) |
| No spatial visualisation | Hotspots stay hidden | Zone heatmaps and alerts (planned) |

---

## System Architecture

```text
[ ESP32-S2 Node ] ──(Wi-Fi / HTTP)──▶ [ ThingSpeak Cloud ] ──(REST JSON API)──▶ [ Web Dashboard ]
  • DHT22 (Temp/RH)                     • Channel storage                         • Live KPI cards
  • MQ-2 (Gas/Smoke)                    • 20 s averaged feeds                     • Ideal vs Actual charts
  • Sound/LDR (planned)                 • Field 1–4 telemetry                     • Climate Score (0–100)
```

1. **Sensing**: ESP32-S2-DevKitM-1 reads DHT22 (temperature and humidity) and MQ-2 (gas/smoke analog level) every 2 seconds, averaging 10 samples (20 seconds total) to smooth sensor noise.
2. **Communication**: Connects over Wi-Fi with automatic reconnect and pushes averaged readings via HTTP GET to ThingSpeak.
3. **Processing & Scoring**: The web dashboard computes a live weighted **Climate Score (0–100)** from temperature, humidity, and MQ-2 air quality against comfort benchmarks.
4. **Visualisation**: Displays live sensor cards, Ideal/Reference vs Actual time-series charts (Chart.js), live online/offline heartbeat status, and the comfort gauge.

---

## Hardware & Software Stack

### Hardware
- **Microcontroller**: ESP32-S2-DevKitM-1 (Wi-Fi, 12-bit ADC)
- **Temperature & Humidity**: DHT22 (GPIO 4)
- **Gas & Smoke Sensor**: MQ-2 (GPIO 1 / ADC1, 0–4095 raw ADC)
- **Planned Sensors**: Sound sensor (GPIO 2 / ADC1, firmware hook ready) and LDR light sensor
- **Connectivity**: Mobile hotspot / campus Wi-Fi

### Software
- **Firmware**: Arduino C++ (`WiFi.h`, `HTTPClient.h`, `DHT.h`) — `Final.ino`
- **IoT Cloud**: ThingSpeak REST API
- **Frontend**: Vanilla HTML5, CSS3, JavaScript (ES6+), Chart.js
- **Planned AI / Analytics**: Python + `scikit-learn` (Discomfort Index, IDW spatial heatmap interpolation, Random Forest / LSTM 1–3 hour forecasting)

---

## ThingSpeak Field Mapping

| Field | Sensor / Parameter | Unit / Range | Status |
| :---: | :--- | :--- | :--- |
| `field1` | Temperature (DHT22) | °C | Live |
| `field2` | Humidity (DHT22) | % RH | Live |
| `field3` | Gas / Air Quality (MQ-2) | 12-bit ADC (0–4095) | Live |
| `field4` | Sound / Noise Level | ADC peak-to-peak | Firmware ready, sensor planned |

---

## Climate Comfort Score Model

The dashboard evaluates live telemetry against campus comfort benchmarks:

- **Temperature** (Weight: `25`, Ideal: `24 °C`) — tiered score from `100` (within ±2 °C) down to `20` (>12 °C deviation).
- **Humidity** (Weight: `15`, Ideal: `50 %`) — tiered score from `100` (within ±10%) down to `20` (>40% deviation).
- **Air Quality (MQ-2)** (Weight: `25`, Clean air reference: `≤ 400 ADC`) — normalized `0–100` score from the 12-bit ADC reading.

| Score Range | Classification |
| :---: | :--- |
| `75 – 100` | **Comfortable** — Ideal campus conditions |
| `50 – 74` | **Moderate** — Slightly outside ideal range |
| `0 – 49` | **Poor** — Uncomfortable environment detected |

> **Planned AI Expansion**: Thom's Discomfort Index (`DI = T − 0.55(1 − 0.01·RH)(T − 14.5)`), calibrated MQ-2 pollution grades, IDW campus zone heatmaps, and 1–3 hour Random Forest / LSTM trend forecasting.

---

## Repository Structure

```text
Campus_Comfort_System/
├── Final.ino     # ESP32-S2 firmware: 10-sample averaging, Wi-Fi auto-reconnect, ThingSpeak upload
├── index.html    # Semantic HTML5 dashboard layout
├── style.css     # Responsive dark telemetry UI, KPI cards, chart layout, and score gauge
├── script.js     # ThingSpeak REST polling (20 s), Chart.js rendering, and Climate Score logic
└── README.md     # Project documentation
```

---

## Getting Started

### 1. Flash the ESP32-S2 Firmware (`Final.ino`)
1. Open `Final.ino` in **Arduino IDE** with the **ESP32** board package and **DHT sensor library** installed.
2. Wire the sensors to the ESP32-S2-DevKitM-1:
   - `DHT22` data pin → `GPIO 4`
   - `MQ-2` analog output → `GPIO 1`
   - `Sound sensor` analog output (optional) → `GPIO 2`
3. Update `ssid`, `password`, and `writeApiKey` with your Wi-Fi and ThingSpeak Write API key.
4. Select **ESP32S2 Dev Module** and upload. Open Serial Monitor at `115200` baud to verify uploads every 20 seconds.

### 2. Run the Web Dashboard
1. Open `script.js` and verify `CHANNEL_ID` and `READ_API_KEY` match your ThingSpeak channel.
2. Open `index.html` directly in any modern browser (or serve locally with `python3 -m http.server 8000`).
3. The dashboard automatically refreshes every 20 seconds and marks the node **Online** whenever an upload arrives within the last 90 seconds.

---

## Project Progress & Roadmap

| Module | Description | Status |
| :--- | :--- | :--- |
| ESP32-S2 + DHT22 + MQ-2 node | Temperature, humidity, and gas sensing | Done |
| Firmware with averaging | 10-sample averaging & auto Wi-Fi retry | Done |
| Cloud upload to ThingSpeak | HTTP updates to channel fields | Done |
| Live web dashboard | Real-time KPIs, charts, and Climate Score | Done |
| Comfort & pollution indices | Calibrated MQ-2 grading & Discomfort Index | In progress |
| Sound & LDR sensors | Noise and ambient light hardware integration | Planned |
| Campus heatmap & ML forecast | Multi-node IDW heatmap and 1–3 hr alerts | Planned |

---

## Team & Credits

- **Team**: Anand Kumar, Vignesh R, Ruthwik, Aarav Sanjay, Aditya
- **Project Guide**: Prof. Dhavakumar P
- **Review Milestone**: Project Review 3 (December 2026)
