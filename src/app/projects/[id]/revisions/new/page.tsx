'use client';
import { useState, useRef, use } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { BomData, AnalysisResult } from '@/lib/types';

type UploadState = 'idle' | 'uploading' | 'ready' | 'error';

function StatsGrid({ stats }: { stats: AnalysisResult['stats'] }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '10px', marginBottom: '20px' }}>
      {[
        { n: stats.rooms, l: 'Rooms' },
        { n: stats.device_instances, l: 'Devices' },
        { n: stats.cables, l: 'Cables' },
        { n: stats.lan_drops, l: 'LAN Drops' },
        { n: stats.skipped_items, l: 'Skipped' },
        { n: stats.unknown_devices, l: 'Unknown', warn: true },
      ].map(({ n, l, warn }) => (
        <div key={l} style={{ background: '#fafafa', border: `1px solid ${warn && n > 0 ? '#FFCC80' : '#e0e0e0'}`, borderRadius: '5px', padding: '12px' }}>
          <div style={{ fontSize: '22px', fontWeight: 700, color: warn && n > 0 ? 'var(--di-warn)' : 'var(--di-orange)', lineHeight: 1 }}>{n}</div>
          <div style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#888', marginTop: '3px' }}>{l}</div>
        </div>
      ))}
    </div>
  );
}

function AnalysisResults({ analysis }: { analysis: AnalysisResult }) {
  const [tab, setTab] = useState<'rooms' | 'devices' | 'cables' | 'issues'>('rooms');

  const tabBtn = (id: typeof tab, label: string) => (
    <button
      key={id}
      onClick={() => setTab(id)}
      style={{
        padding: '8px 14px', fontFamily: 'inherit', cursor: 'pointer',
        background: tab === id ? 'var(--di-orange)' : 'white',
        color: tab === id ? 'white' : '#666',
        border: `1px solid ${tab === id ? 'var(--di-orange)' : '#ddd'}`,
        borderBottom: 'none', borderRadius: '4px 4px 0 0',
        fontSize: '11px', fontWeight: 600,
      }}
    >{label}</button>
  );

  return (
    <div>
      <StatsGrid stats={analysis.stats} />
      <div style={{ display: 'flex', gap: '4px', marginBottom: '-1px' }}>
        {tabBtn('rooms', `Rooms (${analysis.scope.rooms.length})`)}
        {tabBtn('devices', `Devices (${analysis.devices.length})`)}
        {tabBtn('cables', `Cables (${analysis.cable_schedule.length})`)}
        {tabBtn('issues', `Issues (${analysis.unknown_items.length + analysis.devices.filter(d => !d.verified).length})`)}
      </div>
      <div style={{ background: 'white', border: '1px solid #e0e0e0', borderRadius: '0 6px 6px 6px', padding: '16px', maxHeight: '420px', overflowY: 'auto' }}>
        {tab === 'rooms' && analysis.scope.rooms.map(room => (
          <div key={room.name} style={{ marginBottom: '18px', paddingLeft: '10px', borderLeft: '3px solid rgba(255,102,0,0.3)' }}>
            <div style={{ fontWeight: 700, color: 'var(--di-orange)', marginBottom: '4px' }}>📍 {room.name}</div>
            <div style={{ fontSize: '11px', color: '#999', marginBottom: '4px' }}>
              {room.devices.length} devices · {room.cables.length} cables · {room.lan_drops.length} LAN drops
            </div>
            {Object.entries(room.categories).sort().map(([cat, devs]) => (
              <div key={cat} style={{ marginBottom: '4px' }}>
                <div style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#bbb', fontWeight: 700 }}>{cat.replace(/_/g, ' ')}</div>
                {(devs as AnalysisResult['devices']).map((d, i) => (
                  <div key={i} style={{ fontSize: '12px', color: '#444', padding: '1px 0' }}>
                    {d.label.replace(/\n/g, ' / ')}
                    {d.matched
                      ? (d.verified ? <span className="badge badge-ok" style={{ marginLeft: 6 }}>✓</span> : <span className="badge badge-warn" style={{ marginLeft: 6 }}>unverified</span>)
                      : <span className="badge badge-err" style={{ marginLeft: 6 }}>UNKNOWN</span>}
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}

        {tab === 'devices' && (
          <table style={{ width: '100%', fontSize: '11px', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #e0e0e0' }}>
                {['Room', 'Label', 'Manufacturer', 'Model', 'Category', 'Status'].map(h => (
                  <th key={h} style={{ padding: '6px 8px', textAlign: 'left', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#999' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {analysis.devices.map((d, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #f5f5f5' }}>
                  <td style={{ padding: '5px 8px', color: '#aaa', fontSize: '10px' }}>{d.room}</td>
                  <td style={{ padding: '5px 8px', fontWeight: 600 }}>{d.label.replace(/\n/g, ' / ')}</td>
                  <td style={{ padding: '5px 8px', color: '#666' }}>{d.manufacturer}</td>
                  <td style={{ padding: '5px 8px', fontFamily: 'monospace', fontSize: '10px' }}>{d.model}</td>
                  <td style={{ padding: '5px 8px', fontSize: '10px', color: '#999' }}>{d.category}</td>
                  <td style={{ padding: '5px 8px' }}>
                    {d.matched ? (d.verified ? <span className="badge badge-ok">✓</span> : <span className="badge badge-warn">Unverified</span>) : <span className="badge badge-err">Unknown</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'cables' && (
          <table style={{ width: '100%', fontSize: '11px', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #e0e0e0' }}>
                {['Ref', 'Type', 'From Device / Port', 'To Device / Port'].map(h => (
                  <th key={h} style={{ padding: '6px 8px', textAlign: 'left', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#999' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {analysis.cable_schedule.map((c, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #f5f5f5' }}>
                  <td style={{ padding: '5px 8px', fontFamily: 'monospace', fontWeight: 700, color: 'var(--di-orange)' }}>{c.ref}</td>
                  <td style={{ padding: '5px 8px', fontSize: '10px' }}>{c.cable_type}</td>
                  <td style={{ padding: '5px 8px' }}>{c.from_device}<br /><span style={{ color: '#aaa', fontSize: '9px', fontFamily: 'monospace' }}>{c.from_port}</span></td>
                  <td style={{ padding: '5px 8px' }}>{c.to_device}<br /><span style={{ color: '#aaa', fontSize: '9px', fontFamily: 'monospace' }}>{c.to_port}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'issues' && (
          analysis.unknown_items.length === 0 && analysis.devices.filter(d => !d.verified).length === 0 ? (
            <div style={{ padding: '48px', textAlign: 'center', color: '#00AA44', fontSize: '13px' }}>✓ No issues — all devices matched and verified</div>
          ) : (
            <div>
              {analysis.unknown_items.length > 0 && (<>
                <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--di-error)', marginBottom: '8px' }}>Unknown Devices ({analysis.unknown_items.length})</div>
                <p style={{ fontSize: '11px', color: '#888', marginBottom: '10px' }}>Add these to the device library to get full analysis.</p>
                {analysis.unknown_items.map((u, i) => (
                  <div key={i} style={{ padding: '7px 10px', background: '#fff5f5', borderRadius: '3px', marginBottom: '3px', fontSize: '12px' }}>
                    <strong>{u.description}</strong>{u.part && <span style={{ color: '#bbb', fontFamily: 'monospace', marginLeft: '10px', fontSize: '10px' }}>{u.part}</span>}
                  </div>
                ))}
              </>)}
              {analysis.devices.filter(d => !d.verified).length > 0 && (<>
                <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--di-warn)', marginTop: '16px', marginBottom: '8px' }}>Unverified Devices</div>
                {analysis.devices.filter(d => !d.verified).map((d, i) => (
                  <div key={i} style={{ padding: '7px 10px', background: '#fffbf0', borderRadius: '3px', marginBottom: '3px', fontSize: '12px' }}>
                    {d.label.replace(/\n/g, ' / ')} — <span style={{ fontFamily: 'monospace', fontSize: '10px' }}>{d.model}</span>
                  </div>
                ))}
              </>)}
            </div>
          )
        )}
      </div>
    </div>
  );
}

export default function NewRevisionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  const [uploadState, setUploadState] = useState<UploadState>('idle');
  const [uploadError, setUploadError] = useState('');
  const [bomData, setBomData] = useState<BomData | null>(null);
  const [bomMeta, setBomMeta] = useState<{ filename: string; item_count: number; has_rooms?: boolean; client?: string; project?: string; job_ref?: string } | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    setUploadError('');
    setUploadState('uploading');
    setBomData(null);
    setAnalysis(null);
    setAnalysisError('');

    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/bom-parse', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Parse failed');

      setBomData(json.data);
      setBomMeta(json.meta);
      setUploadState('ready');

      // Auto-fill description if empty
      if (!description) setDescription(`Revision from ${file.name}`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload error');
      setUploadState('error');
    }
  }

  async function runAnalysis() {
    if (!bomData) return;
    setAnalysisLoading(true);
    setAnalysisError('');
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bom: bomData }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Analysis failed');
      setAnalysis(json.data);
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Analysis error');
    } finally {
      setAnalysisLoading(false);
    }
  }

  async function saveRevision() {
    if (!bomData) return;
    setSaving(true);
    setSaveError('');
    try {
      const res = await fetch('/api/revisions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: id,
          description: description || 'New revision',
          bom_data: bomData,
          bom_raw_filename: bomMeta?.filename || null,
          created_by: 'user',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Save failed');
      router.push(`/projects/${id}`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Save error');
    } finally {
      setSaving(false);
    }
  }

  const dropZoneStyle = {
    border: `2px dashed ${uploadState === 'ready' ? '#00AA44' : uploadState === 'error' ? 'var(--di-error)' : isDragOver ? 'var(--di-orange)' : '#ccc'}`,
    borderRadius: '6px', padding: '32px 20px', textAlign: 'center' as const,
    cursor: 'pointer', transition: 'all 0.15s',
    background: uploadState === 'ready' ? '#f0fff4' : uploadState === 'error' ? '#fff5f5' : isDragOver ? 'var(--di-orange-light)' : '#fafafa',
  };

  return (
    <div>
      <div style={{ fontSize: '12px', color: '#999', marginBottom: '16px' }}>
        <Link href="/projects" style={{ color: 'var(--di-orange)', textDecoration: 'none' }}>Projects</Link>
        {' / '}
        <Link href={`/projects/${id}`} style={{ color: 'var(--di-orange)', textDecoration: 'none' }}>Project</Link>
        {' / '}
        <span style={{ color: '#333', fontWeight: 600 }}>New Revision</span>
      </div>

      <h1 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '24px' }}>New Revision</h1>

      <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: '24px', alignItems: 'start' }}>
        {/* ── Left panel ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

          {/* Description */}
          <div style={{ background: 'white', border: '1px solid #e0e0e0', borderRadius: '6px', padding: '16px' }}>
            <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#666', marginBottom: '6px' }}>
              Revision Description
            </label>
            <input
              type="text"
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="What changed in this revision?"
              style={{ width: '100%', padding: '8px 10px', border: '1px solid #ddd', borderRadius: '4px', fontSize: '13px', fontFamily: 'inherit', boxSizing: 'border-box' }}
            />
            <p style={{ fontSize: '10px', color: '#bbb', marginTop: '6px' }}>Revision code (P1 → A → B…) auto-assigned</p>
          </div>

          {/* BOM Upload */}
          <div style={{ background: 'white', border: '1px solid #e0e0e0', borderRadius: '6px', padding: '16px' }}>
            <div style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#666', marginBottom: '12px' }}>
              BOM File
            </div>
            <div
              style={dropZoneStyle}
              onDragOver={e => { e.preventDefault(); setIsDragOver(true); }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={e => { e.preventDefault(); setIsDragOver(false); if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); }}
              onClick={() => fileRef.current?.click()}
            >
              <input ref={fileRef} type="file" accept=".json,.csv,.xlsx,.xls" style={{ display: 'none' }}
                onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])} />
              <div style={{ fontSize: '28px', marginBottom: '8px' }}>
                {uploadState === 'uploading' ? '⏳' : uploadState === 'ready' ? '✅' : uploadState === 'error' ? '❌' : '📄'}
              </div>
              {uploadState === 'idle' && (
                <div style={{ fontSize: '12px', color: '#666', lineHeight: 1.7 }}>
                  <strong>Click or drag BOM file</strong><br />
                  <span style={{ color: '#aaa', fontSize: '11px' }}>JSON · CSV · XLSX supported</span>
                </div>
              )}
              {uploadState === 'uploading' && <div style={{ fontSize: '12px', color: '#888' }}>Parsing file…</div>}
              {uploadState === 'ready' && bomMeta && (
                <div style={{ fontSize: '12px', color: '#065F46' }}>
                  <strong>✓ {bomMeta.filename}</strong><br />
                  <span style={{ color: '#888', fontSize: '11px' }}>
                    {bomMeta.item_count} items
                    {bomMeta.has_rooms ? ' · multi-room' : ''}
                    {bomMeta.client ? ` · ${bomMeta.client}` : ''}
                  </span>
                </div>
              )}
              {uploadState === 'error' && (
                <div style={{ fontSize: '11px', color: 'var(--di-error)', lineHeight: 1.5 }}>{uploadError}</div>
              )}
            </div>
          </div>

          {/* BOM format hint */}
          <div style={{ background: '#fffbf0', border: '1px solid #FFE0A0', borderRadius: '6px', padding: '12px', fontSize: '11px', color: '#886600', lineHeight: 1.6 }}>
            <strong>Column headers expected:</strong><br />
            <code style={{ fontSize: '10px' }}>description</code>, <code style={{ fontSize: '10px' }}>part_number</code> (or pn),{' '}
            <code style={{ fontSize: '10px' }}>quantity</code> (or qty),{' '}
            <code style={{ fontSize: '10px' }}>room</code> (optional)<br />
            <span style={{ color: '#aaa', fontSize: '10px' }}>Works with your existing BOM formats.</span>
          </div>

          {/* Actions */}
          <button
            onClick={runAnalysis}
            disabled={!bomData || analysisLoading}
            style={{ padding: '11px', background: '#1a1a1a', color: 'white', border: 'none', borderRadius: '4px', fontWeight: 700, cursor: bomData ? 'pointer' : 'not-allowed', fontSize: '13px', opacity: !bomData || analysisLoading ? 0.4 : 1 }}
          >
            {analysisLoading ? '⏳ Analysing…' : '▶ Preview Analysis'}
          </button>

          <button
            onClick={saveRevision}
            disabled={!bomData || saving}
            style={{ padding: '11px', background: 'var(--di-orange)', color: 'white', border: 'none', borderRadius: '4px', fontWeight: 700, cursor: bomData ? 'pointer' : 'not-allowed', fontSize: '13px', opacity: !bomData || saving ? 0.4 : 1 }}
          >
            {saving ? 'Saving…' : '💾 Save as Draft'}
          </button>

          {(saveError || analysisError) && (
            <div style={{ fontSize: '11px', color: 'var(--di-error)', background: '#fff5f5', padding: '8px 10px', borderRadius: '4px' }}>
              {saveError || analysisError}
            </div>
          )}
        </div>

        {/* ── Right panel ── */}
        <div>
          {!analysis && !analysisLoading && (
            <div style={{ background: 'white', border: '1px solid #e0e0e0', borderRadius: '6px', padding: '72px', textAlign: 'center', color: '#ddd' }}>
              <div style={{ fontSize: '48px', marginBottom: '12px' }}>🔍</div>
              <div style={{ fontSize: '13px' }}>Upload a BOM then click Preview Analysis</div>
            </div>
          )}
          {analysisLoading && (
            <div style={{ background: 'white', border: '1px solid #e0e0e0', borderRadius: '6px', padding: '72px', textAlign: 'center', color: '#aaa', fontSize: '13px' }}>
              Running analysis…
            </div>
          )}
          {analysis && <AnalysisResults analysis={analysis} />}
        </div>
      </div>
    </div>
  );
}
