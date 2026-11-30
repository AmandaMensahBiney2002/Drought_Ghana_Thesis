r"""
extract_region_zone_spi.py

Reads the four district-level SPI CSVs and produces region-level and
zone-level SPI CSVs by averaging the districts that belong to each
region / zone.

Run from the project root:
    cd C:\Users\airli\Drought_Ghana_Thesis
    conda activate drought_ghana
    python extract_region_zone_spi.py

Inputs:
    dashboard_js/data/processed/district_spi_{1,3,6,12}.csv
    dashboard_js/data/shapefiles/ghana_districts.geojson

Outputs:
    dashboard_js/data/processed/region_spi_{1,3,6,12}.csv
    dashboard_js/data/processed/zone_spi_{1,3,6,12}.csv
"""

import json
import os
import re
import pandas as pd

PROCESSED = os.path.join("dashboard_js", "data", "processed")
GEOJSON   = os.path.join("dashboard_js", "data", "shapefiles", "ghana_districts.geojson")
TIMESCALES = ["1", "3", "6", "12"]

# Region -> agroecological zone (matches the table used in the ML stage)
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


def normalise(name: str) -> str:
    """Same normalisation as utils.js: lower-case, hyphens->spaces,
    collapse whitespace, strip."""
    if not name:
        return ""
    s = str(name).lower()
    s = s.replace("-", " ")
    s = re.sub(r"\s+", " ", s)
    return s.strip()


def build_district_to_region():
    """Read the GeoJSON and return {normalised_district: (region, district_name)}."""
    with open(GEOJSON, "r", encoding="utf-8") as f:
        geo = json.load(f)

    mapping = {}
    for feat in geo.get("features", []):
        props = feat.get("properties", {})
        region = props.get("NAME_1", "")
        district = props.get("NAME_2", "")
        if not district:
            continue
        mapping[normalise(district)] = (region, district)
    print(f"  GeoJSON: {len(mapping)} districts mapped to regions")
    return mapping


def build_district_to_zone(district_to_region):
    """Return {normalised_district: zone} via the region->zone table."""
    out = {}
    for key, (region, _) in district_to_region.items():
        zone = REGION_TO_ZONE.get(region)
        if zone:
            out[key] = zone
    return out


def load_district_csv(ts):
    path = os.path.join(PROCESSED, f"district_spi_{ts}.csv")
    df = pd.read_csv(path)
    date_col = df.columns[0]
    return df, date_col


def aggregate(df, date_col, district_to_group, group_label):
    """For each group (region or zone), average its districts' SPI values
    per row (month). Returns a DataFrame: date_col | <group1> | <group2> | ..."""
    # Map each CSV district column -> group (region or zone); ignore unmatched
    col_to_group = {}
    unmatched = []
    for col in df.columns[1:]:
        grp = district_to_group.get(normalise(col))
        if grp:
            col_to_group[col] = grp
        else:
            unmatched.append(col)

    if unmatched:
        print(f"    WARNING: {len(unmatched)} district columns could not be matched:")
        for u in unmatched[:10]:
            print(f"      - {u}")
        if len(unmatched) > 10:
            print(f"      ... and {len(unmatched) - 10} more")

    # Build the per-group mean
    grouped = {}
    for col, grp in col_to_group.items():
        grouped.setdefault(grp, []).append(col)

    out = {date_col: df[date_col].values}
    for grp, cols in sorted(grouped.items()):
        out[grp] = df[cols].mean(axis=1).round(6).values

    result = pd.DataFrame(out)
    print(f"    {group_label}: {len(grouped)} groups from {len(col_to_group)} districts")
    return result


def main():
    print("Reading GeoJSON ...")
    district_to_region_pair = build_district_to_region()
    district_to_region = {k: v[0] for k, v in district_to_region_pair.items()}
    district_to_zone   = build_district_to_zone(district_to_region_pair)

    for ts in TIMESCALES:
        print(f"\nProcessing SPI-{ts} ...")
        df, date_col = load_district_csv(ts)

        # Region-level
        region_df = aggregate(df, date_col, district_to_region, "regions")
        region_path = os.path.join(PROCESSED, f"region_spi_{ts}.csv")
        region_df.to_csv(region_path, index=False)
        print(f"    written: {region_path}")

        # Zone-level
        zone_df = aggregate(df, date_col, district_to_zone, "zones")
        zone_path = os.path.join(PROCESSED, f"zone_spi_{ts}.csv")
        zone_df.to_csv(zone_path, index=False)
        print(f"    written: {zone_path}")

    print("\nDone.")


if __name__ == "__main__":
    main()