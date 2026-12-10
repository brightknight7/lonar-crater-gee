// ==============================================================================
// 3. WATER AREA EXTENT - Landsat 8 (NDWI)
// ==============================================================================

var lonarCenter = ee.Geometry.Point([76.5080, 19.9766]);
var craterBasin = lonarCenter.buffer(1000); // 1000 m = 1 km

var months = ee.List.sequence(1, 12);

// Helper function to extract Water Area for a given year using NDWI
var getWaterArea = function(year, seriesName) {
  return ee.FeatureCollection(months.map(function(m) {
    var month = ee.Number(m);
    var startDate = ee.Date.fromYMD(year, month, 1);
    var endDate = startDate.advance(1, 'month');

    // Load Landsat 8 Surface Reflectance ( 30 m resolution )
    var l8 = ee.ImageCollection("LANDSAT/LC08/C02/T1_L2")
               .filterBounds(craterBasin)
               .filterDate(startDate, endDate);

    // Calculate water area using NDWI: (Green - NIR) / (Green + NIR)
    // Band 3 = Green, Band 5 = NIR
    var calculateArea = function() {
      var composite = l8.median();
      var ndwi = composite.normalizedDifference(['SR_B3', 'SR_B5']);
      var waterMask = ndwi.gt(0); // Pixels > 0 are typically water
      
      // Multiply the water mask (1s) by pixel area in square meters
      var areaImage = waterMask.multiply(ee.Image.pixelArea());
      
      // Sum up the water area in the basin
      var stats = areaImage.reduceRegion({
        reducer: ee.Reducer.sum(),
        geometry: craterBasin,
        scale: 30, // 30 m resolution
        maxPixels: 1e9
      });
      
      // Extract the area and default to 0 if null 
      // ('nd' is the default band name from normalizedDifference)
      var areaSqMeters = ee.Number(
        ee.List([stats.get('nd'), 0]).reduce(ee.Reducer.firstNonNull()) 
      );
      
      // Convert from square meters to square kilometers ( sq km )
      return areaSqMeters.divide(1e6);
    };

    // Failsafe: If cloudy or missing images for a month, return 0 
    var monthlyArea = ee.Algorithms.If(
      l8.size().gt(0),
      calculateArea(),
      ee.Number(0)
    );

    // Fixed Syntax Error here: Used .set() because GEE doesn't fully support ES6 dynamic keys
    return ee.Feature(null, {'Month': month}).set(seriesName, monthlyArea);
  }));
};

// Generate data for 2016 and 2024
var area2016 = getWaterArea(2016, '2016 Water Area ( sq km )');
var area2024 = getWaterArea(2024, '2024 Water Area ( sq km )');

// Combine the two years into a single FeatureCollection for charting
var combinedArea = ee.FeatureCollection(months.map(function(m) {
  var month = ee.Number(m);
  var f16 = area2016.filter(ee.Filter.eq('Month', month)).first();
  var f24 = area2024.filter(ee.Filter.eq('Month', month)).first();
  
  return ee.Feature(null, {
    'Month': month,
    '2016 Water Area ( sq km )': f16.get('2016 Water Area ( sq km )'),
    '2024 Water Area ( sq km )': f24.get('2024 Water Area ( sq km )')
  });
}));

// Generate the Line Chart
var areaChart = ui.Chart.feature.byFeature({
  features: combinedArea,
  xProperty: 'Month',
  yProperties: ['2016 Water Area ( sq km )', '2024 Water Area ( sq km )']
})
.setChartType('LineChart')
.setOptions({
  title: 'Lonar Crater Basin: Surface Water Area ( 1 km scale )',
  hAxis: {
    title: 'Month', 
    ticks: [{v: 1, f: 'Jan'}, {v: 2, f: 'Feb'}, {v: 3, f: 'Mar'}, {v: 4, f: 'Apr'}, 
            {v: 5, f: 'May'}, {v: 6, f: 'Jun'}, {v: 7, f: 'Jul'}, {v: 8, f: 'Aug'}, 
            {v: 9, f: 'Sep'}, {v: 10, f: 'Oct'}, {v: 11, f: 'Nov'}, {v: 12, f: 'Dec'}]
  },
  vAxis: {title: 'Water Area ( sq km )'},
  lineWidth: 2,
  pointSize: 4,
  colors: ['#1f77b4', '#d62728'] // Blue for 2016, Red for 2024
});

print(areaChart);
