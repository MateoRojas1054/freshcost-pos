import { CopCurrencyPipe } from './cop-currency.pipe';

describe('CopCurrencyPipe', () => {
  const pipe = new CopCurrencyPipe();

  it('formats COP integers with Colombian dot thousands separator', () => {
    expect(pipe.transform(1200000)).toBe('$ 1.200.000');
    expect(pipe.transform('4500.00')).toBe('$ 4.500');
  });

  it('formats signed discrepancies cleanly', () => {
    expect(pipe.transform(50000, true)).toBe('+$ 50.000');
    expect(pipe.transform(-50000, true)).toBe('-$ 50.000');
  });

  it('returns em-dash for empty values', () => {
    expect(pipe.transform(null)).toBe('—');
    expect(pipe.transform('')).toBe('—');
  });
});
