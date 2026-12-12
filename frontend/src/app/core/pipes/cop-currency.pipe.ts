import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'copCurrency',
})
export class CopCurrencyPipe implements PipeTransform {
  transform(value: string | number | null | undefined, showPlus = false): string {
    if (value === null || value === undefined || value === '') {
      return '—';
    }
    const num = typeof value === 'string' ? Number(value) : value;
    if (Number.isNaN(num)) {
      return '—';
    }
    const abs = Math.round(Math.abs(num));
    const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    if (num < 0) {
      return `-$ ${formatted}`;
    }
    if (showPlus && num > 0) {
      return `+$ ${formatted}`;
    }
    return `$ ${formatted}`;
  }
}
