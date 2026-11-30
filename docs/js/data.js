/**
 * js/data.js
 *
 * Data loading for the Ghana Drought Monitoring & Prediction System.
 *
 * Loads:
 *   - district SPI series (district_spi_{ts}.csv)
 *   - region SPI series   (region_spi_{ts}.csv)
 *   - zone SPI series     (zone_spi_{ts}.csv)
 *   - prediction CSVs     (latest_predictions_spi{ts}_lead{lead}.csv)
 *   - district boundary GeoJSON (ghana_districts.geojson)
 *
 * All results are cached.
 */

/* ------------------------------------------------------------
   1. Module-level caches
   ------------------------------------------------------------ */
let districtDataCache = null;
let regionDataCache = null;
let zoneDataCache = null;
let geojsonCache = null;

const predictionCache = {};

const PATHS = {
    districtCsv:   (ts) => `data/processed/district_spi_${ts}.csv`,
    regionCsv:     (ts) => `data/processed/region_spi_${ts}.csv`,
    zoneCsv:       (ts) => `data/processed/zone_spi_${ts}.csv`,
    predictionCsv: (ts, lead) => `data/processed/latest_predictions_spi${ts}_lead${lead}.csv`,
    geojson: `data/shapefiles/ghana_districts.geojson`
};

const TIMESCALES = ["1", "3", "6", "12"];

/* ------------------------------------------------------------
   2. Fetch helper
   ------------------------------------------------------------ */
async function fetchText(url) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to load ${url}: HTTP ${response.status}`);
    }
    return response.text();
}

/* ------------------------------------------------------------
   3. Generic CSV loader for a wide series file
   ------------------------------------------------------------ */
function parseWideSeriesCsv(csvText) {
    const parsed = Papa.parse(csvText, {
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true
    });
    const headers = parsed.meta.fields;
    const dateColumn = headers[0];
    const names = headers.slice(1);

    const byName = {};
    for (const n of names) byName[n] = [];

    for (const row of parsed.data) {
        const date = row[dateColumn];
        if (!date) continue;
        for (const n of names) {
            const value = row[n];
            if (value !== null && value !== undefined) {
                byName[n].push({ date, value });
            }
        }
    }
    return byName;
}

async function loadLevelData(kind) {
    const cache = kind === "district" ? districtDataCache
                : kind === "region"   ? regionDataCache
                : zoneDataCache;
    if (cache) return cache;

    const path = kind === "district" ? PATHS.districtCsv
               : kind === "region"   ? PATHS.regionCsv
               : PATHS.zoneCsv;

    const result = {};
    for (const ts of TIMESCALES) {
        const csvText = await fetchText(path(ts));
        result[ts] = parseWideSeriesCsv(csvText);
    }

    if (kind === "district") districtDataCache = result;
    else if (kind === "region") regionDataCache = result;
    else zoneDataCache = result;

    return result;
}

/* ------------------------------------------------------------
   4. Public loaders
   ------------------------------------------------------------ */
export async function loadAllDistrictData() { return loadLevelData("district"); }
export async function loadAllRegionData()   { return loadLevelData("region");   }
export async function loadAllZoneData()     { return loadLevelData("zone");     }

export function getDistrictNames(ts) {
    if (!districtDataCache || !districtDataCache[ts]) return [];
    return Object.keys(districtDataCache[ts]).sort();
}
export function getRegionNames(ts) {
    if (!regionDataCache || !regionDataCache[ts]) return [];
    return Object.keys(regionDataCache[ts]).sort();
}
export function getZoneNames(ts) {
    if (!zoneDataCache || !zoneDataCache[ts]) return [];
    return Object.keys(zoneDataCache[ts]).sort();
}

/* ------------------------------------------------------------
   5. Predictions
   ------------------------------------------------------------ */
export async function loadPredictions(ts, lead) {
    const key = `${ts}_${lead}`;
    if (predictionCache[key]) return predictionCache[key];

    const csvText = await fetchText(PATHS.predictionCsv(ts, lead));
    const parsed = Papa.parse(csvText, {
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true
    });
    const rows = parsed.data
        .filter(r => r.District)
        .map(r => ({
            District: r.District,
            Predicted_SPI: (r.Predicted_SPI === null || r.Predicted_SPI === undefined)
                ? null
                : Number(r.Predicted_SPI)
        }));
    predictionCache[key] = rows;
    return rows;
}

export function getPredictionFor(predictions, district) {
    if (!predictions) return null;
    const match = predictions.find(p => p.District === district);
    return match ? match.Predicted_SPI : null;
}

/* ------------------------------------------------------------
   6. GeoJSON
   ------------------------------------------------------------ */
export async function loadGeoJSON() {
    if (geojsonCache) return geojsonCache;
    const text = await fetchText(PATHS.geojson);
    geojsonCache = JSON.parse(text);
    return geojsonCache;
}