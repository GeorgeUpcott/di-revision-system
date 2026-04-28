import { NextRequest, NextResponse } from 'next/server';
import { dbSelect, dbUpdate } from '@/lib/supabase';
import type { Project, Revision } from '@/lib/types';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const [projects, revisions] = await Promise.all([
      dbSelect<Project>('projects', { 'id': `eq.${id}` }),
      dbSelect<Revision>('revisions', {
        'project_id': `eq.${id}`,
        'order': 'created_at.asc',
        'select': '*',
      }),
    ]);

    if (!projects.length) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    return NextResponse.json({ data: { ...projects[0], revisions } });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    const allowed = ['client_name', 'project_name', 'job_ref', 'status'];
    const updates: Record<string, string> = {};
    for (const key of allowed) {
      if (body[key] !== undefined) updates[key] = body[key];
    }

    const updated = await dbUpdate<Project>(
      'projects',
      { 'id': `eq.${id}` },
      { ...updates, updated_at: new Date().toISOString() },
      true
    );

    return NextResponse.json({ data: updated[0] });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
