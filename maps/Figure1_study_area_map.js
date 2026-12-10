/**************************************************************************************
 * Figure 1: Location and study area of the Lonar crater (GEE Code Editor script)
 *
 * Produces three panels, each with graticule labels, scale bar, north arrow and legend:
 *   (a) Location of Lonar in India and Maharashtra
 *   (b) Regional setting: 50 km buffer on a Sentinel-2 true-colour composite
 *   (c) Crater detail: Sentinel-2 10 m image with crater rim, lake outline,
 *       1 km buffer, springs, Dhara valley, temple and Lonar town
 *
 * HOW TO USE
 *   1. Paste into the Code Editor and click Run. The three panels appear as map layers.
 *   2. Fill in SITES below: click each place on the map (Inspector tab), copy lon/lat,
 *      replace the null with [lon, lat], and Run again. Sites left as null are skipped.
 *   3. Tasks tab -> Run the three exports. PNG-ready GeoTIFFs go to Google Drive.
 *   4. Arrange the three panels side by side (PowerPoint, Inkscape or QGIS) and add the
 *      panel letters (a), (b), (c).
 *
 * Text is drawn with the community package users/gena/packages:text, which supports
 * plain ASCII only, so coordinates are written as decimal degrees (e.g. 76.50 E).
 **************************************************************************************/

var text = require('users/gena/packages:text');

// ------------------------------------------------------------------ settings
var LON = 76.5080, LAT = 19.9766;                 // crater centre used in the paper
var CENTRE = ee.Geometry.Point([LON, LAT]);
var S2_START = '2026-03-01', S2_END = '2026-05-31'; // clear pre-monsoon 2026 composite
var RIM_ELEV = 595;     // NASADEM contour (m) tracing the rim crest; check with Inspector
var FOLDER = 'Lonar_Figure1';

// Fill these in (see step 2). Kind controls the marker colour in panel (c).
var SITES = [
  {name: 'Lonar town',          kind: 'town',   lonlat: null},
  {name: 'Gomukh Dhara spring', kind: 'spring', lonlat: null},
  {name: 'Sita Nahani spring',  kind: 'spring', lonlat: null},
  {name: 'Ramgaya spring',      kind: 'spring', lonlat: null},
  {name: 'Dhara valley',        kind: 'valley', lonlat: null},
  {name: 'Kamalja Devi temple', kind: 'temple', lonlat: null}
];
// Optional towns for panel (b), e.g. Mehkar, Chikhli, Buldhana: [lon, lat]
var TOWNS_B = [
  // {name: 'Mehkar', lonlat: [lon, lat]},
];

var COL = {lake: '00e5ff', rim: 'ffd400', buf1: 'ff4fd8', buf50: 'ffffff',
           spring: '2b8cff', temple: 'ff3b30', town: 'ffffff', valley: '7CFC00',
           crater: 'ff3b30', frame: '000000'};

// ------------------------------------------------------------------ helpers
var KM_PER_DEG_LAT = 110574;
function mToLon(m) { return m / (111320 * Math.cos(LAT * Math.PI / 180)); }
function mToLat(m) { return m / KM_PER_DEG_LAT; }
function rgb(img) { return img.select([0, 1, 2], ['r', 'g', 'b']).toByte(); }
function outline(fc, color, w) {
  return rgb(ee.Image().byte().paint(ee.FeatureCollection(fc), 1, w).selfMask().visualize({palette: [color]}));
}
function filled(fc, color) {
  return rgb(ee.Image().byte().paint(ee.FeatureCollection(fc), 1).selfMask().visualize({palette: [color]}));
}
var PLAIN = true; // annotations are added in Python (lulc/figure1 script) at 600 dpi
function label(str, lonlat, scale, size, color, halo) {
  if (PLAIN) return ee.Image.constant([0, 0, 0]).rename(['r', 'g', 'b']).toByte().updateMask(0);
  return rgb(text.draw(str, ee.Geometry.Point(lonlat), scale, {
    fontSize: size, textColor: color || 'ffffff',
    outlineColor: halo || '000000', outlineWidth: 2.5, outlineOpacity: 0.85}));
}
function fmt(v, isLon) {
  var hemi = isLon ? (v >= 0 ? ' E' : ' W') : (v >= 0 ? ' N' : ' S');
  return Math.abs(v).toFixed(2) + hemi;
}
function compose(layers) { return ee.ImageCollection(layers).mosaic(); }

// Graticule lines + labels on the top and left edges
function graticule(b, step, scale, color, txt, halo) {
  if (PLAIN) return [];
  var W = b[2] - b[0], H = b[3] - b[1], lines = [], labs = [];
  var x0 = Math.ceil(b[0] / step) * step, y0 = Math.ceil(b[1] / step) * step;
  for (var x = x0; x <= b[2] + 1e-9; x += step) {
    x = Math.round(x * 1e6) / 1e6;
    lines.push(ee.Feature(ee.Geometry.LineString([[x, b[1]], [x, b[3]]], null, false)));
    labs.push(label(fmt(x, true), [x + 0.006 * W, b[3] - 0.012 * H], scale, 16, txt, halo));
  }
  for (var y = y0; y <= b[3] + 1e-9; y += step) {
    y = Math.round(y * 1e6) / 1e6;
    lines.push(ee.Feature(ee.Geometry.LineString([[b[0], y], [b[2], y]], null, false)));
    labs.push(label(fmt(y, false), [b[0] + 0.008 * W, y + 0.03 * H], scale, 16, txt, halo));
  }
  return [rgb(ee.Image().byte().paint(ee.FeatureCollection(lines), 1, 1).selfMask()
             .visualize({palette: [color], opacity: 0.7}))].concat(labs);
}

// Alternating black/white scale bar (true ground distance) at the bottom left
function scaleBar(b, metres, unit, scale, txt, halo) {
  if (PLAIN) return [];
  var W = b[2] - b[0], H = b[3] - b[1];
  var x0 = b[0] + 0.05 * W, y0 = b[1] + 0.06 * H, h = 0.014 * H, n = 4;
  var seg = mToLon(metres / n), boxes = [], out = [];
  for (var i = 0; i < n; i++) {
    var poly = ee.Geometry.Rectangle([x0 + i * seg, y0, x0 + (i + 1) * seg, y0 + h], null, false);
    boxes.push(filled(ee.Feature(poly), i % 2 ? 'ffffff' : '000000'));
  }
  var all = ee.Feature(ee.Geometry.Rectangle([x0, y0, x0 + n * seg, y0 + h], null, false));
  var f = unit === 'km' ? 1000 : 1;
  out = boxes.concat([outline(all, '000000', 2),
    label('0', [x0 - 0.005 * W, y0 + h + 0.045 * H], scale, 16, txt, halo),
    label(String(metres / 2 / f), [x0 + 2 * seg - 0.01 * W, y0 + h + 0.045 * H], scale, 16, txt, halo),
    label(String(metres / f) + ' ' + unit, [x0 + 4 * seg - 0.01 * W, y0 + h + 0.045 * H], scale, 16, txt, halo)]);
  return out;
}

// North arrow at the top right
function northArrow(b, scale, txt, halo) {
  if (PLAIN) return [];
  var W = b[2] - b[0], H = b[3] - b[1];
  var tx = b[2] - 0.07 * W, ty = b[3] - 0.08 * H, hw = 0.022 * W, ah = 0.09 * H;
  var poly = ee.Geometry.Polygon([[[tx, ty], [tx - hw, ty - ah], [tx, ty - 0.68 * ah], [tx + hw, ty - ah], [tx, ty]]], null, false);
  return [filled(ee.Feature(poly), txt === '000000' ? '000000' : 'ffffff'), outline(ee.Feature(poly), '000000', 2),
          label('N', [tx - 0.012 * W, ty - ah - 0.015 * H], scale, 24, txt, halo)];
}

// Legend at the bottom right: entries = [{t: 'Lake', c: 'hex', type: 'line'|'box'|'dot'}]
function legend(b, entries, scale, txt, halo) {
  if (PLAIN) return [];
  var W = b[2] - b[0], H = b[3] - b[1], out = [];
  var x = b[2] - 0.34 * W, y = b[1] + 0.05 * H, dy = 0.055 * H, s = 0.022;
  var bg = ee.Geometry.Rectangle([x - 0.015 * W, y - 0.02 * H, b[2] - 0.02 * W, y + entries.length * dy + 0.01 * H], null, false);
  out.push(rgb(ee.Image().byte().paint(ee.FeatureCollection([ee.Feature(bg)]), 1).selfMask()
           .visualize({palette: [txt === '000000' ? 'ffffff' : '000000'], opacity: 0.55})));
  for (var i = 0; i < entries.length; i++) {
    var e = entries[entries.length - 1 - i], yy = y + i * dy;
    var sym = ee.Geometry.Rectangle([x, yy, x + s * W, yy + s * H * 1.4], null, false);
    if (e.type === 'line') out.push(outline(ee.Feature(sym), e.c, 3));
    else if (e.type === 'dot') out.push(filled(ee.Feature(ee.Geometry.Point([x + s * W / 2, yy + s * H * 0.7]).buffer(s * H * 0.6 * KM_PER_DEG_LAT)), e.c));
    else out.push(filled(ee.Feature(sym), e.c));
    out.push(label(e.t, [x + 0.04 * W, yy + 0.034 * H], scale, 16, txt, halo));
  }
  return out;
}

function frame(b) { if (PLAIN) return label(); return outline(ee.Feature(ee.Geometry.Rectangle(b, null, false)), '000000', 4); }
function exportPanel(img, b, scale, name) {
  Export.image.toDrive({image: img, description: name, folder: FOLDER, fileNamePrefix: name,
    region: ee.Geometry.Rectangle(b, null, false), crs: 'EPSG:3857', scale: scale, maxPixels: 1e10});
}
function pxScale(b, widthPx) { return (b[2] - b[0]) * 111319.49 / widthPx; } // EPSG:3857 metres per pixel

// ------------------------------------------------------------------ data
var s2col = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterDate(S2_START, S2_END)
  .linkCollection(ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED'), ['cs_cdf'])
  .map(function (i) { return i.updateMask(i.select('cs_cdf').gte(0.6)); });
function s2rgb(region) {
  return rgb(s2col.filterBounds(region).median().visualize({bands: ['B4', 'B3', 'B2'], min: 0, max: 2200, gamma: 1.2}));
}

// Lake outline from MNDWI > 0 (largest water polygon within 1.1 km of the centre)
var s2med = s2col.filterBounds(CENTRE).median();
var water = s2med.normalizedDifference(['B3', 'B11']).gt(0).selfMask();
var lakePoly = water.reduceToVectors({geometry: CENTRE.buffer(1100), scale: 10, geometryType: 'polygon',
  eightConnected: true, maxPixels: 1e9})
  .map(function (f) { return f.set('a', f.geometry().area(1)); }).sort('a', false).first();
var LAKE = ee.FeatureCollection([ee.Feature(lakePoly)]);

// Crater rim from the NASADEM contour (polygon below RIM_ELEV that contains the centre)
var dem = ee.Image('NASA/NASADEM_HGT/001').select('elevation');
var RIM = dem.lt(RIM_ELEV).selfMask().reduceToVectors({geometry: CENTRE.buffer(1400), scale: 30,
  geometryType: 'polygon', maxPixels: 1e9}).filterBounds(CENTRE);

var BUF1 = ee.FeatureCollection([ee.Feature(CENTRE.buffer(1000))]);
var BUF50 = ee.FeatureCollection([ee.Feature(CENTRE.buffer(50000))]);

var gaul0 = ee.FeatureCollection('FAO/GAUL_SIMPLIFIED_500m/2015/level0');
var gaul1 = ee.FeatureCollection('FAO/GAUL_SIMPLIFIED_500m/2015/level1');
var gaul2 = ee.FeatureCollection('FAO/GAUL_SIMPLIFIED_500m/2015/level2');
var INDIA = gaul0.filter(ee.Filter.eq('ADM0_NAME', 'India'));
var STATES = gaul1.filter(ee.Filter.eq('ADM0_NAME', 'India'));
var MAHA = gaul1.filter(ee.Filter.eq('ADM1_NAME', 'Maharashtra'));
var BULD = gaul2.filter(ee.Filter.eq('ADM1_NAME', 'Maharashtra'))
                .filter(ee.Filter.inList('ADM2_NAME', ['Buldana', 'Buldhana']));

// ------------------------------------------------------------------ panel (c): crater detail
var hc = 1400; // half-width in metres
var bC = [LON - mToLon(hc), LAT - mToLat(hc), LON + mToLon(hc), LAT + mToLat(hc)];
var sC = pxScale(bC, 2400);
var layersC = [s2rgb(ee.Geometry.Rectangle(bC, null, false))]
  .concat(graticule(bC, 0.01, sC, 'ffffff', 'ffffff', '000000'))
  .concat([outline(BUF1, COL.buf1, 4), outline(LAKE, COL.lake, 4)]);
var legendC = [{t: 'Lake shoreline (2026)', c: COL.lake, type: 'line'},
               {t: 'Crater rim (NASADEM)', c: COL.rim, type: 'line'},
               {t: '1 km buffer', c: COL.buf1, type: 'line'}];
var seenKinds = {};
SITES.forEach(function (s) {
  if (!s.lonlat) return;
  var r = 9 * sC / 1.064;
  layersC.push(filled(ee.Feature(ee.Geometry.Point(s.lonlat).buffer(r)), COL[s.kind]));
  layersC.push(outline(ee.Feature(ee.Geometry.Point(s.lonlat).buffer(r)), '000000', 2));
  layersC.push(label(s.name, [s.lonlat[0] + mToLon(35), s.lonlat[1] + mToLat(40)], sC, 18, 'ffffff', '000000'));
  if (!seenKinds[s.kind]) {
    seenKinds[s.kind] = true;
    var nm = {spring: 'Spring', temple: 'Temple', town: 'Town', valley: 'Valley'}[s.kind];
    legendC.push({t: nm, c: COL[s.kind], type: 'dot'});
  }
});
layersC = layersC.concat(scaleBar(bC, 1000, 'm', sC, 'ffffff', '000000'))
  .concat(northArrow(bC, sC, 'ffffff', '000000'))
  .concat(legend(bC, legendC, sC, 'ffffff', '000000'))
  .concat([frame(bC)]);
var panelC = compose(layersC);

// ------------------------------------------------------------------ panel (b): 50 km regional setting
var hb = 56000;
var bB = [LON - mToLon(hb), LAT - mToLat(hb), LON + mToLon(hb), LAT + mToLat(hb)];
var sB = pxScale(bB, 2400);
var layersB = [s2rgb(ee.Geometry.Rectangle(bB, null, false))]
  .concat(graticule(bB, 0.25, sB, 'ffffff', 'ffffff', '000000'))
  .concat([outline(BULD, 'cccccc', 3), outline(BUF50, COL.buf50, 4), outline(BUF1, COL.buf1, 3),
           filled(ee.Feature(CENTRE.buffer(900)), COL.crater),
           label('Lonar crater', [LON + mToLon(2500), LAT + mToLat(2500)], sB, 24, 'ffffff', '000000')]);
TOWNS_B.forEach(function (t) {
  layersB.push(filled(ee.Feature(ee.Geometry.Point(t.lonlat).buffer(600)), 'ffffff'));
  layersB.push(label(t.name, [t.lonlat[0] + mToLon(1500), t.lonlat[1] + mToLat(1800)], sB, 18, 'ffffff', '000000'));
});
layersB = layersB.concat(scaleBar(bB, 20000, 'km', sB, 'ffffff', '000000'))
  .concat(northArrow(bB, sB, 'ffffff', '000000'))
  .concat(legend(bB, [{t: '50 km buffer', c: COL.buf50, type: 'line'},
                      {t: '1 km buffer', c: COL.buf1, type: 'line'},
                      {t: 'Buldhana district', c: 'cccccc', type: 'line'},
                      {t: 'Lonar crater', c: COL.crater, type: 'dot'}], sB, 'ffffff', '000000'))
  .concat([frame(bB)]);
var panelB = compose(layersB);

// ------------------------------------------------------------------ panel (a): location in India
// NOTE: GAUL boundaries are not the official Survey of India boundaries. Indian journals and
// publishers expect the official national boundary; replace INDIA/STATES with a Survey of India
// boundary uploaded as an asset before publication.
var bA = [72.4, 15.4, 81.2, 22.4];
var sA = pxScale(bA, 2400);
var white = ee.Image.constant([255, 255, 255]).rename(['r', 'g', 'b']).toByte();
var layersA = [white,
  filled(STATES, 'eeeeee'), filled(MAHA, 'bdbdbd'), filled(BULD, '6e6e6e'),
  outline(STATES, '7a7a7a', 2), outline(MAHA, '000000', 3)]
  .concat(graticule(bA, 5, sA, '9e9e9e', '000000', 'ffffff'))
  .concat([filled(ee.Feature(CENTRE.buffer(9000)), COL.crater), outline(ee.Feature(CENTRE.buffer(9000)), '000000', 3),
           label('Lonar', [LON + 0.6, LAT + 1.2], sA, 18, '000000', 'ffffff'),
           label('Maharashtra', [72.6, 17.0], sA, 16, '000000', 'ffffff'),
           label('INDIA', [77.5, 25.5], sA, 24, '000000', 'ffffff')])
  .concat(scaleBar(bA, 1000000, 'km', sA, '000000', 'ffffff'))
  .concat(northArrow(bA, sA, '000000', 'ffffff'))
  .concat(legend(bA, [{t: 'Maharashtra', c: 'bdbdbd', type: 'box'},
                      {t: 'Buldhana district', c: '6e6e6e', type: 'box'},
                      {t: 'Lonar crater', c: COL.crater, type: 'dot'}], sA, '000000', 'ffffff'))
  .concat([frame(bA)]);
var panelA = compose(layersA);

// ------------------------------------------------------------------ display and export
Map.setOptions('SATELLITE');
Map.addLayer(panelA, {}, 'Fig 1a  India and Maharashtra', false);
Map.addLayer(panelB, {}, 'Fig 1b  50 km regional setting', false);
Map.addLayer(panelC, {}, 'Fig 1c  Crater detail', true);
Map.centerObject(CENTRE, 15);

exportPanel(panelA, bA, sA, 'Fig1a_location_India');
exportPanel(panelB, bB, sB, 'Fig1b_regional_50km');
exportPanel(panelC, bC, sC, 'Fig1c_crater_detail');

print('Lake area in the composite (km2):', ee.Feature(lakePoly).geometry().area(1).divide(1e6));
print('Rim polygon area (km2), should be about 2.5-3:', RIM.geometry().area(1).divide(1e6));
