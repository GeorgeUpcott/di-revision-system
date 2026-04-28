'use client';
import { useState, useEffect, use } from 'react';
import Link from 'next/link';
import type { Revision, AnalysisResult } from '@/lib/types';
import { diffBoms } from '@/lib/revisions';
import SchematicViewer from '@/components/SchematicViewer';

type MainTab = 'overview' | 'devices' | 'cables' | 'issues' | 'diff' | 'schematics';

export default function RevisionPage({ params }: { params: Promise<{ id: string; revId: string }> }) {
  const { id, revId } = use(params);
  const [revision, setRevision] = useState<Revision | null>(null);
  const [prevRevision, setPrevRevision] = useState<Revision | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [issuing, setIssuing] = useState(false);
  const [tab, setTab] = useState<MainTab>('overview');

  async function load() {
    try {
      const res = await fetch(`/api/revisions/${revId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setRevision(json.data);
      if (json.data.parent_rev_id) {
        const pRes = await fetch(`/api/revisions/${json.data.parent_rev_id}`);
        if (pRes.ok) setPrevRevision((await pRes.json()).data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleIssue() {
    if (!confirm('Issue this revision? The previous issued revision will be automatically archived.')) return;
    setIssuing(true);
    const res = await fetch(`/api/revisions/${revId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'issued' }),
    });
    if (res.ok) load(); else alert((await res.json()).error || 'Failed');
    setIssuing(false);
  }

  if (loading) return <div style={{ padding: '60px', textAlign: 'center', color: '#aaa' }}>Loading…</div>;
  if (error || !revision) return <div style={{ padding: '40px', color: 'var(--di-error)' }}>{error || 'Not found'}</div>;

  const analysis: AnalysisResult | null = revision.analysis_result;
  const diff = prevRevision ? diffBoms(prevRevision.bom_snapshot, revision.bom_snapshot) : null;
  const hasChanges = diff && (diff.added.length + diff.removed.length + diff.changed.length) > 0;

  const tabStyle = (active: boolean) => ({
    padding: '8px 14px', fontFamily: 'inherit', cursor: 'pointer',
    background: active ? 'var(--di-orange)' : 'white',
    color: active ? 'white' : '#666',
    border: `1px solid ${active ? 'var(--di-orange)' : '#ddd'}`,
    borderBottom: 'none', borderRadius: '4px 4px 0 0',
    fontSize: '11px', fontWeight: 600 as const,
  });

  return (
    <div>
      {/* Breadcrumb */}
      <div style={{ fontSize: '12px', color: '#999', marginBottom: '16px' }}>
        <Link href="/projects" style={{ color: 'var(--di-orange)', textDecoration: 'none' }}>Projects</Link>
        {' / '}
        <Link href={`/projects/${id}`} style={{ color: 'var(--di-orange)', textDecoration: 'none' }}>Project</Link>
        {' / '}
        <span style={{ color: '#333', fontWeight: 600 }}>Rev {revision.rev_code}</span>
      </div>

      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '24px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
            <h1 style={{ fontSize: '22px', fontWeight: 700 }}>Revision {revision.rev_code}</h1>
            <span className={`badge badge-${revision.status}`}>{revision.status}</span>
            {revision.parent_rev_id && prevRevision && (
              <span style={{ fontSize: '11px', color: '#bbb' }}>based on Rev {prevRevision.rev_code}</span>
            )}
          </div>
          <p style={{ fontSize: '13px', color: '#666' }}>
            {revision.description}
            {revision.bom_raw_filename && <><span style={{ margin: '0 8px', color: '#ddd' }}>·</span>{revision.bom_raw_filename}</>}
            <span style={{ margin: '0 8px', color: '#ddd' }}>·</span>
            Library v{revision.library_version}
            <span style={{ margin: '0 8px', color: '#ddd' }}>·</span>
            {new Date(revision.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
            {revision.created_by && <> by {revision.created_by}</>}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
          {revision.status === 'draft' && (
            <button onClick={handleIssue} disabled={issuing}
              style={{ padding: '10px 18px', background: '#065F46', color: 'white', border: 'none', borderRadius: '4px', fontWeight: 700, cursor: 'pointer', fontSize: '13px', opacity: issuing ? 0.6 : 1 }}>
              {issuing ? 'Issuing…' : '✓ Issue Revision'}
            </button>
          )}
          <Link href={`/projects/${id}/revisions/new`}
            style={{ padding: '10px 18px', background: 'var(--di-orange)', color: 'white', borderRadius: '4px', fontWeight: 700, textDecoration: 'none', fontSize: '13px' }}>
            + New Revision
          </Link>
        </div>
      </div>

      {/* Stats */}
      {analysis?.stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '10px', marginBottom: '24px' }}>
          {[
            { n: analysis.stats.rooms, l: 'Rooms' },
            { n: analysis.stats.device_instances, l: 'Devices' },
            { n: analysis.stats.cables, l: 'Cables' },
            { n: analysis.stats.lan_drops, l: 'LAN Drops' },
            { n: analysis.stats.skipped_items, l: 'Skipped' },
            { n: analysis.stats.unknown_devices, l: 'Unknown', warn: true },
          ].map(({ n, l, warn }) => (
            <div key={l} style={{ background: 'white', border: `1px solid ${warn && n > 0 ? '#FFCC80' : '#e0e0e0'}`, borderRadius: '5px', padding: '12px' }}>
              <div style={{ fontSize: '22px', fontWeight: 700, color: warn && n > 0 ? 'var(--di-warn)' : 'var(--di-orange)', lineHeight: 1 }}>{n}</div>
              <div style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#888', marginTop: '3px' }}>{l}</div>
            </div>
          ))}
        </div>
      )}

      {!analysis && (
        <div style={{ background: '#fff8f0', border: '1px solid #FFD0A0', borderRadius: '6px', padding: '16px', marginBottom: '24px', fontSize: '13px', color: '#CC5500' }}>
          ⚠ No analysis data for this revision. BOM was saved but analysis was not run.
        </div>
      )}

      {/* Tabs */}
      {analysis && (
        <>
          <div style={{ display: 'flex', gap: '4px', marginBottom: '-1px', flexWrap: 'wrap' }}>
            <button onClick={() => setTab('overview')} style={tabStyle(tab === 'overview')}>Overview</button>
            <button onClick={() => setTab('devices')} style={tabStyle(tab === 'devices')}>Devices ({analysis.devices.length})</button>
            <button onClick={() => setTab('cables')} style={tabStyle(tab === 'cables')}>Cables ({analysis.cable_schedule.length})</button>
            <button onClick={() => setTab('issues')} style={tabStyle(tab === 'issues')}>
              Issues ({analysis.unknown_items.length + analysis.devices.filter(d => !d.verified).length})
            </button>
            {diff && (
              <button onClick={() => setTab('diff')} style={tabStyle(tab === 'diff')}>
                {hasChanges ? `🔄 Changes vs ${prevRevision?.rev_code}` : `No changes vs ${prevRevision?.rev_code}`}
              </button>
            )}
            <button onClick={() => setTab('schematics')} style={tabStyle(tab === 'schematics')}>📐 Schematics</button>
          </div>

          <div style={{ background: 'white', border: '1px solid #e0e0e0', borderRadius: '0 6px 6px 6px', padding: '20px' }}>

            {/* ── OVERVIEW ── */}
            {tab === 'overview' && (
              <div>
                {analysis.scope.rooms.map(room => (
                  <div key={room.name} style={{ marginBottom: '20px', paddingLeft: '12px', borderLeft: '3px solid rgba(255,102,0,0.3)' }}>
                    <div style={{ fontWeight: 700, color: 'var(--di-orange)', marginBottom: '5px', fontSize: '14px' }}>📍 {room.name}</div>
                    <div style={{ fontSize: '11px', color: '#999', marginBottom: '8px' }}>
                      {room.devices.length} devices · {room.cables.length} cables · {room.lan_drops.length} LAN drops
                    </div>
                    {Object.entries(room.categories).sort().map(([cat, devs]) => (
                      <div key={cat} style={{ marginBottom: '6px' }}>
                        <div style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#bbb', fontWeight: 700, marginBottom: '2px' }}>{cat.replace(/_/g, ' ')}</div>
                        {(devs as AnalysisResult['devices']).map((d, i) => (
                          <div key={i} style={{ fontSize: '12px', color: '#444', padding: '2px 0' }}>
                            <strong>{d.label.replace(/\n/g, ' / ')}</strong>
                            {d.manufacturer && <span style={{ color: '#aaa' }}> — {d.manufacturer} {d.model}</span>}
                            {' '}
                            {d.matched ? (d.verified ? <span className="badge badge-ok">✓</span> : <span className="badge badge-warn">unverified</span>) : <span className="badge badge-err">UNKNOWN</span>}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {/* ── DEVICES ── */}
            {tab === 'devices' && (
              <div style={{ maxHeight: '560px', overflowY: 'auto' }}>
                <table style={{ width: '100%', fontSize: '11px', borderCollapse: 'collapse' }}>
                  <thead style={{ position: 'sticky', top: 0, background: 'white' }}>
                    <tr style={{ borderBottom: '2px solid #e0e0e0' }}>
                      {['Room', 'Label', 'Manufacturer', 'Model', 'Category', 'Status'].map(h => (
                        <th key={h} style={{ padding: '7px 8px', textAlign: 'left', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#999' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.devices.map((d, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid #f5f5f5' }}>
                        <td style={{ padding: '5px 8px', color: '#bbb', fontSize: '10px' }}>{d.room}</td>
                        <td style={{ padding: '5px 8px', fontWeight: 600 }}>{d.label.replace(/\n/g, ' / ')}</td>
                        <td style={{ padding: '5px 8px', color: '#888' }}>{d.manufacturer}</td>
                        <td style={{ padding: '5px 8px', fontFamily: 'monospace', fontSize: '10px' }}>{d.model}</td>
                        <td style={{ padding: '5px 8px', fontSize: '10px', color: '#aaa' }}>{d.category}</td>
                        <td style={{ padding: '5px 8px' }}>
                          {d.matched ? (d.verified ? <span className="badge badge-ok">✓</span> : <span className="badge badge-warn">Unverified</span>) : <span className="badge badge-err">Unknown</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* ── CABLES ── */}
            {tab === 'cables' && (
              <div style={{ maxHeight: '560px', overflowY: 'auto' }}>
                <table style={{ width: '100%', fontSize: '11px', borderCollapse: 'collapse' }}>
                  <thead style={{ position: 'sticky', top: 0, background: 'white' }}>
                    <tr style={{ borderBottom: '2px solid #e0e0e0' }}>
                      {['Ref', 'Cable Type', 'From Room', 'From Device / Port', 'To Room', 'To Device / Port'].map(h => (
                        <th key={h} style={{ padding: '7px 8px', textAlign: 'left', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#999' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.cable_schedule.map((c, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid #f5f5f5' }}>
                        <td style={{ padding: '5px 8px', fontFamily: 'monospace', fontWeight: 700, color: 'var(--di-orange)' }}>{c.ref}</td>
                        <td style={{ padding: '5px 8px', fontSize: '10px' }}>{c.cable_type}</td>
                        <td style={{ padding: '5px 8px', color: '#bbb', fontSize: '10px' }}>{c.from_room}</td>
                        <td style={{ padding: '5px 8px' }}>{c.from_device}<br /><span style={{ color: '#bbb', fontFamily: 'monospace', fontSize: '9px' }}>{c.from_port}</span></td>
                        <td style={{ padding: '5px 8px', color: '#bbb', fontSize: '10px' }}>{c.to_room}</td>
                        <td style={{ padding: '5px 8px' }}>{c.to_device}<br /><span style={{ color: '#bbb', fontFamily: 'monospace', fontSize: '9px' }}>{c.to_port}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* ── ISSUES ── */}
            {tab === 'issues' && (
              analysis.unknown_items.length === 0 && analysis.devices.filter(d => !d.verified).length === 0 ? (
                <div style={{ padding: '48px', textAlign: 'center', color: '#00AA44', fontSize: '13px' }}>✓ No issues — all devices matched and verified</div>
              ) : (
                <div>
                  {analysis.unknown_items.length > 0 && (<>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--di-error)', marginBottom: '8px' }}>
                      Unknown Devices ({analysis.unknown_items.length})
                    </div>
                    <p style={{ fontSize: '11px', color: '#888', marginBottom: '10px' }}>
                      These BOM items didn't match any library pattern. Add them to the device library.
                    </p>
                    {analysis.unknown_items.map((u, i) => (
                      <div key={i} style={{ padding: '7px 10px', background: '#fff5f5', borderRadius: '3px', marginBottom: '3px', fontSize: '12px' }}>
                        <strong>{u.description}</strong>
                        {u.part && <span style={{ color: '#bbb', fontFamily: 'monospace', marginLeft: '10px', fontSize: '10px' }}>{u.part}</span>}
                      </div>
                    ))}
                  </>)}
                  {analysis.devices.filter(d => !d.verified).length > 0 && (<>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--di-warn)', marginTop: '16px', marginBottom: '8px' }}>
                      Unverified Devices ({analysis.devices.filter(d => !d.verified).length})
                    </div>
                    {analysis.devices.filter(d => !d.verified).map((d, i) => (
                      <div key={i} style={{ padding: '7px 10px', background: '#fffbf0', borderRadius: '3px', marginBottom: '3px', fontSize: '12px' }}>
                        {d.label.replace(/\n/g, ' / ')} — <span style={{ fontFamily: 'monospace', fontSize: '10px' }}>{d.model}</span>
                      </div>
                    ))}
                  </>)}
                </div>
              )
            )}

            {/* ── DIFF ── */}
            {tab === 'diff' && diff && (
              <div>
                <p style={{ fontSize: '12px', color: '#888', marginBottom: '16px' }}>
                  BOM changes: Rev {prevRevision?.rev_code} → Rev {revision.rev_code}
                </p>
                {!hasChanges ? (
                  <div style={{ padding: '40px', textAlign: 'center', color: '#aaa', fontSize: '13px' }}>
                    No changes detected between these revisions
                  </div>
                ) : (
                  <>
                    {diff.added.length > 0 && (
                      <div style={{ marginBottom: '16px' }}>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#065F46', marginBottom: '8px' }}>
                          + Added ({diff.added.length})
                        </div>
                        {diff.added.map((item, i) => (
                          <div key={i} style={{ padding: '6px 10px', background: '#f0fff4', borderLeft: '3px solid #00AA44', marginBottom: '3px', fontSize: '12px' }}>+ {item}</div>
                        ))}
                      </div>
                    )}
                    {diff.removed.length > 0 && (
                      <div style={{ marginBottom: '16px' }}>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--di-error)', marginBottom: '8px' }}>
                          − Removed ({diff.removed.length})
                        </div>
                        {diff.removed.map((item, i) => (
                          <div key={i} style={{ padding: '6px 10px', background: '#fff5f5', borderLeft: '3px solid var(--di-error)', marginBottom: '3px', fontSize: '12px' }}>- {item}</div>
                        ))}
                      </div>
                    )}
                    {diff.changed.length > 0 && (
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--di-warn)', marginBottom: '8px' }}>
                          ~ Quantity changes ({diff.changed.length})
                        </div>
                        {diff.changed.map((item, i) => (
                          <div key={i} style={{ padding: '6px 10px', background: '#fffbf0', borderLeft: '3px solid var(--di-warn)', marginBottom: '3px', fontSize: '12px' }}>~ {item}</div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ── SCHEMATICS ── */}
            {tab === 'schematics' && (
              <SchematicViewer
                analysis={analysis}
                revCode={revision.rev_code}
                jobRef={revision.project?.job_ref || 'project'}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
