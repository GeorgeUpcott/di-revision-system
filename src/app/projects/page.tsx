'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import type { Project } from '@/lib/types';

function StatusBadge({ status }: { status: string }) {
  return <span className={`badge badge-${status}`}>{status}</span>;
}

function NewProjectModal({ onClose, onCreated }: { onClose: () => void; onCreated: (p: Project) => void }) {
  const [form, setForm] = useState({ client_name: '', project_name: '', job_ref: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to create project');
      onCreated(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ background: 'white', borderRadius: '8px', padding: '28px', width: '440px', boxShadow: '0 8px 32px rgba(0,0,0,0.2)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ fontSize: '16px', fontWeight: 700 }}>New Project</h2>
          <button onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '18px', color: '#999' }}>✕</button>
        </div>
        <form onSubmit={handleSubmit}>
          {(['client_name', 'project_name', 'job_ref'] as const).map(field => (
            <div key={field} style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#666', marginBottom: '4px' }}>
                {field.replace('_', ' ')}
              </label>
              <input
                type="text"
                required
                value={form[field]}
                onChange={e => setForm(p => ({ ...p, [field]: e.target.value }))}
                placeholder={field === 'job_ref' ? 'e.g. 13260' : ''}
                style={{ width: '100%', padding: '8px 10px', border: '1px solid #ddd', borderRadius: '4px', fontSize: '13px', fontFamily: 'inherit' }}
              />
            </div>
          ))}
          {error && <p style={{ color: 'var(--di-error)', fontSize: '12px', marginBottom: '12px' }}>{error}</p>}
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '20px' }}>
            <button type="button" onClick={onClose} style={{ padding: '8px 16px', border: '1px solid #ddd', borderRadius: '4px', background: 'white', cursor: 'pointer', fontSize: '13px' }}>
              Cancel
            </button>
            <button type="submit" disabled={loading} style={{ padding: '8px 20px', background: 'var(--di-orange)', color: 'white', border: 'none', borderRadius: '4px', fontWeight: 700, cursor: 'pointer', fontSize: '13px', opacity: loading ? 0.6 : 1 }}>
              {loading ? 'Creating…' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [showNew, setShowNew] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: statusFilter });
      if (search) params.set('q', search);
      const res = await fetch(`/api/projects?${params}`);
      const json = await res.json();
      setProjects(json.data || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [search, statusFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '4px' }}>Projects</h1>
          <p style={{ fontSize: '12px', color: 'var(--di-muted)' }}>{projects.length} project{projects.length !== 1 ? 's' : ''}</p>
        </div>
        <button
          onClick={() => setShowNew(true)}
          style={{ padding: '10px 20px', background: 'var(--di-orange)', color: 'white', border: 'none', borderRadius: '4px', fontWeight: 700, cursor: 'pointer', fontSize: '13px' }}
        >
          + New Project
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
        <input
          type="text"
          placeholder="Search by client, project or job ref…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ flex: 1, padding: '8px 12px', border: '1px solid #ddd', borderRadius: '4px', fontSize: '13px', fontFamily: 'inherit', background: 'white' }}
        />
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          style={{ padding: '8px 12px', border: '1px solid #ddd', borderRadius: '4px', fontSize: '13px', fontFamily: 'inherit', background: 'white' }}
        >
          <option value="active">Active</option>
          <option value="archived">Archived</option>
          <option value="all">All</option>
        </select>
      </div>

      {/* Table */}
      <div style={{ background: 'white', border: '1px solid #e0e0e0', borderRadius: '6px', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
          <thead>
            <tr style={{ borderBottom: '2px solid #e0e0e0', background: '#fafafa' }}>
              {['Job Ref', 'Client', 'Project', 'Status', 'Updated', ''].map(h => (
                <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#666' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: '#aaa' }}>Loading…</td></tr>
            ) : projects.length === 0 ? (
              <tr><td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: '#aaa' }}>
                No projects found.{' '}
                <button onClick={() => setShowNew(true)} style={{ color: 'var(--di-orange)', border: 'none', background: 'none', cursor: 'pointer', fontWeight: 600 }}>Create one?</button>
              </td></tr>
            ) : projects.map(p => (
              <tr key={p.id} style={{ borderBottom: '1px solid #f0f0f0' }} onMouseEnter={e => (e.currentTarget.style.background = '#fffaf5')} onMouseLeave={e => (e.currentTarget.style.background = 'white')}>
                <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontWeight: 700, color: 'var(--di-orange)' }}>{p.job_ref}</td>
                <td style={{ padding: '12px 14px', fontWeight: 600 }}>{p.client_name}</td>
                <td style={{ padding: '12px 14px', color: '#333' }}>{p.project_name}</td>
                <td style={{ padding: '12px 14px' }}><StatusBadge status={p.status} /></td>
                <td style={{ padding: '12px 14px', color: '#999', fontSize: '12px' }}>
                  {new Date(p.updated_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                </td>
                <td style={{ padding: '12px 14px' }}>
                  <Link href={`/projects/${p.id}`} style={{ color: 'var(--di-orange)', fontWeight: 600, fontSize: '12px', textDecoration: 'none' }}>
                    Open →
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showNew && (
        <NewProjectModal
          onClose={() => setShowNew(false)}
          onCreated={p => { setProjects(prev => [p, ...prev]); setShowNew(false); }}
        />
      )}
    </div>
  );
}
