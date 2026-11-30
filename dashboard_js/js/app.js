/**
 * js/app.js
 *
 * Entry point for the Ghana Drought Monitoring System.
 */

import {
    loadAllDistrictData, getDistrictNames,
    loadAllRegionData, getRegionNames,
    loadAllZoneData, getZoneNames,
    loadGeoJSON, loadPredictions
} from "./data.js";
import { renderHistoryChart } from "./charts.js";
import { initMaps, updateObservedMap, updatePredictedMap } from "./map.js";
import { classifySPI, getCategoryColor, formatSPI, normaliseName } from "./utils.js";

const REGION_TO_ZONE = {
    "Greater Accra": "Coastal Savannah",
    "Central":       "Coastal Savannah",
    "Western":       "Coastal Savannah",
    "Volta":         "Coastal Savannah",
    "Ashanti":       "Forest",
    "Eastern":       "Forest",
    "Bono":          "Forest",
    "Ahafo":         "Forest",
    "Western North": "Forest",
    "Bono East":     "Transition",
    "Oti":           "Transition",
    "Northern":      "Guinea Savannah",
    "Savannah":      "Guinea Savannah",
    "Upper East":    "Sudan Savannah",
    "Upper West":    "Sudan Savannah",
    "North East":    "Sudan Savannah",
};

const state = {
    level: "district",
    district: null,
    region: null,
    zone: null,
    timescale: "3",
    lead: "1",
    year: 2025,
    month: 12,
    predictions: [],
    districtsGeoJSON: null,
    _observed: null,
    _predicted: null,
};

let districtData = null;
let regionData = null;
let zoneData = null;

/* ------------------------------------------------------------ */
document.addEventListener("DOMContentLoaded", async () => {
    document.getElementById("sidebar-shared")?.classList.add("active");
    document.getElementById("sidebar-monitoring")?.classList.add("active");
    document.getElementById("sidebar-prediction")?.classList.remove("active");

    districtData = await loadAllDistrictData();
    regionData   = await loadAllRegionData();
    zoneData     = await loadAllZoneData();
    state.districtsGeoJSON = await loadGeoJSON();

    populateDistrictDropdown();
    populateRegionDropdown();
    populateZoneDropdown();
    populateMonthYearPickers();

    state.district = document.getElementById("district-select").value || null;
    state.region   = document.getElementById("region-select").value || null;
    state.zone     = document.getElementById("zone-select").value || null;
    state.timescale = document.querySelector("#timescale-group .active")?.dataset.ts || "3";
    state.lead      = document.querySelector("#lead-group .active")?.dataset.lead || "1";
    state.year  = Number(document.getElementById("year-select").value);
    state.month = Number(document.getElementById("month-select").value);

    initMaps(state);
    state.predictions = await loadPredictions(state.timescale, state.lead);

    await refreshAll();
    attachListeners();

    console.log(`Ready. level=${state.level} SPI-${state.timescale} lead=${state.lead} ${state.year}-${state.month}.`);
});

/* ------------------------------------------------------------ */
function populateDistrictDropdown() {
    document.getElementById("district-select").innerHTML =
        getDistrictNames(state.timescale).map(d => `<option value="${d}">${d}</option>`).join("");
}
function populateRegionDropdown() {
    document.getElementById("region-select").innerHTML =
        getRegionNames(state.timescale).map(r => `<option value="${r}">${r}</option>`).join("");
}
function populateZoneDropdown() {
    document.getElementById("zone-select").innerHTML =
        getZoneNames(state.timescale).map(z => `<option value="${z}">${z}</option>`).join("");
}
function populateMonthYearPickers() {
    const months = ["January","February","March","April","May","June",
                    "July","August","September","October","November","December"];
    const m = document.getElementById("month-select");
    const y = document.getElementById("year-select");
    if (m && !m.options.length)
        m.innerHTML = months.map((mm,i)=>`<option value="${i+1}" ${i===11?"selected":""}>${mm}</option>`).join("");
    if (y && !y.options.length)
        y.innerHTML = Array.from({length:45},(_,i)=>1981+i)
            .map(yy=>`<option value="${yy}" ${yy===2025?"selected":""}>${yy}</option>`).join("");
}

/* ------------------------------------------------------------ */
function currentName() {
    if (state.level === "region") return state.region;
    if (state.level === "zone")   return state.zone;
    return state.district;
}
function currentData() {
    return state.level === "region" ? regionData
         : state.level === "zone"   ? zoneData
         : districtData;
}
function currentSeries() {
    return currentData()?.[state.timescale]?.[currentName()] || [];
}
function valueAtSelectedMonth(series) {
    if (!series || !series.length) return null;
    const ym = `${state.year}-${String(state.month).padStart(2,"0")}`;
    for (let i = series.length - 1; i >= 0; i--) {
        if (series[i].date.startsWith(ym)) return series[i].value;
    }
    for (let i = series.length - 1; i >= 0; i--) {
        if (series[i].date <= `${ym}-31`) return series[i].value;
    }
    return null;
}

/* Returns the {date, value} point for the selected month so the
   chart can highlight it. Falls back to the nearest earlier entry
   if that exact month is missing from the series. */
function selectedMonthPoint(series) {
    if (!series || !series.length) return { date: null, value: null };
    const ym = `${state.year}-${String(state.month).padStart(2,"0")}`;
    for (let i = series.length - 1; i >= 0; i--) {
        if (series[i].date.startsWith(ym)) {
            return { date: series[i].date, value: series[i].value };
        }
    }
    for (let i = series.length - 1; i >= 0; i--) {
        if (series[i].date <= `${ym}-31`) {
            return { date: series[i].date, value: series[i].value };
        }
    }
    return { date: null, value: null };
}

/* ------------------------------------------------------------ */
function buildObservedValueMap() {
    const data = currentData()?.[state.timescale] || {};
    const out = {};
    for (const name of Object.keys(data)) {
        out[normaliseName(name)] = valueAtSelectedMonth(data[name]);
    }
    return out;
}

function buildPredictedValueMap() {
    const out = {};
    if (state.level === "district") {
        for (const row of state.predictions) {
            out[normaliseName(row.District)] = row.Predicted_SPI;
        }
        return out;
    }

    const dRegion = {};
    const dZone = {};
    for (const f of state.districtsGeoJSON.features) {
        const d = f.properties.NAME_2 || "";
        const r = f.properties.NAME_1 || "";
        dRegion[normaliseName(d)] = r;
        dZone[normaliseName(d)]   = REGION_TO_ZONE[r] || "";
    }
    const buckets = {};
    for (const row of state.predictions) {
        const key = state.level === "region"
            ? dRegion[normaliseName(row.District)]
            : dZone[normaliseName(row.District)];
        if (!key) continue;
        if (!buckets[key]) buckets[key] = [];
        if (row.Predicted_SPI !== null && !Number.isNaN(row.Predicted_SPI)) {
            buckets[key].push(row.Predicted_SPI);
        }
    }
    for (const k of Object.keys(buckets)) {
        const arr = buckets[k];
        out[normaliseName(k)] = arr.length
            ? arr.reduce((a,b)=>a+b,0) / arr.length
            : null;
    }
    return out;
}

/* ------------------------------------------------------------ */
function renderChart() {
    const label = currentName() || "(none)";
    const series = currentSeries();
    const point = selectedMonthPoint(series);
    renderHistoryChart(
        "spi-history-chart",
        series,
        label,
        state.timescale,
        point.date,
        point.value
    );
}

function setWarningBox(id, label, v) {
    const box = document.getElementById(id);
    if (!box) return;
    if (v === null || v === undefined || Number.isNaN(v)) {
        box.textContent = `${label}: no data`;
        box.style.background = "#bdbdbd";
        box.style.color = "#ffffff";
        return;
    }
    const cat = classifySPI(v);
    box.textContent = `${label}: ${cat} (SPI ${formatSPI(v)})`;
    box.style.background = getCategoryColor(v);
    box.style.color = ["Near normal","Moderately wet"].includes(cat) ? "#1a1a1a" : "#ffffff";
}

function updateWarningBoxes() {
    const currentV = valueAtSelectedMonth(currentSeries());
    const name = currentName();
    const forecastV = state._predicted?.valuesByKey?.[normaliseName(name)] ?? null;
    setWarningBox("current-warning", "Current", currentV);
    setWarningBox("forecast-warning", `Forecast (+${state.lead} mo)`, forecastV);
}

function updatePredictionNote() {
    const note = document.getElementById("prediction-note");
    if (!note) return;

    const name = currentName();
    if (!name) {
        note.textContent = "No unit selected.";
        return;
    }

    const baseDate = new Date(state.year, state.month - 1, 1);
    const target = new Date(baseDate);
    target.setMonth(target.getMonth() + Number(state.lead));

    const monthNames = ["January","February","March","April","May","June",
                        "July","August","September","October","November","December"];
    const baseStr   = `${monthNames[baseDate.getMonth()]} ${baseDate.getFullYear()}`;
    const targetStr = `${monthNames[target.getMonth()]} ${target.getFullYear()}`;

    const unitLabel = state.level.charAt(0).toUpperCase() + state.level.slice(1);
    note.textContent =
        `Forecast for ${unitLabel} “${name}” — SPI-${state.timescale}, ` +
        `${state.lead}-month lead. Based on data up to ${baseStr}; ` +
        `valid for ${targetStr}.`;
}

/* ------------------------------------------------------------ */
async function refreshAll() {
    state._observed = {
        level: state.level,
        valuesByKey: buildObservedValueMap(),
        selectedKey: currentName(),
    };
    state._predicted = {
        level: state.level,
        valuesByKey: buildPredictedValueMap(),
        selectedKey: currentName(),
    };

    try { renderChart(); }             catch (e) { console.warn("chart:", e); }
    try { updateObservedMap(state); }  catch (e) { console.warn("observed map:", e); }
    try { updatePredictedMap(state); } catch (e) { console.warn("predicted map:", e); }
    try { updateWarningBoxes(); }      catch (e) { console.warn("warnings:", e); }
    try { updatePredictionNote(); }    catch (e) { console.warn("note:", e); }
}

/* ------------------------------------------------------------ */
function downloadTextFile(filename, text) {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function buildDroughtReport() {
    const name = currentName() || "(none)";
    const series = currentSeries();
    const currentV = valueAtSelectedMonth(series);
    const forecastV = state._predicted?.valuesByKey?.[normaliseName(name)] ?? null;
    const last6 = series.slice(-6);
    const hist = last6.length
        ? last6.map(p => `  ${p.date}   SPI ${formatSPI(p.value)}   ${classifySPI(p.value)}`).join("\n")
        : "  (no history)";

    return [
        "============================================================",
        "GHANA DROUGHT MONITORING & PREDICTION SYSTEM",
        `Drought Report — ${state.level.toUpperCase()}`,
        "============================================================",
        "",
        `${state.level.padEnd(10)}: ${name}`,
        `SPI timescale   : SPI-${state.timescale}`,
        `Forecast lead   : ${state.lead} month(s)`,
        `Month of record : ${state.year}-${String(state.month).padStart(2,"0")}`,
        `Generated       : ${new Date().toISOString()}`,
        "",
        "CURRENT CONDITIONS",
        `  ${currentV == null ? "No data" : `${classifySPI(currentV)} (SPI ${formatSPI(currentV)})`}`,
        "",
        `FORECAST (+${state.lead} month${state.lead==="1"?"":"s"})`,
        `  ${forecastV == null ? "No data" : `${classifySPI(forecastV)} (SPI ${formatSPI(forecastV)})`}`,
        "",
        "LAST 6 MONTHS",
        hist,
        "",
        "============================================================",
        "End of report",
        "============================================================",
        ""
    ].join("\n");
}

function downloadDroughtReport() {
    const name = (currentName() || "unit").replace(/\s+/g,"_");
    const ym = `${state.year}-${String(state.month).padStart(2,"0")}`;
    const filename = `drought_report_${state.level}_${name}_SPI-${state.timescale}_${ym}.txt`;
    downloadTextFile(filename, buildDroughtReport());
}

function downloadPredictionsCSV() {
    if (!state.predictions?.length) { alert("No prediction data loaded."); return; }
    const header = "District,Predicted_SPI,Category\n";
    const rows = state.predictions.map(p => {
        const v = p.Predicted_SPI;
        const cat = (v == null || Number.isNaN(v)) ? "No data" : classifySPI(v);
        const val = (v == null || Number.isNaN(v)) ? "" : v;
        const nm = `"${String(p.District).replace(/"/g,'""')}"`;
        return `${nm},${val},${cat}`;
    }).join("\n");
    const ym = `${state.year}-${String(state.month).padStart(2,"0")}`;
    const filename = `predictions_SPI-${state.timescale}_lead${state.lead}_${ym}.csv`;
    downloadTextFile(filename, header + rows + "\n");
}

/* ------------------------------------------------------------ */
function attachListeners() {
    document.querySelectorAll("#level-group button").forEach(btn => {
        btn.addEventListener("click", async (e) => {
            document.querySelectorAll("#level-group button").forEach(b => b.classList.remove("active"));
            e.target.classList.add("active");
            state.level = e.target.dataset.level;
            document.getElementById("district-picker").style.display = state.level === "district" ? "" : "none";
            document.getElementById("region-picker").style.display   = state.level === "region"   ? "" : "none";
            document.getElementById("zone-picker").style.display     = state.level === "zone"     ? "" : "none";
            await refreshAll();
        });
    });

    document.getElementById("district-select").addEventListener("change", async (e) => {
        state.district = e.target.value;
        await refreshAll();
    });
    document.getElementById("region-select").addEventListener("change", async (e) => {
        state.region = e.target.value;
        await refreshAll();
    });
    document.getElementById("zone-select").addEventListener("change", async (e) => {
        state.zone = e.target.value;
        await refreshAll();
    });

    document.querySelectorAll("#timescale-group button").forEach(btn => {
        btn.addEventListener("click", async (e) => {
            document.querySelectorAll("#timescale-group button").forEach(b => b.classList.remove("active"));
            e.target.classList.add("active");
            state.timescale = e.target.dataset.ts;
            await refreshAll();
        });
    });

    document.querySelectorAll("#lead-group button").forEach(btn => {
        btn.addEventListener("click", async (e) => {
            document.querySelectorAll("#lead-group button").forEach(b => b.classList.remove("active"));
            e.target.classList.add("active");
            state.lead = e.target.dataset.lead;
            state.predictions = await loadPredictions(state.timescale, state.lead);
            await refreshAll();
        });
    });

    document.getElementById("month-select").addEventListener("change", async (e) => {
        state.month = Number(e.target.value);
        await refreshAll();
    });
    document.getElementById("year-select").addEventListener("change", async (e) => {
        state.year = Number(e.target.value);
        await refreshAll();
    });

    document.querySelectorAll(".tab-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
            document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
            e.target.classList.add("active");
            const tab = e.target.dataset.tab;
            document.querySelectorAll(".tab-content").forEach(s => s.classList.remove("active"));
            document.getElementById(`tab-${tab}`)?.classList.add("active");

            document.getElementById("sidebar-shared")?.classList.add("active");
            document.getElementById("sidebar-monitoring")?.classList.toggle("active", tab === "monitoring");
            document.getElementById("sidebar-prediction")?.classList.toggle("active", tab === "prediction");
            document.querySelector(".sidebar")?.classList.remove("sidebar-hidden");

            if (tab === "prediction") { window.__predictedMap?.resize(); updateWarningBoxes(); }
            if (tab === "monitoring") window.__observedMap?.resize();
        });
    });

    document.getElementById("btn-download-report")?.addEventListener("click", downloadDroughtReport);
    document.getElementById("btn-download-preds")?.addEventListener("click", downloadPredictionsCSV);
}