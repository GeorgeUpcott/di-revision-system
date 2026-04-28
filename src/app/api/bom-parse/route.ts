import { NextRequest, NextResponse } from 'next/server';
import { parseBomFromCsv, parseBomFromXlsx } from '@/lib/analyzer';
import type { BomData } from '@/lib/types';

export const runtime = 'nodejs';

function countBomItems(raw: unknown): number {
  if (!raw) return 0;
  if (Array.isArray(raw)) return raw.length;
  const obj = raw as Record<string, unknown>;
  if (Array.isArray(obj.bill_of_materials)) return (obj.bill_of_materials as unknown[]).length;
  if (Array.isArray(obj.items)) return (obj.items as unknown[]).length;
  if (Array.isArray(obj.bom)) {
    const main = (obj.bom as unknown[]).length;
    const byod = Array.isArray(obj.byod_items) ? (obj.byod_items as unknown[]).length : 0;
    return main + byod;
  }
  if (Array.isArray(obj.rooms)) {
    return (obj.rooms as Record<string, unknown>[]).reduce((sum, r) => {
      return sum + (Array.isArray(r.bom) ? (r.bom as unknown[]).length : 0);
    }, 0);
  }
  return 0;
}

function extractMeta(raw: unknown): { client: string; project: string; job_ref: string } {
  const blank = { client: '', project: '', job_ref: '' };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return blank;
  const obj = raw as Record<string, unknown>;
  if (obj.metadata && typeof obj.metadata === 'object') {
    const m = obj.metadata as Record<string, string>;
    return {
      client: m.client_name || m.client || '',
      project: m.project_name || '',
      job_ref: m.job_ref || m.quote_ref || '',
    };
  }
  return {
    client: '',
    project: String(obj.archetype_name || obj.archetype || ''),
    job_ref: String(obj.archetype || ''),
  };
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    const filename = file.name.toLowerCase();
    let bomData: BomData;

    if (filename.endsWith('.json')) {
      const text = await file.text();
      bomData = JSON.parse(text) as BomData;

    } else if (filename.endsWith('.csv')) {
      const text = await file.text();
      bomData = parseBomFromCsv(text);

    } else if (filename.endsWith('.xlsx') || filename.endsWith('.xls')) {
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      bomData = await parseBomFromXlsx(buffer);

    } else {
      return NextResponse.json(
        { error: 'Unsupported file type. Please upload .json, .csv, or .xlsx' },
        { status: 400 }
      );
    }

    const itemCount = countBomItems(bomData);
    if (itemCount === 0) {
      return NextResponse.json(
        { error: 'No BOM items found. For CSV/XLSX check column headers: description, part_number/pn, quantity/qty, room (optional)' },
        { status: 400 }
      );
    }

    const meta = extractMeta(bomData);

    return NextResponse.json({
      data: bomData,
      meta: {
        filename: file.name,
        item_count: itemCount,
        has_rooms: !!(bomData as Record<string, unknown>).rooms,
        client: meta.client,
        project: meta.project,
        job_ref: meta.job_ref,
      },
    });

  } catch (err) {
    const message = err instanceof Error ? err.message : 'Parse failed';
    console.error('BOM parse error:', err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}