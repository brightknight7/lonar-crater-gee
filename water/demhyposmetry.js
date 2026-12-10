// =====================================================================
// Lonar crater hypsometry: area below each elevation (for area -> water level)
// =====================================================================
// Uses the SAME AOI and projection as lonar_water_area_v2.js, so the
// curve can be matched directly against the per-scene water areas.
// Output: one row per 0.5 m elevation bin, for three independent DEMs.
// =====================================================================

var CENTER = ee.Geometry.Point([76.5080, 19.9766]);
var AOI = CENTER.buffer(1100);
var CRS = 'EPSG:32643';

// .first() keeps each DEM tile's native projection so bilinear resampling works
var glo = ee.Image(ee.ImageCollection('COPERNICUS/DEM/GLO30')
            .filterBounds(AOI).first()).select('DEM');
var alos = ee.Image(ee.ImageCollection('JAXA/ALOS/AW3D30/V3_2')
            .filterBounds(AOI).first()).select('DSM');
var nasa = ee.Image('NASA/NASADEM_HGT/001').select('elevation');

function hyps(dem, name) {
  var hist = dem.resample('bilinear').rename('e').reduceRegion({
    reducer: ee.Reducer.fixedHistogram(350, 700, 700),   // 0.5 m bins
    geometry: AOI,
    crs: CRS,
    scale: 10,
    maxPixels: 1e9
  }).get('e');
  var rows = ee.Array(hist).toList();
  return ee.FeatureCollection(rows.map(function (row) {
    row = ee.List(row);
    return ee.Feature(null, {dem: name, bin_m: row.get(0), count: row.get(1)});
  }));
}

var table = hyps(glo, 'GLO30').merge(hyps(alos, 'AW3D30')).merge(hyps(nasa, 'NASADEM'));

// quick sanity check: elevation range inside the AOI for each DEM
[['GLO30', glo], ['AW3D30', alos], ['NASADEM', nasa]].forEach(function (p) {
  print(p[0] + ' min/max (m):', p[1].reduceRegion({
    reducer: ee.Reducer.minMax(), geometry: AOI, crs: CRS, scale: 30
  }));
});

Map.centerObject(AOI, 15);
Map.addLayer(glo.clip(AOI), {min: 450, max: 620, palette: ['0000ff', '00ff00', 'ffff00', 'ff0000']}, 'GLO30 DEM');

Export.table.toDrive({
  collection: table,
  description: 'Lonar_hypsometry',
  fileFormat: 'CSV',
  selectors: ['dem', 'bin_m', 'count']
});