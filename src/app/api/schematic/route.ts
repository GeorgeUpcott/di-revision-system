import { NextRequest, NextResponse } from 'next/server';
import type { AnalysisResult } from '@/lib/types';

export const runtime = 'nodejs';

interface SchematicModule {
  renderProject: (project: AnalysisResult, options: { roomName?: string; meta?: Record<string, unknown> }) => string;
  listRooms: (project: AnalysisResult) => string[];
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const DISchematic = require('@/lib/schematic_generator_raw.js') as SchematicModule;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { analysis, room, meta } = body;

    if (!analysis) {
      return NextResponse.json({ error: 'analysis result is required' }, { status: 400 });
    }

    if (!room) {
      const rooms = DISchematic.listRooms(analysis);
      return NextResponse.json({ data: { rooms } });
    }

    const svg = DISchematic.renderProject(analysis, { roomName: room, meta: meta || {} });
    return NextResponse.json({ data: { svg, room } });

  } catch (err) {
    const message = err instanceof Error ? err.message : 'Schematic generation failed';
    console.error('Schematic error:', err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
