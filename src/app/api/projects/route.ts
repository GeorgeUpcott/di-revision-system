import { NextRequest, NextResponse } from 'next/server';
import { dbSelect, dbInsert } from '@/lib/supabase';
import type { Project } from '@/lib/types';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status') || 'active';
    const search = searchParams.get('q') || '';

    const params: Record<string, string> = {
      order: 'updated_at.desc',
      select: '*',
    };

    if (status !== 'all') {
      params['status'] = `eq.${status}`;
    }

    if (search) {
      params['or'] = `client_name.ilike.*${search}*,project_name.ilike.*${search}*,job_ref.ilike.*${search}*`;
    }

    const projects = await dbSelect<Project>('projects', params);
    return NextResponse.json({ data: projects });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { client_name, project_name, job_ref } = body;

    if (!client_name || !project_name || !job_ref) {
      return NextResponse.json(
        { error: 'client_name, project_name, and job_ref are required' },
        { status: 400 }
      );
    }

    const project = await dbInsert<Project>('projects', {
      client_name: client_name.trim(),
      project_name: project_name.trim(),
      job_ref: job_ref.trim(),
      status: 'active',
    }, true);

    return NextResponse.json({ data: project }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
