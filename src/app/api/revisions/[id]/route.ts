import { NextRequest, NextResponse } from 'next/server';
import { dbSelect, dbUpdate } from '@/lib/supabase';
import type { Revision, RevisionStatus } from '@/lib/types';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const revisions = await dbSelect<Revision>('revisions', { 'id': `eq.${id}` });

    if (!revisions.length) {
      return NextResponse.json({ error: 'Revision not found' }, { status: 404 });
    }

    return NextResponse.json({ data: revisions[0] });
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
    const { status, description } = body;

    const revisions = await dbSelect<Revision>('revisions', { 'id': `eq.${id}` });
    if (!revisions.length) {
      return NextResponse.json({ error: 'Revision not found' }, { status: 404 });
    }
    const revision = revisions[0];

    const updates: Partial<Revision & { updated_at: string }> = {
      updated_at: new Date().toISOString(),
    };

    if (description !== undefined) updates.description = description;

    if (status && status !== revision.status) {
      // Validate state transition
      const allowed: Record<RevisionStatus, RevisionStatus[]> = {
        draft: ['issued'],
        issued: ['archived'],
        archived: [],
      };

      if (!allowed[revision.status].includes(status)) {
        return NextResponse.json(
          { error: `Cannot transition from ${revision.status} to ${status}` },
          { status: 400 }
        );
      }

      updates.status = status as RevisionStatus;

      // When issuing: archive the previous issued revision
      if (status === 'issued') {
        const issuedRevisions = await dbSelect<Revision>('revisions', {
          'project_id': `eq.${revision.project_id}`,
          'status': 'eq.issued',
          'id': `neq.${id}`,
        });

        for (const prev of issuedRevisions) {
          await dbUpdate<Revision>(
            'revisions',
            { 'id': `eq.${prev.id}` },
            { status: 'archived', updated_at: new Date().toISOString() },
            true
          );
        }
      }
    }

    const updated = await dbUpdate<Revision>(
      'revisions',
      { 'id': `eq.${id}` },
      updates,
      true
    );

    return NextResponse.json({ data: updated[0] });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
