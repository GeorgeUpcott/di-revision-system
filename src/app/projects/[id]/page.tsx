'use client';
import { useState, useEffect, use } from 'react';
import Link from 'next/link';
import type { Project, Revision } from '@/lib/types';
import { sortRevisions } from '@/lib/revisions';

function RevStatusBadge({ status }: { status: string }) {
  return <span className={`badge badge-${status}`}>{status}</span>;
}

function StatCard({ num, label }: { num: number | string; label: string }) {
  return (
    <div style={{ background: 'white', border: '1px solid #e0e0e0', borderRadius: '6px', padding: '14px 18px' }}>
      <div style={{ fontSize: '24px', fontWeight: 700, color: 'var(--di-orange)', lineHeight: 1 }}>{num}</div>
      <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#666', marginTop: '4px' }}>{label}</div>
    </div>
  );
}

export default function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [project, setProject] = useState<(Project & { revisions: Revision[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    try {
      const res = await fetch(`/api/projects/${id}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setProject({ ...json.data, revisions: sortRevisions(json.data.revisions || []) });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error loading project');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function issueRevision(revId: string) {
    if (!confirm('Issue this revision? The current issued revision will be automatically archived.')) return;
    const res = await fetch(`/api/revisions/${revId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'issued' }),
    });
    if (res.ok) load();
    else {
      const j = await res.json();
      alert(j.error || 'Failed to issue');
    }
  }

  if (loading) return <div style={{ padding: '60px', textAlign: 'center', color: '#aaa' }}>Loading…</div>;
  if (error || !project) return <div style={{ padding: '40px', color: 'var(--di-error)' }}>{error || 'Project not found'}</div>;

  const revisions = project.revisions || [];
  const issuedRev = revisions.find(r => r.status === 'issued');
  const stats = issuedRev?.analysis_result?.stats;

  return (
    <div>
      {/* Breadcrumb */}
      <div style={{ fontSize: '12px', color: '#999', marginBottom: '16px' }}>
        <Link href="/projects" style={{ color: 'var(--di-orange)', textDecoration: 'none' }}>Projects</Link>
        {' / '}
        <span style={{ color: '#333', fontWeight: 600 }}>{project.job_ref}</span>
      </div>

      {/* Project header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '28px' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '4px' }}>{project.project_name}</h1>
          <p style={{ fontSize: '13px', color: '#666' }}>
            {project.client_name}
            <span style={{ margin: '0 8px', color: '#ddd' }}>·</span>
            <span style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--di-orange)' }}>{project.job_ref}</span>
            <span style={{ margin: '0 8px', color: '#ddd' }}>·</span>
            <span className={`badge badge-${project.status}`}>{project.status}</span>
          </p>
        </div>
        <Link
          href={`/projects/${id}/revisions/new`}
          style={{ padding: '10px 20px', background: 'var(--di-orange)', color: 'white', borderRadius: '4px', fontWeight: 700, textDecoration: 'none', fontSize: '13px' }}
        >
          + New Revision
        </Link>
      </div>

      {/* Stats from latest issued revision */}
      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '12px', marginBottom: '28px' }}>
          <StatCard num={stats.rooms} label="Rooms" />
          <StatCard num={stats.device_instances} label="Devices" />
          <StatCard num={stats.cables} label="Cables" />
          <StatCard num={stats.lan_drops} label="LAN Drops" />
          <StatCard num={stats.unknown_devices} label="Unknown" />
        </div>
      )}

      {/* Revisions */}
      <div>
        <h2 style={{ fontSize: '13px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#666', marginBottom: '12px' }}>
          Revision History
        </h2>

        {revisions.length === 0 ? (
          <div style={{ background: 'white', border: '1px solid #e0e0e0', borderRadius: '6px', padding: '48px', textAlign: 'center', color: '#aaa' }}>
            No revisions yet.{' '}
            <Link href={`/projects/${id}/revisions/new`} style={{ color: 'var(--di-orange)', fontWeight: 600 }}>
              Create the first revision?
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {[...revisions].reverse().map(rev => {
              const s = rev.analysis_result?.stats;
              return (
                <div
                  key={rev.id}
                  style={{
                    background: 'white',
                    border: `1px solid ${rev.status === 'issued' ? 'var(--di-orange)' : '#e0e0e0'}`,
                    borderRadius: '6px',
                    padding: '16px 20px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '16px',
                    boxShadow: rev.status === 'issued' ? '0 0 0 1px rgba(255,102,0,0.1)' : 'none',
                  }}
                >
                  {/* Rev code */}
                  <div style={{ fontFamily: 'monospace', fontSize: '18px', fontWeight: 700, color: 'var(--di-orange)', minWidth: '40px' }}>
                    {rev.rev_code}
                  </div>

                  {/* Details */}
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: '14px', marginBottom: '3px' }}>{rev.description}</div>
                    <div style={{ fontSize: '11px', color: '#999' }}>
                      {rev.library_version && <span>Library v{rev.library_version}</span>}
                      {rev.bom_raw_filename && <span> · {rev.bom_raw_filename}</span>}
                      <span style={{ margin: '0 6px' }}>·</span>
                      {new Date(rev.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                      {rev.created_by && <span> by {rev.created_by}</span>}
                    </div>
                  </div>

                  {/* Quick stats */}
                  {s && (
                    <div style={{ display: 'flex', gap: '16px', fontSize: '11px', color: '#888' }}>
                      <span><strong style={{ color: '#333' }}>{s.rooms}</strong> rooms</span>
                      <span><strong style={{ color: '#333' }}>{s.device_instances}</strong> devices</span>
                      <span><strong style={{ color: '#333' }}>{s.cables}</strong> cables</span>
                    </div>
                  )}

                  {/* Status + actions */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <RevStatusBadge status={rev.status} />
                    {rev.status === 'draft' && (
                      <button
                        onClick={() => issueRevision(rev.id)}
                        style={{ padding: '5px 12px', background: '#065F46', color: 'white', border: 'none', borderRadius: '3px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Issue
                      </button>
                    )}
                    <Link
                      href={`/projects/${id}/revisions/${rev.id}`}
                      style={{ padding: '5px 12px', background: '#f5f5f5', color: '#333', borderRadius: '3px', fontSize: '11px', fontWeight: 600, textDecoration: 'none' }}
                    >
                      View →
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
