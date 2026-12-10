// ==============================================================================
// LULC Change Detection (2016 vs 2026) for Lonar Crater Watershed (50km)
// With Interactive Split-Panel Swipe Tool
// ==============================================================================

// 1. Define the Region of Interest (ROI): Lonar Crater with a 50km buffer
var lonarCenter = ee.Geometry.Point([76.5080, 19.9766]);
var roi = lonarCenter.buffer(50000); 

// 2. Define Time Periods
var startYear1 = '2016-01-01';
var endYear1   = '2016-12-31';

var startYear2 = '2026-01-01';
var endYear2   = '2026-06-22'; 

// 3. Function to extract LULC using Google Dynamic World (10m resolution)
function getDynamicWorldLULC(startDate, endDate) {
  var dw = ee.ImageCollection('GOOGLE/DYNAMICWORLD/V1')
             .filterBounds(roi)
             .filterDate(startDate, endDate);
             
  var dwComposite = dw.select('label').mode().clip(roi);
  return dwComposite;
}

var lulc2016 = getDynamicWorldLULC(startYear1, endYear1);
var lulc2026 = getDynamicWorldLULC(startYear2, endYear2);

// 4. Visualization Parameters for Dynamic World
var dwVisParams = {
  min: 0,
  max: 8,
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

// ==============================================================================
// NEW UI LOGIC: THE SLIDING WIPE TOOL
// ==============================================================================

// A. Create two separate maps
var leftMap = ui.Map();
var rightMap = ui.Map();

// B. Link the maps so that when you pan/zoom on one, the other follows perfectly
var linker = ui.Map.Linker([leftMap, rightMap]);

// C. Add the respective LULC layers to each map
leftMap.addLayer(lulc2016, dwVisParams, 'LULC 2016');
rightMap.addLayer(lulc2026, dwVisParams, 'LULC 2026');

// D. Add the red boundary line to both maps so you can see the 50km limit
var outline = ee.Image().byte().paint({featureCollection: roi, color: 1, width: 2});
leftMap.addLayer(outline, {palette: ['red']}, 'Lonar 50km Boundary');
rightMap.addLayer(outline, {palette: ['red']}, 'Lonar 50km Boundary');

// E. Add text labels so your sir knows which side is which
leftMap.add(ui.Label('2016 LULC Baseline', {position: 'bottom-left', fontWeight: 'bold'}));
rightMap.add(ui.Label('2026 LULC Current', {position: 'bottom-right', fontWeight: 'bold'}));

// F. Center the map view over the crater
leftMap.centerObject(roi, 10);

// G. Create the Split Panel and set "wipe: true" to create the sliding bar
var splitPanel = ui.SplitPanel({
  firstPanel: linker.get(0), // The Left Map
  secondPanel: linker.get(1), // The Right Map
  orientation: 'horizontal',
  wipe: true, // This enables the sliding feature
  style: {stretch: 'both'}
});

// H. Replace the default Earth Engine map with our new Split Panel
ui.root.widgets().reset([splitPanel]);

// ==============================================================================
// BACKGROUND CALCULATIONS & EXPORTS (Still running in the background)
// ==============================================================================

// 5. Calculate Area for each Land Cover Class 
function calculateClassArea(image, yearString) {
  var areaImage = ee.Image.pixelArea().addBands(image);
  var areas = areaImage.reduceRegion({
    reducer: ee.Reducer.sum().group({
      groupField: 1,
      groupName: 'class',
    }),
    geometry: roi,
    scale: 10, 
    maxPixels: 1e13 
  });
  print('LULC Area (Square Meters) for ' + yearString, areas);
}

calculateClassArea(lulc2016, '2016');
calculateClassArea(lulc2026, '2026');

// 6. Change Detection Data (Magenta Encroachment exported to Drive)
var agriculture2016 = lulc2016.eq(4);
var agriculture2026 = lulc2026.eq(4);
var newAgriculturalEncroachment = agriculture2026.subtract(agriculture2016).eq(1);

Export.image.toDrive({
  image: newAgriculturalEncroachment,
  description: 'Lonar_50km_Agricultural_Encroachment_2016_2026',
  scale: 10,
  region: roi,
  maxPixels: 1e13 
});