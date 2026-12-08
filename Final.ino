#include <WiFi.h>
#include <HTTPClient.h>
#include "DHT.h"

// Pin definitions for ESP32-S2-DevKitM-1
#define DHTPIN     4
#define DHTTYPE    DHT22
#define MQ2_PIN    1   // ADC1
#define SOUND_PIN  2   // ADC1

// Replace with your mobile hotspot credentials
const char* ssid     = "test";
const char* password = "12345678";

// Replace with your ThingSpeak Write API Key
const String writeApiKey = "XNRMZBWWXGLUEPDZ";

DHT dht(DHTPIN, DHTTYPE);

int readSoundLevel() {
  unsigned long startMillis = millis();
  int signalMax = 0;
  int signalMin = 4095;

  while (millis() - startMillis < 50) {
    int sample = analogRead(SOUND_PIN);
    if (sample > signalMax) signalMax = sample;
    if (sample < signalMin) signalMin = sample;
  }
  return max(0, signalMax - signalMin);
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.print("Connecting to Wi-Fi");
  WiFi.begin(ssid, password);
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 20) {
    delay(500);
    Serial.print(".");
    attempts++;
  }
  Serial.println(WiFi.status() == WL_CONNECTED ? "\nWi-Fi Connected!" : "\nWi-Fi Failed, will retry.");
}

void setup() {
  Serial.begin(115200);
  dht.begin();
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);

  WiFi.mode(WIFI_STA);
  connectWiFi();
}

void loop() {
  float tempSum = 0, humSum = 0;
  int validDht = 0;
  long mq2Sum = 0, soundSum = 0;

  // Sample 10 times, once every 2 seconds (20 seconds total)
  for (int i = 0; i < 10; i++) {
    float t = dht.readTemperature();
    float h = dht.readHumidity();
    if (!isnan(t) && !isnan(h)) {
      tempSum += t;
      humSum += h;
      validDht++;
    }

    mq2Sum += analogRead(MQ2_PIN);
    soundSum += readSoundLevel();
    delay(2000);
  }

  float avgTemp = (validDht > 0) ? (tempSum / validDht) : 0;
  float avgHum  = (validDht > 0) ? (humSum / validDht) : 0;
  int avgMq2    = mq2Sum / 10;
  int avgSound  = soundSum / 10;

  // Reconnect automatically if Wi-Fi dropped
  connectWiFi();

  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    String url = "http://api.thingspeak.com/update?api_key=" + writeApiKey +
                 "&field1=" + String(avgTemp, 1) +
                 "&field2=" + String(avgHum, 1) +
                 "&field3=" + String(avgMq2) +
                 "&field4=" + String(avgSound);

    http.begin(url);
    int httpCode = http.GET();
    Serial.printf("Upload status: %d | T:%.1f H:%.1f MQ2:%d Sound:%d\n",
                  httpCode, avgTemp, avgHum, avgMq2, avgSound);
    http.end();
  }
}