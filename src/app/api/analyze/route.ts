import { NextRequest, NextResponse } from 'next/server';
import { runAnalysis, parseBomFromJson } from '@/lib/analyzer';
import deviceLibraryJson from '@/lib/di_device_library.json';
import type { BomData } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { bom, projectOverrides } = body;

    if (!bom) {
      return NextResponse.json({ error: 'bom is required' }, { status: 400 });
    }

    const bomData: BomData = parseBomFromJson(bom);
    const library = deviceLibraryJson as unknown as Parameters<typeof runAnalysis>[1]["library"];

    const result = runAnalysis(bomData, {
      library,
      projectOverrides: projectOverrides || {},
    });

    return NextResponse.json({ data: result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Analysis failed';
    console.error('Analysis error:', err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
