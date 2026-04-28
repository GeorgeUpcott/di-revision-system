'use client';
import { useState, useEffect } from 'react';
import deviceLib from '@/lib/di_device_library.json';

interface Device {
  id: string;
  label: string;
  manufacturer: string;
  model: string;
  category: string;
  zone: string;
  verified: boolean;
  inputs: [string, string][];
  outputs: [string, string][];
  patterns: string[];
}

const DEVICES: Device[] = deviceLib.devices as unknown as Device[];

const CATEGORIES = [...new Set(DEVICES.map(d => d.category))].sort();
const ZONES = [...new Set(DEVICES.map(d => d.zone))].sort();

export default function LibraryPage() {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [zoneFilter, setZoneFilter] = useState('');
  const [selected, setSelected] = useState<Device | null>(null);

  const filtered = DEVICES.filter(d => {
    const q = search.toLowerCase();
    const matchSearch = !q || d.manufacturer.toLowerCase().includes(q) || d.model.toLowerCase().includes(q) || d.label.toLowerCase().includes(q) || d.id.toLowerCase().includes(q);
    const matchCat = !catFilter || d.category === catFilter;
    const matchZone = !zoneFilter || d.zone === zoneFilter;
    return matchSearch && matchCat && matchZone;
  });

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '4px' }}>Device Library</h1>
          <p style={{ fontSize: '12px', color: '#888' }}>
            v{deviceLib.library_version} · {DEVICES.length} devices · last updated {deviceLib.last_updated}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <span style={{ fontSize: '11px', color: '#888', alignSelf: 'center' }}>
            {filtered.length} shown
          </span>
          <a
            href="/api/library/export"
            style={{ padding: '8px 16px', background: 'white', color: '#333', border: '1px solid #ddd', borderRadius: '4px', fontWeight: 600, textDecoration: 'none', fontSize: '12px' }}
          >
            ⬇ Export JSON
          </a>
        </div>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '16px' }}>
        <input
          type="text"
          placeholder="Search manufacturer, model, label…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ flex: 1, padding: '8px 12px', border: '1px solid #ddd', borderRadius: '4px', fontSize: '13px', fontFamily: 'inherit', background: 'white' }}
        />
        <select value={catFilter} onChange={e => setCatFilter(e.target.value)}
          style={{ padding: '8px 12px', border: '1px solid #ddd', borderRadius: '4px', fontSize: '13px', fontFamily: 'inherit', background: 'white' }}>
          <option value="">All categories</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
        </select>
        <select value={zoneFilter} onChange={e => setZoneFilter(e.target.value)}
          style={{ padding: '8px 12px', border: '1px solid #ddd', borderRadius: '4px', fontSize: '13px', fontFamily: 'inherit', background: 'white' }}>
          <option value="">All zones</option>
          {ZONES.map(z => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
        </select>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: selected ? '1fr 380px' : '1fr', gap: '16px', alignItems: 'start' }}>
        {/* Table */}
        <div style={{ background: 'white', border: '1px solid #e0e0e0', borderRadius: '6px', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #e0e0e0', background: '#fafafa' }}>
                {['Manufacturer', 'Model', 'Label', 'Category', 'Zone', 'I/O', 'Status'].map(h => (
                  <th key={h} style={{ padding: '9px 12px', textAlign: 'left', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#999' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(d => (
                <tr
                  key={d.id}
                  onClick={() => setSelected(selected?.id === d.id ? null : d)}
                  style={{
                    borderBottom: '1px solid #f5f5f5',
                    cursor: 'pointer',
                    background: selected?.id === d.id ? 'var(--di-orange-light)' : 'white',
                  }}
                  onMouseEnter={e => { if (selected?.id !== d.id) e.currentTarget.style.background = '#fafafa'; }}
                  onMouseLeave={e => { if (selected?.id !== d.id) e.currentTarget.style.background = 'white'; }}
                >
                  <td style={{ padding: '7px 12px', fontWeight: 600 }}>{d.manufacturer}</td>
                  <td style={{ padding: '7px 12px', fontFamily: 'monospace', fontSize: '11px' }}>{d.model}</td>
                  <td style={{ padding: '7px 12px', color: '#666', fontSize: '11px' }}>{d.label.replace(/\n/g, ' / ')}</td>
                  <td style={{ padding: '7px 12px', fontSize: '10px', color: '#888' }}>{d.category.replace(/_/g, ' ')}</td>
                  <td style={{ padding: '7px 12px', fontSize: '10px', color: '#aaa' }}>{d.zone.replace(/_/g, ' ')}</td>
                  <td style={{ padding: '7px 12px', fontSize: '10px', color: '#888', fontFamily: 'monospace' }}>
                    {d.inputs.length}in / {d.outputs.length}out
                  </td>
                  <td style={{ padding: '7px 12px' }}>
                    {d.verified ? <span className="badge badge-ok">✓</span> : <span className="badge badge-warn">unverified</span>}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={7} style={{ padding: '40px', textAlign: 'center', color: '#bbb' }}>No devices match</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Device detail panel */}
        {selected && (
          <div style={{ background: 'white', border: '1px solid #e0e0e0', borderRadius: '6px', padding: '18px', position: 'sticky', top: '80px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '14px' }}>{selected.manufacturer}</div>
                <div style={{ fontFamily: 'monospace', fontSize: '13px', color: 'var(--di-orange)', fontWeight: 700 }}>{selected.model}</div>
              </div>
              <button onClick={() => setSelected(null)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#bbb', fontSize: '16px' }}>✕</button>
            </div>

            <Row label="Label" value={selected.label.replace(/\n/g, ' / ')} />
            <Row label="Category" value={selected.category.replace(/_/g, ' ')} />
            <Row label="Zone" value={selected.zone.replace(/_/g, ' ')} />
            <Row label="ID" value={selected.id} mono />
            <Row label="Verified" value={selected.verified ? 'Yes' : 'No'} />

            {selected.inputs.length > 0 && (
              <div style={{ marginTop: '12px' }}>
                <div style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#999', marginBottom: '6px' }}>Inputs ({selected.inputs.length})</div>
                {selected.inputs.map(([name, type], i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', padding: '3px 0', borderBottom: '1px solid #f5f5f5' }}>
                    <span>{name}</span>
                    <span style={{ fontFamily: 'monospace', color: '#aaa', fontSize: '10px' }}>{type}</span>
                  </div>
                ))}
              </div>
            )}

            {selected.outputs.length > 0 && (
              <div style={{ marginTop: '12px' }}>
                <div style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#999', marginBottom: '6px' }}>Outputs ({selected.outputs.length})</div>
                {selected.outputs.map(([name, type], i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', padding: '3px 0', borderBottom: '1px solid #f5f5f5' }}>
                    <span>{name}</span>
                    <span style={{ fontFamily: 'monospace', color: '#aaa', fontSize: '10px' }}>{type}</span>
                  </div>
                ))}
              </div>
            )}

            {selected.patterns.length > 0 && (
              <div style={{ marginTop: '12px' }}>
                <div style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#999', marginBottom: '6px' }}>Match Patterns</div>
                {selected.patterns.map((p, i) => (
                  <div key={i} style={{ fontFamily: 'monospace', fontSize: '10px', color: '#666', padding: '2px 0' }}>{p}</div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', padding: '4px 0', borderBottom: '1px solid #f5f5f5' }}>
      <span style={{ color: '#888', fontWeight: 600 }}>{label}</span>
      <span style={{ fontFamily: mono ? 'monospace' : 'inherit', fontSize: mono ? '11px' : '12px' }}>{value}</span>
    </div>
  );
}
