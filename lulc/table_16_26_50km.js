// ==============================================================================
// 6-Year LULC Map & Statistics Grid (50 km Radius, Lonar Regional Catchment)
// Generates a 2x3 UI layout and a 2016 vs 2026 Console Comparison Table
// INCLUDES: Satellite Basemap, North Arrow, and Scale Bar on EVERY map
// ==============================================================================

var center = ee.Geometry.Point([76.5080, 19.9766]);
var roi = center.buffer(50000); // 50 km radius

var years = [2016, 2018, 2020, 2022, 2024, 2026];

var dwVisParams = {
  min: 0, max: 8,
  palette: ['419BDF', '397D49', '88B053', '7A87C6', 'E49635', 'DFC35A', 'C4281B', 'A59B8F', 'B39FE1']
};

var isroClasses = ['Water', 'Forest', 'Agriculture', 'Built-up', 'Barren/Scrub'];
var classColors = ['#419BDF', '#397D49', '#E49635', '#C4281B', '#DFC35A'];

// Helper to get LULC image
function getLULC(year) {
  var start = ee.Date.fromYMD(year, 1, 1);
  var end = ee.Date.fromYMD(year, 12, 31);
  return ee.ImageCollection('GOOGLE/DYNAMICWORLD/V1')
           .filterBounds(roi).filterDate(start, end)
           .select('label').mode().clip(roi);
}

// ==============================================================================
// UI DASHBOARD CONSTRUCTION (2x3 GRID)
// ==============================================================================
ui.root.clear();
var mainPanel = ui.Panel({layout: ui.Panel.Layout.Flow('vertical'), style: {width: '100%', height: '100%'}});
var title = ui.Label('Lonar Crater 50 km Regional Catchment: LULC Change (2016 - 2026)', {fontSize: '24px', fontWeight: 'bold', margin: '10px'});
mainPanel.add(title);

var row1 = ui.Panel({layout: ui.Panel.Layout.Flow('horizontal'), style: {stretch: 'both'}});
var row2 = ui.Panel({layout: ui.Panel.Layout.Flow('horizontal'), style: {stretch: 'both'}});
mainPanel.add(row1);
mainPanel.add(row2);
ui.root.add(mainPanel);

var maps = [];

// Build each of the 6 cells
years.forEach(function(year, index) {
  var cellPanel = ui.Panel({
    layout: ui.Panel.Layout.Flow('vertical'),
    style: {stretch: 'both', border: '1px solid #ccc', margin: '5px'}
  });
  
  var mapTitle = ui.Label(year + ' LULC Map', {fontWeight: 'bold', fontSize: '16px', margin: '4px 8px'});
  var map = ui.Map();
  map.setControlVisibility({all: false});
  map.setOptions('SATELLITE'); 
  map.centerObject(roi, 9); // Zoomed out to level 9 to fit the 50 km radius
  
  var img = getLULC(year);
  map.addLayer(img, dwVisParams, year.toString());
  
  // Add boundary ring
  var outline = ee.Image().byte().paint({featureCollection: roi, color: 1, width: 2});
  map.addLayer(outline, {palette: ['red']}, '50 km Boundary');
  
  // ==============================================================================
  // ADD NORTH ARROW & SCALE BAR TO THIS SPECIFIC MAP
  // ==============================================================================
  
  // North Arrow
  var northArrow = ui.Panel({
    widgets: [
      ui.Label('▲', {fontSize: '16px', fontWeight: 'bold', margin: '0 0 -4px 0', color: 'white', backgroundColor: 'rgba(0, 0, 0, 0)', textAlign: 'center'}),
      ui.Label('N', {fontSize: '12px', fontWeight: 'bold', margin: '0', color: 'white', backgroundColor: 'rgba(0, 0, 0, 0)', textAlign: 'center'})
    ],
    style: {
      position: 'top-left',
      padding: '2px 6px',
      backgroundColor: 'rgba(0, 0, 0, 0.6)', 
      border: '1px solid white',
      textAlign: 'center'
    }
  });
  map.add(northArrow);
  
  // Scale Bar
  var scaleBarGraphic = ui.Thumbnail({
    image: ee.Image.constant(1).visualize({palette: ['#FFFFFF'], min: 0, max: 1}),
    params: {bbox: '0,0,10,1', dimensions: '100x4', format: 'png'},
    style: {margin: '0 0 0 5px', backgroundColor: 'rgba(0, 0, 0, 0)'}
  });

  var scaleLabelPanel = ui.Panel({
    widgets: [
      ui.Label('0', {fontSize: '10px', margin: '0', width: '45px', color: 'white', backgroundColor: 'rgba(0, 0, 0, 0)'}),
      ui.Label('20 km', {fontSize: '10px', margin: '0', textAlign: 'right', color: 'white', backgroundColor: 'rgba(0, 0, 0, 0)'}) // Updated label for 50 km extent
    ],
    layout: ui.Panel.Layout.Flow('horizontal'),
    style: {width: '105px', backgroundColor: 'rgba(0, 0, 0, 0)'}
  });

  var scaleBarPanel = ui.Panel({
    widgets: [scaleLabelPanel, scaleBarGraphic],
    style: {
      position: 'bottom-left',
      padding: '4px',
      backgroundColor: 'rgba(0, 0, 0, 0.6)', 
      border: '1px solid white',
      margin: '0 0 20px 10px'
    }
  });
  map.add(scaleBarPanel);

  maps.push(map);
  
  // ==============================================================================
  // STATISTICS PANEL
  // ==============================================================================
  
  var statsPanel = ui.Panel({style: {padding: '8px', height: '180px'}});
  statsPanel.add(ui.Label('Calculating stats (may take a moment for 50 km)...', {color: 'gray'}));
  
  cellPanel.add(mapTitle);
  cellPanel.add(map);
  cellPanel.add(statsPanel);
  
  if (index < 3) row1.add(cellPanel);
  else row2.add(cellPanel);

  // Calculate area and % asynchronously (Scale set to 30m to prevent timeouts on large area)
  ee.Image.pixelArea().addBands(img).reduceRegion({
    reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'class'}),
    geometry: roi, scale: 30, maxPixels: 1e11 
  }).evaluate(function(res) {
    statsPanel.clear();
    var totalArea = 0;
    var areas = {Water: 0, Forest: 0, Agriculture: 0, 'Built-up': 0, 'Barren/Scrub': 0};
    
    if (res && res.groups) {
      res.groups.forEach(function(g) {
        var a = g.sum; totalArea += a; var c = g.class;
        if (c === 0 || c === 3) areas.Water += a;
        else if (c === 1) areas.Forest += a;
        else if (c === 4) areas.Agriculture += a;
        else if (c === 6) areas['Built-up'] += a;
        else if (c === 2 || c === 5 || c === 7) areas['Barren/Scrub'] += a;
      });
    }

    var headerRow = ui.Panel({layout: ui.Panel.Layout.Flow('horizontal'), style: {border: '1px solid black'}});
    headerRow.add(ui.Label('Class', {fontWeight: 'bold', width: '100px'}));
    headerRow.add(ui.Label('Area (km²)', {fontWeight: 'bold', width: '80px', textAlign: 'right'}));
    headerRow.add(ui.Label('%', {fontWeight: 'bold', width: '50px', textAlign: 'right'}));
    statsPanel.add(headerRow);

    isroClasses.forEach(function(cls, i) {
      var a_km = (areas[cls] / 1e6).toFixed(1); // One decimal place for larger numbers
      var pct = ((areas[cls] / totalArea) * 100).toFixed(1);
      
      var row = ui.Panel({layout: ui.Panel.Layout.Flow('horizontal')});
      row.add(ui.Label('■ ' + cls, {color: classColors[i], width: '100px', fontWeight: 'bold'}));
      row.add(ui.Label(a_km, {width: '80px', textAlign: 'right'}));
      row.add(ui.Label(pct + '%', {width: '50px', textAlign: 'right'}));
      statsPanel.add(row);
    });
  });
});

// Link all maps so zooming/panning one moves them all
ui.Map.Linker(maps);

// ==============================================================================
// CONSOLE: 2016 vs 2026 COMPARISON TABLE
// ==============================================================================
var img16 = getLULC(2016);
var img26 = getLULC(2026);

function getStats(img) {
  return ee.Image.pixelArea().addBands(img).reduceRegion({
    reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'class'}),
    geometry: roi, scale: 30, maxPixels: 1e11
  });
}

getStats(img16).evaluate(function(res16) {
  getStats(img26).evaluate(function(res26) {
    
    function parse(res) {
      var tot = 0; var arr = {Water: 0, Forest: 0, Agriculture: 0, 'Built-up': 0, 'Barren/Scrub': 0};
      res.groups.forEach(function(g) {
        var a = g.sum; tot += a; var c = g.class;
        if (c === 0 || c === 3) arr.Water += a;
        else if (c === 1) arr.Forest += a;
        else if (c === 4) arr.Agriculture += a;
        else if (c === 6) arr['Built-up'] += a;
        else if (c === 2 || c === 5 || c === 7) arr['Barren/Scrub'] += a;
      });
      return {tot: tot, arr: arr};
    }
    
    var d16 = parse(res16); var d26 = parse(res26);
    
    var consoleTable = ui.Panel({style: {padding: '10px', border: '1px solid black', backgroundColor: 'white'}});
    consoleTable.add(ui.Label('50 km Radius: 2016 vs 2026 Change', {fontWeight: 'bold', fontSize: '16px'}));
    
    function mRow(c1, c2, c3, c4, c5, isH) {
      return ui.Panel({
        layout: ui.Panel.Layout.Flow('horizontal'),
        style: {border: isH ? '2px solid black' : '1px solid #eee'},
        widgets: [
          ui.Label(c1, {width: '100px', fontWeight: isH ? 'bold' : 'normal'}),
          ui.Label(c2, {width: '90px', fontWeight: isH ? 'bold' : 'normal'}),
          ui.Label(c3, {width: '90px', fontWeight: isH ? 'bold' : 'normal'}),
          ui.Label(c4, {width: '90px', fontWeight: isH ? 'bold' : 'normal', color: isH?'black':'#d32f2f'}),
          ui.Label(c5, {width: '90px', fontWeight: isH ? 'bold' : 'normal', color: isH?'black':'#d32f2f'})
        ]
      });
    }
    
    consoleTable.add(mRow('Class', '2016 (km²)', '2026 (km²)', 'Change (km²)', 'Change (%)', true));
    
    isroClasses.forEach(function(cls) {
      var a16 = d16.arr[cls]; var p16 = (a16/d16.tot)*100;
      var a26 = d26.arr[cls]; var p26 = (a26/d26.tot)*100;
      var c_km = (a26 - a16) / 1e6;
      var c_pct = p26 - p16;
      var sign = c_km > 0 ? '+' : '';
      consoleTable.add(mRow(
        cls, (a16/1e6).toFixed(1), (a26/1e6).toFixed(1), 
        sign + c_km.toFixed(1), sign + c_pct.toFixed(2) + '%'
      ));
    });
    print(consoleTable);
  });
});


// ==============================================================================
// PART B - PUBLICATION-QUALITY EXPORT (50 km). Run, then Tasks tab -> RUN ALL.
// ==============================================================================
[2016, 2018, 2020, 2022, 2024, 2026].forEach(function(year) {
  Export.image.toDrive({
    image: getLULC(year).visualize(dwVisParams),
    description: 'Lonar_LULC_50km_' + year,
    folder: 'geo-tiffi-files',
    region: ee.FeatureCollection(roi).geometry(),
    scale: 20,
    crs: 'EPSG:4326',
    maxPixels: 1e10,
    fileFormat: 'GeoTIFF'
  });
});
