/**
 * analyzer.ts
 *
 * Wraps the original di_project_analyzer.js and di_connection_rules.js
 * UMD/CommonJS modules into a clean TypeScript API.
 */

import type { BomData, AnalysisResult, DeviceLibrary } from './types';

// Direct relative require — Turbopack resolves these at build time
// eslint-disable-next-line @typescript-eslint/no-require-imports
const DIAnalyzer = require('./project_analyzer_raw.js') as {
  analyzeProject: (bom: BomData, opts: unknown) => AnalysisResult;
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const DIRules = require('./connection_rules_raw.js') as unknown[];

export interface RunAnalysisOptions {
  library: DeviceLibrary;
  projectOverrides?: {
    client?: string;
    project_name?: string;
    job_ref?: string;
    revision?: string;
  };
  defaultRoom?: string;
}

export function runAnalysis(bom: BomData, options: RunAnalysisOptions): AnalysisResult {
  return DIAnalyzer.analyzeProject(bom, {
    library: options.library,
    rules: DIRules,
    projectOverrides: options.projectOverrides,
    defaultRoom: options.defaultRoom,
  });
}

export function parseBomFromJson(raw: unknown): BomData {
  if (!raw) throw new Error('Empty BOM');
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    if (obj.bill_of_materials || obj.items || obj.rooms || obj.archetype) return obj as BomData;
  }
  if (Array.isArray(raw)) return { metadata: {}, bill_of_materials: raw as BomData['bill_of_materials'] };
  throw new Error('Unrecognised BOM format');
}

export function parseBomFromCsv(csvText: string): BomData {
  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length < 2) throw new Error('CSV needs a header row and at least one data row');
  const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));

  function findCol(patterns: RegExp[]): string {
    for (const p of patterns) { const h = headers.find(h => p.test(h)); if (h) return h; }
    return '';
  }

  const descCol  = findCol([/^description$/i, /^desc$/i, /^item/i, /^name/i]) || headers[0];
  const pnCol    = findCol([/^part.?number/i, /^part.?no/i, /^pn$/i, /^sku$/i, /^model/i]);
  const qtyCol   = findCol([/^quantity$/i, /^qty$/i, /^count$/i]);
  const roomCol  = findCol([/^room/i, /^space/i, /^location/i]);

  const rows = lines.slice(1).map(line => {
    const vals = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = vals[i] ?? ''; });
    return row;
  });

  const items = rows
    .filter(r => r[descCol]?.trim())
    .map(r => ({
      description: r[descCol] || '',
      part_number: pnCol ? (r[pnCol] || '') : '',
      quantity: qtyCol ? (parseInt(r[qtyCol], 10) || 1) : 1,
      room: roomCol ? (r[roomCol] || undefined) : undefined,
    }));

  const metaRow = rows.find(r => r['client'] || r['client_name'] || r['project'] || r['job_ref']);

  return {
    metadata: {
      client_name: metaRow?.['client'] || metaRow?.['client_name'] || '',
      project_name: metaRow?.['project'] || metaRow?.['project_name'] || '',
      job_ref: metaRow?.['job_ref'] || '',
    },
    bill_of_materials: items,
  };
}

export async function parseBomFromXlsx(buffer: Buffer): Promise<BomData> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const XLSX = require('xlsx') as typeof import('xlsx');
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error('XLSX file has no sheets');
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, string>>(sheet, { defval: '' });
  if (!rows.length) throw new Error('XLSX sheet is empty');

  const headers = Object.keys(rows[0]);
  function findCol(patterns: RegExp[]): string {
    for (const p of patterns) { const h = headers.find(h => p.test(h)); if (h) return h; }
    return '';
  }
  const descCol  = findCol([/^description$/i, /^desc$/i, /^item/i, /^name/i]) || headers[0];
  const pnCol    = findCol([/^part.?number/i, /^part.?no/i, /^pn$/i, /^sku$/i, /^model/i]);
  const qtyCol   = findCol([/^quantity$/i, /^qty$/i, /^count$/i]);
  const roomCol  = findCol([/^room/i, /^space/i, /^location/i]);

  const items = rows.filter(r => r[descCol]?.trim()).map(r => ({
    description: String(r[descCol] || ''),
    part_number: pnCol ? String(r[pnCol] || '') : '',
    quantity: qtyCol ? (parseInt(String(r[qtyCol]), 10) || 1) : 1,
    room: roomCol ? (String(r[roomCol] || '') || undefined) : undefined,
  }));

  const metaRow = rows.find(r => r['client'] || r['client_name'] || r['project'] || r['job_ref']);
  return {
    metadata: {
      client_name: metaRow?.['client'] || metaRow?.['client_name'] || '',
      project_name: metaRow?.['project'] || metaRow?.['project_name'] || '',
      job_ref: metaRow?.['job_ref'] || '',
    },
    bill_of_materials: items,
  };
}
