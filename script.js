// ThingSpeak Configuration (Real ESP32-S2 Hardware Feed)
const CHANNEL_ID = "3613994";
const READ_API_KEY = "TRGANWKQ7WBN2YUT";
const RESULTS_COUNT = 20;
const REFRESH_MS = 20000;
const ONLINE_THRESHOLD_SEC = 90;

// Comfort Benchmarks
const IDEAL_TEMP = 24;
const IDEAL_HUMIDITY = 50;
const AIR_REFERENCE = 400;

// DOM References
const tempValue = document.querySelector("#temp");
const humidityValue = document.querySelector("#humidity");
const airQualityValue = document.querySelector("#airquality");
const statusBadge = document.querySelector("#status");
const statusText = document.querySelector("#statusText");
const climateScoreEl = document.querySelector("#climateScore");
const climateStatusEl = document.querySelector("#climateStatus");
const scoreCardEl = document.querySelector("#scoreCard");
const scoreMarkerEl = document.querySelector("#scoreMarker");

const tempCanvas = document.querySelector("#tempChart");
const humidityCanvas = document.querySelector("#humidityChart");
const airCanvas = document.querySelector("#airChart");

let hasInitialRender = false;

// Update Status Pill
function setSystemStatus(state, message) {
    statusBadge.classList.remove(
        "status--loading",
        "status--online",
        "status--offline",
        "status--warning"
    );
    statusBadge.classList.add(`status--${state}`);
    statusText.textContent = message;
}

// Format Last Seen Timestamp
function formatLastSeen(date) {
    const now = new Date();
    const isSameDay =
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth() &&
        date.getDate() === now.getDate();

    const timeStr = date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });

    if (isSameDay) return timeStr;

    const dateStr = date.toLocaleDateString([], {
        month: "short",
        day: "numeric"
    });
    return `${dateStr}, ${timeStr}`;
}

// Shared Chart.js Factory (Clean High-Contrast Light Telemetry Style)
function createTelemetryChart(canvas, config) {
    return new Chart(canvas, {
        type: "line",
        data: {
            labels: [],
            datasets: [
                {
                    label: config.refLabel,
                    data: [],
                    borderColor: "#15803d",
                    borderWidth: 1.6,
                    borderDash: [5, 4],
                    pointRadius: 0,
                    pointHoverRadius: 0,
                    fill: false
                },
                {
                    label: config.actualLabel,
                    data: [],
                    borderColor: config.lineColor,
                    backgroundColor: config.fillColor,
                    borderWidth: 2.25,
                    pointRadius: 2.8,
                    pointHoverRadius: 5,
                    pointBackgroundColor: "#ffffff",
                    pointBorderColor: config.lineColor,
                    pointBorderWidth: 2,
                    tension: 0.25,
                    fill: true,
                    spanGaps: true
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: "index",
                intersect: false
            },
            plugins: {
                legend: {
                    position: "top",
                    align: "end",
                    labels: {
                        color: "#3f5961",
                        usePointStyle: true,
                        pointStyle: "line",
                        boxWidth: 18,
                        padding: 12,
                        font: {
                            family: "Plus Jakarta Sans, system-ui, sans-serif",
                            size: 11.5,
                            weight: "600"
                        }
                    }
                },
                tooltip: {
                    backgroundColor: "#0b3640",
                    titleColor: "#ffffff",
                    bodyColor: "#e2ecee",
                    borderColor: "#155e6e",
                    borderWidth: 1,
                    padding: 10,
                    cornerRadius: 6,
                    displayColors: true,
                    callbacks: {
                        label(ctx) {
                            const val = ctx.parsed.y;
                            if (val === null || Number.isNaN(val)) {
                                return `${ctx.dataset.label}: --`;
                            }
                            const formatted = config.decimals > 0
                                ? val.toFixed(config.decimals)
                                : Math.round(val);
                            return `${ctx.dataset.label}: ${formatted}${config.unit}`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    min: config.min,
                    max: config.max,
                    suggestedMin: config.suggestedMin,
                    suggestedMax: config.suggestedMax,
                    ticks: {
                        stepSize: config.stepSize,
                        color: "#5b737b",
                        font: {
                            family: "IBM Plex Mono, monospace",
                            size: 11
                        }
                    },
                    grid: {
                        color: "#e6eeef",
                        drawBorder: false
                    },
                    border: { display: false }
                },
                x: {
                    ticks: {
                        color: "#5b737b",
                        maxTicksLimit: 5,
                        maxRotation: 0,
                        font: {
                            family: "IBM Plex Mono, monospace",
                            size: 10.5
                        }
                    },
                    grid: {
                        color: "#f0f4f5",
                        drawBorder: false
                    },
                    border: { display: false }
                }
            }
        }
    });
}

// Initialize Charts
const tempChart = createTelemetryChart(tempCanvas, {
    refLabel: "Ideal (24°C)",
    actualLabel: "Actual Temp",
    lineColor: "#0f766e",
    fillColor: "rgba(15, 118, 110, 0.08)",
    suggestedMin: 15,
    suggestedMax: 35,
    stepSize: 5,
    unit: " °C",
    decimals: 1
});

const humidityChart = createTelemetryChart(humidityCanvas, {
    refLabel: "Ideal (50%)",
    actualLabel: "Actual Humidity",
    lineColor: "#1d6fa5",
    fillColor: "rgba(29, 111, 165, 0.08)",
    min: 0,
    max: 100,
    stepSize: 20,
    unit: "%",
    decimals: 1
});

const airChart = createTelemetryChart(airCanvas, {
    refLabel: "Clean Ref (400)",
    actualLabel: "MQ-2 Reading",
    lineColor: "#c84b31",
    fillColor: "rgba(200, 75, 49, 0.08)",
    min: 0,
    max: 4095,
    stepSize: 1000,
    unit: " ADC",
    decimals: 0
});

// Original Weighted Comfort Scoring Model
function getTemperatureScore(temp) {
    const difference = Math.abs(temp - IDEAL_TEMP);

    if (difference <= 2) return 100;
    if (difference <= 5) return 80;
    if (difference <= 8) return 60;
    if (difference <= 12) return 40;
    return 20;
}

function getHumidityScore(humidity) {
    const difference = Math.abs(humidity - IDEAL_HUMIDITY);

    if (difference <= 10) return 100;
    if (difference <= 20) return 80;
    if (difference <= 30) return 60;
    if (difference <= 40) return 40;
    return 20;
}

function getAirQualityScore(airValue) {
    const score = 100 - (airValue / 4095) * 100;
    return Math.round(Math.max(0, Math.min(100, score)));
}

function updateClimateScore(temp, humidity, air) {
    let weightedSum = 0;
    let totalWeight = 0;

    if (!Number.isNaN(temp)) {
        weightedSum += getTemperatureScore(temp) * 25;
        totalWeight += 25;
    }
    if (!Number.isNaN(humidity)) {
        weightedSum += getHumidityScore(humidity) * 15;
        totalWeight += 15;
    }
    if (!Number.isNaN(air)) {
        weightedSum += getAirQualityScore(air) * 25;
        totalWeight += 25;
    }

    if (totalWeight === 0) return;

    const finalScore = Math.round(weightedSum / totalWeight);
    climateScoreEl.textContent = `${finalScore}/100`;
    scoreMarkerEl.style.left = `${finalScore}%`;

    scoreCardEl.classList.remove("score--good", "score--moderate", "score--poor");

    if (finalScore >= 75) {
        scoreCardEl.classList.add("score--good");
        climateScoreEl.style.color = "#15803d";
        climateStatusEl.textContent = "Comfortable — Ideal campus conditions";
        climateStatusEl.style.color = "#15803d";
    } else if (finalScore >= 50) {
        scoreCardEl.classList.add("score--moderate");
        climateScoreEl.style.color = "#b45309";
        climateStatusEl.textContent = "Moderate — Slightly outside ideal range";
        climateStatusEl.style.color = "#b45309";
    } else {
        scoreCardEl.classList.add("score--poor");
        climateScoreEl.style.color = "#b91c1c";
        climateStatusEl.textContent = "Poor — Uncomfortable environment detected";
        climateStatusEl.style.color = "#b91c1c";
    }
}

// Parse DHT22 Pair (ESP32 sends 0.0 for both temp & humidity when DHT22 read fails)
function parseDhtPair(rawTemp, rawHum) {
    const t = parseFloat(rawTemp);
    const h = parseFloat(rawHum);
    const failed = (t === 0 && h === 0);
    return {
        temp: (Number.isNaN(t) || failed) ? null : t,
        humidity: (Number.isNaN(h) || failed) ? null : h
    };
}

function parseNumericReading(rawValue) {
    const val = parseFloat(rawValue);
    return Number.isNaN(val) ? null : val;
}

// Fetch Live Telemetry from ThingSpeak
async function getSensorData() {
    if (CHANNEL_ID === "YOUR_CHANNEL_ID") {
        setSystemStatus("warning", "SETUP REQUIRED (Add Channel ID)");
        return;
    }

    const baseUrl = `https://api.thingspeak.com/channels/${CHANNEL_ID}/feeds.json?results=${RESULTS_COUNT}`;
    const apiUrl = READ_API_KEY ? `${baseUrl}&api_key=${READ_API_KEY}` : baseUrl;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    try {
        const response = await fetch(apiUrl, { signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const payload = await response.json();
        const feeds = payload.feeds || [];

        if (feeds.length === 0) {
            setSystemStatus("warning", "WAITING FOR FIRST UPLOAD");
            return;
        }

        const labels = [];
        const tempReadings = [];
        const humidityReadings = [];
        const airReadings = [];

        for (const entry of feeds) {
            const timeLabel = new Date(entry.created_at).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit"
            });
            labels.push(timeLabel);

            const dht = parseDhtPair(entry.field1, entry.field2);
            tempReadings.push(dht.temp);
            humidityReadings.push(dht.humidity);
            airReadings.push(parseNumericReading(entry.field3));
        }

        const latest = feeds[feeds.length - 1];
        const latestDht = parseDhtPair(latest.field1, latest.field2);
        const latestTemp = latestDht.temp;
        const latestHumidity = latestDht.humidity;
        const latestAir = parseNumericReading(latest.field3);

        // Update KPI Cards
        tempValue.textContent = latestTemp === null ? "--" : latestTemp.toFixed(1);
        humidityValue.textContent = latestHumidity === null ? "--" : latestHumidity.toFixed(1);
        airQualityValue.textContent = latestAir === null ? "--" : Math.round(latestAir);

        // Update Climate Score
        updateClimateScore(
            latestTemp === null ? NaN : latestTemp,
            latestHumidity === null ? NaN : latestHumidity,
            latestAir === null ? NaN : latestAir
        );

        // Update Charts
        const updateMode = hasInitialRender ? "none" : undefined;

        tempChart.data.labels = labels;
        tempChart.data.datasets[0].data = labels.map(() => IDEAL_TEMP);
        tempChart.data.datasets[1].data = tempReadings;
        tempChart.update(updateMode);

        humidityChart.data.labels = labels;
        humidityChart.data.datasets[0].data = labels.map(() => IDEAL_HUMIDITY);
        humidityChart.data.datasets[1].data = humidityReadings;
        humidityChart.update(updateMode);

        airChart.data.labels = labels;
        airChart.data.datasets[0].data = labels.map(() => AIR_REFERENCE);
        airChart.data.datasets[1].data = airReadings;
        airChart.update(updateMode);

        hasInitialRender = true;

        // Live Online / Offline Status
        const lastUpdate = new Date(latest.created_at);
        const secondsAgo = Math.floor((Date.now() - lastUpdate.getTime()) / 1000);

        if (secondsAgo <= ONLINE_THRESHOLD_SEC) {
            setSystemStatus("online", `SYSTEM ONLINE • ${formatLastSeen(lastUpdate)}`);
        } else {
            setSystemStatus("offline", `SYSTEM OFFLINE • Last seen ${formatLastSeen(lastUpdate)}`);
        }
    } catch (error) {
        console.error("Failed to fetch ThingSpeak data:", error);
        setSystemStatus("offline", "SYSTEM OFFLINE • Connection error");
    } finally {
        clearTimeout(timeoutId);
    }
}

getSensorData();
setInterval(getSensorData, REFRESH_MS);
