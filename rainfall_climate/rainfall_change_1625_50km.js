// ==============================================================================
// FIXED: Monthly Rainfall Comparison (2016 vs 2025) + Change Line
// Forces alphabetical band sorting to prevent label/data mismatch
// ==============================================================================

var lonarCenter = ee.Geometry.Point([76.5080, 19.9766]);
var roi = lonarCenter.buffer(50000); 

// Load CHIRPS data
var chirps = ee.ImageCollection('UCSB-CHG/CHIRPS/DAILY').filterBounds(roi);

// Create a list of 12 months
var months = ee.List.sequence(1, 12);

// Helper function to extract monthly sums for a given year
var getMonthlyData = function(year, bandName) {
  var startDate = ee.Date.fromYMD(year, 1, 1);
  var endDate = ee.Date.fromYMD(year, 12, 31);
  var yearlyChirps = chirps.filterDate(startDate, endDate);
  
  return ee.ImageCollection.fromImages(months.map(function(m) {
    var monthlySum = yearlyChirps.filter(ee.Filter.calendarRange(m, m, 'month'))
                                 .sum()
                                 .rename(bandName)
                                 .set('month', m); // Tag with 1-12 integer
    return monthlySum;
  }));
};

// Generate data for both years (Prefixed with A_ and B_ for sorting)
var precip2016 = getMonthlyData(2016, 'A_Rainfall_2016');
var precip2025 = getMonthlyData(2025, 'B_Rainfall_2025');

// Force-combine the bands based purely on the month number
var combinedCollection = ee.ImageCollection.fromImages(months.map(function(m) {
  var img16 = precip2016.filter(ee.Filter.eq('month', m)).first();
  var img25 = precip2025.filter(ee.Filter.eq('month', m)).first();
  
  // Calculate the difference (Prefixed with C_ to place it last)
  var difference = img25.subtract(img16).rename('C_Change');
  
  // Stack all three bands into a single image per month
  return img16.addBands(img25)
              .addBands(difference)
              .set('month', m); 
}));

// Generate the chart
var chart = ui.Chart.image.series({
  imageCollection: combinedCollection,
  region: roi,
  reducer: ee.Reducer.mean(),
  scale: 5566, // CHIRPS native resolution (Crucial for preventing silent failures)
  xProperty: 'month' // Force X-axis to be 1-12 instead of a calendar date
})
.setSeriesNames(['2016 Rainfall', '2025 Rainfall', 'Change (2025 - 2016)'])
.setOptions({
  title: 'Lonar Crater Monthly Rainfall: 2016 vs 2025',
  hAxis: {
    title: 'Month of the Year', 
    ticks: [{v: 1, f: 'Jan'}, {v: 2, f: 'Feb'}, {v: 3, f: 'Mar'}, {v: 4, f: 'Apr'}, 
            {v: 5, f: 'May'}, {v: 6, f: 'Jun'}, {v: 7, f: 'Jul'}, {v: 8, f: 'Aug'}, 
            {v: 9, f: 'Sep'}, {v: 10, f: 'Oct'}, {v: 11, f: 'Nov'}, {v: 12, f: 'Dec'}]
  },
  vAxis: {title: 'Total Precipitation (mm)'},
  lineWidth: 2,
  pointSize: 4,
  series: {
    0: {color: 'blue'},  
    1: {color: 'green'}, 
    2: {color: 'red', lineDashStyle: [4, 4], lineWidth: 3} 
  }
});

print(chart);
// ==============================================================================
// Source Metadata Label Block (FIXED STYLES)
// ==============================================================================

// Create a text panel to display data source information
var sourceLabel = ui.Label({
  value: 'Data Source: Climate Hazards Group InfraRed Precipitation with Station data (CHIRPS) Daily\n' +
         'Dataset Provider: UCSB / CHG\n' +
         'Asset ID: UCSB-CHG/CHIRPS/DAILY',
  style: {
    whiteSpace: 'pre',      // CamelCase fixes the GEE rendering error
    fontSize: '11px',       
    color: '#555555',       
    padding: '8px',         
    backgroundColor: '#f9f9f9', 
    border: '1px solid #e0e0e0' 
  }
});

// Print the source panel directly below your chart
print(sourceLabel);
