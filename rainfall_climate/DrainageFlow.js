// ==============================================================================
// DRAINAGE NETWORK & FLOW MAP (50 km Catchment)
// ==============================================================================

// 1. Define Lonar Crater Center & Regional Buffer
var lonarPoint = ee.Geometry.Point([76.5080, 19.9766]);
var buffer50km = lonarPoint.buffer(50000); // 50 km regional catchment

// 2. Load MERIT Hydro dataset (High-res global hydrography)
var merit = ee.Image("MERIT/Hydro/v1_0_1");

// Extract Elevation and Upstream Drainage Area (Flow Accumulation)
var dem = merit.select('elv').clip(buffer50km);
var flowAcc = merit.select('upa').clip(buffer50km); 

// 3. Delineate the Stream/Drainage Network
// We threshold the flow accumulation to only show established drainage paths
var streams = flowAcc.gt(5).selfMask(); 

// 4. Map Visualization Setup
Map.centerObject(buffer50km, 10);
Map.setOptions('TERRAIN'); // Use terrain background to show topography

// Elevation Palette (Browns for high, greens for low)
var elevationVis = {
  min: 400, max: 800, 
  palette: ['#006600', '#E5FFCC', '#FFE5CC', '#FF9933', '#CC6600']
};

// 5. Add Layers to the Map
Map.addLayer(dem, elevationVis, 'Topography / Elevation (m)');
Map.addLayer(streams, {palette: ['#0000FF']}, 'Drainage Network (Flow Paths)', true, 0.7);
Map.addLayer(lonarPoint.buffer(1000), {color: 'red', fillColor: 'transparent'}, 'Lonar Crater (1 km)');
