// ==============================================================================
// LULC Time-Lapse Animation (2016 - 2026) for Lonar Crater Watershed
// Generates a Console GIF and exports a 1080p MP4 Video
// ==============================================================================

// 1. Define the Region of Interest (ROI)
var lonarCenter = ee.Geometry.Point([76.5080, 19.9766]);
var roi = lonarCenter.buffer(50000); 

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
               
    // Calculate the mode for the year
    var modeImage = dw.select('label').mode().clip(roi);
    
    // CONVERT TO RGB: This is required to make a video file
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
  dimensions: 600, // 600 pixels wide for the console preview
  crs: 'EPSG:4326',
  framesPerSecond: 2 // Shows 2 years per second
};

print('Live LULC Time-Lapse (2016-2026):');
print(ui.Thumbnail(lulcRGBCollection, gifParams));

// 5. Export as a High-Definition MP4 Video to Google Drive
Export.video.toDrive({
  collection: lulcRGBCollection,
  description: 'Lonar_50km_LULC_Timelapse_2016_2026',
  dimensions: 1080, // Exports in 1080p HD
  framesPerSecond: 2, // 2 frames (years) per second is a good speed to track changes
  region: roi,
  maxPixels: 1e13
});