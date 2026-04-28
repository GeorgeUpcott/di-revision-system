import { NextRequest, NextResponse } from 'next/server';
import { parseBomFromJson, parseBomFromCsv, parseBomFromXlsx } from '@/lib/analyzer';
import type { BomData } from '@/lib/types';

export const runtime = 'nodejs';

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
      const parsed = JSON.parse(text);
      bomData = parseBomFromJson(parsed);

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

    const itemCount = bomData.bill_of_materials?.length ?? 0;
    if (itemCount === 0) {
      return NextResponse.json(
        { error: 'No BOM items found in file. Check column headers: description, part_number/pn, quantity/qty, room (optional)' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      data: bomData,
      meta: {
        filename: file.name,
        item_count: itemCount,
        has_rooms: bomData.bill_of_materials?.some(i => i.room) ?? false,
        client: bomData.metadata?.client_name || bomData.metadata?.client || '',
        project: bomData.metadata?.project_name || '',
        job_ref: bomData.metadata?.job_ref || '',
      },
    });

  } catch (err) {
    const message = err instanceof Error ? err.message : 'Parse failed';
    console.error('BOM parse error:', err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
