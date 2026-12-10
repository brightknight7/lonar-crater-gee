// ==============================================================================
// LULC Time-Series Animation Tool (2016 - 2026) for Lonar Crater Watershed
// Features a dynamic UI Slider to watch agricultural encroachment year-by-year
// ==============================================================================

// 1. Define the Region of Interest (ROI): Lonar Crater with a 50 km buffer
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

// 3. Build the Historical LULC Image Collection
// This loop calculates the dominant land cover (mode) for every year from 2016 to 2026
var years = ee.List.sequence(2016, 2026);
var lulcCollection = ee.ImageCollection.fromImages(
  years.map(function(y) {
    // Create a start and end date for each specific year
    var startDate = ee.Date.fromYMD(y, 1, 1);
    var endDate = ee.Date.fromYMD(y, 12, 31); 
    
    var dw = ee.ImageCollection('GOOGLE/DYNAMICWORLD/V1')
               .filterBounds(roi)
               .filterDate(startDate, endDate);
               
    // Calculate the mode and tag the image with its corresponding year
    return dw.select('label').mode().clip(roi).set('year', y);
  })
);

// ==============================================================================
// BUILD THE CUSTOM USER INTERFACE (UI)
// ==============================================================================

// A. Set up the main map canvas
var mainMap = ui.Map();
mainMap.centerObject(roi, 10);
mainMap.setControlVisibility({layerList: false, zoomControl: true});

// B. Draw the persistent 50 km boundary line
var outline = ee.Image().byte().paint({featureCollection: roi, color: 1, width: 2});
mainMap.addLayer(outline, {palette: ['red']}, 'Lonar 50 km Boundary');

// C. Create a text label that will update to show the currently selected year
var yearLabel = ui.Label({
  value: 'Loading initial map...',
  style: {fontSize: '24px', fontWeight: 'bold', margin: '10px', color: '#1f77b4'}
});

// D. Define the function that changes the map when the slider is moved
function updateMap(selectedYear) {
  // Update the text label
  yearLabel.setValue('LULC Map for Year: ' + selectedYear);

  // Extract the specific map for the chosen year from our collection
  var img = lulcCollection.filter(ee.Filter.eq('year', selectedYear)).first();

  // Clear the old LULC layer (keeps the red boundary line which is at index 0)
  var layers = mainMap.layers();
  if (layers.length() > 1) {
    layers.remove(layers.get(1));
  }

  // Draw the new LULC layer onto the map
  mainMap.addLayer(img, dwVisParams, 'LULC ' + selectedYear);
}

// E. Create the interactive slider widget
var slider = ui.Slider({
  min: 2016,
  max: 2026,
  value: 2016, // Starts at 2016 by default
  step: 1,     // Moves exactly 1 year at a time
  onChange: updateMap, // Triggers the map update every time it moves
  style: {width: '400px', margin: '10px'}
});

// F. Package the text label and slider into a control panel
var controlPanel = ui.Panel({
  widgets: [yearLabel, slider],
  style: {position: 'bottom-center', padding: '10px', backgroundColor: 'rgba(255, 255, 255, 0.9)'}
});

// G. Add the control panel to the map and replace the default screen
mainMap.add(controlPanel);
ui.root.widgets().reset([mainMap]);

// H. Initialize the map by forcing it to load 2016 right away
updateMap(2016);
