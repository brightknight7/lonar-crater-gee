// ==============================================================================
// 6-Year LULC Map & Statistics Grid (1 km Radius, Lonar Crater)
// Generates a 2x3 UI layout and a 2016 vs 2026 Console Comparison Table
// UPDATED:
//   PART A — every map tile is now a fixed-pixel SQUARE, auto-fit tightly to
//            the ROI (+ a small margin) so far less background is visible.
//   PART B — a Drive export block at the bottom producing publication-ready
//            GeoTIFFs (see comment there for why this replaces screenshots).
// ==============================================================================

var center = ee.Geometry.Point([76.5080, 19.9766]);
var roi = center.buffer(1000);       // 1 km radius — used for all stats, unchanged
var fitRegion = roi.buffer(150);     // roi + small margin, used only for framing/export

var years = [2016, 2018, 2020, 2022, 2024, 2026];

var dwVisParams = {
  min: 0, max: 8,
  palette: ['419BDF', '397D49', '88B053', '7A87C6', 'E49635', 'DFC35A', 'C4281B', 'A59B8F', 'B39FE1']
};

var isroClasses = ['Water', 'Forest', 'Agriculture', 'Built-up', 'Barren/Scrub'];
var classColors = ['#419BDF', '#397D49', '#E49635', '#C4281B', '#DFC35A'];

var TILE = 340; // px — every map tile (and its stats panel) is locked to this square size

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
var title = ui.Label('Lonar Crater 1 km Micro-Watershed: LULC Change (2016 - 2026)', {fontSize: '24px', fontWeight: 'bold', margin: '10px'});
mainPanel.add(title);

// NOTE: 'stretch: both' removed from the row/cell panels below — that was what
// forced every tile to stretch wider than tall in the first place.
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

  // --- PART A: fixed-pixel SQUARE tile ---
  var map = ui.Map();
  map.style().set({height: TILE + 'px', width: TILE + 'px'});
  map.setControlVisibility({all: false});
  map.setOptions('SATELLITE');

  var img = getLULC(year);
  map.addLayer(img, dwVisParams, year.toString());

  var outline = ee.Image().byte().paint({featureCollection: roi, color: 1, width: 2});
  map.addLayer(outline, {palette: ['red']}, '1 km Boundary');

  // Auto-fit the view to (roi + small margin) at the map's ACTUAL pixel size.
  // Omitting the zoom argument tells Earth Engine to compute the tightest zoom
  // that fits fitRegion into a 340x340 square — this is what actually crops
  // out the extra farmland/village background, not just picking a bigger
  // zoom number by hand. Shrink fitRegion's buffer (e.g. roi.buffer(50)) for
  // an even tighter crop.
  map.centerObject(fitRegion);

  // North Arrow
  var northArrow = ui.Panel({
    widgets: [
      ui.Label('▲', {fontSize: '16px', fontWeight: 'bold', margin: '0 0 -4px 0', color: 'white', backgroundColor: 'rgba(0,0,0,0)', textAlign: 'center'}),
      ui.Label('N', {fontSize: '12px', fontWeight: 'bold', margin: '0', color: 'white', backgroundColor: 'rgba(0,0,0,0)', textAlign: 'center'})
    ],
    style: {position: 'top-left', padding: '2px 6px', backgroundColor: 'rgba(0,0,0,0.6)', border: '1px solid white', textAlign: 'center'}
  });
  map.add(northArrow);

  // Scale Bar
  var scaleBarGraphic = ui.Thumbnail({
    image: ee.Image.constant(1).visualize({palette: ['#FFFFFF'], min: 0, max: 1}),
    params: {bbox: '0,0,10,1', dimensions: '100x4', format: 'png'},
    style: {margin: '0 0 0 5px', backgroundColor: 'rgba(0,0,0,0)'}
  });
  var scaleLabelPanel = ui.Panel({
    widgets: [
      ui.Label('0', {fontSize: '10px', margin: '0', width: '45px', color: 'white', backgroundColor: 'rgba(0,0,0,0)'}),
      ui.Label('400 m', {fontSize: '10px', margin: '0', textAlign: 'right', color: 'white', backgroundColor: 'rgba(0,0,0,0)'})
    ],
    layout: ui.Panel.Layout.Flow('horizontal'),
    style: {width: '105px', backgroundColor: 'rgba(0,0,0,0)'}
  });
  var scaleBarPanel = ui.Panel({
    widgets: [scaleLabelPanel, scaleBarGraphic],
    style: {position: 'bottom-left', padding: '4px', backgroundColor: 'rgba(0,0,0,0.6)', border: '1px solid white', margin: '0 0 20px 10px'}
  });
  map.add(scaleBarPanel);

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
//
// The Code Editor's map/console can only ever be captured at screen
// resolution — there's no "export the UI at 600 dpi" button because dpi is a
// print-layout concept, not a screen one. The correct workflow for a paper
// figure is: export the actual classified RASTER at a fine pixel resolution,
// then let a real layout tool (QGIS, or the Python script below) control the
// print DPI. Run this block, then open the Tasks tab (top-right) and click
// "Run" on each of the 6 export tasks — they land in your Drive.
// ==============================================================================
years.forEach(function(year) {
  var img = getLULC(year);

  // Bake the classification colors AND the red boundary ring into one RGB
  // image so the exported GeoTIFF matches what you see on screen.
  var classifiedRGB = img.visualize(dwVisParams);
  var boundaryRGB = ee.Image().byte().paint({featureCollection: roi, color: 1, width: 3}).visualize({palette: ['red']});
  var finalImg = classifiedRGB.blend(boundaryRGB);

  Export.image.toDrive({
    image: finalImg,
    description: 'Lonar_LULC_' + year,     // this name shows up in the Tasks tab
    folder: 'Lonar_LULC_Figures',
    region: fitRegion,                     // tight crop — swap for roi.buffer(50) to go tighter still
    scale: 1,                              // 1 m/pixel — note the underlying classification is native
                                            // 10 m resolution, so this gives clean print edges, not
                                            // extra real detail. Worth a one-line mention in Methods.
    crs: 'EPSG:4326',
    maxPixels: 1e9,
    fileFormat: 'GeoTIFF'
  });
});