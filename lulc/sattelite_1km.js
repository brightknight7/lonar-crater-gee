// ==============================================================================
// 6-Year LULC Map & Statistics Grid (1 km Radius, Lonar Crater)
// Generates a 2x3 UI layout and a 2016 vs 2026 Console Comparison Table
//
// FIXES IN THIS VERSION:
//   1. Titles missing on row 2 (2022/2024/2026): map.centerObject(fitRegion)
//      with NO zoom argument makes Earth Engine measure the widget's actual
//      rendered pixel size at runtime before it can auto-fit — for the last
//      few widgets created in a loop that measurement can land after the
//      panel has already partly laid out, and the resulting re-flow is what
//      was swallowing the title labels above them. Fix: compute the zoom
//      ourselves (pure math, no runtime measurement) and pass it explicitly.
//   2. Wrong scale bar: the old bar was a hardcoded "0-400 m" graphic that
//      had no real relationship to the map's actual zoom. Fix: derive the
//      bar's pixel width AND its label from the same deterministic zoom
//      used above, so the number on screen is actually correct.
// ==============================================================================

var center = ee.Geometry.Point([76.5080, 19.9766]);
var LAT = 19.9766;
var roi = center.buffer(1000);       // 1 km radius — used for all stats, unchanged
var fitRegion = roi.buffer(150);     // roi + small margin, used only for framing/export
var FIT_RADIUS_M = 1150;             // must match roi's buffer (1000) + fitRegion's extra buffer (150)

var years = [2016, 2018, 2020, 2022, 2024, 2026];

var dwVisParams = {
  min: 0, max: 8,
  palette: ['419BDF', '397D49', '88B053', '7A87C6', 'E49635', 'DFC35A', 'C4281B', 'A59B8F', 'B39FE1']
};

var isroClasses = ['Water', 'Forest', 'Agriculture', 'Built-up', 'Barren/Scrub'];
var classColors = ['#419BDF', '#397D49', '#E49635', '#C4281B', '#DFC35A'];

var TILE = 340; // px — every map tile (and its stats panel) is locked to this square size

// --- FIX 1: compute the fit zoom ourselves (deterministic, no runtime measurement) ---
function computeFitZoom(latDeg, radiusMeters, tilePx) {
  var mppNeeded = (2 * radiusMeters) / tilePx;                       // meters/px required to show the full circle
  var mppAtZoom0 = 156543.03392 * Math.cos(latDeg * Math.PI / 180);  // meters/px at zoom 0, this latitude
  var rawZoom = Math.log(mppAtZoom0 / mppNeeded) / Math.LN2;
  return Math.floor(rawZoom); // floor = round toward "more zoomed out" so the region never gets clipped
}
var FIT_ZOOM = computeFitZoom(LAT, FIT_RADIUS_M, TILE);

// --- FIX 2: derive a correct, clean scale bar from that same zoom ---
var MPP_AT_FIT_ZOOM = 156543.03392 * Math.cos(LAT * Math.PI / 180) / Math.pow(2, FIT_ZOOM);

function niceScaleValue(rawMeters) {
  // Rounds to a clean cartographic value (1, 2, or 5 x 10^n) instead of a random number
  var exponent = Math.floor(Math.log(rawMeters) / Math.LN10);
  var fraction = rawMeters / Math.pow(10, exponent);
  var niceFraction;
  if (fraction < 1.5) niceFraction = 1;
  else if (fraction < 3.5) niceFraction = 2;
  else if (fraction < 7.5) niceFraction = 5;
  else niceFraction = 10;
  return niceFraction * Math.pow(10, exponent);
}

var TARGET_BAR_PX = 100; // roughly how wide we'd like the bar graphic to be
var SCALE_METERS = niceScaleValue(TARGET_BAR_PX * MPP_AT_FIT_ZOOM);
var SCALE_BAR_PX = Math.round(SCALE_METERS / MPP_AT_FIT_ZOOM);
var SCALE_LABEL = SCALE_METERS >= 1000 ? (SCALE_METERS / 1000) + ' km' : SCALE_METERS + ' m';

function getLULC(year) {
  var start = ee.Date.fromYMD(year, 1, 1);
  var end = ee.Date.fromYMD(year, 12, 31);
  return ee.ImageCollection('GOOGLE/DYNAMICWORLD/V1')
           .filterBounds(roi).filterDate(start, end)
           .select('label').mode().clip(roi);
}

// Builds one scale bar widget — called fresh per map (each ui.Map needs its own widget
// instances) but always using the same computed SCALE_BAR_PX / SCALE_LABEL.
function makeScaleBarPanel() {
  var scaleBarGraphic = ui.Thumbnail({
    image: ee.Image.constant(1).visualize({palette: ['#FFFFFF'], min: 0, max: 1}),
    params: {bbox: '0,0,' + SCALE_BAR_PX + ',4', dimensions: SCALE_BAR_PX + 'x4', format: 'png'},
    style: {margin: '0 0 0 5px', backgroundColor: 'rgba(0,0,0,0)'}
  });
  var scaleLabelPanel = ui.Panel({
    widgets: [
      ui.Label('0', {fontSize: '10px', margin: '0', width: '20px', color: 'white', backgroundColor: 'rgba(0,0,0,0)'}),
      ui.Label(SCALE_LABEL, {fontSize: '10px', margin: '0', textAlign: 'right', color: 'white', backgroundColor: 'rgba(0,0,0,0)'})
    ],
    layout: ui.Panel.Layout.Flow('horizontal'),
    style: {width: (SCALE_BAR_PX + 25) + 'px', backgroundColor: 'rgba(0,0,0,0)'}
  });
  return ui.Panel({
    widgets: [scaleLabelPanel, scaleBarGraphic],
    style: {position: 'bottom-left', padding: '4px', backgroundColor: 'rgba(0,0,0,0.6)', border: '1px solid white', margin: '0 0 20px 10px'}
  });
}

// ==============================================================================
// UI DASHBOARD CONSTRUCTION (2x3 GRID)
// ==============================================================================
ui.root.clear();
// Defensive change: no explicit height on mainPanel — let it size to its content
// (title + 2 rows) instead of being squeezed into whatever height ui.root
// happens to have, which is a second possible source of clipped content.
var mainPanel = ui.Panel({layout: ui.Panel.Layout.Flow('vertical'), style: {width: '100%'}});
var title = ui.Label('Lonar Crater 1 km Micro-Watershed: LULC Change (2016 - 2026)', {fontSize: '24px', fontWeight: 'bold', margin: '10px'});
mainPanel.add(title);

var row1 = ui.Panel({layout: ui.Panel.Layout.Flow('horizontal')});
var row2 = ui.Panel({layout: ui.Panel.Layout.Flow('horizontal')});
mainPanel.add(row1);
mainPanel.add(row2);
ui.root.add(mainPanel);

var maps = [];

years.forEach(function(year, index) {
  var cellPanel = ui.Panel({
    layout: ui.Panel.Layout.Flow('vertical'),
    style: {width: (TILE + 16) + 'px', border: '1px solid #ccc', margin: '5px'}
  });

  var mapTitle = ui.Label(year + ' LULC Map', {fontWeight: 'bold', fontSize: '16px', margin: '4px 8px'});

  var map = ui.Map();
  map.style().set({height: TILE + 'px', width: TILE + 'px'});
  map.setControlVisibility({all: false});
  map.setOptions('SATELLITE');

  var img = getLULC(year);
  map.addLayer(img, dwVisParams, year.toString());

  var outline = ee.Image().byte().paint({featureCollection: roi, color: 1, width: 2});
  map.addLayer(outline, {palette: ['red']}, '1 km Boundary');

  // --- FIX 1: explicit deterministic zoom instead of auto-fit ---
  map.centerObject(fitRegion, FIT_ZOOM);

  var northArrow = ui.Panel({
    widgets: [
      ui.Label('▲', {fontSize: '16px', fontWeight: 'bold', margin: '0 0 -4px 0', color: 'white', backgroundColor: 'rgba(0,0,0,0)', textAlign: 'center'}),
      ui.Label('N', {fontSize: '12px', fontWeight: 'bold', margin: '0', color: 'white', backgroundColor: 'rgba(0,0,0,0)', textAlign: 'center'})
    ],
    style: {position: 'top-left', padding: '2px 6px', backgroundColor: 'rgba(0,0,0,0.6)', border: '1px solid white', textAlign: 'center'}
  });
  map.add(northArrow);

  // --- FIX 2: correctly computed scale bar ---
  map.add(makeScaleBarPanel());

  maps.push(map);

  var statsPanel = ui.Panel({style: {padding: '8px', height: '180px', width: TILE + 'px'}});
  statsPanel.add(ui.Label('Calculating stats...', {color: 'gray'}));

  cellPanel.add(mapTitle);
  cellPanel.add(map);
  cellPanel.add(statsPanel);

  if (index < 3) row1.add(cellPanel);
  else row2.add(cellPanel);

  ee.Image.pixelArea().addBands(img).reduceRegion({
    reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'class'}),
    geometry: roi, scale: 10, maxPixels: 1e9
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
      var a_km = (areas[cls] / 1e6).toFixed(3);
      var pct = ((areas[cls] / totalArea) * 100).toFixed(1);

      var row = ui.Panel({layout: ui.Panel.Layout.Flow('horizontal')});
      row.add(ui.Label('■ ' + cls, {color: classColors[i], width: '100px', fontWeight: 'bold'}));
      row.add(ui.Label(a_km, {width: '80px', textAlign: 'right'}));
      row.add(ui.Label(pct + '%', {width: '50px', textAlign: 'right'}));
      statsPanel.add(row);
    });
  });
});

ui.Map.Linker(maps);

// ==============================================================================
// CONSOLE: 2016 vs 2026 COMPARISON TABLE (unchanged)
// ==============================================================================
var img16 = getLULC(2016);
var img26 = getLULC(2026);

function getStats(img) {
  return ee.Image.pixelArea().addBands(img).reduceRegion({
    reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'class'}),
    geometry: roi, scale: 10, maxPixels: 1e9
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
    consoleTable.add(ui.Label('1 km Radius: 2016 vs 2026 Change', {fontWeight: 'bold', fontSize: '16px'}));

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
        cls, (a16/1e6).toFixed(3), (a26/1e6).toFixed(3),
        sign + c_km.toFixed(3), sign + c_pct.toFixed(2) + '%'
      ));
    });
    print(consoleTable);
  });
});

// ==============================================================================
// PART B — PUBLICATION-QUALITY EXPORT (do this, not a browser screenshot)
// Run this block, then open the Tasks tab (top-right) and click "Run" on
// each of the 6 export tasks — they land in the "geo-tiffi-files" Drive folder.
// ==============================================================================
years.forEach(function(year) {
  var img = getLULC(year);

  var classifiedRGB = img.visualize(dwVisParams);
  var boundaryRGB = ee.Image().byte().paint({featureCollection: roi, color: 1, width: 3}).visualize({palette: ['red']});
  var finalImg = classifiedRGB.blend(boundaryRGB);

  Export.image.toDrive({
    image: finalImg,
    description: 'Lonar_LULC_' + year,
    folder: 'Lonar_LULC_Figures',        // this is the Drive folder name — separate from your local Mac download folder
    region: fitRegion,
    scale: 1,
    crs: 'EPSG:32643',                    // WGS84 / UTM zone 43N — a projected, METERS-based CRS
                                           // (EPSG:4326 stores pixel size in DEGREES, which is why
                                           // the Python scale bar was reading it as if it were meters
                                           // and printing something like "2 mm")
    maxPixels: 1e9,
    fileFormat: 'GeoTIFF'
  });
});