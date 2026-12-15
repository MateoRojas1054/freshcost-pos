import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'quantity',
})
export class QuantityPipe implements PipeTransform {
  transform(value: string | number | null | undefined): string {
    if (value === null || value === undefined || value === '') {
      return '0';
    }
    const num = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(num)) {
      return '0';
    }
    return Number(num.toFixed(3)).toString();
  }
}
