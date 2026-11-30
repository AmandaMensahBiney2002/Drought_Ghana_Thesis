/**
 * js/map.js
 *
 * MapLibre GL JS map management for the Ghana Drought Dashboard.
 *
 * Levels:
 *   - "district" : colour each district by its own SPI value
 *   - "region"   : colour each district by its region's SPI value
 *   - "zone"     : colour each district by its zone's SPI value
 *
 * The unit that is currently selected is outlined in black on top.
 */

import { classifySPI, getColourForLabel, getCategoryLabel, normaliseName } from "./utils.js";

let observedMap = null;
let predictedMap = null;

const BASEMAP_STYLE = {
    version: 8,
    sources: {
        osm: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution: "© OpenStreetMap contributors",
        },
    },
    layers: [{ id: "osm", type: "raster", source: "osm" }],
};

const GHANA_MAXBOUNDS = [[-6.5, 2.5], [4.5, 13.8]];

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

/* ------------------------------------------------------------------ */
/* Initialise both maps                                               */
/* ------------------------------------------------------------------ */
export function initMaps(state) {
    observedMap = new maplibregl.Map({
        container: "observed-map",
        style: BASEMAP_STYLE,
        center: [-1.0, 7.95],
        zoom: 5,
        maxBounds: GHANA_MAXBOUNDS,
        attributionControl: true,
    });
    predictedMap = new maplibregl.Map({
        container: "predicted-map",
        style: BASEMAP_STYLE,
        center: [-1.0, 7.95],
        zoom: 5,
        maxBounds: GHANA_MAXBOUNDS,
        attributionControl: true,
    });

    observedMap.addControl(new maplibregl.NavigationControl(), "top-right");
    predictedMap.addControl(new maplibregl.NavigationControl(), "top-right");
    window.__observedMap = observedMap;
    window.__predictedMap = predictedMap;

    const setup = (map) => {
        map.addSource("districts", {
            type: "geojson",
            data: state.districtsGeoJSON || { type: "FeatureCollection", features: [] },
        });

        map.addLayer({
            id: "districts-fill",
            type: "fill",
            source: "districts",
            paint: {
                "fill-color": ["coalesce", ["get", "color"], "#bdbdbd"],
                "fill-opacity": 0.75,
                "fill-outline-color": "rgba(0,0,0,0)",
            },
        });

        map.addLayer({
            id: "districts-outline",
            type: "line",
            source: "districts",
            paint: { "line-color": "rgba(0,0,0,0.20)", "line-width": 0.5 },
        });

        map.addLayer({
            id: "districts-selection",
            type: "line",
            source: "districts",
            paint: {
                "line-color": ["case", ["==", ["get", "selected"], true], "#000000", "rgba(0,0,0,0)"],
                "line-width": ["case", ["==", ["get", "selected"], true], 2.2, 0],
            },
        });

        const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false });
        map.on("mousemove", "districts-fill", (e) => {
            if (!e.features || !e.features.length) return;
            const p = e.features[0].properties;
            map.getCanvas().style.cursor = "pointer";
            const label = p.unitLabel || p.NAME_2 || "—";
            const v = (p.spiValue !== null && p.spiValue !== undefined && p.spiValue !== "")
                ? Number(p.spiValue).toFixed(2)
                : "no data";
            popup.setLngLat(e.lngLat)
                 .setHTML(`<strong>${label}</strong><br>SPI: ${v}<br>${p.categoryLabel || ""}`)
                 .addTo(map);
        });
        map.on("mouseleave", "districts-fill", () => {
            map.getCanvas().style.cursor = "";
            popup.remove();
        });
    };

    observedMap.on("load", () => setup(observedMap));
    predictedMap.on("load", () => setup(predictedMap));
}

/* ------------------------------------------------------------------ */
/* Feature styling                                                    */
/* ------------------------------------------------------------------ */
function styleFeature(feature, level, valuesByKey, selectedKey) {
    const p = feature.properties || {};
    feature.properties = p;

    const districtName = p.NAME_2 || "";
    const regionName   = p.NAME_1 || "";
    const zoneName     = REGION_TO_ZONE[regionName] || "";

    let key;
    if (level === "region") key = regionName;
    else if (level === "zone") key = zoneName;
    else key = districtName;

    const value = valuesByKey[normaliseName(key)];
    const isSelected = selectedKey
        && normaliseName(selectedKey) === normaliseName(key);

    // Always set every property so MapLibre expressions never see null/undefined
    p.color = "#bdbdbd";
    p.categoryLabel = "No data";
    p.spiValue = null;
    p.unitLabel = key || "—";
    p.selected = !!isSelected;

    if (value !== null && value !== undefined && !Number.isNaN(value)) {
        const cat = classifySPI(value);
        p.color = getColourForLabel(cat);
        p.categoryLabel = getCategoryLabel(cat);
        p.spiValue = value;
    }
}

function applyValuesToMap(map, state, level, valuesByKey, selectedKey) {
    if (!map) return;
    const source = map.getSource("districts");
    if (!source) return;

    const geo = JSON.parse(JSON.stringify(state.districtsGeoJSON || { type: "FeatureCollection", features: [] }));
    for (const f of geo.features) {
        styleFeature(f, level, valuesByKey, selectedKey);
    }
    source.setData(geo);
}

/* ------------------------------------------------------------------ */
/* Public updates                                                     */
/* ------------------------------------------------------------------ */
export function updateObservedMap(state) {
    const { level, valuesByKey, selectedKey } = state._observed || {};
    if (!valuesByKey) return;
    applyValuesToMap(observedMap, state, level, valuesByKey, selectedKey);
}

export function updatePredictedMap(state) {
    const { level, valuesByKey, selectedKey } = state._predicted || {};
    if (!valuesByKey) return;
    applyValuesToMap(predictedMap, state, level, valuesByKey, selectedKey);
}