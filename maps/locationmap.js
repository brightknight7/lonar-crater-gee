// ==============================================================================
// 3-PANEL LOCATION MAP: INDIA -> MAHARASHTRA -> LONAR CRATER (WITH GRID)
// ==============================================================================

// Define Lonar center and buffers
var lonarPoint = ee.Geometry.Point([76.5080, 19.9766]);
var buffer1km = lonarPoint.buffer(1000);   // 1 km immediate crater basin
var buffer50km = lonarPoint.buffer(50000); // 50 km regional basin

// Load official FAO GAUL boundary datasets
var countries = ee.FeatureCollection("FAO/GAUL/2015/level0");
var states = ee.FeatureCollection("FAO/GAUL/2015/level1");
var districts = ee.FeatureCollection("FAO/GAUL/2015/level2");

// Filter for specific regions
var india = countries.filter(ee.Filter.eq('ADM0_NAME', 'India'));
var maharashtra = states.filter(ee.Filter.eq('ADM1_NAME', 'Maharashtra'));
var buldhana = districts.filterBounds(lonarPoint).filter(ee.Filter.eq('ADM1_NAME', 'Maharashtra'));

// ==============================================================================
// GRATICULE (LAT/LON GRID) GENERATOR
// ==============================================================================
function getGraticule(step) {
  var lines = [];
  // Generate Longitude Lines
  for (var lon = -180; lon <= 180; lon += step) {
    lines.push(ee.Feature(ee.Geometry.LineString([[lon, -90], [lon, 90]])));
  }
  // Generate Latitude Lines
  for (var lat = -90; lat <= 90; lat += step) {
    lines.push(ee.Feature(ee.Geometry.LineString([[-180, lat], [180, lat]])));
  }
  return ee.FeatureCollection(lines);
}

// Generate grids with appropriate spacing for each panel's zoom level
var gridA = getGraticule(10);  // 10-degree spacing for India
var gridB = getGraticule(2);   // 2-degree spacing for Maharashtra
var gridC = getGraticule(0.2); // 0.2-degree spacing for Lonar Crater

// ==============================================================================
// UI SETUP: 3 Side-by-Side Maps
// ==============================================================================
ui.root.clear();
var mainPanel = ui.Panel({
  layout: ui.Panel.Layout.Flow('horizontal'),
  style: {height: '100%', width: '100%'}
});
ui.root.add(mainPanel);

var mapA = ui.Map();
var mapB = ui.Map();
var mapC = ui.Map();

var mapOptions = {zoomControl: false, mapTypeControl: false, scaleControl: true};
mapA.setControlVisibility(mapOptions);
mapB.setControlVisibility(mapOptions);
mapC.setControlVisibility(mapOptions);

mainPanel.add(ui.Panel({widgets: [mapA], style: {width: '33%', height: '100%'}}));
mainPanel.add(ui.Panel({widgets: [mapB], style: {width: '33%', height: '100%', border: '0px solid #ccc'}}));
mainPanel.add(ui.Panel({widgets: [mapC], style: {width: '34%', height: '100%'}}));

// ==============================================================================
// PANEL A: INDIA (Highlighting Maharashtra)
// ==============================================================================
mapA.addLayer(india.style({fillColor: '#E0E0E0', color: '#333333', width: 1}), {}, 'India Base');
mapA.addLayer(maharashtra.style({fillColor: '#FF9999', color: '#CC0000', width: 1.5}), {}, 'Maharashtra');
mapA.addLayer(gridA.style({color: '#00000044', width: 0.5}), {}, 'Grid (10 deg)');
mapA.centerObject(india, 4);

var labelA = ui.Label('A. India', {position: 'top-left', fontWeight: 'bold', fontSize: '18px', backgroundColor: 'rgba(255,255,255,0.8)'});
mapA.add(labelA);

// ==============================================================================
// PANEL B: MAHARASHTRA (Highlighting Buldhana & Lonar)
// ==============================================================================
mapB.addLayer(maharashtra.style({fillColor: '#F5F5F5', color: '#333333', width: 1.5}), {}, 'Maharashtra Base');
mapB.addLayer(buldhana.style({fillColor: '#FFCC66', color: '#B8860B', width: 1.5}), {}, 'Buldhana District');
mapB.addLayer(gridB.style({color: '#00000033', width: 0.5}), {}, 'Grid (2 deg)');
mapB.addLayer(lonarPoint, {color: 'red'}, 'Lonar Crater');
mapB.centerObject(maharashtra, 6);

var labelB = ui.Label('B. Maharashtra & Buldhana District', {position: 'top-left', fontWeight: 'bold', fontSize: '18px', backgroundColor: 'rgba(255,255,255,0.8)'});
mapB.add(labelB);

// ==============================================================================
// PANEL C: LONAR CRATER ( 1 km & 50 km Buffers )
// ==============================================================================
mapC.setOptions('SATELLITE');

var fc50km = ee.FeatureCollection([ee.Feature(buffer50km)]);
var fc1km = ee.FeatureCollection([ee.Feature(buffer1km)]);

// Apply white grid overlay for high contrast against the satellite imagery
mapC.addLayer(gridC.style({color: '#FFFFFF66', width: 0.8}), {}, 'Grid (0.2 deg)');
mapC.addLayer(fc50km.style({fillColor: '#00000000', color: '#FFFF00', width: 2, lineType: 'dashed'}), {}, ' 50 km Regional Catchment');
mapC.addLayer(fc1km.style({fillColor: '#00000000', color: '#FF0000', width: 2}), {}, ' 1 km Crater Vicinity');
mapC.centerObject(buffer50km, 9); 

var labelC = ui.Label('C. Lonar Crater ( 1 km & 50 km )', {position: 'top-left', fontWeight: 'bold', fontSize: '18px', backgroundColor: 'rgba(255,255,255,0.8)'});
mapC.add(labelC);
