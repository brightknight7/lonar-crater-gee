// ==============================================================================
// LULC Time-Lapse Animation (2016 - 2026) for Lonar Crater Watershed (1km)
// ==============================================================================

// 1. Define the Region of Interest (ROI) - CHANGED TO 1,000 meters (1km)
var lonarCenter = ee.Geometry.Point([76.5080, 19.9766]);
var roi = lonarCenter.buffer(1000); 

// 2. Visualization Parameters for Dynamic World
var dwVisParams = {
  min: 0, max: 8,
  palette: [
    '419BDF', // 0: Water
    '397D49', // 1: Trees
    '88B053', // 2: Grass
    '7A87C6', // 3: Flooded Vegetation
    'E49635', // 4: Crops (Agriculture/Encroachment)
    'DFC35A', // 5: Shrub & Scrub
    'C4281B', // 6: Built Area
    'A59B8F', // 7: Bare Ground
    'B39FE1'  // 8: Snow & Ice
  ]
};

// 3. Build the Time-Lapse Image Collection (Converted to RGB)
var years = ee.List.sequence(2016, 2026);

var lulcRGBCollection = ee.ImageCollection.fromImages(
  years.map(function(y) {
    var startDate = ee.Date.fromYMD(y, 1, 1);
    var endDate = ee.Date.fromYMD(y, 12, 31); 
    
    var dw = ee.ImageCollection('GOOGLE/DYNAMICWORLD/V1')
               .filterBounds(roi)
               .filterDate(startDate, endDate);
               
    var modeImage = dw.select('label').mode().clip(roi);
    var rgbImage = modeImage.visualize(dwVisParams)
                            .set('year', y);
                            
    return rgbImage;
  })
);

// ==============================================================================
// GENERATE ANIMATIONS
// ==============================================================================

// 4. Print a live GIF animation directly in the Earth Engine Console
var gifParams = {
  region: roi,
  dimensions: 600, 
  crs: 'EPSG:4326',
  framesPerSecond: 2 
};

print('Live LULC Time-Lapse (1km Buffer):');
print(ui.Thumbnail(lulcRGBCollection, gifParams));

// 5. Export as an MP4 Video to Google Drive
Export.video.toDrive({
  collection: lulcRGBCollection,
  description: 'Lonar_1km_LULC_Timelapse_2016_2026', // Updated description
  dimensions: 1080, 
  framesPerSecond: 2, 
  region: roi,
  maxPixels: 1e9 // Lowered for 1km to prevent memory overhead
});