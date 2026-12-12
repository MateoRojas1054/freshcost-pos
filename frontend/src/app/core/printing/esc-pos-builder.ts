import {
  BillingCycleSummary,
  DailyOrderDto,
  ReconciliationSummary,
} from '../models/domain.models';

export type ThermalColumns = 48 | 42;
export type ThermalEncoding = 'CP850' | 'Windows-1252';
export type ThermalCutMode = 'partial' | 'full';

export interface ThermalTicketOptions {
  columns: ThermalColumns;
  encoding: ThermalEncoding;
  printLogo: boolean;
  cutMode: ThermalCutMode;
  logoBase64?: string | null;
  printedBy?: string | null;
  printedAt?: Date;
}

export interface QzRawImageItem {
  type: 'raw';
  format: 'image';
  flavor: 'base64';
  data: string;
  options: {
    language: 'ESCPOS';
    dotDensity: 'double';
  };
}

export type QzRawPayloadItem = string | QzRawImageItem;

export const ESC_POS = {
  INIT: '\x1B\x40',
  CODEPAGE_CP850: '\x1B\x74\x02',
  CODEPAGE_WPC1252: '\x1B\x74\x10',
  ALIGN_LEFT: '\x1B\x61\x00',
  ALIGN_CENTER: '\x1B\x61\x01',
  ALIGN_RIGHT: '\x1B\x61\x02',
  BOLD_ON: '\x1B\x45\x01',
  BOLD_OFF: '\x1B\x45\x00',
  DOUBLE_HEIGHT_ON: '\x1D\x21\x01',
  NORMAL_SIZE: '\x1D\x21\x00',
  CUT_PARTIAL: '\x1D\x56\x42\x03',
  CUT_FULL: '\x1D\x56\x00',
  LF: '\x0A',
} as const;

export function truncateText(value: string, maxLen: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (maxLen <= 0) return '';
  if (clean.length <= maxLen) return clean;
  if (maxLen <= 1) return clean.slice(0, maxLen);
  return clean.slice(0, maxLen - 1) + '.';
}

export function padTwoCols(left: string, right: string, width: number): string {
  const cleanRight = truncateText(right, Math.max(1, width - 2));
  const maxLeft = Math.max(0, width - cleanRight.length - 1);
  const cleanLeft = truncateText(left, maxLeft);
  const spaces = Math.max(1, width - cleanLeft.length - cleanRight.length);
  return `${cleanLeft}${' '.repeat(spaces)}${cleanRight}`.slice(0, width);
}

export function wrapText(text: string, width: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (word.length > width) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += width) {
        lines.push(word.slice(i, i + width));
      }
      continue;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= width) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }

  if (current) {
    lines.push(current);
  }
  return lines;
}

export function formatCopPlain(value: number | string | null | undefined, signed = false): string {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return '$ 0';
  const rounded = Math.round(numeric);
  const absFormatted = Math.abs(rounded).toLocaleString('es-CO');
  if (rounded < 0) return `-$ ${absFormatted}`;
  if (signed && rounded > 0) return `+$ ${absFormatted}`;
  return `$ ${absFormatted}`;
}

export function formatCopCell(value: number | string | null | undefined): string {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return '0';
  return Math.round(numeric).toLocaleString('es-CO');
}

export function formatQuantity(value: number | string | null | undefined): string {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return '0';
  return Number(numeric.toFixed(3)).toString();
}

export function formatBogotaDateTime(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
}

function abbreviateUnit(unit: string, maxLen: number): string {
  const clean = unit.trim().toLowerCase();
  if (clean.length <= maxLen) return clean;
  if (clean === 'mazo' && maxLen >= 3) return 'mzo';
  if (clean === 'bulto' && maxLen >= 3) return 'blt';
  if (clean === 'unidad' && maxLen >= 3) return 'und';
  if (clean === 'atado' && maxLen >= 3) return 'atd';
  if (clean === 'libra' && maxLen >= 2) return 'lb';
  return clean.slice(0, maxLen);
}

function buildHeaderBlock(subtitle: string, opts: ThermalTicketOptions): QzRawPayloadItem[] {
  const items: QzRawPayloadItem[] = [
    ESC_POS.INIT,
    opts.encoding === 'CP850' ? ESC_POS.CODEPAGE_CP850 : ESC_POS.CODEPAGE_WPC1252,
    ESC_POS.ALIGN_CENTER,
  ];

  if (opts.printLogo && opts.logoBase64) {
    items.push({
      type: 'raw',
      format: 'image',
      flavor: 'base64',
      data: opts.logoBase64,
      options: {
        language: 'ESCPOS',
        dotDensity: 'double',
      },
    });
    items.push(ESC_POS.LF);
  }

  items.push(
    `${ESC_POS.BOLD_ON}${ESC_POS.DOUBLE_HEIGHT_ON}${truncateText('FRESHCOST · CONTROL DE INSUMOS', opts.columns)}${ESC_POS.LF}`,
    `${ESC_POS.NORMAL_SIZE}${truncateText(subtitle, opts.columns)}${ESC_POS.LF}${ESC_POS.BOLD_OFF}`,
    ESC_POS.ALIGN_LEFT,
    `${'-'.repeat(opts.columns)}${ESC_POS.LF}`,
  );

  return items;
}

function buildSignatureAndCut(leftLabel: string, rightLabel: string, footerNote: string, opts: ThermalTicketOptions): string[] {
  const w = opts.columns;
  const sigLineLen = w === 48 ? 20 : 17;
  const labels = padTwoCols(leftLabel, rightLabel, w);
  const underlines = padTwoCols('_'.repeat(sigLineLen), '_'.repeat(sigLineLen), w);
  const cut = opts.cutMode === 'full' ? ESC_POS.CUT_FULL : ESC_POS.CUT_PARTIAL;

  return [
    `${ESC_POS.LF}`,
    `${labels}${ESC_POS.LF}`,
    `${ESC_POS.LF}${ESC_POS.LF}`,
    `${underlines}${ESC_POS.LF}`,
    `${ESC_POS.LF}`,
    ESC_POS.ALIGN_CENTER,
    `${truncateText(footerNote, w)}${ESC_POS.LF}`,
    `${ESC_POS.LF}${ESC_POS.LF}${ESC_POS.LF}${ESC_POS.LF}`,
    ESC_POS.ALIGN_LEFT,
    cut,
  ];
}

function statusLabel(status: string): string {
  if (status === 'paid') return 'PAGADO';
  if (status === 'closed') return 'EN CORTE';
  return 'ABIERTO';
}

export function buildReconciliationTicket(
  summary: ReconciliationSummary,
  supplierBilledOverride: number | null,
  notesOverride: string | null,
  opts: ThermalTicketOptions,
): QzRawPayloadItem[] {
  const w = opts.columns;
  const sepDash = `${'-'.repeat(w)}${ESC_POS.LF}`;
  const sepEq = `${'='.repeat(w)}${ESC_POS.LF}`;

  const cols =
    w === 48
      ? { name: 18, qty: 9, price: 8, sub: 10 }
      : { name: 14, qty: 8, price: 7, sub: 10 };

  const items: QzRawPayloadItem[] = [...buildHeaderBlock('CONCILIACION SEMANAL DE VERDURAS', opts)];

  const cycleRange = `${summary.cycle.starts_on} a ${summary.cycle.ends_on}`;
  items.push(
    `${padTwoCols('Ciclo:', cycleRange, w)}${ESC_POS.LF}`,
    `${padTwoCols(`Pago: Dom ${summary.cycle.payment_due_on}`, `Est: ${statusLabel(summary.cycle.status)}`, w)}${ESC_POS.LF}`,
    `${truncateText(`${summary.cycle.orders_count} entregas · ${summary.cycle.days_count} dias · ${summary.cycle.vegetables_count} verduras`, w)}${ESC_POS.LF}`,
    `${padTwoCols(`Imp: ${formatBogotaDateTime(opts.printedAt)}`, opts.printedBy ? `Por: ${opts.printedBy}` : '', w)}${ESC_POS.LF}`,
    sepEq,
  );

  const tableHeader = `${'VERDURA'.padEnd(cols.name)} ${'CANT'.padStart(cols.qty)} ${'P.UNIT'.padStart(cols.price)} ${'SUBTOTAL'.padStart(cols.sub)}`;
  items.push(`${ESC_POS.BOLD_ON}${tableHeader.slice(0, w)}${ESC_POS.LF}${ESC_POS.BOLD_OFF}`, sepDash);

  let anyOverride = false;
  for (const row of summary.by_vegetable) {
    if (row.has_price_override) anyOverride = true;
    const rawName = row.has_price_override ? `${row.name}*` : row.name;
    const nameCell = truncateText(rawName, cols.name).padEnd(cols.name);
    const qtyNum = formatQuantity(row.total_quantity);
    const unitShort = abbreviateUnit(row.unit, 3);
    const qtyUnitCell = truncateText(`${qtyNum} ${unitShort}`, cols.qty).padStart(cols.qty);
    const priceCell = truncateText(formatCopCell(row.weekly_price), cols.price).padStart(cols.price);
    const subCell = truncateText(formatCopCell(row.subtotal), cols.sub).padStart(cols.sub);
    items.push(`${nameCell} ${qtyUnitCell} ${priceCell} ${subCell}${ESC_POS.LF}`);
  }

  if (anyOverride) {
    items.push(sepDash, `${truncateText('* Incluye ajuste puntual de precio en el ciclo', w)}${ESC_POS.LF}`);
  }

  const calculatedTotal = Number(summary.cycle.calculated_total);
  const billed =
    supplierBilledOverride !== null && Number.isFinite(supplierBilledOverride)
      ? supplierBilledOverride
      : summary.cycle.supplier_billed_amount !== null
        ? Number(summary.cycle.supplier_billed_amount)
        : null;

  items.push(
    sepEq,
    `${ESC_POS.BOLD_ON}${padTwoCols('TOTAL CALCULADO APP:', formatCopPlain(calculatedTotal), w)}${ESC_POS.LF}${ESC_POS.BOLD_OFF}`,
  );

  if (billed !== null && Number.isFinite(billed)) {
    const diff = Math.round((billed - calculatedTotal) * 100) / 100;
    items.push(`${padTwoCols('COBRO PROVEEDOR:', formatCopPlain(billed), w)}${ESC_POS.LF}`);
    if (Math.abs(diff) < 0.005) {
      items.push(`${ESC_POS.BOLD_ON}${padTwoCols('ESTADO CUADRE:', 'CUADRADO ($ 0)', w)}${ESC_POS.LF}${ESC_POS.BOLD_OFF}`);
    } else {
      items.push(`${ESC_POS.BOLD_ON}${padTwoCols('DIFERENCIA (DESCUADRE):', formatCopPlain(diff, true), w)}${ESC_POS.LF}${ESC_POS.BOLD_OFF}`);
    }
  } else {
    items.push(`${padTwoCols('COBRO PROVEEDOR:', '(Sin registrar)', w)}${ESC_POS.LF}`);
  }

  const note = (notesOverride ?? summary.cycle.reconciliation_notes ?? '').trim();
  if (note) {
    items.push(sepDash);
    for (const line of wrapText(`Nota: ${note}`, w)) {
      items.push(`${line}${ESC_POS.LF}`);
    }
  }

  items.push(sepDash);
  items.push(...buildSignatureAndCut('Recibi conforme:', 'Proveedor:', 'Control de Costos - FreshCost', opts));

  return items;
}

/**
 * Builds an 80mm thermal delivery receipt strictly WITHOUT prices or monetary totals
 * (identical behavior for both Admin and Operator roles).
 */
export function buildDailyOrderTicket(
  order: DailyOrderDto,
  cycle: BillingCycleSummary | null,
  opts: ThermalTicketOptions,
): QzRawPayloadItem[] {
  const w = opts.columns;
  const sepDash = `${'-'.repeat(w)}${ESC_POS.LF}`;
  const sepEq = `${'='.repeat(w)}${ESC_POS.LF}`;

  const cols =
    w === 48
      ? { name: 28, qty: 9, unit: 9 }
      : { name: 22, qty: 9, unit: 9 };

  const items: QzRawPayloadItem[] = [...buildHeaderBlock('COMPROBANTE DE ENTREGA DIARIA', opts)];

  items.push(
    `${padTwoCols(`Entrega: #${order.id}`, `Fecha: ${order.order_date}`, w)}${ESC_POS.LF}`,
  );
  if (cycle) {
    items.push(`${padTwoCols('Ciclo:', `${cycle.starts_on} a ${cycle.ends_on}`, w)}${ESC_POS.LF}`);
  }
  items.push(
    `${padTwoCols(`Registro: ${order.recorded_by ?? 'Cocina'}`, `Imp: ${formatBogotaDateTime(opts.printedAt)}`, w)}${ESC_POS.LF}`,
  );

  if (order.notes && order.notes.trim()) {
    for (const line of wrapText(`Nota: ${order.notes}`, w)) {
      items.push(`${line}${ESC_POS.LF}`);
    }
  }

  items.push(sepEq);
  const tableHeader = `${'VERDURA'.padEnd(cols.name)} ${'CANTIDAD'.padStart(cols.qty)} ${'UNIDAD'.padStart(cols.unit)}`;
  items.push(`${ESC_POS.BOLD_ON}${tableHeader.slice(0, w)}${ESC_POS.LF}${ESC_POS.BOLD_OFF}`, sepDash);

  for (const row of order.items) {
    const nameCell = truncateText(row.vegetable_name, cols.name).padEnd(cols.name);
    const qtyCell = truncateText(formatQuantity(row.quantity), cols.qty).padStart(cols.qty);
    const unitCell = truncateText(row.unit, cols.unit).padStart(cols.unit);
    items.push(`${nameCell} ${qtyCell} ${unitCell}${ESC_POS.LF}`);
  }

  items.push(
    sepDash,
    `${ESC_POS.BOLD_ON}${padTwoCols('Total referencias recibidas:', String(order.items.length), w)}${ESC_POS.LF}${ESC_POS.BOLD_OFF}`,
    sepEq,
  );

  items.push(...buildSignatureAndCut('Recibio en cocina:', 'Entrego proveedor:', 'Solo cantidades - Sin valores monetarios', opts));

  return items;
}

export function buildTestTicket(opts: ThermalTicketOptions): QzRawPayloadItem[] {
  const w = opts.columns;
  const sepDash = `${'-'.repeat(w)}${ESC_POS.LF}`;
  const ruler = Array.from({ length: w }, (_, idx) => String((idx + 1) % 10)).join('');
  const cut = opts.cutMode === 'full' ? ESC_POS.CUT_FULL : ESC_POS.CUT_PARTIAL;

  return [
    ...buildHeaderBlock('PRUEBA DE IMPRESORA TERMICA 3nStar RPT004', opts),
    `${padTwoCols('Ancho papel:', `${w} columnas (80 mm)`, w)}${ESC_POS.LF}`,
    `${padTwoCols('Codificacion:', opts.encoding, w)}${ESC_POS.LF}`,
    `${padTwoCols('Corte auto:', opts.cutMode === 'full' ? 'Total' : 'Parcial', w)}${ESC_POS.LF}`,
    `${padTwoCols('Fecha prueba:', formatBogotaDateTime(opts.printedAt), w)}${ESC_POS.LF}`,
    sepDash,
    `${truncateText('Regla de ancho (debe caber en 1 sola linea):', w)}${ESC_POS.LF}`,
    `${ruler}${ESC_POS.LF}`,
    sepDash,
    `${truncateText('Acentos: á é í ó ú ñ Ñ ¿ ¡ COP $ 1.250', w)}${ESC_POS.LF}`,
    sepDash,
    ESC_POS.ALIGN_CENTER,
    `${truncateText('Prueba exitosa - FreshCost POS', w)}${ESC_POS.LF}`,
    `${ESC_POS.LF}${ESC_POS.LF}${ESC_POS.LF}${ESC_POS.LF}`,
    ESC_POS.ALIGN_LEFT,
    cut,
  ];
}
