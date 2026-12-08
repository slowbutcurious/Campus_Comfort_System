// ================= THINGSPEAK CONFIG =================
const CHANNEL_ID = "3613994"; // Paste your numeric ThingSpeak Channel ID
const READ_API_KEY = "TRGANWKQ7WBN2YUT";              // Leave blank if channel is Public; paste Read Key if Private
const RESULTS_COUNT = 20;             // Number of recent readings plotted on the charts
const REFRESH_MS = 20000;             // Poll every 20 seconds (matches ESP32 upload interval)

const IDEAL_TEMP = 24;
const IDEAL_HUMIDITY = 50;
const AIR_REFERENCE = 400;            // Clean-air MQ-2 baseline (update after checking room air)
// =====================================================

const tempValue = document.querySelector("#temp");
const humidityValue = document.querySelector("#humidity");
const airQualityValue = document.querySelector("#airquality");
const statusElement = document.querySelector("#status");
const climateScoreEl = document.querySelector("#climateScore");
const climateStatusEl = document.querySelector("#climateStatus");

const tempCanvas = document.querySelector("#tempChart");
const humidityCanvas = document.querySelector("#humidityChart");
const airCanvas = document.querySelector("#airChart");

statusElement.textContent = "● SYSTEM OFFLINE";

const tempChart = new Chart(tempCanvas, {
    type: "line",
    data: {
        labels: [],
        datasets: [
            {
                label: "Ideal Temperature",
                data: [],
                borderColor: "#39ff14",
                borderWidth: 2,
                pointRadius: 0
            },
            {
                label: "Actual Temperature",
                data: [],
                borderColor: "#ff3131",
                borderWidth: 3,
                pointRadius: 4,
                tension: 0.3
            }
        ]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { labels: { color: "#8fa8c9" } }
        },
        scales: {
            y: {
                min: 0,
                max: 45,
                ticks: { stepSize: 5, color: "#8fa8c9" },
                grid: { display: true, color: "#233958" }
            },
            x: {
                ticks: { color: "#8fa8c9", maxTicksLimit: 6 },
                grid: { display: true, color: "#233958" }
            }
        }
    }
});

const humidityChart = new Chart(humidityCanvas, {
    type: "line",
    data: {
        labels: [],
        datasets: [
            {
                label: "Ideal Humidity",
                data: [],
                borderColor: "#39ff14",
                borderWidth: 2,
                pointRadius: 0
            },
            {
                label: "Actual Humidity",
                data: [],
                borderColor: "#ff3131",
                borderWidth: 3,
                pointRadius: 3,
                tension: 0.3
            }
        ]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { labels: { color: "#8fa8c9" } }
        },
        scales: {
            y: {
                min: 0,
                max: 100,
                ticks: { stepSize: 10, color: "#8fa8c9" },
                grid: { color: "#233958" }
            },
            x: {
                ticks: { color: "#8fa8c9", maxTicksLimit: 6 },
                grid: { color: "#233958" }
            }
        }
    }
});

const airChart = new Chart(airCanvas, {
    type: "line",
    data: {
        labels: [],
        datasets: [
            {
                label: "Clean Air Reference",
                data: [],
                borderColor: "#39ff14",
                borderWidth: 2,
                pointRadius: 0
            },
            {
                label: "MQ-2 Air Quality Reading",
                data: [],
                borderColor: "#ff3131",
                borderWidth: 3,
                pointRadius: 3,
                tension: 0.3
            }
        ]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { labels: { color: "#8fa8c9" } }
        },
        scales: {
            y: {
                min: 0,
                max: 4095,
                ticks: { stepSize: 500, color: "#8fa8c9" },
                grid: { display: true, color: "#233958" }
            },
            x: {
                ticks: { color: "#8fa8c9", maxTicksLimit: 6 },
                grid: { display: true, color: "#233958" }
            }
        }
    }
});

// ================= SCORING FUNCTIONS =================
function getTemperatureScore(temp) {
    const difference = Math.abs(temp - IDEAL_TEMP);

    if (difference <= 2) return 100;
    else if (difference <= 5) return 80;
    else if (difference <= 8) return 60;
    else if (difference <= 12) return 40;
    else return 20;
}

function getHumidityScore(humidity) {
    const difference = Math.abs(humidity - IDEAL_HUMIDITY);

    if (difference <= 10) return 100;
    else if (difference <= 20) return 80;
    else if (difference <= 30) return 60;
    else if (difference <= 40) return 40;
    else return 20;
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

    if (finalScore >= 75) {
        climateScoreEl.style.color = "#39ff14";
        climateStatusEl.textContent = "Comfortable — Ideal campus conditions";
        climateStatusEl.style.color = "#39ff14";
    } else if (finalScore >= 50) {
        climateScoreEl.style.color = "#facc15";
        climateStatusEl.textContent = "Moderate — Slightly outside ideal range";
        climateStatusEl.style.color = "#facc15";
    } else {
        climateScoreEl.style.color = "#ff3131";
        climateStatusEl.textContent = "Poor — Uncomfortable environment detected";
        climateStatusEl.style.color = "#ff3131";
    }
}

// ================= THINGSPEAK FETCH =================
async function getSensorData() {
    if (CHANNEL_ID === "YOUR_CHANNEL_ID") {
        statusElement.textContent = "● SETUP REQUIRED (Add Channel ID)";
        return;
    }

    const baseUrl = `https://api.thingspeak.com/channels/${CHANNEL_ID}/feeds.json?results=${RESULTS_COUNT}`;
    const apiUrl = READ_API_KEY ? `${baseUrl}&api_key=${READ_API_KEY}` : baseUrl;

    try {
        const response = await fetch(apiUrl);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();
        const feeds = payload.feeds || [];

        if (feeds.length === 0) {
            statusElement.textContent = "● WAITING FOR FIRST UPLOAD";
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

            const t = parseFloat(entry.field1);
            const h = parseFloat(entry.field2);
            const a = parseFloat(entry.field3);

            tempReadings.push(Number.isNaN(t) ? null : t);
            humidityReadings.push(Number.isNaN(h) ? null : h);
            airReadings.push(Number.isNaN(a) ? null : a);
        }

        const latest = feeds[feeds.length - 1];
        const latestTemp = parseFloat(latest.field1);
        const latestHumidity = parseFloat(latest.field2);
        const latestAir = parseFloat(latest.field3);

        // Update cards
        tempValue.textContent = Number.isNaN(latestTemp) ? "--" : latestTemp.toFixed(1);
        humidityValue.textContent = Number.isNaN(latestHumidity) ? "--" : latestHumidity.toFixed(1);
        airQualityValue.textContent = Number.isNaN(latestAir) ? "--" : Math.round(latestAir);

        // Update Climate Score
        updateClimateScore(latestTemp, latestHumidity, latestAir);

        // Update all 3 charts
        tempChart.data.labels = labels;
        tempChart.data.datasets[0].data = labels.map(() => IDEAL_TEMP);
        tempChart.data.datasets[1].data = tempReadings;
        tempChart.update();

        humidityChart.data.labels = labels;
        humidityChart.data.datasets[0].data = labels.map(() => IDEAL_HUMIDITY);
        humidityChart.data.datasets[1].data = humidityReadings;
        humidityChart.update();

        airChart.data.labels = labels;
        airChart.data.datasets[0].data = labels.map(() => AIR_REFERENCE);
        airChart.data.datasets[1].data = airReadings;
        airChart.update();

        // Check if ESP32 uploaded within the last 90 seconds
        const lastUpdate = new Date(latest.created_at);
        const secondsAgo = Math.floor((Date.now() - lastUpdate.getTime()) / 1000);
        if (secondsAgo <= 90) {
            statusElement.textContent = `● SYSTEM ONLINE • ${lastUpdate.toLocaleTimeString()}`;
        } else {
            statusElement.textContent = `● SYSTEM OFFLINE • Last seen ${lastUpdate.toLocaleTimeString()}`;
        }
    } catch (error) {
        console.error("Failed to fetch ThingSpeak data:", error);
        statusElement.textContent = "● SYSTEM OFFLINE";
    }
}

getSensorData();
setInterval(getSensorData, REFRESH_MS);