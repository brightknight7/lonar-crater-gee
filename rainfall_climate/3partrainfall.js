// ==============================================================================
// 1. 3-PART RAINFALL & RAINWATER ACCUMULATION ANALYSIS (CHIRPS)
// ==============================================================================

var lonarCenter = ee.Geometry.Point([76.5080, 19.9766]);
var basin1km = lonarCenter.buffer(1000);   // 1 km immediate crater basin
var basin50km = lonarCenter.buffer(50000); // 50 km regional basin

// Load CHIRPS Daily data (Filter by the larger 50 km basin to ensure full coverage)
var chirps = ee.ImageCollection('UCSB-CHG/CHIRPS/DAILY').filterBounds(basin50km);
var months = ee.List.sequence(1, 12);

// Calculate the precise area of the basins in square meters
var basinArea1kmSqM = basin1km.area(); 
var basinArea50kmSqM = basin50km.area();

// Helper function to extract monthly sums with a fail-safe for missing future data
var getMonthlyRainfall = function(year, bandName) {
  var startDate = ee.Date.fromYMD(year, 1, 1);
  var endDate = ee.Date.fromYMD(year, 12, 31);
  var yearlyChirps = chirps.filterDate(startDate, endDate);
  
  return ee.ImageCollection.fromImages(months.map(function(m) {
    var filtered = yearlyChirps.filter(ee.Filter.calendarRange(m, m, 'month'));
    
    // Failsafe: If the month hasn't happened yet (0 images), return a flat 0
    var monthlySum = ee.Image(ee.Algorithms.If(
      filtered.size().gt(0),
      filtered.sum(),
      ee.Image.constant(0)
    )).rename(bandName).set('month', m);
    
    return monthlySum;
  }));
};

// Helper function for 10-Year Normalized (Average) Monthly Rainfall (2015-2024)
var getNormalizedRainfall = function() {
  // Shifted to 2015-2024 so the 10-year mathematical division remains accurate
  var startDate = ee.Date.fromYMD(2015, 1, 1); 
  var endDate = ee.Date.fromYMD(2024, 12, 31);
  var decadeChirps = chirps.filterDate(startDate, endDate);
  
  return ee.ImageCollection.fromImages(months.map(function(m) {
    var filtered = decadeChirps.filter(ee.Filter.calendarRange(m, m, 'month'));
    
    var monthlyMean = ee.Image(ee.Algorithms.If(
      filtered.size().gt(0),
      filtered.sum().divide(10), // Divide by 10 years to get the monthly average
      ee.Image.constant(0)
    )).rename('C_10Yr_Normalized').set('month', m);
    
    return monthlyMean;
  }));
};

// Generate data
var precip2016 = getMonthlyRainfall(2016, 'A_Rainfall_2016');
var precip2024 = getMonthlyRainfall(2024, 'B_Rainfall_2024'); 
var precip10Yr = getNormalizedRainfall();

// Combine bands and calculate Rainwater Accumulation (Volume) for both basins
var combinedRainfall = ee.ImageCollection.fromImages(months.map(function(m) {
  var img16 = precip2016.filter(ee.Filter.eq('month', m)).first();
  var img24 = precip2024.filter(ee.Filter.eq('month', m)).first();
  var img10 = precip10Yr.filter(ee.Filter.eq('month', m)).first();
  
  // 1 km Accumulation calculation: (Rainfall in mm / 1000) * Basin Area = Cubic Meters ( cubic m )
  var acc1km_16 = img16.divide(1000).multiply(basinArea1kmSqM).rename('Acc_1km_2016');
  var acc1km_24 = img24.divide(1000).multiply(basinArea1kmSqM).rename('Acc_1km_2024');
  var acc1km_10 = img10.divide(1000).multiply(basinArea1kmSqM).rename('Acc_1km_10Yr');

  // 50 km Accumulation calculation
  var acc50km_16 = img16.divide(1000).multiply(basinArea50kmSqM).rename('Acc_50km_2016');
  var acc50km_24 = img24.divide(1000).multiply(basinArea50kmSqM).rename('Acc_50km_2024');
  var acc50km_10 = img10.divide(1000).multiply(basinArea50kmSqM).rename('Acc_50km_10Yr');

  return img16.addBands([img24, img10, acc1km_16, acc1km_24, acc1km_10, acc50km_16, acc50km_24, acc50km_10])
              .set('month', m); 
}));

// Reusable formatting variables for clean chart code
var monthTicks = [{v:1, f:'Jan'}, {v:2, f:'Feb'}, {v:3, f:'Mar'}, {v:4, f:'Apr'}, {v:5, f:'May'}, {v:6, f:'Jun'}, {v:7, f:'Jul'}, {v:8, f:'Aug'}, {v:9, f:'Sep'}, {v:10, f:'Oct'}, {v:11, f:'Nov'}, {v:12, f:'Dec'}];

// High-contrast color palette: Red (2016), Blue (2024), Orange (10-Yr Avg)
var contrastColors = { 
  0: {color: '#FF2A2A'}, 
  1: {color: '#2A75FF'}, 
  2: {color: '#FFAA00', lineDashStyle: [4, 4]} 
};

// Chart 1: The 3-Part Rainfall Comparison
var rainChart = ui.Chart.image.series({
  imageCollection: combinedRainfall.select(['A_Rainfall_2016', 'B_Rainfall_2024', 'C_10Yr_Normalized']),
  region: basin1km,
  reducer: ee.Reducer.mean(),
  scale: 1000,
  xProperty: 'month'
})
.setSeriesNames(['2016 Rainfall', '2024 Rainfall', '10-Year Normalized (2015-2024)'])
.setOptions({
  title: 'Lonar Crater Basin: Monthly Rainfall Comparison',
  hAxis: { title: 'Month', ticks: monthTicks },
  vAxis: { title: 'Total Precipitation ( mm )' },
  lineWidth: 2, pointSize: 4,
  series: contrastColors
});
print(rainChart);

// Chart 2: Rainwater Accumulation Volume for 1 km Basin (3 Lines)
var accumulation1kmChart = ui.Chart.image.series({
  imageCollection: combinedRainfall.select(['Acc_1km_2016', 'Acc_1km_2024', 'Acc_1km_10Yr']),
  region: basin1km,
  reducer: ee.Reducer.mean(),
  scale: 1000,
  xProperty: 'month'
})
.setSeriesNames(['2016 Accumulation', '2024 Accumulation', '10-Year Normalized Accumulation'])
.setOptions({
  title: 'Direct Rainwater Accumulation in 1 km Basin',
  hAxis: { title: 'Month', ticks: monthTicks },
  vAxis: { title: 'Water Volume ( cubic meters )' },
  lineWidth: 2, pointSize: 4,
  series: contrastColors
});
print(accumulation1kmChart);

// Chart 3: Rainwater Accumulation Volume for 50 km Basin (3 Lines)
var accumulation50kmChart = ui.Chart.image.series({
  imageCollection: combinedRainfall.select(['Acc_50km_2016', 'Acc_50km_2024', 'Acc_50km_10Yr']),
  region: basin50km,
  reducer: ee.Reducer.mean(),
  scale: 5000, // Increased scale for larger region to prevent computation limits
  xProperty: 'month'
})
.setSeriesNames(['2016 Accumulation', '2024 Accumulation', '10-Year Normalized Accumulation'])
.setOptions({
  title: 'Direct Rainwater Accumulation in 50 km Basin',
  hAxis: { title: 'Month', ticks: monthTicks },
  vAxis: { title: 'Water Volume ( cubic meters )' },
  lineWidth: 2, pointSize: 4,
  series: contrastColors
});
print(accumulation50kmChart);
