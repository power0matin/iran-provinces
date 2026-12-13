# Iran Provinces data exports

This directory contains reproducible CSV exports generated from `data/provinces/index.json`.

## Files

| File | Contents |
| --- | --- |
| `provinces.csv` | Province names, capitals, population, area, and data years |
| `counties.csv` | County names and declared/listed city counts |
| `cities.csv` | City entries associated with their county |
| `province-cities.csv` | Province-level city-name list used by the application |
| `attractions.csv` | Attraction names associated with provinces |
| `metadata.json` | Dataset version, update dates, record counts, sources, and notes |

CSV files are UTF-8 with a BOM for spreadsheet compatibility. Fields are quoted when required by CSV rules.

## Regenerate and verify

Run from the repository root:

```sh
node tools/build-exports.mjs
node tools/build-exports.mjs --check
```

The CI workflow runs the check command to prevent generated exports from drifting away from the source dataset.

## Data interpretation

- `cities.csv` is derived from county-level city arrays. `province-cities.csv` is the province-level list used for quick search. They are intentionally separate because the source dataset documents different counting conventions.
- `declared_city_count` is the source county's `cityCount`; `listed_city_count` is the number of names in that county's `cities` array. Both are preserved rather than silently reconciled.
- Population values are estimates for the year stated in `metadata.json`, not census counts. Administrative divisions use the year stated in each row.
- Source URLs and explanatory notes are copied from source dataset metadata. They are dataset-level references, not proof that every individual field has been independently verified.
- These exports are informational and developmental. Check cited source material before using the data for legal, administrative, or high-stakes decisions.

## Formats

CSV exports are intended for Excel, LibreOffice, Python, and other data tools. The original JSON and GeoJSON files remain the canonical application sources.
