// 1. Define the Area of Interest (Lonar Crater with a 50 km buffer)
var lonarPoint = ee.Geometry.Point([76.51, 19.98]);
var aoi = lonarPoint.buffer(50000); // 50000 m = 50 km

// 2. Load the CHIRPS Daily Precipitation dataset 
var chirps = ee.ImageCollection("UCSB-CHG/CHIRPS/DAILY");

// Calculate Area in square m to convert precipitation ( mm ) to volume
var areaSqMeters = aoi.area();

// 3. Create a list of months (1 to 12)
var months = ee.List.sequence(1, 12);

// 4. Map over the months to extract and calculate volume data
var monthlyData = ee.FeatureCollection(months.map(function(m) {
  var month = ee.Number(m);
  
  // Helper function to get monthly volume for a specific year
  var getMonthlyVolume = function(year) {
    var startDate = ee.Date.fromYMD(year, month, 1);
    var endDate = startDate.advance(1, 'month');
    
    // Sum precipitation for the month
    var monthlyPrecipImage = chirps.filterBounds(aoi)
                                   .filterDate(startDate, endDate)
                                   .select('precipitation')
                                   .sum();
                                   
    // Reduce to get the mean precipitation over the AOI in mm
    var meanPrecipDict = monthlyPrecipImage.reduceRegion({
      reducer: ee.Reducer.mean(),
      geometry: aoi,
      scale: 5566, // Standard CHIRPS resolution in m
      maxPixels: 1e9
    });
    
    // Extract the value (using firstNonNull to default to 0 if null)
    var meanPrecip = ee.Number(
      ee.List([meanPrecipDict.get('precipitation'), 0]).reduce(ee.Reducer.firstNonNull())
    );
    
    // Convert precipitation from mm to m (/ 1000), then multiply by area for Volume ( cubic m )
    var volumeM3 = meanPrecip.divide(1000).multiply(areaSqMeters);
    
    // Convert to Million Cubic Meters ( MCM ) to keep graph axes readable
    return volumeM3.divide(1e6); 
  };
  
  // Calculate volumes for 2016 and 2025
  var vol2016 = getMonthlyVolume(2016);
  var vol2025 = getMonthlyVolume(2025);
  
  // Calculate the change (Difference: 2025 - 2016)
  var change = vol2025.subtract(vol2016);
  
  // Return as a feature with the properties needed for the chart
  return ee.Feature(null, {
    'Month': month,
    '2016 Volume ( MCM )': vol2016,
    '2025 Volume ( MCM )': vol2025,
    'Change ( MCM )': change
  });
}));

// 5. Generate the Line Chart
var volumeChart = ui.Chart.feature.byFeature({
  features: monthlyData,
  xProperty: 'Month',
  yProperties: ['2016 Volume ( MCM )', '2025 Volume ( MCM )', 'Change ( MCM )']
})
.setChartType('LineChart')
.setOptions({
  title: 'Monthly Rainwater Accumulation Volume Comparison for 50 km Radius (2016 vs 2025)',
  hAxis: {
    title: 'Month', 
    ticks: [{v: 1, f: 'Jan'}, {v: 2, f: 'Feb'}, {v: 3, f: 'Mar'}, {v: 4, f: 'Apr'}, 
            {v: 5, f: 'May'}, {v: 6, f: 'Jun'}, {v: 7, f: 'Jul'}, {v: 8, f: 'Aug'}, 
            {v: 9, f: 'Sep'}, {v: 10, f: 'Oct'}, {v: 11, f: 'Nov'}, {v: 12, f: 'Dec'}]
  },
  vAxis: {title: 'Volume ( MCM )'},
  lineWidth: 3,
  // Contrasting colors applied here: Blue (2016), Green (2025), Red (Change)
  colors: ['#1f77b4', '#2ca02c', '#d62728'], 
  curveType: 'function' // Smooths the line
});

// 6. Print the chart to the GEE Console
print(volumeChart);
