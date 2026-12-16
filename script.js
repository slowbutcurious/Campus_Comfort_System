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
const scoreBarFillEl = document.querySelector("#scoreBarFill");
const themeToggleBtn = document.querySelector("#themeToggle");

const tempCanvas = document.querySelector("#tempChart");
const humidityCanvas = document.querySelector("#humidityChart");
const airCanvas = document.querySelector("#airChart");

let hasInitialRender = false;

// Theme Palettes for Charts
function getThemePalette() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    return isDark
        ? {
              grid: "#27272a",
              tick: "#71717a",
              legend: "#a1a1aa",
              refLine: "#52525b",
              tooltipBg: "#18181b",
              tooltipTitle: "#f4f4f5",
              tooltipBody: "#d4d4d8",
              tooltipBorder: "#3f3f46",
              tempLine: "#2dd4bf",
              tempFill: "rgba(45, 212, 191, 0.08)",
              humLine: "#60a5fa",
              humFill: "rgba(96, 165, 250, 0.08)",
              airLine: "#fb923c",
              airFill: "rgba(251, 146, 60, 0.08)"
          }
        : {
              grid: "#f1f1f4",
              tick: "#71717a",
              legend: "#52525b",
              refLine: "#a1a1aa",
              tooltipBg: "#18181b",
              tooltipTitle: "#fafafa",
              tooltipBody: "#e4e4e7",
              tooltipBorder: "#27272a",
              tempLine: "#0d9488",
              tempFill: "rgba(13, 148, 136, 0.07)",
              humLine: "#2563eb",
              humFill: "rgba(37, 99, 235, 0.07)",
              airLine: "#ea580c",
              airFill: "rgba(234, 88, 12, 0.07)"
          };
}

// Update Status Indicator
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

// Shared Chart.js Factory
function createTelemetryChart(canvas, config) {
    const p = getThemePalette();

    return new Chart(canvas, {
        type: "line",
        data: {
            labels: [],
            datasets: [
                {
                    label: config.refLabel,
                    data: [],
                    borderColor: p.refLine,
                    borderWidth: 1.4,
                    borderDash: [4, 4],
                    pointRadius: 0,
                    pointHoverRadius: 0,
                    fill: false
                },
                {
                    label: config.actualLabel,
                    data: [],
                    borderColor: p[config.lineKey],
                    backgroundColor: p[config.fillKey],
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHoverRadius: 4.5,
                    pointHoverBackgroundColor: p[config.lineKey],
                    pointHoverBorderWidth: 0,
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
                        color: p.legend,
                        usePointStyle: true,
                        pointStyle: "line",
                        boxWidth: 16,
                        padding: 12,
                        font: {
                            family: "Inter, system-ui, sans-serif",
                            size: 12,
                            weight: "500"
                        }
                    }
                },
                tooltip: {
                    backgroundColor: p.tooltipBg,
                    titleColor: p.tooltipTitle,
                    bodyColor: p.tooltipBody,
                    borderColor: p.tooltipBorder,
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
                        color: p.tick,
                        font: {
                            family: "Inter, system-ui, sans-serif",
                            size: 11.5
                        }
                    },
                    grid: {
                        color: p.grid
                    },
                    border: { display: false }
                },
                x: {
                    ticks: {
                        color: p.tick,
                        maxTicksLimit: 6,
                        maxRotation: 0,
                        font: {
                            family: "Inter, system-ui, sans-serif",
                            size: 11
                        }
                    },
                    grid: {
                        display: false
                    },
                    border: { display: false }
                }
            }
        }
    });
}

// Initialize Charts
const chartSpecs = [
    {
        canvas: tempCanvas,
        refLabel: "Ideal (24°C)",
        actualLabel: "Actual",
        lineKey: "tempLine",
        fillKey: "tempFill",
        suggestedMin: 15,
        suggestedMax: 35,
        stepSize: 5,
        unit: " °C",
        decimals: 1
    },
    {
        canvas: humidityCanvas,
        refLabel: "Ideal (50%)",
        actualLabel: "Actual",
        lineKey: "humLine",
        fillKey: "humFill",
        min: 0,
        max: 100,
        stepSize: 20,
        unit: "%",
        decimals: 1
    },
    {
        canvas: airCanvas,
        refLabel: "Clean Ref (400)",
        actualLabel: "MQ-2",
        lineKey: "airLine",
        fillKey: "airFill",
        min: 0,
        max: 4095,
        stepSize: 1000,
        unit: " ADC",
        decimals: 0
    }
];

const [tempChart, humidityChart, airChart] = chartSpecs.map((spec) =>
    createTelemetryChart(spec.canvas, spec)
);

// Sync Chart Colors When Theme Toggles
function applyThemeToCharts() {
    const p = getThemePalette();
    const charts = [tempChart, humidityChart, airChart];

    charts.forEach((chart, idx) => {
        const spec = chartSpecs[idx];
        chart.data.datasets[0].borderColor = p.refLine;
        chart.data.datasets[1].borderColor = p[spec.lineKey];
        chart.data.datasets[1].backgroundColor = p[spec.fillKey];
        chart.data.datasets[1].pointHoverBackgroundColor = p[spec.lineKey];

        chart.options.plugins.legend.labels.color = p.legend;
        chart.options.plugins.tooltip.backgroundColor = p.tooltipBg;
        chart.options.plugins.tooltip.titleColor = p.tooltipTitle;
        chart.options.plugins.tooltip.bodyColor = p.tooltipBody;
        chart.options.plugins.tooltip.borderColor = p.tooltipBorder;

        chart.options.scales.y.ticks.color = p.tick;
        chart.options.scales.y.grid.color = p.grid;
        chart.options.scales.x.ticks.color = p.tick;

        chart.update("none");
    });
}

themeToggleBtn.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("ccs-theme", next);
    applyThemeToCharts();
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
    scoreBarFillEl.style.width = `${finalScore}%`;

    if (finalScore >= 75) {
        climateScoreEl.style.color = "var(--good)";
        scoreBarFillEl.style.backgroundColor = "var(--good)";
        climateStatusEl.textContent = "Comfortable — Ideal campus conditions";
    } else if (finalScore >= 50) {
        climateScoreEl.style.color = "var(--moderate)";
        scoreBarFillEl.style.backgroundColor = "var(--moderate)";
        climateStatusEl.textContent = "Moderate — Slightly outside ideal range";
    } else {
        climateScoreEl.style.color = "var(--poor)";
        scoreBarFillEl.style.backgroundColor = "var(--poor)";
        climateStatusEl.textContent = "Poor — Uncomfortable environment detected";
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
        setSystemStatus("warning", "Setup required");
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
            setSystemStatus("warning", "Waiting for first upload");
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

        // Update Metrics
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
            setSystemStatus("online", `Online · ${formatLastSeen(lastUpdate)}`);
        } else {
            setSystemStatus("offline", `Offline · Last seen ${formatLastSeen(lastUpdate)}`);
        }
    } catch (error) {
        console.error("Failed to fetch ThingSpeak data:", error);
        setSystemStatus("offline", "Offline · Connection error");
    } finally {
        clearTimeout(timeoutId);
    }
}

getSensorData();
setInterval(getSensorData, REFRESH_MS);
