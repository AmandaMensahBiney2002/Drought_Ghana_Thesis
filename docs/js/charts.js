/**
 * js/charts.js
 *
 * Chart.js rendering for the Ghana Drought Monitoring System.
 *
 * Draws the SPI time-series line chart for a given district,
 * region or zone, with drought thresholds as horizontal
 * reference lines and the selected month highlighted.
 */

import { getCategoryColor } from "./utils.js";

let chartInstance = null;

/**
 * Render the SPI time-series chart.
 *
 * @param {string} canvasId
 * @param {Array<{date: string, value: number}>} series
 * @param {string} district
 * @param {string} timescale   "1" | "3" | "6" | "12"
 * @param {string|null} highlightDate   ISO date to highlight
 * @param {number|null} highlightValue  Value at that date
 */
export function renderHistoryChart(canvasId, series, district, timescale, highlightDate = null, highlightValue = null) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) {
        console.warn(`No canvas with id "${canvasId}"`);
        return;
    }

    if (chartInstance) {
        chartInstance.destroy();
        chartInstance = null;
    }

    const ctx = canvas.getContext("2d");
    const labels = series.map(p => p.date);
    const data = series.map(p => p.value);

    /* ---------------------------------------------------------
       Threshold annotations (unchanged in appearance)
       --------------------------------------------------------- */
    const annotations = {
        moderate: {
            type: "line",
            yMin: -1.0,
            yMax: -1.0,
            borderColor: "#fc8d59",
            borderWidth: 1,
            borderDash: [6, 6],
            label: {
                display: true,
                content: "Moderate (−1.0)",
                position: "end",
                backgroundColor: "rgba(252, 141, 89, 0.9)",
                color: "#ffffff",
                font: { size: 10 }
            }
        },
        severe: {
            type: "line",
            yMin: -1.5,
            yMax: -1.5,
            borderColor: "#d7301f",
            borderWidth: 1,
            borderDash: [6, 6],
            label: {
                display: true,
                content: "Severe (−1.5)",
                position: "end",
                backgroundColor: "rgba(215, 48, 31, 0.9)",
                color: "#ffffff",
                font: { size: 10 }
            }
        },
        zero: {
            type: "line",
            yMin: 0,
            yMax: 0,
            borderColor: "#9ca3af",
            borderWidth: 1
        }
    };

    /* ---------------------------------------------------------
       Selected-month highlight
       A soft band (two boxes offset from the date) plus a dashed
       centre line, a header chip, and a ringed point + value chip.
       --------------------------------------------------------- */
    if (highlightDate) {
        annotations.selectedBandLeft = {
            type: "box",
            xMin: highlightDate,
            xMax: highlightDate,
            xAdjust: -8,
            backgroundColor: "rgba(0, 107, 63, 0.10)",
            borderWidth: 0,
            adjustScaleRange: false
        };
        annotations.selectedBandRight = {
            type: "box",
            xMin: highlightDate,
            xMax: highlightDate,
            xAdjust: 8,
            backgroundColor: "rgba(0, 107, 63, 0.10)",
            borderWidth: 0,
            adjustScaleRange: false
        };
        annotations.selectedLine = {
            type: "line",
            xMin: highlightDate,
            xMax: highlightDate,
            borderColor: "rgba(0, 107, 63, 0.65)",
            borderWidth: 1.5,
            borderDash: [4, 4]
        };
        annotations.selectedLabel = {
            type: "label",
            xValue: highlightDate,
            yValue: 3.25,
            content: [highlightDate.slice(0, 7)],
            color: "#ffffff",
            backgroundColor: "#006b3f",
            borderRadius: 4,
            padding: { top: 4, bottom: 4, left: 8, right: 8 },
            font: { size: 11, weight: "600" },
            callout: { display: false }
        };

        if (highlightValue !== null && highlightValue !== undefined) {
            annotations.selectedPoint = {
                type: "point",
                xValue: highlightDate,
                yValue: highlightValue,
                radius: 7,
                backgroundColor: getCategoryColor(highlightValue),
                borderColor: "#ffffff",
                borderWidth: 2,
                shadowBlur: 6,
                shadowColor: "rgba(0,0,0,0.25)"
            };
            annotations.selectedPointLabel = {
                type: "label",
                xValue: highlightDate,
                yValue: highlightValue,
                content: [`SPI ${highlightValue.toFixed(2)}`],
                color: "#1a1a1a",
                backgroundColor: "rgba(255,255,255,0.92)",
                borderColor: "rgba(0,0,0,0.15)",
                borderWidth: 1,
                borderRadius: 3,
                padding: { top: 2, bottom: 2, left: 6, right: 6 },
                font: { size: 10, weight: "600" },
                yAdjust: -18
            };
        }
    }

    chartInstance = new Chart(ctx, {
        type: "line",
        data: {
            labels: labels,
            datasets: [
                {
                    label: `SPI-${timescale} for ${district}`,
                    data: data,
                    borderColor: "#006b3f",
                    backgroundColor: "rgba(0, 107, 63, 0.08)",
                    borderWidth: 1.6,
                    pointRadius: 0,
                    pointHoverRadius: 5,
                    pointBackgroundColor: "#006b3f",
                    pointBorderColor: "#ffffff",
                    pointBorderWidth: 1.5,
                    fill: false,
                    tension: 0.15,
                    spanGaps: true
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            interaction: {
                mode: "index",
                intersect: false
            },
            plugins: {
                legend: {
                    display: true,
                    position: "top",
                    labels: {
                        boxWidth: 12,
                        font: { size: 11 }
                    }
                },
                title: {
                    display: true,
                    text: `Historical SPI-${timescale} — ${district}`,
                    font: { size: 13, weight: "600" },
                    padding: { bottom: 8 }
                },
                tooltip: {
                    callbacks: {
                        label: function (ctx) {
                            const v = ctx.parsed.y;
                            if (v === null || v === undefined) return "";
                            return `SPI = ${v.toFixed(2)}`;
                        }
                    }
                },
                annotation: {
                    annotations: annotations
                }
            },
            scales: {
                x: {
                    type: "category",
                    display: true,
                    title: {
                        display: true,
                        text: "Date",
                        font: { size: 11 }
                    },
                    ticks: {
                        maxTicksLimit: 12,
                        font: { size: 10 },
                        callback: function (val, index) {
                            const label = this.getLabelForValue(val);
                            if (!label) return "";
                            return label.slice(0, 7);
                        }
                    },
                    grid: { display: false }
                },
                y: {
                    display: true,
                    min: -3.5,
                    max: 3.5,
                    title: {
                        display: true,
                        text: "SPI",
                        font: { size: 11 }
                    },
                    ticks: {
                        stepSize: 0.5,
                        font: { size: 10 }
                    },
                    grid: {
                        color: "rgba(0, 0, 0, 0.06)"
                    }
                }
            }
        }
    });

    return chartInstance;
}

/* ------------------------------------------------------------ */

export function destroyChart() {
    if (chartInstance) {
        chartInstance.destroy();
        chartInstance = null;
    }
}