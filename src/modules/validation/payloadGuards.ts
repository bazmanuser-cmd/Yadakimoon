export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function isValidEntityId(id: string): boolean {
  return VALID_ID_REGEX.test(id);
}

export function sanitizeExternalUrl(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export interface CsvInventoryRow {
  partName: string;
  brand: string;
  sku: string;
  oemCode: string;
  stockQty: number;
  retailPrice: number;
  wholesalePrice: number;
  originCountry: string;
}

export interface CsvParseResult {
  validRows: CsvInventoryRow[];
  errors: string[];
}

export function parseInventoryCsv(csvText: string): CsvParseResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { validRows: [], errors: ['فایل CSV خالی است.'] };
  }

  const validRows: CsvInventoryRow[] = [];
  const errors: string[] = [];

  const firstLower = lines[0].toLowerCase();
  const startIdx = firstLower.includes('sku') || firstLower.includes('part') || firstLower.includes('نام') ? 1 : 0;

  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 5) {
      errors.push(`ردیف ${i + 1}: حداقل ۵ ستون (نام، برند، SKU، کد OEM، موجودی، قیمت) لازم است.`);
      continue;
    }
    const [partName, brand, sku, oemCode, qtyStr, retailStr, wholesaleStr = '0', originCountry = 'نامشخص'] = cols;
    const stockQty = Number.parseInt(qtyStr, 10);
    const retailPrice = Number.parseFloat(retailStr || '0');
    const wholesalePrice = Number.parseFloat(wholesaleStr || '0');

    if (!partName || partName.length > 160) {
      errors.push(`ردیف ${i + 1}: نام قطعه نامعتبر است.`);
      continue;
    }
    if (!sku || sku.length > 80) {
      errors.push(`ردیف ${i + 1}: کد SKU نامعتبر است.`);
      continue;
    }
    if (!Number.isFinite(stockQty) || stockQty < 0) {
      errors.push(`ردیف ${i + 1}: تعداد موجودی نامعتبر است.`);
      continue;
    }
    if (!Number.isFinite(retailPrice) || retailPrice < 0) {
      errors.push(`ردیف ${i + 1}: قیمت خرده نامعتبر است.`);
      continue;
    }

    validRows.push({
      partName,
      brand: brand || 'متفرقه',
      sku,
      oemCode: oemCode || sku,
      stockQty,
      retailPrice,
      wholesalePrice: Number.isFinite(wholesalePrice) && wholesalePrice >= 0 ? wholesalePrice : retailPrice,
      originCountry,
    });
  }

  return { validRows, errors };
}

export function buildExcelCompatibleCsv(headers: string[], rows: Array<Array<string | number>>): string {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (typeof val === 'string' && /^\s*[=+\-@]/.test(str)) {
      return `'${str.replace(/"/g, '""')}`;
    }
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const headerLine = headers.map(escapeCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCell).join(','));
  return '\uFEFF' + [headerLine, ...bodyLines].join('\r\n');
}
