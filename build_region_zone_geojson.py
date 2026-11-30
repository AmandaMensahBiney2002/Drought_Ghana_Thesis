r"""
build_region_zone_geojson.py

Dissolves ghana_districts.geojson into:
    dashboard_js/data/shapefiles/ghana_regions.geojson  (16 features, NAME_1)
    dashboard_js/data/shapefiles/ghana_zones.geojson    (5 features, zone)

Run from the project root:
    cd C:\Users\airli\Drought_Ghana_Thesis
    conda activate drought_ghana
    python build_region_zone_geojson.py
"""

import os
import geopandas as gpd

SHAPEFILES = os.path.join("dashboard_js", "data", "shapefiles")
DISTRICTS  = os.path.join(SHAPEFILES, "ghana_districts.geojson")
REGIONS    = os.path.join(SHAPEFILES, "ghana_regions.geojson")
ZONES      = os.path.join(SHAPEFILES, "ghana_zones.geojson")

REGION_TO_ZONE = {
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
}


def main():
    print(f"Reading {DISTRICTS} ...")
    gdf = gpd.read_file(DISTRICTS)
    print(f"  {len(gdf)} district features, CRS = {gdf.crs}")

    # --- REGIONS -------------------------------------------------------
    print("Dissolving to regions ...")
    regions = gdf.dissolve(by="NAME_1", as_index=False)[["NAME_1", "geometry"]]
    regions = regions.rename(columns={"NAME_1": "region"})
    # Fix any invalid geometries produced by the dissolve
    regions["geometry"] = regions["geometry"].buffer(0)
    regions.to_file(REGIONS, driver="GeoJSON")
    print(f"  written: {REGIONS} ({len(regions)} features)")

    # --- ZONES ---------------------------------------------------------
    print("Assigning zones and dissolving ...")
    gdf["zone"] = gdf["NAME_1"].map(REGION_TO_ZONE)
    missing = gdf[gdf["zone"].isna()]["NAME_1"].unique()
    if len(missing):
        print(f"  WARNING: regions with no zone mapping: {list(missing)}")

    zones = gdf.dissolve(by="zone", as_index=False)[["zone", "geometry"]]
    zones["geometry"] = zones["geometry"].buffer(0)
    zones.to_file(ZONES, driver="GeoJSON")
    print(f"  written: {ZONES} ({len(zones)} features)")

    print("\nDone.")


if __name__ == "__main__":
    main()