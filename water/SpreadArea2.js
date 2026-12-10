// ==============================================================================
// LONAR CRATER: WATER SPREAD AREA EXTRACTION (2016 - 2026)
// ==============================================================================

// 1. Define the Region of Interest (Lonar Crater 1 km buffer)
var lonarCenter = ee.Geometry.Point([76.5080, 19.9766]);
var roi = lonarCenter.buffer(1000); // 1 km buffer

// 2. Define the exact epochs
var years = ee.List([2016, 2018, 2020, 2022, 2024, 2026]);

// 3. Cloud Masking Function for Landsat 8 Surface Reflectance
function maskL8sr(image) {
  var qa = image.select('QA_PIXEL');
  // Bits 3 and 4 are cloud shadow and cloud
  var cloudShadowBitMask = (1 << 4);
  var cloudsBitMask = (1 << 3);
  var mask = qa.bitwiseAnd(cloudShadowBitMask).eq(0)
             .and(qa.bitwiseAnd(cloudsBitMask).eq(0));
  return image.updateMask(mask);
}

// 4. Function to calculate Water Area for a given year
var calculateWaterArea = function(year) {
  
  // Use Post-Monsoon window (Oct 1 - Dec 31) to capture maximum accumulation
  // This aligns with the "mid June to mid Sept - monsoon" diary note
  var startDate = ee.Date.fromYMD(year, 10, 1);
  var endDate = ee.Date.fromYMD(year, 12, 31);
  
  // Load Landsat 8 Collection
  var l8 = ee.ImageCollection('LANDSAT/LC08/C02/T1_L2')
    .filterBounds(roi)
    .filterDate(startDate, endDate)
    .map(maskL8sr);
    
  // Create a median composite for the post-monsoon period to ensure clear pixels
  var composite = l8.median().clip(roi);
  
  // Calculate NDWI (Normalized Difference Water Index)
  // Landsat 8 uses Band 3 (Green) and Band 5 (NIR)
  var ndwi = composite.normalizedDifference(['SR_B3', 'SR_B5']).rename('NDWI');
  
  // Threshold NDWI to extract water (NDWI > 0)
  var waterMask = ndwi.gt(0);
  
  // Calculate Area (multiply the binary mask by the pixel area in sq meters)
  var waterAreaImg = waterMask.multiply(ee.Image.pixelArea());
  
  // Sum the total water area within the 1 km ROI
  var stats = waterAreaImg.reduceRegion({
    reducer: ee.Reducer.sum(),
    geometry: roi,
    scale: 30, // Landsat 8 resolution
    maxPixels: 1e9
  });
  
  // Convert square meters to square kilometers
  var areaSqKm = ee.Number(stats.get('NDWI')).divide(1e6);
  
  return ee.Feature(null, {
    'Year': year,
    'Water_Area_sqkm': areaSqKm
  });
};

// 5. Map the function over the selected years
var waterAreaFeatures = ee.FeatureCollection(years.map(calculateWaterArea));

// 6. Print the Results to the Console as a FeatureCollection (Table)
print('Water Spread Area Data (2016-2026)', waterAreaFeatures);

// 7. Create a Chart to visualize the increasing trend
var chart = ui.Chart.feature.byFeature(waterAreaFeatures, 'Year', 'Water_Area_sqkm')
  .setOptions({
    title: 'Lonar Crater Water Spread Area Post-Monsoon (2016 - 2026)',
    hAxis: {title: 'Year', format: '####'},
    vAxis: {title: 'Water Area (sq km)'},
    lineWidth: 3,
    pointSize: 7,
    colors: ['#0077b6']
  });

print(chart);

// 8. Add the most recent (2026) Water Mask to the map for visual confirmation
var latestWater = ee.ImageCollection('LANDSAT/LC08/C02/T1_L2')
    .filterBounds(roi)
    .filterDate('2026-10-01', '2026-12-31')
    .map(maskL8sr)
    .median()
    .normalizedDifference(['SR_B3', 'SR_B5']).gt(0).clip(roi);
    
Map.centerObject(roi, 15);
Map.setOptions('SATELLITE');
Map.addLayer(roi, {color: 'red'}, '1 km Buffer boundary', false);
Map.addLayer(latestWater.selfMask(), {palette: ['#00BFFF']}, 'Water Extent (Post-Monsoon 2026)');
