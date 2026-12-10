# Lonar Crater: land use and water change (2016–2026)

Google Earth Engine (JavaScript) scripts from my research on land use / land cover (LULC) and lake-level change at Lonar Crater, Maharashtra, India, done during an internship at the Department of Earth Sciences, IIT Bombay.

The study compares a 1 km buffer around the crater with a 50 km regional buffer, using Dynamic World (LULC), Sentinel-2 and Landsat 8 (NDWI water extent), CHIRPS (rainfall), TerraClimate (evapotranspiration) and SRTM (elevation).

## Folders

| Folder | What the scripts do |
|---|---|
| `lulc/` | LULC maps, statistics tables, change detection and time-lapse animations for the 1 km and 50 km buffers |
| `water/` | Lake water spread area, shoreline/rim geometry and DEM hypsometry (area to water level) |
| `rainfall_climate/` | CHIRPS rainfall accumulation and 2016 vs 2025 comparison, evapotranspiration, drainage network |
| `maps/` | Study area and location maps |

## How to run

Each `.js` file is a standalone script. Paste it into the [Earth Engine Code Editor](https://code.earthengine.google.com/) and click **Run**. An Earth Engine account is needed. All regions are defined in the code, so no private assets are required.
