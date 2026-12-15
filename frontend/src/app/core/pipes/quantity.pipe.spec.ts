import { QuantityPipe } from './quantity.pipe';

describe('QuantityPipe', () => {
  const pipe = new QuantityPipe();

  it('strips trailing decimal zeros from whole-number quantities', () => {
    expect(pipe.transform('5.000')).toBe('5');
    expect(pipe.transform('40.000')).toBe('40');
    expect(pipe.transform(12)).toBe('12');
  });

  it('preserves meaningful decimal precision without trailing zeros', () => {
    expect(pipe.transform('1.500')).toBe('1.5');
    expect(pipe.transform('0.250')).toBe('0.25');
    expect(pipe.transform('2.375')).toBe('2.375');
  });

  it('handles zero and empty values cleanly', () => {
    expect(pipe.transform(0)).toBe('0');
    expect(pipe.transform('0.000')).toBe('0');
    expect(pipe.transform(null)).toBe('0');
    expect(pipe.transform(undefined)).toBe('0');
  });
});
