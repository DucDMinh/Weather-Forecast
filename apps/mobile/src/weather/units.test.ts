import {
  beaufortForce,
  convertPrecipitation,
  convertPressure,
  convertTemperature,
  convertVisibility,
  convertWindSpeed,
  roundForDisplay,
} from './units';

// Display rounding rule under test (mirrors the header of units.ts):
//   temperature → integer · precipitation mm 1 dp / in 2 dp · wind km/h, mph, knots integer,
//   m/s 1 dp, beaufort force · pressure hPa, mbar, mmHg integer / inHg 2 dp · visibility 1 dp.

describe('roundForDisplay', () => {
  it('rounds half up and never returns -0', () => {
    expect(roundForDisplay(2.5, 0)).toBe(3);
    expect(roundForDisplay(1.25, 1)).toBe(1.3);
    expect(Object.is(roundForDisplay(-0.4, 0), 0)).toBe(true);
  });
});

describe('convertTemperature (°C payload)', () => {
  it('keeps °C as a whole number', () => {
    expect(convertTemperature(21.6, 'C')).toBe(22);
    expect(convertTemperature(-3.4, 'C')).toBe(-3);
  });

  it('converts to °F as a whole number', () => {
    expect(convertTemperature(0, 'F')).toBe(32);
    expect(convertTemperature(100, 'F')).toBe(212);
    expect(convertTemperature(-40, 'F')).toBe(-40);
    expect(convertTemperature(21.6, 'F')).toBe(71); // 70.88
  });

  it('shows 0 instead of -0 just below zero', () => {
    expect(Object.is(convertTemperature(-0.3, 'C'), 0)).toBe(true);
  });
});

describe('convertPrecipitation (mm payload)', () => {
  it('keeps mm with 1 decimal', () => {
    expect(convertPrecipitation(2.36, 'mm')).toBe(2.4);
  });

  it('converts to inches with 2 decimals', () => {
    expect(convertPrecipitation(25.4, 'in')).toBe(1);
    expect(convertPrecipitation(10, 'in')).toBe(0.39);
  });
});

describe('convertWindSpeed (m/s payload)', () => {
  it('converts to km/h as a whole number', () => {
    expect(convertWindSpeed(10, 'km/h')).toBe(36);
    expect(convertWindSpeed(3.3, 'km/h')).toBe(12); // 11.88
  });

  it('keeps m/s with 1 decimal', () => {
    expect(convertWindSpeed(3.26, 'm/s')).toBe(3.3);
  });

  it('converts to mph as a whole number', () => {
    expect(convertWindSpeed(10, 'mph')).toBe(22); // 22.37
    expect(convertWindSpeed(0.44704, 'mph')).toBe(1);
  });

  it('converts to knots as a whole number', () => {
    expect(convertWindSpeed(10, 'knots')).toBe(19); // 19.44
    expect(convertWindSpeed(1852 / 3600, 'knots')).toBe(1);
  });

  it('returns the Beaufort force for beaufort', () => {
    expect(convertWindSpeed(10, 'beaufort')).toBe(5);
  });
});

describe('beaufortForce (WMO thresholds, m/s)', () => {
  // [lowest m/s of the force, highest m/s still in the force, force]
  const table: [number, number, number][] = [
    [0, 0.29, 0],
    [0.3, 1.59, 1],
    [1.6, 3.39, 2],
    [3.4, 5.49, 3],
    [5.5, 7.99, 4],
    [8.0, 10.79, 5],
    [10.8, 13.89, 6],
    [13.9, 17.19, 7],
    [17.2, 20.79, 8],
    [20.8, 24.49, 9],
    [24.5, 28.49, 10],
    [28.5, 32.69, 11],
    [32.7, 60, 12],
  ];

  it.each(table)('%p–%p m/s is force %p', (low, high, force) => {
    expect(beaufortForce(low)).toBe(force);
    expect(beaufortForce(high)).toBe(force);
  });
});

describe('convertPressure (hPa payload)', () => {
  it('keeps hPa and mbar (same scale) as whole numbers', () => {
    expect(convertPressure(1013.4, 'hPa')).toBe(1013);
    expect(convertPressure(1013.6, 'mbar')).toBe(1014);
  });

  it('converts to inHg with 2 decimals', () => {
    expect(convertPressure(1013.25, 'inHg')).toBe(29.92);
  });

  it('converts to mmHg as a whole number', () => {
    expect(convertPressure(1013.25, 'mmHg')).toBe(760);
  });
});

describe('convertVisibility (metres payload)', () => {
  it('converts to km with 1 decimal', () => {
    expect(convertVisibility(10000, 'km')).toBe(10);
    expect(convertVisibility(2350, 'km')).toBe(2.4);
  });

  it('converts to miles with 1 decimal', () => {
    expect(convertVisibility(1609.344, 'mi')).toBe(1);
    expect(convertVisibility(10000, 'mi')).toBe(6.2);
  });
});
