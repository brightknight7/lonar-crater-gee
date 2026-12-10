// ==============================================================================
// LONAR LAKE WATER SPREAD AREA EXTRACTION (2016 - 2026)
// ==============================================================================

// 1. Define the Immediate Crater Basin
var lonarPoint = ee.Geometry.Point([76.5080, 19.9766]);
var craterBasin = lonarPoint.buffer(1500); // 1.5 km to ensure we capture the whole lake

// 2. Define the years Sir requested
var years = [2016, 2018, 2020, 2022, 2024, 2026];

// 3. Function to map water and calculate area for a specific year
function extractWaterArea(year) {
  // Get median Landsat 8 imagery for the monsoon/post-monsoon season (June - Dec)
  // as Sir suggested filtering by the monsoon peak
  var l8 = ee.ImageCollection("LANDSAT/LC08/C02/T1_TOA")
    .filterBounds(craterBasin)
    .filterDate(year + '-06-01', year + '-12-31')
    .filter(ee.Filter.lt('CLOUD_COVER', 20))
    .median()
    .clip(craterBasin);

  // Calculate NDWI (Green - NIR) / (Green + NIR)
  var ndwi = l8.normalizedDifference(['B3', 'B5']).rename('NDWI');

  // Threshold to isolate water pixels (values > 0.1 usually indicate water)
  var water = ndwi.gt(0.1).selfMask();

  // Calculate the Area in square kilometers
  var pixelArea = water.multiply(ee.Image.pixelArea());
  var areaStats = pixelArea.reduceRegion({
    reducer: ee.Reducer.sum(),
    geometry: craterBasin,
    scale: 30,
    maxPixels: 1e9
  });

  return water.set('year', year).set('area_sqkm', areaStats.get('NDWI'));
}

// 4. Process each year, add to map, and print stats to Console
Map.centerObject(craterBasin, 14);
Map.setOptions('SATELLITE');

years.forEach(function(y) {
  var waterImage = extractWaterArea(y);
  
  // Color code: 2016 is Red, 2026 is Blue (showing the expansion)
  var visColor = (y === 2016) ? 'red' : (y === 2026) ? 'blue' : 'cyan';
  Map.addLayer(waterImage, {palette: [visColor]}, 'Lake Area ' + y, false); // hidden by default to prevent clutter
  
  // ** THIS PRINTS THE AREA TO THE GEE CONSOLE FOR YOUR EXCEL VALIDATION **
  waterImage.get('area_sqkm').evaluate(function(result) {
    print('Water Spread Area for ' + y + ' (sq km): ', result);
  });
});
