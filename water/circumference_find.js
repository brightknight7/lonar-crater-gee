// ==============================================================================
// Lonar Lake Precision Geometry Calculator
// Extracts water surface area via NDWI and derives radius/circumference
// ==============================================================================

// 1. Define the exact center of Lonar Lake and a tight 1.5 km bounding box
var center = ee.Geometry.Point([76.5080, 19.9766]);
var lakeBounds = center.buffer(1500); 

Map.centerObject(center, 15);

// 2. Load high-resolution Sentinel-2 imagery (Recent clear composite)
var s2 = ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
           .filterBounds(lakeBounds)
           .filterDate('2025-01-01', '2026-06-01')
           .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 10))
           .median()
           .clip(lakeBounds);

Map.addLayer(s2, {bands: ['B4', 'B3', 'B2'], min: 0, max: 3000}, 'True Color Image', false);

// 3. Extract the exact water body using NDWI (Normalized Difference Water Index)
// NDWI uses Green (B3) and Near-Infrared (B8) light to perfectly isolate water
var ndwi = s2.normalizedDifference(['B3', 'B8']);
var waterMask = ndwi.gt(0).rename('water'); // Values > 0 represent pure water

Map.addLayer(waterMask.updateMask(waterMask), {palette: ['00ffff']}, 'Water Mask (NDWI)');

// 4. Calculate the total Surface Area of the water mask in square meters
var pixelArea = ee.Image.pixelArea().updateMask(waterMask).rename('area');
var areaStats = pixelArea.reduceRegion({
  reducer: ee.Reducer.sum(),
  geometry: lakeBounds,
  scale: 10, // Sentinel-2 spatial resolution
  maxPixels: 1e9
});

var surfaceAreaM2 = ee.Number(areaStats.get('area'));

// ==============================================================================
// GEOMETRIC DERIVATION (Area = π * r²)
// ==============================================================================

var pi = Math.PI;

// Rearranging the area formula to solve for the radius: r = √(Area / π)
var radiusMeters = surfaceAreaM2.divide(pi).sqrt();

// Calculating circumference based on the derived true radius: C = 2πr
var circumferenceMeters = radiusMeters.multiply(2).multiply(pi);

// ==============================================================================
// CONSOLE OUTPUT
// ==============================================================================

print('=== Lonar Lake Geometric Analysis ===');
print('Total Water Surface Area (sq meters):', surfaceAreaM2);
print('Average Radius (meters):', radiusMeters);
print('Estimated Circumference (meters):', circumferenceMeters);

// Converting to Kilometers for final paper formatting
var radiusKm = radiusMeters.divide(1000);
var circumferenceKm = circumferenceMeters.divide(1000);

print('Average Radius (km):', radiusKm);
print('Estimated Circumference (km):', circumferenceKm);
