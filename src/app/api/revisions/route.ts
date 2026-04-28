import { NextRequest, NextResponse } from 'next/server';
import { dbSelect, dbInsert, dbUpdate } from '@/lib/supabase';
import { runAnalysis, parseBomFromJson } from '@/lib/analyzer';
import { nextRevCode, sortRevisions } from '@/lib/revisions';
import type { Revision, Project, BomData } from '@/lib/types';
import deviceLibraryJson from '@/lib/di_device_library.json';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get('project_id');

    if (!projectId) {
      return NextResponse.json({ error: 'project_id required' }, { status: 400 });
    }

    const revisions = await dbSelect<Revision>('revisions', {
      'project_id': `eq.${projectId}`,
      'order': 'created_at.asc',
    });

    return NextResponse.json({ data: sortRevisions(revisions) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { project_id, description, bom_data, bom_raw_filename, created_by } = body;

    if (!project_id) {
      return NextResponse.json({ error: 'project_id required' }, { status: 400 });
    }

    // Get project
    const projects = await dbSelect<Project>('projects', { 'id': `eq.${project_id}` });
    if (!projects.length) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }
    const project = projects[0];

    // Get existing revisions to determine next rev code
    const existing = await dbSelect<Revision>('revisions', { 'project_id': `eq.${project_id}` });
    const rev_code = nextRevCode(existing.map(r => r.rev_code));
    const parent_rev_id = existing.length > 0 ? existing[existing.length - 1].id : null;

    // Run analysis if BOM data provided
    let analysis_result = null;
    let bom_snapshot: BomData | null = null;

    if (bom_data) {
      bom_snapshot = parseBomFromJson(bom_data);
      const library = deviceLibraryJson as unknown as Parameters<typeof runAnalysis>[1]["library"];

      analysis_result = runAnalysis(bom_snapshot, {
        library,
        projectOverrides: {
          client: project.client_name,
          project_name: project.project_name,
          job_ref: project.job_ref,
          revision: rev_code,
        },
      });
    }

    const revision = await dbInsert<Revision>('revisions', {
      project_id,
      rev_code,
      description: description || `Revision ${rev_code}`,
      bom_snapshot,
      bom_raw_filename: bom_raw_filename || null,
      library_version: deviceLibraryJson.library_version,
      status: 'draft',
      parent_rev_id,
      output_path: null,
      analysis_result,
      created_by: created_by || 'system',
    }, true);

    // Update project updated_at
    await dbUpdate<Project>(
      'projects',
      { 'id': `eq.${project_id}` },
      { updated_at: new Date().toISOString() },
      true
    );

    return NextResponse.json({ data: revision }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
