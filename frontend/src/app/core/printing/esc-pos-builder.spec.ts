import { BillingCycleSummary, DailyOrderDto, ReconciliationSummary } from '../models/domain.models';
import {
  buildDailyOrderTicket,
  buildReconciliationTicket,
  buildTestTicket,
  ESC_POS,
  QzRawPayloadItem,
  ThermalTicketOptions,
} from './esc-pos-builder';

function extractTextLines(payload: QzRawPayloadItem[]): string[] {
  const joined = payload
    .filter((item): item is string => typeof item === 'string')
    .join('');

  // Strip ESC/POS control sequences to inspect actual printed characters line-by-line
  const stripped = joined
    .replace(/\x1B\x40/g, '')
    .replace(/\x1B\x74[\x00-\xFF]/g, '')
    .replace(/\x1B\x61[\x00-\x02]/g, '')
    .replace(/\x1B\x45[\x00-\x01]/g, '')
    .replace(/\x1D\x21[\x00-\xFF]/g, '')
    .replace(/\x1D\x56(?:\x42\x03|\x00)/g, '');

  return stripped.split('\x0A');
}

const sampleCycle: BillingCycleSummary = {
  id: 4,
  starts_on: '2026-11-11',
  ends_on: '2026-11-17',
  payment_due_on: '2026-11-22',
  status: 'closed',
  orders_count: 6,
};

const sampleReconciliation: ReconciliationSummary = {
  cycle: {
    id: 4,
    starts_on: '2026-11-11',
    ends_on: '2026-11-17',
    payment_due_on: '2026-11-22',
    status: 'paid',
    calculated_total: '1248500.00',
    supplier_billed_amount: '1250000.00',
    difference: '1500.00',
    reconciliation_notes: 'Ajuste puntual en tomate chonto del jueves por lluvia',
    paid_at: '2026-12-13T10:15:00-05:00',
    orders_count: 6,
    days_count: 5,
    vegetables_count: 3,
  },
  by_vegetable: [
    {
      vegetable_id: 1,
      name: 'Tomate Chonto',
      unit: 'kg',
      category: 'Hortaliza',
      total_quantity: '45.000',
      weekly_price: '3500.00',
      has_price_override: true,
      subtotal: '157500.00',
    },
    {
      vegetable_id: 2,
      name: 'Cebolla Cabezona Blanca Extra',
      unit: 'kg',
      category: 'Bulbo',
      total_quantity: '30.500',
      weekly_price: '2800.00',
      has_price_override: false,
      subtotal: '85400.00',
    },
    {
      vegetable_id: 3,
      name: 'Cilantro Fresco',
      unit: 'mazo',
      category: 'Hierba',
      total_quantity: '20.000',
      weekly_price: '1500.00',
      has_price_override: false,
      subtotal: '30000.00',
    },
  ],
  by_day: [],
};

describe('EscPosBuilder (3nStar RPT004)', () => {
  it.each([48, 42] as const)(
    'buildReconciliationTicket keeps every line within %i columns and includes ESC/POS control sequences',
    (columns) => {
      const opts: ThermalTicketOptions = {
        columns,
        encoding: 'CP850',
        printLogo: true,
        cutMode: 'partial',
        logoBase64: 'FAKEBASE64LOGO',
        printedBy: 'Mateo Admin',
        printedAt: new Date('2026-12-13T15:15:00Z'),
      };

      const payload = buildReconciliationTicket(sampleReconciliation, null, null, opts);
      const rawJoined = payload.filter((i): i is string => typeof i === 'string').join('');

      expect(rawJoined).toContain(ESC_POS.INIT);
      expect(rawJoined).toContain(ESC_POS.CODEPAGE_CP850);
      expect(rawJoined).toContain(ESC_POS.CUT_PARTIAL);
      expect(payload.some((i) => typeof i === 'object' && i.format === 'image' && i.data === 'FAKEBASE64LOGO')).toBe(
        true,
      );
      expect(rawJoined).toContain('DIFERENCIA (DESCUADRE):');
      expect(rawJoined).toContain('* Incluye ajuste puntual de precio');
      expect(rawJoined).toContain('Recibi conforme:');

      const lines = extractTextLines(payload);
      for (const line of lines) {
        expect(line.length).toBeLessThanOrEqual(columns);
      }
    },
  );

  it('buildReconciliationTicket prints CUADRADO ($ 0) when billed matches calculated_total', () => {
    const opts: ThermalTicketOptions = {
      columns: 48,
      encoding: 'Windows-1252',
      printLogo: false,
      cutMode: 'full',
      printedAt: new Date('2026-12-13T15:15:00Z'),
    };

    const payload = buildReconciliationTicket(sampleReconciliation, 1248500, null, opts);
    const rawJoined = payload.filter((i): i is string => typeof i === 'string').join('');

    expect(rawJoined).toContain(ESC_POS.CODEPAGE_WPC1252);
    expect(rawJoined).toContain(ESC_POS.CUT_FULL);
    expect(rawJoined).toContain('CUADRADO ($ 0)');
    expect(payload.some((i) => typeof i === 'object')).toBe(false);
  });

  it('buildDailyOrderTicket NEVER outputs prices or $ symbols even when Admin DTO includes price fields', () => {
    const adminOrderWithPrices: DailyOrderDto = {
      id: 14,
      billing_cycle_id: 4,
      order_date: '2026-12-05',
      notes: 'Entrega manana 7:00 AM',
      recorded_by: 'Mateo Admin',
      created_at: '2026-12-05T12:00:00Z',
      order_total: '259500.00',
      items: [
        {
          id: 1,
          vegetable_id: 1,
          vegetable_name: 'Tomate Chonto',
          unit: 'kg',
          category: 'Hortaliza',
          quantity: '12.500',
          unit_price: '3500.00',
          price_overridden: false,
          line_total: '43750.00',
        },
        {
          id: 2,
          vegetable_id: 3,
          vegetable_name: 'Cilantro',
          unit: 'mazo',
          category: 'Hierba',
          quantity: '5.000',
          unit_price: '9876.00',
          price_overridden: true,
          line_total: '49380.00',
        },
      ],
    };

    const payload = buildDailyOrderTicket(adminOrderWithPrices, sampleCycle, {
      columns: 48,
      encoding: 'CP850',
      printLogo: true,
      cutMode: 'partial',
      logoBase64: 'LOGO',
      printedAt: new Date('2026-12-05T12:42:00Z'),
    });

    const rawJoined = payload.filter((i): i is string => typeof i === 'string').join('');
    expect(rawJoined).not.toContain('$');
    expect(rawJoined).not.toContain('259');
    expect(rawJoined).not.toContain('3.500');
    expect(rawJoined).not.toContain('3500');
    expect(rawJoined).not.toContain('43750');
    expect(rawJoined).not.toContain('9876');
    expect(rawJoined).toContain('Tomate Chonto');
    expect(rawJoined).toContain('12.5');
    expect(rawJoined).toContain('Total referencias recibidas:');
    expect(rawJoined).toContain(ESC_POS.CUT_PARTIAL);

    for (const line of extractTextLines(payload)) {
      expect(line.length).toBeLessThanOrEqual(48);
    }
  });

  it.each([48, 42] as const)('buildTestTicket produces an exact %i-column ruler line', (columns) => {
    const payload = buildTestTicket({
      columns,
      encoding: 'CP850',
      printLogo: false,
      cutMode: 'partial',
      printedAt: new Date('2026-12-10T20:00:00Z'),
    });

    const lines = extractTextLines(payload);
    const ruler = lines.find((l) => l.startsWith('1234567890'));
    expect(ruler).toBeDefined();
    expect(ruler!.length).toBe(columns);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(columns);
    }
  });
});
