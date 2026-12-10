// ==============================================================================
// Lonar Crater Lake Geometry/Water Extent Tracker (2016 - 2026)
// Features: 
// 1. NDWI-based water extraction using Sentinel-2 
// 2. Dynamic UI Slider with Live Water Area Data
// 3. Automated Console Output Table
// 4. CSV Export of Year-over-Year changes
// ==============================================================================

// 1. Define the Region of Interest (ROI): Lonar Crater with a 1.2 km buffer 
// (Slightly larger to ensure we capture the whole basin)
var lonarCenter = ee.Geometry.Point([76.5080, 19.9766]);
var roi = lonarCenter.buffer(1200); 

// 2. Visualization Parameters
var waterVis = {palette: ['0000FF'], opacity: 0.7}; // Blue for water
var trueColorVis = {bands: ['B4', 'B3', 'B2'], min: 0, max: 3000}; // RGB

// 3. Build the Historical Water Geometry Collection (Using Sentinel-2)
var years = ee.List.sequence(2016, 2026);
var s2 = ee.ImageCollection('COPERNICUS/S2_HARMONIZED');

var waterCollection = ee.ImageCollection.fromImages(
  years.map(function(y) {
    var startDate = ee.Date.fromYMD(y, 1, 1);
    var endDate = ee.Date.fromYMD(y, 12, 31); 
    
    // Get a cloud-free median composite for the year
    var img = s2.filterBounds(roi)
                .filterDate(startDate, endDate)
                .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 20))
                .median()
                .clip(roi);
                
    // Calculate NDWI: (Green - NIR) / (Green + NIR) -> (B3 - B8) / (B3 + B8)
    var ndwi = img.normalizedDifference(['B3', 'B8']).rename('NDWI');
    
    // Threshold NDWI to extract water geometry (values > 0 are typically water)
    var waterMask = ndwi.gt(0).rename('water');
    var waterOnly = waterMask.updateMask(waterMask); // Mask out non-water for mapping
    
    // Calculate area in square meters
    var area = waterMask.multiply(ee.Image.pixelArea()).reduceRegion({
      reducer: ee.Reducer.sum(),
      geometry: roi,
      scale: 10,
      maxPixels: 1e9
    }).get('water');
    
    return ee.Image(waterOnly)
      .set('year', y)
      .set('water_area_sqm', area)
      .set('rgb_image', img); // Store the base image for background mapping
  })
);

// ==============================================================================
// AUTOMATED CONSOLE TABLE & CSV EXPORT
// ==============================================================================

print(ui.Label('Computing Year-over-Year Geometry Changes...', {color: 'gray', fontStyle: 'italic'}));

// Extract the pre-calculated areas from the collection
var areaData = waterCollection.aggregate_array('water_area_sqm');
var yearData = waterCollection.aggregate_array('year');

ee.Dictionary({years: yearData, areas: areaData}).evaluate(function(data) {
  
  var tablePanel = ui.Panel({style: {border: '1px solid black', padding: '10px'}});
  tablePanel.add(ui.Label('Lake Geometry Area Changes (2016-2026)', {fontWeight: 'bold', fontSize: '16px'}));
  
  // Header
  var header = ui.Panel({
    widgets: [
      ui.Label('Year', {width: '80px', fontWeight: 'bold'}),
      ui.Label('Lake Area (km²)', {width: '120px', fontWeight: 'bold'}),
      ui.Label('YoY Change (km²)', {width: '120px', fontWeight: 'bold'})
    ],
    layout: ui.Panel.Layout.Flow('horizontal'),
    style: {border: '2px solid black', margin: '2px 0'}
  });
  tablePanel.add(header);

  var featureList = [];
  var prevAreaKm = null;

  for (var i = 0; i < data.years.length; i++) {
    var yr = data.years[i];
    var areaKm = (data.areas[i] / 1e6); // Convert to km2
    var yoyChange = prevAreaKm !== null ? (areaKm - prevAreaKm) : 0;
    
    var sign = yoyChange > 0 ? '+' : '';
    var changeStr = prevAreaKm !== null ? sign + yoyChange.toFixed(3) : 'Baseline';
    
    // Add row to UI Table
    var row = ui.Panel({
      widgets: [
        ui.Label(String(yr), {width: '80px'}),
        ui.Label(areaKm.toFixed(3), {width: '120px'}),
        ui.Label(changeStr, {width: '120px'})
      ],
      layout: ui.Panel.Layout.Flow('horizontal'),
      style: {border: '1px solid #ddd', margin: '2px 0'}
    });
    tablePanel.add(row);
    
    // Prepare for CSV Export
    featureList.push(ee.Feature(null, {
      'Year': yr,
      'Lake_Geometry_Area_km2': areaKm.toFixed(4),
      'YoY_Change_km2': prevAreaKm !== null ? yoyChange.toFixed(4) : '0'
    }));
    
    prevAreaKm = areaKm;
  }
  
  print(tablePanel);
  
  // Trigger CSV Export Task
  var exportCollection = ee.FeatureCollection(featureList);
  Export.table.toDrive({
    collection: exportCollection,
    description: 'Lonar_Lake_Geometry_Changes_2016_2026',
    fileFormat: 'CSV'
  });
  
  print('CSV Export ready! Check the "Tasks" tab.');
});

// ==============================================================================
// CUSTOM USER INTERFACE (UI) FOR MAP SLIDER
// ==============================================================================

var mainMap = ui.Map();
mainMap.centerObject(roi, 15);
mainMap.setControlVisibility({layerList: false, zoomControl: true});
mainMap.setOptions('SATELLITE');

var outline = ee.Image().byte().paint({featureCollection: roi, color: 1, width: 2});
mainMap.addLayer(outline, {palette: ['red']}, '1.2 km ROI Boundary');

var dataPanel = ui.Panel({
  style: {position: 'middle-right', width: '320px', padding: '15px', backgroundColor: 'rgba(255, 255, 255, 0.95)'}
});
mainMap.add(dataPanel);

var yearLabel = ui.Label({
  value: 'Loading...',
  style: {fontSize: '20px', fontWeight: 'bold', margin: '10px'}
});

function updateMap(selectedYear) {
  yearLabel.setValue('Displaying Year: ' + selectedYear);
  
  // Fetch the calculated image for the selected year
  var img = waterCollection.filter(ee.Filter.eq('year', selectedYear)).first();
  
  // Clear old layers (keep the red outline)
  var layers = mainMap.layers();
  while (layers.length() > 1) { layers.remove(layers.get(1)); }
  
  // Add the base RGB image and the water overlay
  var baseImg = ee.Image(img.get('rgb_image'));
  mainMap.addLayer(baseImg, trueColorVis, 'S2 Base ' + selectedYear);
  mainMap.addLayer(img, waterVis, 'Water Geometry ' + selectedYear);

  // Update Data Panel
  img.get('water_area_sqm').evaluate(function(areaSqM) {
    dataPanel.clear();
    dataPanel.add(ui.Label('Lake Geometry (' + selectedYear + ')', {fontSize: '18px', fontWeight: 'bold'}));
    
    var areaSqKm = (areaSqM / 1e6).toFixed(3);
    dataPanel.add(ui.Label('Extracted Water Area: ' + areaSqKm + ' km²', {fontSize: '14px', color: 'blue'}));
    dataPanel.add(ui.Label('Derived via Sentinel-2 NDWI Thresholding', {fontSize: '11px', color: 'gray'}));
  });
}

var slider = ui.Slider({
  min: 2016, max: 2026, value: 2016, step: 1,
  onChange: updateMap,
  style: {width: '400px', margin: '10px'}
});

var controlPanel = ui.Panel({
  widgets: [yearLabel, slider],
  style: {position: 'bottom-center', padding: '10px', backgroundColor: 'rgba(255, 255, 255, 0.9)'}
});
mainMap.add(controlPanel);

ui.root.widgets().reset([mainMap]);
updateMap(2016);
