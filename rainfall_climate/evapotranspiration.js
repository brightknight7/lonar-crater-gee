// ==============================================================================
// 2. EVAPOTRANSPIRATION (AET) - TerraClimate Data (Fixed for Data Availability)
// ==============================================================================

// Define the geometry and months explicitly so this block runs independently
var lonarCenter = ee.Geometry.Point([76.5080, 19.9766]);
var craterBasin = lonarCenter.buffer(1000); // 1 km immediate crater basin
var months = ee.List.sequence(1, 12);

var terraclimate = ee.ImageCollection('IDAHO_EPSCOR/TERRACLIMATE')
                     .filterBounds(craterBasin)
                     .select('aet'); // Actual Evapotranspiration

// Function to extract ET for a specific year
var getYearlyET = function(year, seriesName) {
  var startDate = ee.Date.fromYMD(year, 1, 1);
  var endDate = ee.Date.fromYMD(year, 12, 31);
  var yearlyET = terraclimate.filterDate(startDate, endDate);
  
  return ee.ImageCollection.fromImages(months.map(function(m) {
    var filtered = yearlyET.filter(ee.Filter.calendarRange(m, m, 'month'));
    
    // Failsafe: if data is missing for a month, return 0
    var monthlyET = ee.Image(ee.Algorithms.If(
      filtered.size().gt(0),
      filtered.first().multiply(0.1), // TerraClimate AET has a scale factor of 0.1
      ee.Image.constant(0)
    )).rename(seriesName).set('month', m);
    
    return monthlyET;
  }));
};

var et2016 = getYearlyET(2016, 'ET_2016');
// FIX: Changed to 2024 because TerraClimate 2025 data is currently incomplete in GEE
var et2024 = getYearlyET(2024, 'ET_2024'); 

// Combine ET bands
var combinedET = ee.ImageCollection.fromImages(months.map(function(m) {
  var e16 = et2016.filter(ee.Filter.eq('month', m)).first();
  var e24 = et2024.filter(ee.Filter.eq('month', m)).first();
  return e16.addBands(e24).set('month', m);
}));

var etChart = ui.Chart.image.series({
  imageCollection: combinedET,
  region: craterBasin,
  reducer: ee.Reducer.mean(),
  scale: 4000, // TerraClimate resolution is ~4 km
  xProperty: 'month'
})
.setSeriesNames(['2016 Evapotranspiration', '2024 Evapotranspiration'])
.setOptions({
  title: 'Lonar Crater Basin: Actual Evapotranspiration (AET)',
  hAxis: { 
    title: 'Month', 
    ticks: [{v:1, f:'Jan'}, {v:2, f:'Feb'}, {v:3, f:'Mar'}, {v:4, f:'Apr'}, {v:5, f:'May'}, {v:6, f:'Jun'}, {v:7, f:'Jul'}, {v:8, f:'Aug'}, {v:9, f:'Sep'}, {v:10, f:'Oct'}, {v:11, f:'Nov'}, {v:12, f:'Dec'}] 
  },
  vAxis: { title: 'Evapotranspiration (mm)' },
  lineWidth: 2, pointSize: 4,
  // Using contrasting colors: Blue (#1f78b4) for 2016 and Red (#e31a1c) for 2024
  series: { 0: {color: '#1f78b4'}, 1: {color: '#e31a1c'} } 
});

print(etChart);
