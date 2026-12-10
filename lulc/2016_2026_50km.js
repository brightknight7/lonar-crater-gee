// ==============================================================================
// LULC Time-Series Animation Tool (2016 - 2026) for Lonar Crater Region
// Features: 
// 1. Dynamic UI Slider with Live Area/Percentage Data
// 2. Automated Console Output of 2016 vs 2026 Comparison Table
// 3. CARTOGRAPHIC PLACEMENTS: North Arrow & Dynamic 20 km Scale Bar Added
// Scaled to: 50 km Buffer Radius
// Grouped according to NRSC/ISRO Natural Resource Census Standards
// ==============================================================================

// 1. Define the Region of Interest (ROI): Lonar Crater with a 50 km buffer
var lonarCenter = ee.Geometry.Point([76.5080, 19.9766]);
var roi = lonarCenter.buffer(50000); // Changed to 50000 meters (50 km)

// 2. Visualization Parameters for ISRO-Mapped Dynamic World
var dwVisParams = {
  min: 0, max: 8,
  palette: [
    '419BDF', // 0: Water
    '397D49', // 1: Trees (Forest)
    '88B053', // 2: Grass
    '7A87C6', // 3: Flooded Vegetation (Water Bodies)
    'E49635', // 4: Crops (Agriculture)
    'DFC35A', // 5: Shrub & Scrub (Wasteland)
    'C4281B', // 6: Built Area
    'A59B8F', // 7: Bare Ground (Wasteland)
    'B39FE1'  // 8: Snow & Ice
  ]
};

// 3. Build the Historical LULC Image Collection
var years = ee.List.sequence(2016, 2026);
var lulcCollection = ee.ImageCollection.fromImages(
  years.map(function(y) {
    var startDate = ee.Date.fromYMD(y, 1, 1);
    var endDate = ee.Date.fromYMD(y, 12, 31); 
    var dw = ee.ImageCollection('GOOGLE/DYNAMICWORLD/V1')
               .filterBounds(roi)
               .filterDate(startDate, endDate);
    return dw.select('label').mode().clip(roi).set('year', y);
  })
);

// ==============================================================================
// GLOBAL HELPER FUNCTIONS
// ==============================================================================

// Helper function to extract area per year
function getYearStats(year) {
  var img = lulcCollection.filter(ee.Filter.eq('year', year)).first();
  return ee.Image.pixelArea().addBands(img).reduceRegion({
    reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'class'}),
    geometry: roi,
    scale: 30, // Adjusted to 30 m scale for efficient computation over a large 50 km zone
    maxPixels: 1e13 // Increased to handle larger regional calculations
  });
}

// Parse function to organize classification data
function parseData(result) {
  var total = 0;
  var classes = {Agriculture: 0, Forest: 0, Built_up: 0, Wasteland: 0, Water: 0};
  
  if (result && result.groups) {
    result.groups.forEach(function(g) {
      var area = g.sum;
      total += area;
      var c = g.class;
      if (c === 6) classes.Built_up += area;
      else if (c === 1) classes.Forest += area;
      else if (c === 4) classes.Agriculture += area;
      else if (c === 0 || c === 3) classes.Water += area;
      else if (c === 5 || c === 7 || c === 2) classes.Wasteland += area; 
    });
  }
  return {total: total, classes: classes};
}

var stats2016 = getYearStats(2016);
var stats2026 = getYearStats(2026);

// ==============================================================================
// AUTOMATED CONSOLE TABLE EXPORTER (2016 vs 2026)
// ==============================================================================

print(ui.Label('Computing 2016 vs 2026 Comparison Table... (This takes a few seconds)', {color: 'gray', fontStyle: 'italic'}));

// Evaluate both years and generate the console table
stats2016.evaluate(function(res16) {
  stats2026.evaluate(function(res26) {
    
    var data16 = parseData(res16);
    var data26 = parseData(res26);

    // Build the UI Panel for the Console
    var tablePanel = ui.Panel({style: {border: '1px solid black', backgroundColor: 'white', padding: '10px'}});
    tablePanel.add(ui.Label('LULC Change Detection (2016 vs 2026) - 50 km Radius', {fontWeight: 'bold', fontSize: '18px'}));

    // Helper function to create a table row
    function makeRow(c1, c2, c3, c4, isHeader) {
      return ui.Panel({
        widgets: [
          ui.Label(c1, {width: '130px', fontWeight: isHeader ? 'bold' : 'normal'}),
          ui.Label(c2, {width: '150px', fontWeight: isHeader ? 'bold' : 'normal'}),
          ui.Label(c3, {width: '150px', fontWeight: isHeader ? 'bold' : 'normal'}),
          ui.Label(c4, {width: '160px', fontWeight: isHeader ? 'bold' : 'normal'})
        ],
        layout: ui.Panel.Layout.Flow('horizontal'),
        style: {border: isHeader ? '2px solid black' : '1px solid #ddd', margin: '2px 0'}
      });
    }

    // Add Header
    tablePanel.add(makeRow('Land Use', '2016 (% & Area)', '2026 (% & Area)', 'Change (% & Area)', true));

    // Array of categories to iterate through
    var categories = ['Agriculture', 'Forest', 'Built_up', 'Wasteland', 'Water'];
    var displayNames = ['Agriculture', 'Forest', 'Built-up', 'Wasteland/Scrub', 'Water Bodies'];

    // Add data rows
    for (var i = 0; i < categories.length; i++) {
      var cat = categories[i];
      var name = displayNames[i];

      var area16 = data16.classes[cat];
      var pct16 = data16.total > 0 ? ((area16 / data16.total) * 100) : 0;
      var km16 = (area16 / 1e6);

      var area26 = data26.classes[cat];
      var pct26 = data26.total > 0 ? ((area26 / data26.total) * 100) : 0;
      var km26 = (area26 / 1e6);

      var changePct = pct26 - pct16;
      var changeKm = km26 - km16;
      var sign = changePct >= 0 ? '+' : '';

      var str16 = pct16.toFixed(2) + '% (' + km16.toFixed(1) + ' km²)'; 
      var str26 = pct26.toFixed(2) + '% (' + km26.toFixed(1) + ' km²)';
      var strChange = sign + changePct.toFixed(2) + '% (' + sign + changeKm.toFixed(1) + ' km²)';

      tablePanel.add(makeRow(name, str16, str26, strChange, false));
    }
    
    // Print the final table directly to the console
    print(tablePanel);
  });
});

// ==============================================================================
// BUILD THE CUSTOM USER INTERFACE (UI) FOR THE MAP SLIDER
// ==============================================================================

var mainMap = ui.Map();
mainMap.centerObject(roi, 9); // Adjusted zoom level to 9 to fit the larger 50 km radius perfectly
mainMap.setControlVisibility({layerList: false, zoomControl: true});

var outline = ee.Image().byte().paint({featureCollection: roi, color: 1, width: 2});
mainMap.addLayer(outline, {palette: ['red']}, 'Lonar 50 km Boundary');

var dataPanel = ui.Panel({
  style: {position: 'middle-right', width: '380px', padding: '15px', backgroundColor: 'rgba(255, 255, 255, 0.95)'}
});
mainMap.add(dataPanel);

var yearLabel = ui.Label({
  value: 'Loading initial map...',
  style: {fontSize: '20px', fontWeight: 'bold', margin: '10px'}
});

function updateMap(selectedYear) {
  yearLabel.setValue('Displaying Year: ' + selectedYear);
  var img = lulcCollection.filter(ee.Filter.eq('year', selectedYear)).first();

  var layers = mainMap.layers();
  if (layers.length() > 1) { layers.remove(layers.get(1)); }
  mainMap.addLayer(img, dwVisParams, 'LULC ' + selectedYear);

  dataPanel.clear();
  dataPanel.add(ui.Label('LULC Breakdown (' + selectedYear + ')', {fontSize: '18px', fontWeight: 'bold'}));
  dataPanel.add(ui.Label('Calculating ~7,854 sq km...', {color: 'gray', fontStyle: 'italic'})); 

  var pixelArea = ee.Image.pixelArea().addBands(img);
  pixelArea.reduceRegion({
    reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'class'}),
    geometry: roi, scale: 30, maxPixels: 1e13 
  }).evaluate(function(result) {
    dataPanel.clear();
    dataPanel.add(ui.Label('ISRO LULC Groupings (' + selectedYear + ')', {fontSize: '18px', fontWeight: 'bold'}));
    
    if (!result || !result.groups) return;

    var totalAreaSqM = 0;
    var classAreas = {built: 0, forest: 0, agric: 0, water: 0, waste: 0};

    result.groups.forEach(function(g) {
      var area = g.sum;
      totalAreaSqM += area;
      var c = g.class;
      if (c === 6) classAreas.built += area;
      else if (c === 1) classAreas.forest += area;
      else if (c === 4) classAreas.agric += area;
      else if (c === 0 || c === 3) classAreas.water += area;
      else if (c === 5 || c === 7 || c === 2) classAreas.waste += area;
    });

    var formatRow = function(name, areaSqM, color) {
      var pct = totalAreaSqM > 0 ? ((areaSqM / totalAreaSqM) * 100).toFixed(1) : '0.0';
      var areaSqKm = (areaSqM / 1e6).toFixed(1); 
      var row = ui.Panel({ layout: ui.Panel.Layout.Flow('horizontal'), style: {margin: '6px 0'} });
      row.add(ui.Label('■', {color: color, margin: '0 8px 0 0', fontWeight: 'bold'}));
      row.add(ui.Label(name + ':', {fontWeight: 'bold', width: '130px', margin: '0'}));
      row.add(ui.Label(pct + '% (' + areaSqKm + ' km²)', {margin: '0'}));
      return row;
    };

    dataPanel.add(formatRow('Agriculture', classAreas.agric, '#E49635'));
    dataPanel.add(formatRow('Forest', classAreas.forest, '#397D49'));
    dataPanel.add(formatRow('Built-up', classAreas.built, '#C4281B'));
    dataPanel.add(formatRow('Wasteland/Scrub', classAreas.waste, '#DFC35A'));
    dataPanel.add(formatRow('Water Bodies', classAreas.water, '#419BDF'));
    dataPanel.add(ui.Label('Total Analyzed Area: ' + (totalAreaSqM / 1e6).toFixed(1) + ' km²', {margin: '15px 0 0 0', color: 'gray', fontSize: '12px'}));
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

// ==============================================================================
// ADD CARTOGRAPHIC ELEMENTS: NORTH ARROW & SCALE BAR
// ==============================================================================

// 1. Create North Line / Arrow Overlay Widget
var northArrow = ui.Panel({
  widgets: [
    ui.Label('▲', {fontSize: '18px', fontWeight: 'bold', margin: '0 0 -4px 0', color: '#333333', textAlign: 'center'}),
    ui.Label('N', {fontSize: '14px', fontWeight: 'bold', margin: '0', color: '#333333', textAlign: 'center'})
  ],
  style: {
    position: 'top-left',
    padding: '6px 9px',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    border: '1px solid #777',
    textAlign: 'center'
  }
});
mainMap.add(northArrow);

// 2. Generate Graphic Scale Bar (Calibrated for Zoom Level 9 at India's latitude: ~65px wide = 20 km)
var scaleBarGraphic = ui.Thumbnail({
  image: ee.Image.constant(0).visualize({
    palette: ['#000000'], 
    min: 0, max: 1
  }),
  params: {bbox: '0,0,10,1', dimensions: '65x4', format: 'png'},
  style: {margin: '0 0 0 5px'}
});

var scaleLabelPanel = ui.Panel({
  widgets: [
    ui.Label('0', {fontSize: '10px', margin: '0', width: '30px'}),
    ui.Label('20 km', {fontSize: '10px', margin: '0', textAlign: 'right'})
  ],
  layout: ui.Panel.Layout.Flow('horizontal'),
  style: {width: '70px', backgroundColor: 'rgba(0,0,0,0)'}
});

var scaleBarPanel = ui.Panel({
  widgets: [scaleLabelPanel, scaleBarGraphic],
  style: {
    position: 'bottom-left',
    padding: '6px',
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    border: '1px solid #999',
    margin: '0 0 20px 20px'
  }
});
mainMap.add(scaleBarPanel);

// Reset root layout configuration and launch view port
ui.root.widgets().reset([mainMap]);
updateMap(2016);

// ==============================================================================
// CSV EXPORT LOGIC
// ==============================================================================

stats2016.evaluate(function(res16) {
  stats2026.evaluate(function(res26) {
    
    var data16 = parseData(res16); 
    var data26 = parseData(res26);
    
    var categories = ['Agriculture', 'Forest', 'Built_up', 'Wasteland', 'Water'];
    
    var featureList = categories.map(function(cat) {
      return ee.Feature(null, {
        'Land_Use': cat,
        'Area_2016_km2': (data16.classes[cat] / 1e6).toFixed(2), 
        'Area_2026_km2': (data26.classes[cat] / 1e6).toFixed(2),
        'Change_km2': ((data26.classes[cat] - data16.classes[cat]) / 1e6).toFixed(2)
      });
    });
    
    var tableCollection = ee.FeatureCollection(featureList);
    
    Export.table.toDrive({
      collection: tableCollection,
      description: 'Lonar_50_km_LULC_Change_Analysis_2016_2026',
      fileFormat: 'CSV'
    });
    
    print('CSV Export ready! Check the "Tasks" tab.');
  });
});
