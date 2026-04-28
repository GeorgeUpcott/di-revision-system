'use client';
import { useState, useCallback } from 'react';
import type { AnalysisResult } from '@/lib/types';

interface Props {
  analysis: AnalysisResult;
  revCode: string;
  jobRef: string;
}

type RenderState = 'idle' | 'loading' | 'done' | 'error';

export default function SchematicViewer({ analysis, revCode, jobRef }: Props) {
  const rooms = analysis.scope.rooms.map(r => r.name);
  const [selectedRoom, setSelectedRoom] = useState(rooms[0] || '');
  const [renderState, setRenderState] = useState<RenderState>('idle');
  const [svgContent, setSvgContent] = useState('');
  const [error, setError] = useState('');

  const renderSchematic = useCallback(async (room: string) => {
    if (!room) return;
    setRenderState('loading');
    setError('');
    try {
      const res = await fetch('/api/schematic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          analysis,
          room,
          meta: {
            job_ref: jobRef,
            revision: revCode,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Render failed');
      setSvgContent(json.data.svg);
      setRenderState('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Render failed');
      setRenderState('error');
    }
  }, [analysis, jobRef, revCode]);

  function downloadSvg() {
    if (!svgContent) return;
    const safeName = selectedRoom.replace(/[^a-z0-9]/gi, '_').slice(0, 60);
    const blob = new Blob([svgContent], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Schematic_${jobRef}_${safeName}_Rev${revCode}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadPng() {
    if (!svgContent) return;
    const safeName = selectedRoom.replace(/[^a-z0-9]/gi, '_').slice(0, 60);
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgContent, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;

    const vb = svgEl.getAttribute('viewBox');
    let w = parseFloat(svgEl.getAttribute('width') || '1800');
    let h = parseFloat(svgEl.getAttribute('height') || '2400');
    if (vb) {
      const parts = vb.split(/\s+/);
      if (parts.length === 4) { w = parseFloat(parts[2]); h = parseFloat(parts[3]); }
    }

    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const svgBlob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(svgUrl);
      canvas.toBlob(blob => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Schematic_${jobRef}_${safeName}_Rev${revCode}.png`;
        a.click();
        URL.revokeObjectURL(url);
      }, 'image/png');
    };
    img.src = svgUrl;
  }

  function generateAll() {
    rooms.forEach(async (room, i) => {
      await new Promise(r => setTimeout(r, i * 600));
      try {
        const res = await fetch('/api/schematic', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ analysis, room, meta: { job_ref: jobRef, revision: revCode } }),
        });
        const json = await res.json();
        if (!res.ok) return;
        const safeName = room.replace(/[^a-z0-9]/gi, '_').slice(0, 60);
        const blob = new Blob([json.data.svg], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Schematic_${jobRef}_${safeName}_Rev${revCode}.svg`;
        a.click();
        URL.revokeObjectURL(url);
      } catch { /* skip failed rooms */ }
    });
  }

  return (
    <div>
      {/* Controls bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <select
          value={selectedRoom}
          onChange={e => setSelectedRoom(e.target.value)}
          style={{ padding: '8px 12px', border: '1px solid #ddd', borderRadius: '4px', fontSize: '13px', fontFamily: 'inherit', background: 'white', minWidth: '220px' }}
        >
          {rooms.map(r => <option key={r} value={r}>{r}</option>)}
        </select>

        <button
          onClick={() => renderSchematic(selectedRoom)}
          disabled={!selectedRoom || renderState === 'loading'}
          style={{ padding: '8px 16px', background: '#1a1a1a', color: 'white', border: 'none', borderRadius: '4px', fontWeight: 700, cursor: 'pointer', fontSize: '12px', opacity: renderState === 'loading' ? 0.5 : 1 }}
        >
          {renderState === 'loading' ? '⏳ Rendering…' : '⚡ Render'}
        </button>

        {renderState === 'done' && (<>
          <button onClick={downloadSvg} style={{ padding: '8px 14px', background: 'white', color: '#333', border: '1px solid #ddd', borderRadius: '4px', fontWeight: 600, cursor: 'pointer', fontSize: '12px' }}>
            ⬇ SVG
          </button>
          <button onClick={downloadPng} style={{ padding: '8px 14px', background: 'white', color: '#333', border: '1px solid #ddd', borderRadius: '4px', fontWeight: 600, cursor: 'pointer', fontSize: '12px' }}>
            ⬇ PNG
          </button>
        </>)}

        {rooms.length > 1 && (
          <button onClick={generateAll} style={{ padding: '8px 14px', background: 'var(--di-orange)', color: 'white', border: 'none', borderRadius: '4px', fontWeight: 700, cursor: 'pointer', fontSize: '12px', marginLeft: 'auto' }}>
            ⚡ Generate All Rooms ({rooms.length})
          </button>
        )}
      </div>

      {/* SVG canvas */}
      <div style={{
        background: '#f0f0f0', borderRadius: '6px', minHeight: '400px',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
        padding: '16px', overflow: 'auto',
        border: '1px solid #e0e0e0',
      }}>
        {renderState === 'idle' && (
          <div style={{ margin: 'auto', textAlign: 'center', color: '#bbb', padding: '60px' }}>
            <div style={{ fontSize: '36px', marginBottom: '10px' }}>📐</div>
            <div style={{ fontSize: '13px' }}>Select a room and click Render</div>
          </div>
        )}
        {renderState === 'loading' && (
          <div style={{ margin: 'auto', textAlign: 'center', color: '#aaa', padding: '60px', fontSize: '13px' }}>
            Rendering schematic…
          </div>
        )}
        {renderState === 'error' && (
          <div style={{ margin: 'auto', textAlign: 'center', color: 'var(--di-error)', padding: '40px', fontSize: '13px' }}>
            <strong>Render failed</strong><br />{error}
          </div>
        )}
        {renderState === 'done' && svgContent && (
          <div
            style={{ background: 'white', boxShadow: '0 4px 20px rgba(0,0,0,0.12)', maxWidth: '100%' }}
            dangerouslySetInnerHTML={{ __html: svgContent }}
          />
        )}
      </div>
    </div>
  );
}
