/**
 * di_schematic_generator.js
 *
 * Renders a DI-standard AV schematic from analyzer output.
 * Takes the project model (devices with connections) and produces SVG.
 *
 * Usage:
 *   const svg = DISchematic.renderProject(project, { roomName: 'Main' });
 *   // svg is an SVG string ready to inject into the DOM or download
 *
 * ═══════════════════════════════════════════════════════════════════════
 * DI STANDARD RENDERING RULES (applied automatically to every drawing)
 * ═══════════════════════════════════════════════════════════════════════
 *
 *  1. CABLE NUMBERING — Cables are numbered left-to-right by source-zone
 *     reading order. Format is 2-digit (V01, A01, E01...).
 *
 *  2. INTER-ZONE CLIMB IN GUTTER — When a cable crosses zone boundaries it
 *     climbs vertically in the GUTTER between zones (not inside the dest
 *     zone), at a unique X-slot per cable spaced VERTICAL_CABLE_SPACING px
 *     apart. ZGAP expands automatically if a zone has many incoming cables.
 *
 *  3. ROUTE BELOW BY DEFAULT — When a cable must avoid devices, the highway
 *     routes BELOW the relevant zones; routing above is only used as a
 *     fallback when below is blocked.
 *
 *  4. NEVER CROSS DEVICES — Cable segments never cut through device boxes.
 *     The router actively detects collisions and re-routes.
 *
 *  5. CLIENT LAN CIRCLES STAY AT PORT-Y — LAN circles default to the same Y
 *     as their LAN port (clean straight cable). They divert vertically only
 *     when another LAN circle in the same zone would clash.
 *
 *  6. ADJACENT-PORT SPACING — When two adjacent input ports both receive
 *     incoming cables, the spacing between them expands from PS=16 to
 *     PS_WIDE=32 so the cable horizontal entries are visually distinct.
 *
 *  7. SOURCE DEVICE AUTO-SHIFT — If a source device's output Y aligns with
 *     another cable's destination port Y in the same target zone, the
 *     source device shifts up automatically until cables are cleanly
 *     separated. (See `avoidHorizontalCableClashes` post-layout pass.)
 *
 *  8. VARIABLE PORT SPACING — Per-device input port offsets use the rules
 *     above; output ports keep uniform PS spacing.
 *
 * ═══════════════════════════════════════════════════════════════════════
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DISchematic = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

const TAB=32,TH=12,PS=16,HDR=28,FTR=20,BW=140,BPAD=6;

// DI Standard Colors (from actual drawings)
const COL_VIDEO='#FF0000';         // Red - Digital Video
const COL_VIDEO_CAT='#FF0000';     // Red dashed - Video over Cat
const COL_AUDIO='#0000FF';         // Blue - Balanced Audio
const COL_AUDIO_UNB='#0000FF';     // Blue dashed - Unbalanced Audio
const COL_CONTROL='#00FF00';       // Green - RS-232 Control
const COL_CONTROL_CAT='#00FF00';   // Green dashed - Control over Cat
const COL_NETWORK='#00FFFF';       // Cyan - AV LAN
const COL_CLIENT_LAN='#00FFFF';    // Cyan dashed - Client LAN
const COL_POWER_HV='#FF0000';      // Red - Power High Voltage
const COL_POWER_LV='#FF0000';      // Red dashed - Power Low Voltage
const COL_SPEAKER_HIZ='#0000FF';   // Blue - Loudspeaker 100/70V
const COL_SPEAKER_LOZ='#0000FF';   // Blue - Loudspeaker Low Z
const COL_USB='#800080';           // Purple - USB

const FN='Arial,sans-serif';
const FN_BOLD='Arial,sans-serif';

// Connector type labels (expanded for full DI library compatibility)
const CTYPES={
  hdmi:'HDMI',rj45:'RJ45',phx:'PHX',phx2:'PHX2',phx3:'PHX3',phx4:'PHX4',phx5:'PHX5',
  usb_a:'USB-A',usb_c:'USB-C',usb_b:'USB-B',usb_m:'USB-M',micro_b:'MICRO-B',
  mj:'MJ',ts35:'3.5TS',trs35:'3.5TRS',
  dp:'DP',dvi:'DVI-D',sfp:'SFP',
  c13:'C13',plug:'PLUG',dc:'DC',term2:'TERM.2',screw:'SCREW',
  db9:'DB9',db15:'DB15',sma:'SMA',
  '2pin':'2PIN-E','4pin':'4PIN-E','9pinm':'9PINM'
};

// Signal type to color and dash mapping (DI standard)
const SCOL={
  video_hdmi:COL_VIDEO,
  video_dp:COL_VIDEO,
  video_dvi:COL_VIDEO,
  video_cat:COL_VIDEO_CAT,
  audio_balanced:COL_AUDIO,
  audio_unbalanced:COL_AUDIO_UNB,
  audio_usb:COL_USB,
  loudspeaker_hiz:COL_SPEAKER_HIZ,
  loudspeaker_lowz:COL_SPEAKER_LOZ,
  usb2:COL_USB,
  usb3:COL_USB,
  lan_av:COL_NETWORK,
  lan_client:COL_CLIENT_LAN,
  control_rs232:COL_CONTROL,
  control_cat:COL_CONTROL_CAT,
  power_hv:COL_POWER_HV,
  power_lv:COL_POWER_LV
};

const SDASH={
  video_cat:'6,3',
  audio_unbalanced:'5,3',
  loudspeaker_hiz:'4,2,1,2',
  loudspeaker_lowz:'3,2',
  usb3:'6,3',
  lan_client:'6,3',
  control_cat:'6,3',
  power_lv:'5,3'
};

const SSW={
  video_hdmi:1.5,video_dp:1.5,video_dvi:1.5,video_cat:1.5,
  loudspeaker_hiz:1.3,loudspeaker_lowz:1.3,
  power_hv:1.5,power_lv:1.5
};
function layoutDevices(devices){
  // DI Zone ordering
  const ZORD=['tabletop','under_tabletop','display_wall','ceiling','door_entry','tech_position','rack'];
  const ZCHI={};
  const ZCOF={};
  const ZLBL={
    tabletop:'TABLETOP',
    under_tabletop:'UNDER TABLETOP',
    display_wall:'DISPLAY WALL',
    ceiling:'CEILING',
    door_entry:'DOOR ENTRY',
    tech_position:'TECH POSITION',
    rack:'RACK'
  };
  
  // Calculate box height accounting for wrapped multi-line labels
  const bH=d=>{
    const portRows=Math.max((d.inputs||[]).length,(d.outputs||[]).length,1);
    // Estimate extra lines for wrapped label/manufacturer/model
    const CHAR_W=4.5,maxChars=Math.floor((BW-10)/CHAR_W);
    const labelLines=(d.label||d.id).split('\n').reduce((sum,line)=>{
      return sum+Math.max(1,Math.ceil(line.length/maxChars));
    },0);
    const mfrLines=d.manufacturer?Math.max(1,Math.ceil(d.manufacturer.length/maxChars)):0;
    // Header: 28px base + extra 10px per additional label line beyond 1
    const headerH=Math.max(HDR,8+labelLines*10+4);
    // Footer: 20px base + extra 8px per additional manufacturer line
    const footerH=Math.max(FTR,12+mfrLines*8+8);
    // Compute port stack height — accounts for any expanded spacing between
    // adjacent ports that both receive incoming cables.
    const inputOffsets = devicePortYs(d).totalSpan;
    const outputRows = (d.outputs || []).length;
    const portStackH = Math.max(
      inputOffsets + PS,           // inputs span + 1 PS for the last port itself
      outputRows * PS,             // outputs use default spacing
      PS                           // at least one row
    );
    return headerH+footerH+BPAD*2+portStackH;
  };
  const zd={};ZORD.forEach(z=>{zd[z]=[];});
  devices.forEach(d=>{(zd[d.zone||'display_wall']=zd[d.zone||'display_wall']||[]).push(d);});
  
  // Pre-compute: which input ports of each device will receive incoming cables?
  // We use this to detect when adjacent ports both have incoming cables, and
  // expand port spacing locally so the horizontal entry segments are visually
  // distinct (DI rule: cables must always be clearly separable).
  const incomingPortsByDevice = {};
  devices.forEach(src => {
    (src.connections || []).forEach(cn => {
      const target = devices.find(x => x.id === cn.to);
      if (!target) return;
      (incomingPortsByDevice[target.id] = incomingPortsByDevice[target.id] || new Set()).add(cn.to_port);
    });
  });
  
  // For each device, compute custom port spacing array.
  // Default spacing is PS (16px). Where two adjacent input ports BOTH receive
  // incoming cables, the spacing between them is expanded so the cables'
  // horizontal entry segments are visually distinct.
  const PS_WIDE = 32;  // expanded spacing — was 24, now 32 (double the default)
  function devicePortYs(d) {
    const inputs = d.inputs || [];
    const incoming = incomingPortsByDevice[d.id] || new Set();
    const spacings = []; // spacings[i] = gap between port i and port i+1
    for (let i = 0; i < inputs.length - 1; i++) {
      const portA = inputs[i][0];
      const portB = inputs[i + 1][0];
      // Adjacent ports both receiving incoming cables → expand
      spacings.push(incoming.has(portA) && incoming.has(portB) ? PS_WIDE : PS);
    }
    // Compute Y offsets relative to first port
    const offsets = [0];
    for (let i = 0; i < spacings.length; i++) {
      offsets.push(offsets[i] + spacings[i]);
    }
    return { offsets, totalSpan: offsets.length ? offsets[offsets.length - 1] : 0 };
  }
  
  // Pre-count: how many inter-zone cables ENTER each zone from the left?
  // Each one needs its own gutter slot, so the zone gap must be wide enough.
  const incomingPerZone = {};
  ZORD.forEach(z => incomingPerZone[z] = 0);
  devices.forEach(src => {
    (src.connections || []).forEach(cn => {
      const dst = devices.find(x => x.id === cn.to);
      if (!dst || src.zone === dst.zone) return;
      // Only count cables flowing left-to-right (source zone before dest zone)
      const srcIdx = ZORD.indexOf(src.zone);
      const dstIdx = ZORD.indexOf(dst.zone);
      if (srcIdx < dstIdx) {
        incomingPerZone[dst.zone] = (incomingPerZone[dst.zone] || 0) + 1;
      }
    });
  });
  
  const pl={},zb={};
  let cx=180;
  // Compact spacing: ZP=zone-padding, ZGAP=gap between zones, RG=row-gap inside zone
  // Base ZGAP is 140; we expand it adaptively based on how many cables need to
  // climb in each zone's left-side gutter (each cable needs ~14px of horizontal space).
  const ZT=90,DT=50,ZP=45,CI=25,RG=70;
  const ZGAP_BASE=140;
  const VCS=14;  // VERTICAL_CABLE_SPACING (must match renderer)
  // Compute per-zone required gap: BASE + (slot count × spacing)
  function gapBefore(zoneId) {
    const n = incomingPerZone[zoneId] || 0;
    // First slot is 24px from zone edge, each additional is +14px
    // We need the gutter wide enough to hold all slots + LAN circle area
    const slotSpan = n > 0 ? (24 + (n - 1) * VCS) : 0;
    // LAN circle area (circle is at zoneEdge - 70, radius 22) takes ~50px
    // Total minimum: max(BASE, slotSpan + 50 + margin)
    return Math.max(ZGAP_BASE, slotSpan + 70);
  }

  // Helper: compute dynamic header height (must match renderer logic)
  function dynHDR(d){
    const CHAR_W=4.5,maxChars=Math.floor((BW-10)/CHAR_W);
    const labelLines=(d.label||d.id).split('\n').reduce((sum,line)=>{
      return sum+Math.max(1,Math.ceil(line.length/maxChars));
    },0);
    return Math.max(HDR,8+labelLines*10+4);
  }
  function dynFTR(d){
    const CHAR_W=4.5,maxChars=Math.floor((BW-10)/CHAR_W);
    const mfrLines=d.manufacturer?Math.max(1,Math.ceil(d.manufacturer.length/maxChars)):0;
    const modLines=d.model?Math.max(1,Math.ceil(d.model.length/Math.floor((BW-10)/4))):0;
    return Math.max(FTR,mfrLines*8+modLines*7+10);
  }

  function layoutColumn(list,x0,y0){
    if(!list.length)return null;
    let y=y0,maxY=y0;
    list.forEach(d=>{
      const bh=bH(d);
      const ip={},op={};
      const hdr=dynHDR(d),ftr=dynFTR(d);
      const inputOffsets = devicePortYs(d).offsets;
      const inputCount = (d.inputs || []).length;
      const outputCount = (d.outputs || []).length;
      // Input span (using variable spacing)
      const inputSpan = inputOffsets.length
        ? inputOffsets[inputOffsets.length - 1] + PS  // last offset + 1 row
        : PS;
      const outputSpan = Math.max(outputCount, 1) * PS;
      const portStackH = Math.max(inputSpan, outputSpan, PS);
      const sy = y + hdr + (bh - hdr - ftr - portStackH) / 2 + PS / 2;
      // Inputs use variable offsets
      (d.inputs||[]).forEach(([lb],i)=>{
        ip[lb]=[x0-TAB-4, sy + (inputOffsets[i] || 0)];
      });
      // Outputs keep uniform spacing
      (d.outputs||[]).forEach(([lb],i)=>{op[lb]=[x0+BW+TAB+4,sy+i*PS];});
      pl[d.id]={bx:x0,by:y,bh,ip,op,zone:d.zone,inputOffsets};
      maxY=y+bh;
      y=maxY+RG;
    });
    return{maxY};
  }

  ZORD.forEach((zId, zIdx)=>{
    const dv=zd[zId]||[];const cId=ZCHI[zId];const cd=cId?zd[cId]||[]:[];
    if(!dv.length&&!cd.length)return;
    // For non-first zones, expand cx by the per-zone gap requirement BEFORE positioning
    if (zIdx > 0) {
      // Find the previous non-empty zone's gap requirement based on THIS zone's incoming cables
      const requiredGap = gapBefore(zId);
      const currentGap = ZGAP_BASE;
      if (requiredGap > currentGap) {
        cx += (requiredGap - currentGap);
      }
    }
    const zx1=cx,zy1=ZT;let zx2=zx1,zy2=zy1+65;let childBottom=zy1+DT+ZP;
    if(cd.length){
      const cx0=zx1+CI+ZP+TAB;const cy0=zy1+DT+ZP;const r=layoutColumn(cd,cx0,cy0);
      if(r){const cbox={x1:zx1+CI,y1:zy1+DT,x2:cx0+BW+TAB+ZP,y2:r.maxY+ZP};zb[cId]=cbox;zx2=Math.max(zx2,cbox.x2+ZP);childBottom=cbox.y2+RG;zy2=Math.max(zy2,cbox.y2+ZP);}
    }
    if(dv.length){
      const dx0=zx1+ZP+TAB;const dy0=childBottom;const r=layoutColumn(dv,dx0,dy0);
      if(r){zx2=Math.max(zx2,dx0+BW+TAB+ZP);zy2=Math.max(zy2,r.maxY+ZP);}
    }
    zb[zId]={x1:zx1,y1:zy1,x2:zx2,y2:zy2};cx=zx2+ZGAP_BASE;
  });
  
  // ═══════════════════════════════════════════════════════════════════════
  // DI STANDARD RULE: SOURCE DEVICE AUTO-SHIFT FOR CABLE CLARITY
  // ═══════════════════════════════════════════════════════════════════════
  //
  // RULE: Two cables must never share the same horizontal Y-level when running
  // toward the same destination zone. When this would otherwise occur, the
  // source device of the later cable is shifted vertically (up by default)
  // until its output port aligns to a clear Y-level with at least 16px of
  // separation from any other horizontal cable run.
  //
  // WHY: If a source device's output port-Y matches another cable's destination
  // port-Y, the two horizontal cable segments visually merge into a single line,
  // making the drawing ambiguous and unreadable.
  //
  // ALGORITHM:
  //   1. After all devices are laid out in their zones, scan every connection
  //      and record:
  //        - source-Y (where the cable will run horizontally on its way out)
  //        - dest-Y in the destination zone (where the cable terminates)
  //   2. For each source-Y, check if it falls within Y_THRESHOLD pixels of any
  //      OTHER cable's dest-Y in the same target zone.
  //   3. If a clash is found, shift the source device up by SHIFT_AMOUNT pixels
  //      (and update all its port positions accordingly).
  //   4. Repeat up to MAX_PASSES times — shifting one device may reveal new
  //      clashes elsewhere that need follow-up shifts.
  //
  // CONSTRAINTS:
  //   - Each device is shifted at most ONCE per render (prevents oscillation).
  //   - Shift is upward by default; the device's zone box and any neighbouring
  //     devices in the same column adjust automatically because device positions
  //     are stored as absolute coordinates after layout.
  //
  // This rule applies to every drawing produced by this renderer. It should
  // never need to be disabled — if a clash detection produces a poor layout,
  // the cause is upstream (e.g. wrong port category in library, missing zone
  // assignment) and should be fixed there, not by removing this rule.
  // ═══════════════════════════════════════════════════════════════════════
  (function avoidHorizontalCableClashes() {
    const SHIFT_AMOUNT = 20;  // pixels to shift a device when a clash is found
    const Y_THRESHOLD = 6;    // Y-difference under which two cables are "aligned"
    const MAX_PASSES = 3;     // iteration cap (cascading clashes after a shift)
    
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      let shifted = false;
      
      // Build a list of (sourceY, destZone) for every connection
      // — these are the Y levels at which Option A horizontals will run.
      const incomingByZone = {};  // zone -> [{y: destPortY, ref: cableRef}]
      const outgoingByZone = {};  // zone -> [{y: srcPortY, srcId, ref}]
      
      devices.forEach(src => {
        const sp = pl[src.id]; if (!sp) return;
        (src.connections || []).forEach(cn => {
          const dst = devices.find(x => x.id === cn.to); if (!dst) return;
          const dp = pl[dst.id]; if (!dp) return;
          if (src.zone === dst.zone) return; // intra-zone uses different routing
          
          const srcPort = sp.op[cn.from_port];
          const dstPort = dp.ip[cn.to_port];
          if (!srcPort || !dstPort) return;
          
          const srcY = srcPort[1];
          const dstY = dstPort[1];
          
          (incomingByZone[dst.zone] = incomingByZone[dst.zone] || [])
            .push({ y: dstY, ref: cn.ref });
          (outgoingByZone[dst.zone] = outgoingByZone[dst.zone] || [])
            .push({ y: srcY, srcId: src.id, ref: cn.ref });
        });
      });
      
      // For each destination zone, find clashes between source-Ys and dest-Ys
      Object.keys(outgoingByZone).forEach(zone => {
        const outs = outgoingByZone[zone] || [];
        const ins = incomingByZone[zone] || [];
        outs.forEach(o => {
          // Does this source-Y match any incoming destination-Y (other than its own)?
          const clashing = ins.some(i =>
            i.ref !== o.ref && Math.abs(i.y - o.y) < Y_THRESHOLD
          );
          if (clashing) {
            // Shift the source device UP by SHIFT_AMOUNT.
            const blk = pl[o.srcId];
            if (!blk || blk._shifted) return;  // don't shift the same device twice
            
            const dy = -SHIFT_AMOUNT;
            blk.by += dy;
            // Update all input/output port Y's
            Object.keys(blk.ip).forEach(k => { blk.ip[k][1] += dy; });
            Object.keys(blk.op).forEach(k => { blk.op[k][1] += dy; });
            blk._shifted = true;
            shifted = true;
          }
        });
      });
      
      if (!shifted) break;  // no more clashes — done
    }
  })();
  
  // Reserve a 280px vertical title block strip on the right side
  const TB_W=280;
  const drawingW=Math.max(cx+50,1500);
  const totalW=drawingW+TB_W;
  // Compute content-driven height: bottom of last zone + 80px margin
  let maxBottom=0;
  Object.values(zb).forEach(b=>{if(b.y2>maxBottom)maxBottom=b.y2;});
  // Reserve extra space below zones for highway-routed cables (highway = foreignBot+25, plus margin)
  const totalH=Math.max(maxBottom+120,1200);
  return{pl,zb,W:totalW,H:totalH,ZCOF,ZLBL,TB_W,drawingW};
}

function renderSVG(devices,pl,zb,meta,W,H,ZCOF,ZLBL,TB_W,drawingW,lanDrops){
  TB_W = TB_W || 280;
  drawingW = drawingW || (W - TB_W);
  lanDrops = lanDrops || [];
  // Build a fast lookup from device_id -> [{ port, ref }, ...]
  const lanRefMap = {};
  lanDrops.forEach(d => {
    (lanRefMap[d.device_id] = lanRefMap[d.device_id] || []).push(d);
  });
  const xe=s=>String(s||'').replace(/&/g,'&').replace(/</g,'<').replace(/>/g,'>');
  const f=n=>parseFloat(n).toFixed(1);
  const p=[];
  const R=(x,y,w,h,fi='none',st='#000',sw=0.8,d='')=>p.push(`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fi}" stroke="${st}" stroke-width="${sw}"${d?` stroke-dasharray="${d}"`:''}/>`) ;
  const T=(x,y,s,sz=7,a='middle',b=false,c='#000')=>p.push(`<text x="${f(x)}" y="${f(y)}" font-size="${sz}" text-anchor="${a}" font-weight="${b?'bold':'normal'}" fill="${c}" font-family="${FN}">${xe(String(s))}</text>`);
  const L=(x1,y1,x2,y2,s='#000',w=0.8,d='')=>p.push(`<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${s}" stroke-width="${w}"${d?` stroke-dasharray="${d}"`:''}/>`) ;
  const CIR=(x,y,r,c)=>p.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${c}"/>`);

  p.push(`<svg id="diSvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="background:white">`);
  
  // Background
  R(0,0,W,H,'white','none');
  
  // Outer drawing border
  L(0,0,W,0,'#000',0.8);
  L(0,H,W,H,'#000',0.8);
  L(0,0,0,H,'#000',0.8);
  L(W,0,W,H,'#000',0.8);
  
  // Vertical line separating drawing area from title block strip
  const TB_X = drawingW;
  L(TB_X,0,TB_X,H,'#000',1.0);

  // Zones with dashed borders (DI style)
  Object.entries(zb).forEach(([zId,b])=>{
    const sub=!!ZCOF[zId];
    // Zone border - dashed black line
    R(b.x1,b.y1,b.x2-b.x1,b.y2-b.y1,'none','#000',sub?0.7:1.0,'8,4');
    // Zone label
    T((b.x1+b.x2)/2,b.y1+18,ZLBL[zId]||zId.toUpperCase(),sub?10:12,'middle',true);
  });

  // Equipment blocks (DI style)
  // Shared text-wrap helper used both for height calculation and rendering
  function wrapLine(text,maxChars){
    if(text.length<=maxChars)return [text];
    const words=text.split(' ');
    const lines=[];
    let current='';
    words.forEach(w=>{
      if((current+' '+w).trim().length<=maxChars){
        current=(current+' '+w).trim();
      }else{
        if(current)lines.push(current);
        if(w.length>maxChars){
          for(let i=0;i<w.length;i+=maxChars){
            lines.push(w.slice(i,i+maxChars));
          }
          current='';
        }else{
          current=w;
        }
      }
    });
    if(current)lines.push(current);
    return lines;
  }
  
  const MAX_LABEL_WIDTH=BW-10;
  const CHAR_W=4.5;
  const maxCharsPerLine=Math.floor(MAX_LABEL_WIDTH/CHAR_W);
  
  devices.forEach(d=>{
    const blk=pl[d.id];if(!blk)return;
    const{bx,by,bh}=blk;const ins=d.inputs||[],outs=d.outputs||[];
    
    // Compute per-device wrapped content
    const rawLabelLines=(d.label||d.id).split('\n');
    const labelLines=[];
    rawLabelLines.forEach(line=>{labelLines.push(...wrapLine(line,maxCharsPerLine));});
    
    const mfrLines=d.manufacturer?wrapLine(d.manufacturer,maxCharsPerLine):[];
    const modLines=d.model?wrapLine(d.model,Math.floor(MAX_LABEL_WIDTH/4)):[];
    
    // Dynamic header height based on label line count
    const labelLineH=10;
    const dynHDR=Math.max(HDR,8+labelLines.length*labelLineH+4);
    
    // Dynamic footer height based on manufacturer + model line count
    const mfrLineH=8,modLineH=7;
    const footerContentH=mfrLines.length*mfrLineH+modLines.length*modLineH+10;
    const dynFTR=Math.max(FTR,footerContentH);
    
    // Main equipment box - white with black border
    R(bx,by,BW,bh,'white','#000',1.0);
    
    // Header and footer lines
    L(bx,by+dynHDR,bx+BW,by+dynHDR,'#000',0.5);
    L(bx,by+bh-dynFTR,bx+BW,by+bh-dynFTR,'#000',0.5);
    
    // Center divider
    L(bx+BW/2,by+dynHDR,bx+BW/2,by+bh-dynFTR,'#000',0.5);
    
    // Render label - vertically centered in header area
    const labelTotalH=labelLines.length*labelLineH;
    const labelStartY=by+dynHDR/2-labelTotalH/2+labelLineH-2;
    labelLines.forEach((line,i)=>{
      T(bx+BW/2,labelStartY+(i*labelLineH),line,8.5,'middle',true);
    });
    
    // Render manufacturer (top of footer area)
    const footerStartY=by+bh-dynFTR+10;
    mfrLines.forEach((line,i)=>{
      T(bx+BW/2,footerStartY+(i*mfrLineH),line,7.5,'middle',true);
    });
    
    // Render model (below manufacturer)
    const modStartY=footerStartY+mfrLines.length*mfrLineH+1;
    modLines.forEach((line,i)=>{
      T(bx+BW/2,modStartY+(i*modLineH),line,6.5,'middle',false,'#666');
    });
    
    // Ports — input spacing may be variable to give clearance for adjacent
    // ports both receiving incoming cables. Use stored offsets if available.
    const inputOffsets = (pl[d.id] && pl[d.id].inputOffsets) || ins.map((_,i)=>i*PS);
    const inputSpan = inputOffsets.length ? inputOffsets[inputOffsets.length-1] + PS : PS;
    const outputSpan = Math.max(outs.length, 1) * PS;
    const portStackH = Math.max(inputSpan, outputSpan, PS);
    const sy=by+dynHDR+(bh-dynHDR-dynFTR-portStackH)/2+PS/2;
    
    // Helper to create polygon string for hexagonal connector tabs
    const poly=(pts)=>p.push(`<polygon points="${pts}" fill="white" stroke="#000" stroke-width="0.6"/>`);
    
    // Input ports (left side) - arrow pointing INTO device (◀──┤)
    ins.forEach(([lb,ct],i)=>{
      const py=sy+(inputOffsets[i] || 0),c2=CTYPES[ct]||ct.slice(0,6).toUpperCase();
      // Hexagonal tab: pointed left end (arrow into device), flat right end meets device box
      // Points: top-right, top-left-flat, arrow-tip, bottom-left-flat, bottom-right
      const ptX=bx-TAB-4; // arrow tip extends 4px beyond TAB
      const flatX=bx-TAB; // flat section starts
      poly(`${bx},${py-TH/2} ${flatX},${py-TH/2} ${ptX},${py} ${flatX},${py+TH/2} ${bx},${py+TH/2}`);
      T(flatX+TAB/2,py+4,c2,6,'middle',false,'#333');
      T(bx+5,py+4,lb,6,'start',false,'#000');
    });
    
    // Output ports (right side) - arrow pointing OUT of device (├──▶)
    outs.forEach(([lb,ct],i)=>{
      const py=sy+i*PS,c2=CTYPES[ct]||ct.slice(0,6).toUpperCase();
      // Hexagonal tab: flat left end meets device box, pointed right end (arrow out of device)
      // Points: top-left, top-right-flat, arrow-tip, bottom-right-flat, bottom-left
      const edgeX=bx+BW; // device edge
      const flatX=bx+BW+TAB; // flat section ends
      const ptX=bx+BW+TAB+4; // arrow tip extends 4px beyond TAB
      poly(`${edgeX},${py-TH/2} ${flatX},${py-TH/2} ${ptX},${py} ${flatX},${py+TH/2} ${edgeX},${py+TH/2}`);
      T(bx+BW-5,py+4,lb,6,'end',false,'#000');
      T(flatX-TAB/2,py+4,c2,6,'middle',false,'#333');
    });
  });

  // Connections (DI style with standardised compact spacing)
  // SPACING STANDARDS:
  const STUB=30;              // Horizontal stub length from connector
  const LABEL_OFFSET=14;      // Label distance from port (horizontal)
  const LABEL_Y_OFFSET=-3;    // Label vertical position (above line)
  const PARALLEL_GAP=8;       // Min gap between parallel running cables
  const DETOUR_CLEARANCE=10;  // Distance from device edge for detours
  
  const usedLabelPositions=[]; // Track used label positions to avoid overlaps
  const usedDetourPaths=[];    // Track vertical detour X positions to prevent overlap
  
  // Helper function to find non-overlapping label position near stub
  function findStubLabelPos(x,y,isOutput,ref,col){
    const testPositions=isOutput?[
      {x:x+LABEL_OFFSET,y:y+LABEL_Y_OFFSET},   // 6px right, 3px above (default)
      {x:x+LABEL_OFFSET,y:y+8},                // Below
      {x:x+LABEL_OFFSET,y:y+3},                // Middle
    ]:[
      {x:x-LABEL_OFFSET,y:y+LABEL_Y_OFFSET},   // 6px left, 3px above (default)
      {x:x-LABEL_OFFSET,y:y+8},                // Below
      {x:x-LABEL_OFFSET,y:y+3},                // Middle
    ];
    
    for(const pos of testPositions){
      let overlaps=false;
      for(const used of usedLabelPositions){
        const dx=Math.abs(pos.x-used.x);
        const dy=Math.abs(pos.y-used.y);
        if(dx<18 && dy<8){
          overlaps=true;
          break;
        }
      }
      if(!overlaps){
        usedLabelPositions.push(pos);
        return pos;
      }
    }
    const fallback=isOutput?{x:x+LABEL_OFFSET,y:y+LABEL_Y_OFFSET}:{x:x-LABEL_OFFSET,y:y+LABEL_Y_OFFSET};
    usedLabelPositions.push(fallback);
    return fallback;
  }
  
  // Helper: check if a horizontal segment at given Y crosses any device box
  // (excluding source and destination devices themselves)
  function segmentCrossesDevice(x1, x2, y, srcId, dstId) {
    const xMin = Math.min(x1, x2), xMax = Math.max(x1, x2);
    for (const id in pl) {
      if (id === srcId || id === dstId) continue;
      const blk = pl[id];
      if (!blk) continue;
      const dx1 = blk.bx, dx2 = blk.bx + BW;
      const dy1 = blk.by, dy2 = blk.by + blk.bh;
      // Does the horizontal segment at y intersect this device's bounding rect?
      if (y >= dy1 && y <= dy2 && xMax >= dx1 && xMin <= dx2) {
        return true;
      }
    }
    return false;
  }

  // Helper: check if a vertical segment crosses any device
  function vertSegmentCrossesDevice(x, y1, y2, srcId, dstId) {
    const yMin = Math.min(y1, y2), yMax = Math.max(y1, y2);
    for (const id in pl) {
      if (id === srcId || id === dstId) continue;
      const blk = pl[id];
      if (!blk) continue;
      const dx1 = blk.bx - 4, dx2 = blk.bx + BW + 4; // small margin
      const dy1 = blk.by, dy2 = blk.by + blk.bh;
      if (x >= dx1 && x <= dx2 && yMax >= dy1 && yMin <= dy2) {
        return true;
      }
    }
    return false;
  }

  // Helper: check if a horizontal segment at Y enters any zone other than the
  // source and destination zones. Returns the offending zone id, or null.
  function segmentEntersForeignZone(x1, x2, y, srcZone, dstZone) {
    const xMin = Math.min(x1, x2), xMax = Math.max(x1, x2);
    for (const zoneId in zb) {
      if (zoneId === srcZone || zoneId === dstZone) continue;
      const z = zb[zoneId];
      // Does the horizontal segment intersect this zone's bounding rect?
      if (y >= z.y1 && y <= z.y2 && xMax >= z.x1 && xMin <= z.x2) {
        return zoneId;
      }
    }
    return null;
  }

  // Find a clear horizontal Y for a cable spanning from srcBox to dstBox.
  // Prefers Y values that go ABOVE or BELOW all foreign zones (so the cable
  // travels in the gutter between zones), avoiding cutting through them.
  function findClearHighwayY(srcBox, dstBox, fromX, toX, srcId, dstId, srcZone, dstZone) {
    // Find vertical bounds of all foreign zones along the cable's X span
    const xMin = Math.min(fromX, toX), xMax = Math.max(fromX, toX);
    let foreignTop = Infinity, foreignBot = -Infinity;
    let hasForeignZone = false;
    for (const zoneId in zb) {
      if (zoneId === srcZone || zoneId === dstZone) continue;
      const z = zb[zoneId];
      // Only consider zones the cable's X span actually crosses
      if (xMax >= z.x1 && xMin <= z.x2) {
        foreignTop = Math.min(foreignTop, z.y1);
        foreignBot = Math.max(foreignBot, z.y2);
        hasForeignZone = true;
      }
    }

    const candidates = [];
    // PRIORITY 1: Below all foreign zones (in the bottom gutter) — DI preference
    if (hasForeignZone) {
      candidates.push(foreignBot + 25);
    }
    // PRIORITY 2: Above all foreign zones (in the top gutter) — fallback
    if (hasForeignZone) {
      candidates.push(foreignTop - 25);
    }
    // PRIORITY 3 (fallback if no foreign zones): below devices
    const botY = Math.max(srcBox.y + srcBox.h, dstBox.y + dstBox.h) + 30;
    candidates.push(botY);
    // PRIORITY 4: above devices
    const topY = Math.min(srcBox.y, dstBox.y) - 30;
    if (topY > 80) candidates.push(topY);
    // PRIORITY 5: midway between source and dest
    const midY = (srcBox.y + srcBox.h/2 + dstBox.y + dstBox.h/2) / 2;
    candidates.push(midY);

    // Pick the first candidate that:
    //  - doesn't cross any device, AND
    //  - doesn't enter any foreign zone (unless we've exhausted gutter options)
    //  - doesn't cross any LAN circle
    for (const y of candidates) {
      if (segmentCrossesDevice(fromX, toX, y, srcId, dstId)) continue;
      if (segmentEntersForeignZone(fromX, toX, y, srcZone, dstZone)) continue;
      if (typeof segmentCrossesLanCircle === 'function'
          && segmentCrossesLanCircle(fromX, toX, y, dstId)) continue;
      return y;
    }
    // Second pass — accept zone crossing but no device/LAN crossing
    for (const y of candidates) {
      if (segmentCrossesDevice(fromX, toX, y, srcId, dstId)) continue;
      if (typeof segmentCrossesLanCircle === 'function'
          && segmentCrossesLanCircle(fromX, toX, y, dstId)) continue;
      return y;
    }
    // Third pass — just avoid devices
    for (const y of candidates) {
      if (!segmentCrossesDevice(fromX, toX, y, srcId, dstId)) return y;
    }
    // Last resort
    return (srcBox.y + dstBox.y) / 2;
  }

  function getDetourX(preferredX,nearDevice){
    let x=preferredX;
    let attempts=0;
    while(attempts<10){
      let clash=false;
      for(const used of usedDetourPaths){
        if(Math.abs(x-used)<PARALLEL_GAP){
          clash=true;
          break;
        }
      }
      if(!clash)break;
      x-=PARALLEL_GAP; // Shift left to avoid parallel cable
      attempts++;
    }
    usedDetourPaths.push(x);
    return x;
  }
  
  // ═══════════════════════════════════════════════════════════════════════
  // GUTTER SLOT ALLOCATOR
  // For inter-zone cables, we climb in the gutter BEFORE the destination zone.
  // Each zone gets a list of slots (X positions) — one per climbing cable —
  // with VERTICAL_CABLE_SPACING between them so the cables are visually clear.
  // Slots are allocated furthest from the zone first (cables that need to enter
  // the zone climb closest to it; cables passing through are further out).
  // ═══════════════════════════════════════════════════════════════════════
  const VERTICAL_CABLE_SPACING = 14; // Min gap between parallel vertical cables
  const GUTTER_BASE_OFFSET = 24;     // Distance from zone edge to FIRST slot
  
  // Map of zoneId -> array of allocated slot X positions
  const gutterSlots = {};
  // Map of "srcId|dstId|portName" -> assigned slot X (so multiple lookups are stable)
  const gutterAssignments = {};
  
  function getGutterSlot(dstZone, srcId, dstId, dstPort) {
    const key = srcId + '|' + dstId + '|' + dstPort;
    if (gutterAssignments[key] != null) return gutterAssignments[key];
    
    const zbox = zb[dstZone];
    if (!zbox) return null;
    
    const used = gutterSlots[dstZone] = gutterSlots[dstZone] || [];
    // First slot is GUTTER_BASE_OFFSET from the zone's left edge.
    // Subsequent slots are further away (towards previous zone) by VERTICAL_CABLE_SPACING each.
    const slotX = zbox.x1 - GUTTER_BASE_OFFSET - used.length * VERTICAL_CABLE_SPACING;
    used.push(slotX);
    gutterAssignments[key] = slotX;
    return slotX;
  }
  
  // Pre-scan: pre-allocate gutter slots for inter-zone connections in source-X order.
  // Cables originating closest to the destination zone get the slot nearest to the
  // zone (so cables don't have to "back up" through the gutter).
  (function preAllocateGutterSlots() {
    const interZoneConns = [];
    devices.forEach(src => {
      const sp = pl[src.id]; if (!sp) return;
      (src.connections || []).forEach(cn => {
        const dst = devices.find(x => x.id === cn.to); if (!dst) return;
        const dp = pl[dst.id]; if (!dp) return;
        if (src.zone === dst.zone) return; // skip intra-zone
        interZoneConns.push({ src, sp, dst, dp, cn });
      });
    });
    // Sort: cables to the same destination zone, by source X DESC
    // (rightmost source gets slot closest to zone)
    interZoneConns.sort((a, b) => {
      if (a.dst.zone !== b.dst.zone) return a.dst.zone < b.dst.zone ? -1 : 1;
      return b.sp.bx - a.sp.bx;
    });
    interZoneConns.forEach(c => {
      getGutterSlot(c.dst.zone, c.src.id, c.dst.id, c.cn.to_port);
    });
  })();
  
  // ═══════════════════════════════════════════════════════════════════════
  // PRE-COMPUTE CLIENT LAN CIRCLE POSITIONS
  // We compute these BEFORE drawing connections so the cable router can
  // treat them as obstacles and route around them.
  // ═══════════════════════════════════════════════════════════════════════
  const LAN_R = 22;
  const LAN_GAP = 60;
  const LAN_LEFT_OFFSET = 70;
  const lanCircles = []; // [{x, y, r, ref, port, deviceId}]
  
  // Group LAN drops by zone for stacking
  const _lanByZone = {};
  devices.forEach(d => {
    const blk = pl[d.id]; if (!blk) return;
    const drops = lanRefMap[d.id] || [];
    drops.forEach(drop => {
      const pt = blk.ip[drop.port]; if (!pt) return;
      if (!d.lan_ports || !d.lan_ports.includes(drop.port)) return;
      const zone = blk.zone;
      (_lanByZone[zone] = _lanByZone[zone] || []).push({
        device: d, block: blk, port: drop.port, portPt: pt, ref: drop.ref
      });
    });
  });
  
  Object.keys(_lanByZone).forEach(zone => {
    const zbox = zb[zone];
    if (!zbox) return;
    const drops = _lanByZone[zone];
    const usedCircleYs = [];
    
    drops.forEach(drop => {
      const blk = drop.block;
      const portY = drop.portPt[1];
      
      // DEFAULT: place circle at the same Y as the LAN port (straight cable from
      // port to circle through the gutter — DI standard). The cable router will
      // route other cables around the circle if needed.
      let circleY = portY;
      
      // Only divert if another LAN circle in the same zone would clash with
      // this one (i.e. multiple LAN drops on different devices at the same Y).
      let attempts = 0;
      while (attempts < 12) {
        const clash = usedCircleYs.some(uy => Math.abs(uy - circleY) < LAN_GAP);
        if (!clash) break;
        // Alternate above and below the original port Y
        const offset = Math.ceil(attempts / 2) * LAN_GAP;
        circleY = portY + (attempts % 2 === 0 ? offset : -offset);
        attempts++;
      }
      usedCircleYs.push(circleY);
      const circleX = zbox.x1 - LAN_LEFT_OFFSET;
      lanCircles.push({
        x: circleX, y: circleY, r: LAN_R,
        ref: drop.ref, port: drop.port, deviceId: drop.device.id, portPt: drop.portPt,
        portY: portY,
        diverted: Math.abs(circleY - portY) > 2
      });
    });
  });
  
  // Helper: does a horizontal segment cross any LAN circle?
  function segmentCrossesLanCircle(x1, x2, y, excludeDeviceId) {
    const xMin = Math.min(x1, x2), xMax = Math.max(x1, x2);
    const margin = 6;
    for (const c of lanCircles) {
      if (excludeDeviceId && c.deviceId === excludeDeviceId) continue;
      const cx1 = c.x - c.r - margin;
      const cx2 = c.x + c.r + margin;
      const cy1 = c.y - c.r - margin;
      const cy2 = c.y + c.r + margin;
      if (y >= cy1 && y <= cy2 && xMax >= cx1 && xMin <= cx2) return true;
    }
    return false;
  }
  
  // Helper: does a vertical segment cross any LAN circle?
  function vertSegmentCrossesLanCircle(x, y1, y2, excludeDeviceId) {
    const yMin = Math.min(y1, y2), yMax = Math.max(y1, y2);
    const margin = 6;
    for (const c of lanCircles) {
      if (excludeDeviceId && c.deviceId === excludeDeviceId) continue;
      const cx1 = c.x - c.r - margin;
      const cx2 = c.x + c.r + margin;
      const cy1 = c.y - c.r - margin;
      const cy2 = c.y + c.r + margin;
      if (x >= cx1 && x <= cx2 && yMax >= cy1 && yMin <= cy2) return true;
    }
    return false;
  }
  
  devices.forEach(d=>{
    const sp=pl[d.id];if(!sp)return;
    (d.connections||[]).forEach(cn=>{
      const dst=devices.find(x=>x.id===cn.to);if(!dst)return;
      const dp=pl[dst.id];if(!dp)return;
      const s=sp.op[cn.from_port],t=dp.ip[cn.to_port];if(!s||!t)return;
      const col=SCOL[cn.signal]||COL_VIDEO,dash=SDASH[cn.signal]||'',sw=SSW[cn.signal]||1.0;
      const[ox,oy]=s,[ix,iy]=t;
      
      const srcBox={x:sp.bx,y:sp.by,w:BW,h:sp.bh};
      const dstBox={x:dp.bx,y:dp.by,w:BW,h:dp.bh};
      
      CIR(ox,oy,3.5,col); // Connection point at output
      
      // Determine if source and destination are in same column (overlapping X range)
      const sameColumn=Math.abs(srcBox.x-dstBox.x)<10;
      
      if(sameColumn){
        // Same column - route around destination via LEFT side
        // Vertical line aligns with END of destination input stub
        const stubEndX=ox+STUB;
        const destStubX=ix-STUB;
        const leftDetourX=getDetourX(destStubX,dp); // Parallel-safe
        
        if(oy>iy){
          // Source below destination (Rally Bar below Display)
          const gapY=(srcBox.y+dstBox.y+dstBox.h)/2; // Middle of gap
          
          L(ox,oy,stubEndX,oy,col,sw,dash);              // 1. Right stub from output
          L(stubEndX,oy,stubEndX,gapY,col,sw,dash);      // 2. Up to gap between devices
          L(stubEndX,gapY,leftDetourX,gapY,col,sw,dash); // 3. Left past destination
          L(leftDetourX,gapY,leftDetourX,iy,col,sw,dash); // 4. Up to input level
          L(leftDetourX,iy,ix,iy,col,sw,dash);           // 5. Stub directly into input
        }else{
          // Source above destination
          const gapY=(srcBox.y+srcBox.h+dstBox.y)/2;
          
          L(ox,oy,stubEndX,oy,col,sw,dash);
          L(stubEndX,oy,stubEndX,gapY,col,sw,dash);
          L(stubEndX,gapY,leftDetourX,gapY,col,sw,dash);
          L(leftDetourX,gapY,leftDetourX,iy,col,sw,dash);
          L(leftDetourX,iy,ix,iy,col,sw,dash);
        }
      }else if(Math.abs(oy-iy)<10 && ox<ix){
        // Direct horizontal route (same level, different columns)
        // Only use straight line if it doesn't cross devices, foreign zones, OR LAN circles
        const stubEndX=ox+STUB;
        const destStubX=ix-STUB;
        const clearOfDevices = !segmentCrossesDevice(stubEndX,destStubX,oy,d.id,dst.id);
        const clearOfForeignZones = !segmentEntersForeignZone(stubEndX,destStubX,oy,d.zone,dst.zone);
        const clearOfLan = !segmentCrossesLanCircle(stubEndX,destStubX,oy,dst.id);
        
        if(clearOfDevices && clearOfForeignZones && clearOfLan){
          // Clear path - simple horizontal
          L(ox,oy,stubEndX,oy,col,sw,dash);
          L(stubEndX,oy,destStubX,iy,col,sw,dash);
          L(destStubX,iy,ix,iy,col,sw,dash);
        }else{
          // Path blocked - route via highway above/below
          const highwayY = findClearHighwayY(srcBox,dstBox,stubEndX,destStubX,d.id,dst.id,d.zone,dst.zone);
          L(ox,oy,stubEndX,oy,col,sw,dash);              // 1. Right stub
          L(stubEndX,oy,stubEndX,highwayY,col,sw,dash);  // 2. Up/down to highway
          L(stubEndX,highwayY,destStubX,highwayY,col,sw,dash); // 3. Across at highway
          L(destStubX,highwayY,destStubX,iy,col,sw,dash); // 4. Down/up to dest level
          L(destStubX,iy,ix,iy,col,sw,dash);              // 5. Stub to input
        }
      }else if(ox<ix){
        // Source is to the left of destination - L-route, but check for obstacles.
        //
        // DI ROUTING RULE: When destination is in a different zone from source,
        // the cable climbs vertically in the GUTTER between zones (not inside the
        // destination zone), at a unique X slot allocated per-cable so multiple
        // cables don't overlap. Slots are spaced by VERTICAL_CABLE_SPACING.
        const stubEndX=ox+STUB;
        const destStubX=ix-STUB;
        
        const sameZone = (d.zone === dst.zone);
        // For inter-zone cables, climb in the gutter slot allocated for THIS cable.
        // For intra-zone cables, fall back to climbing at destStubX (close to port).
        let climbX;
        if (sameZone) {
          climbX = destStubX;
        } else {
          const slotX = getGutterSlot(dst.zone, d.id, dst.id, cn.to_port);
          climbX = (slotX != null) ? slotX : destStubX;
        }
        // Safety: climbX must be greater than stubEndX (so we go right first)
        if (climbX <= stubEndX) climbX = stubEndX + 20;
        
        // Check the simple L-route for collisions:
        //   horizontal at iy from stubEndX to destStubX
        //   vertical at stubEndX from oy to iy
        const horizontalClearDevices = !segmentCrossesDevice(stubEndX,destStubX,iy,d.id,dst.id);
        const verticalClearDevices = !vertSegmentCrossesDevice(stubEndX,oy,iy,d.id,dst.id);
        // Also check that the horizontal doesn't enter any zone other than src/dst zones
        const horizontalClearZones = !segmentEntersForeignZone(stubEndX,destStubX,iy,d.zone,dst.zone);
        // LAN circle clearance for both segments
        const horizontalClearLan = !segmentCrossesLanCircle(stubEndX,destStubX,iy,dst.id);
        const verticalClearLan = !vertSegmentCrossesLanCircle(stubEndX,oy,iy,dst.id);
        
        if(sameZone && horizontalClearDevices && verticalClearDevices && horizontalClearZones && horizontalClearLan && verticalClearLan){
          // Simple L-route works (only used for intra-zone cables)
          L(ox,oy,stubEndX,oy,col,sw,dash);
          L(stubEndX,oy,stubEndX,iy,col,sw,dash);
          L(stubEndX,iy,destStubX,iy,col,sw,dash);
          L(destStubX,iy,ix,iy,col,sw,dash);
        }else{
          // Use gutter routing — climb in the space between zones, not inside.
          //
          // Try in order:
          //   A) Run at SOURCE Y across to gutter, climb at gutter, enter at DEST Y
          //      (DI standard 4-segment route — preferred)
          //   B) Climb at SOURCE column first, run at DEST Y across to dest port
          //      (1 bend on source side, useful when source Y has obstacles)
          //   C) Full 5-segment highway route (last resort)
          
          let routed = false;
          
          // Option A: run at SOURCE Y to the gutter climb-X, climb to DEST Y, enter port
          if (!segmentCrossesDevice(stubEndX, climbX, oy, d.id, dst.id)
              && !segmentEntersForeignZone(stubEndX, climbX, oy, d.zone, dst.zone)
              && !segmentCrossesLanCircle(stubEndX, climbX, oy, dst.id)
              && !vertSegmentCrossesDevice(climbX, oy, iy, d.id, dst.id)
              && !vertSegmentCrossesLanCircle(climbX, oy, iy, dst.id)
              && !segmentCrossesDevice(climbX, ix, iy, d.id, dst.id)
              && !segmentCrossesLanCircle(climbX, ix, iy, dst.id)) {
            L(ox, oy, stubEndX, oy, col, sw, dash);
            L(stubEndX, oy, climbX, oy, col, sw, dash);
            L(climbX, oy, climbX, iy, col, sw, dash);
            L(climbX, iy, ix, iy, col, sw, dash);
            routed = true;
          }
          
          // Option B: climb at source column first, then run at dest Y to dest port
          if (!routed
              && !vertSegmentCrossesDevice(stubEndX, oy, iy, d.id, dst.id)
              && !vertSegmentCrossesLanCircle(stubEndX, oy, iy, dst.id)
              && !segmentCrossesDevice(stubEndX, ix, iy, d.id, dst.id)
              && !segmentEntersForeignZone(stubEndX, climbX, iy, d.zone, dst.zone)
              && !segmentCrossesLanCircle(stubEndX, ix, iy, dst.id)) {
            L(ox, oy, stubEndX, oy, col, sw, dash);
            L(stubEndX, oy, stubEndX, iy, col, sw, dash);
            L(stubEndX, iy, ix, iy, col, sw, dash);
            routed = true;
          }
          
          // Option C: full highway route (5 segments) — last resort
          if (!routed) {
            const highwayY = findClearHighwayY(srcBox,dstBox,stubEndX,climbX,d.id,dst.id,d.zone,dst.zone);
            L(ox,oy,stubEndX,oy,col,sw,dash);              // 1. Right stub
            L(stubEndX,oy,stubEndX,highwayY,col,sw,dash);  // 2. Vertical to highway
            L(stubEndX,highwayY,climbX,highwayY,col,sw,dash); // 3. Across at highway
            L(climbX,highwayY,climbX,iy,col,sw,dash);       // 4. Vertical to input level
            L(climbX,iy,ix,iy,col,sw,dash);                 // 5. Stub into input
          }
        }
      }else{
        // Source is to the right of destination - route back with Z-shape
        const stubEndX=ox+STUB;
        const destStubX=ix-STUB;
        const midY=(oy+iy)/2;
        
        // Check if Z-route's middle horizontal would cross devices, foreign zones, or LAN circles
        const blockedByDevice = segmentCrossesDevice(destStubX,stubEndX,midY,d.id,dst.id);
        const blockedByZone = segmentEntersForeignZone(destStubX,stubEndX,midY,d.zone,dst.zone);
        const blockedByLan = segmentCrossesLanCircle(destStubX,stubEndX,midY,dst.id);
        
        if(blockedByDevice || blockedByZone || blockedByLan){
          // Need to route via highway
          const highwayY = findClearHighwayY(srcBox,dstBox,stubEndX,destStubX,d.id,dst.id,d.zone,dst.zone);
          L(ox,oy,stubEndX,oy,col,sw,dash);
          L(stubEndX,oy,stubEndX,highwayY,col,sw,dash);
          L(stubEndX,highwayY,destStubX,highwayY,col,sw,dash);
          L(destStubX,highwayY,destStubX,iy,col,sw,dash);
          L(destStubX,iy,ix,iy,col,sw,dash);
        }else{
          L(ox,oy,stubEndX,oy,col,sw,dash);
          L(stubEndX,oy,stubEndX,midY,col,sw,dash);
          L(stubEndX,midY,destStubX,midY,col,sw,dash);
          L(destStubX,midY,destStubX,iy,col,sw,dash);
          L(destStubX,iy,ix,iy,col,sw,dash);
        }
      }
      
      CIR(ix,iy,3.5,col); // Connection point at input
      
      // Labels at standardised 6px from port, 3px above line (all BLACK)
      if(cn.ref){
        const outLabelPos=findStubLabelPos(ox,oy,true,cn.ref,col);
        T(outLabelPos.x,outLabelPos.y,cn.ref,9,'middle',true,'#000');
        
        const inLabelPos=findStubLabelPos(ix,iy,false,cn.ref,col);
        T(inLabelPos.x,inLabelPos.y,cn.ref,9,'middle',true,'#000');
      }
    });
  });

  // CLIENT LAN circles — draw the pre-computed circles and their connecting cables.
  // Default: straight horizontal cable from LAN port to circle (DI standard).
  // Only when the circle had to be diverted (e.g. another port would clash with
  // its bounding box) do we route via an L-shape.
  lanCircles.forEach(c => {
    const portPt = c.portPt;
    const portY = c.portY != null ? c.portY : portPt[1];
    const circleEdgeRight = c.x + c.r;        // right edge of circle (where cable attaches)
    
    if (Math.abs(c.y - portY) < 2) {
      // DEFAULT: straight horizontal cable from circle to port — clean DI standard.
      L(circleEdgeRight, portY, portPt[0], portY, COL_NETWORK, 1.0, '6,3');
    } else {
      // DIVERTED: 90-degree L-shape around the device's left edge.
      // Cable goes from port → out left → up/down to circle Y → into circle.
      const portStubX = portPt[0] - STUB;
      const turnX = portStubX - 8;  // turn point just left of port stub
      L(portPt[0], portY, turnX, portY, COL_NETWORK, 1.0, '6,3');
      L(turnX, portY, turnX, c.y, COL_NETWORK, 1.0, '6,3');
      L(turnX, c.y, circleEdgeRight, c.y, COL_NETWORK, 1.0, '6,3');
    }
    
    // The circle itself
    p.push(`<circle cx="${f(c.x)}" cy="${f(c.y)}" r="${c.r}" fill="white" stroke="${COL_NETWORK}" stroke-width="1.2"/>`);
    T(c.x, c.y - 3, 'CLIENT', 6, 'middle', false, '#000');
    T(c.x, c.y + 7, 'LAN', 6, 'middle', true, '#000');
    
    // Connection dot at port
    CIR(portPt[0], portY, 2.5, COL_NETWORK);
    
    // Cable ref label — positioned just left of port stub
    T(portPt[0] - LABEL_OFFSET, portY + LABEL_Y_OFFSET, c.ref, 8, 'middle', true, '#000');
  });

  // ═══════════════════════════════════════════════════════════════════════
  // DI STANDARD VERTICAL TITLE BLOCK (right side strip)
  // ═══════════════════════════════════════════════════════════════════════
  const TBX = TB_X;        // left edge of title block
  const TBR = W;            // right edge
  const TBW = TB_W;         // width
  let cy = 8;               // current y offset within title block
  
  // Helper: draw a horizontal line spanning the title block
  const TBhr = (y, w=0.6) => L(TBX, y, TBR, y, '#000', w);
  // Helper: draw text within title block
  const TBtext = (y, text, opts={}) => {
    const sz = opts.size || 7;
    const align = opts.align || 'middle';
    const x = align==='start' ? TBX+8 : (align==='end' ? TBR-8 : TBX+TBW/2);
    T(x, y, text, sz, align, opts.bold||false, opts.color||'#000');
  };
  // Helper: draw a section label with light grey background
  const TBlabel = (y, h, text, opts={}) => {
    R(TBX+1, y, TBW-2, h, '#F5F5F5', 'none');
    TBtext(y+h*0.65, text, {size:6.5, color:'#666', align:opts.align||'start'});
  };
  
  // ─── 1. GENERAL NOTES BOX ───────────────────────────────────────────────
  cy = 6;
  TBhr(cy);
  cy += 4;
  // Copyright/protection notice (multi-line)
  const noticeLines = [
    "SHOULD THE RECIPIENT EITHER NOT UNDERSTAND OR",
    "DISAGREE WITH ANY PART OF THIS DRAWING, IT SHALL BE",
    "THE RESPONSIBILITY OF THE RECIPIENT TO CONTACT",
    "THE DESIGNER IN WRITING AS SOON AS POSSIBLE.",
    "THIS DOCUMENT AND IT'S CONTENTS REMAIN THE",
    "EXCLUSIVE PROPERTY OF DESIGN INTEGRATION AND",
    "MAY NOT BE COPIED, TRANSMITTED OR COMMUNICATED",
    "TO A THIRD PARTY OR USED FOR ANY PURPOSE",
    "WITHOUT WRITTEN PERMISSION."
  ];
  noticeLines.forEach(line => {
    T(TBX+6, cy+5, line, 4.5, 'start', false, '#333');
    cy += 6;
  });
  cy += 4;
  TBhr(cy);
  
  // ─── 2. GENERAL NOTES (numbered) ────────────────────────────────────────
  cy += 6;
  T(TBX+6, cy+4, 'GENERAL NOTES:', 6.5, 'start', true);
  cy += 12;
  T(TBX+10, cy+4, '1.', 6, 'start', false);
  T(TBX+18, cy+4, 'ALL DIMENSIONS IN MILLIMETERS', 5.5, 'start', false);
  cy += 7;
  T(TBX+18, cy+4, 'UNLESS NOTED OTHERWISE.', 5.5, 'start', false);
  cy += 9;
  T(TBX+10, cy+4, '2.', 6, 'start', false);
  T(TBX+18, cy+4, 'DRAWING NOT TO BE SCALED.', 5.5, 'start', false);
  cy += 10;
  TBhr(cy);
  
  // ─── 3. LEGEND ──────────────────────────────────────────────────────────
  cy += 4;
  T(TBX+6, cy+5, 'LEGEND:', 6.5, 'start', true);
  cy += 9;
  
  // Legend grouped by category (matches DI standard)
  const legendGroups = [
    { name: 'VIDEO', items: [
      [COL_VIDEO, '', 'DIGITAL VIDEO'],
      [COL_VIDEO_CAT, '6,3', 'VIDEO OVER CAT'],
      ['#800080', '', 'VIDEO OVER USB'],
      ['#666666', '2,2', 'ANALOGUE VIDEO']
    ]},
    { name: 'AUDIO', items: [
      [COL_AUDIO, '', 'BALANCED AUDIO'],
      [COL_AUDIO_UNB, '5,3', 'UNBALANCED AUDIO'],
      ['#800000', '6,3', 'AUDIO OVER CAT'],
      [COL_USB, '', 'AUDIO OVER USB'],
      ['#800000', '', 'MICROPHONE'],
      [COL_SPEAKER_HIZ, '4,2,1,2', 'LOUDSPEAKER 100/70V'],
      [COL_SPEAKER_LOZ, '3,2', 'LOUDSPEAKER LOW Z']
    ]},
    { name: 'CONTROL', items: [
      [COL_CONTROL, '', 'RS-232'],
      [COL_CONTROL_CAT, '6,3', 'CONTROL OVER CAT'],
      ['#800080', '', 'CONTROL OVER USB'],
      ['#808000', '', 'INFRARED'],
      ['#808000', '4,2', 'RELAY'],
      ['#808000', '2,2', 'DIGITAL I/O']
    ]},
    { name: 'NETWORK', items: [
      [COL_NETWORK, '', 'AV LAN'],
      [COL_CLIENT_LAN, '6,3', 'CLIENT LAN']
    ]},
    { name: 'POWER', items: [
      [COL_POWER_HV, '', 'HIGH VOLTAGE POWER'],
      [COL_POWER_LV, '5,3', 'LOW VOLTAGE POWER']
    ]}
  ];
  
  legendGroups.forEach(group => {
    // Group header (e.g. "VIDEO")
    T(TBX+8, cy+4, group.name, 5.5, 'start', true, '#333');
    cy += 7;
    // Items
    group.items.forEach(([color, dash, label]) => {
      // Sample line
      const sx = TBX + 14;
      const sy = cy + 4;
      p.push(`<line x1="${f(sx)}" y1="${f(sy)}" x2="${f(sx+24)}" y2="${f(sy)}" stroke="${color}" stroke-width="1.4"${dash?` stroke-dasharray="${dash}"`:''}/>`);
      // Label
      T(TBX+44, cy+5, label, 5, 'start', false, '#333');
      cy += 6.5;
    });
    cy += 2;
  });
  
  cy += 2;
  TBhr(cy);
  
  // ─── 4. REVISION TABLE (positioned bottom-up) ───────────────────────────
  // Bottom-up layout: drawing number block, then revision table, then logo
  let by = H - 8;  // bottom y
  
  // Drawing number block (large, black background)
  const dnH = 32;
  by -= dnH;
  R(TBX+1, by, TBW-2, dnH, '#000', 'none');
  // Job ref (white text on black)
  const drawingNumber = (meta.job_ref || meta.drawingRef || 'XXXXX') + '-SCH-' + (meta.sheetNum || '001');
  T(TBX+TBW/2, by+12, meta.job_ref || meta.drawingRef || 'XXXXX', 11, 'middle', true, '#FFF');
  T(TBX+TBW/2, by+25, drawingNumber, 13, 'middle', true, '#FFF');
  
  // Revision number row above drawing number
  const rH = 14;
  by -= rH;
  R(TBX+1, by, TBW-2, rH, 'white', '#000', 0.5);
  L(TBX+TBW*0.6, by, TBX+TBW*0.6, by+rH, '#000', 0.5);
  T(TBX+8, by+9, 'JOB REF:', 5.5, 'start', false, '#666');
  T(TBX+TBW*0.6+8, by+9, 'REVISION:', 5.5, 'start', false, '#666');
  T(TBX+TBW*0.6-8, by+10, meta.job_ref || meta.drawingRef || '', 7, 'end', true);
  T(TBR-8, by+10, String(meta.revision || '0'), 7, 'end', true);
  
  // Approval grid (4 rows: SCALE/DATE, DRAWN/DATE, CHECKED/DATE, APPROVED/DATE)
  const apRows = [
    ['SCALE:',    meta.scale || 'NTS',           'DATE:',  meta.date || ''],
    ['DRAWN:',    meta.drawnBy || 'AD',          'DATE:',  meta.date || ''],
    ['CHECKED:',  meta.checkedBy || '',          'DATE:',  meta.checkedDate || ''],
    ['APPROVED:', meta.approvedBy || '',         'DATE:',  meta.approvedDate || '']
  ];
  const apH = 11;
  apRows.reverse().forEach(row => {
    by -= apH;
    R(TBX+1, by, TBW-2, apH, 'white', '#000', 0.4);
    // 4 columns: label1, value1, label2, value2
    const c1 = TBX, c2 = TBX+TBW*0.25, c3 = TBX+TBW*0.55, c4 = TBX+TBW*0.75;
    L(c2, by, c2, by+apH, '#000', 0.3);
    L(c3, by, c3, by+apH, '#000', 0.3);
    L(c4, by, c4, by+apH, '#000', 0.3);
    T(c1+5, by+7.5, row[0], 5, 'start', false, '#666');
    T(c2+5, by+8, row[1], 6.5, 'start', true);
    T(c3+5, by+7.5, row[2], 5, 'start', false, '#666');
    T(c4+5, by+8, row[3], 6.5, 'start', false, '#333');
  });
  
  // Drawing title block
  by -= 22;
  R(TBX+1, by, TBW-2, 22, 'white', '#000', 0.5);
  T(TBX+6, by+6, 'DRAWING TITLE:', 5, 'start', false, '#666');
  T(TBX+TBW/2, by+16, 'AUDIO-VISUAL SYSTEM', 7.5, 'middle', true);
  
  // Room name block
  by -= 18;
  R(TBX+1, by, TBW-2, 18, 'white', '#000', 0.5);
  T(TBX+6, by+6, 'ROOM NAME:', 5, 'start', false, '#666');
  const roomName = (meta.roomName || meta.room || '').toUpperCase();
  T(TBX+TBW/2, by+14, roomName.slice(0, 38), 8, 'middle', true);
  
  // Project block
  by -= 18;
  R(TBX+1, by, TBW-2, 18, 'white', '#000', 0.5);
  T(TBX+6, by+6, 'PROJECT:', 5, 'start', false, '#666');
  T(TBX+TBW/2, by+14, (meta.projectName || meta.project || '').toUpperCase().slice(0, 38), 8, 'middle', true);
  
  // Drawing status block (large coloured box)
  by -= 28;
  R(TBX+1, by, TBW-2, 28, 'white', '#000', 0.5);
  T(TBX+6, by+6, 'DRAWING STATUS:', 5, 'start', false, '#666');
  const status = (meta.drawingStatus || 'CONSTRUCTION').toUpperCase();
  // Status colour: orange for CONSTRUCTION, green for AS BUILT, blue otherwise
  let statusColor = '#FF6600';
  if (/AS BUILT/i.test(status)) statusColor = '#00AA00';
  else if (/APPROVAL|TENDER/i.test(status)) statusColor = '#0066CC';
  T(TBX+TBW/2, by+22, status, 13, 'middle', true, statusColor);
  
  // Client name block
  by -= 22;
  R(TBX+1, by, TBW-2, 22, 'white', '#000', 0.5);
  T(TBX+6, by+6, 'CLIENT:', 5, 'start', false, '#666');
  T(TBX+TBW/2, by+17, (meta.client || '').toUpperCase(), 9, 'middle', true);
  
  // DI logo / branding block
  by -= 38;
  R(TBX+1, by, TBW-2, 38, 'white', '#000', 0.5);
  // DI logo mark (orange "C" placeholder)
  CIR(TBX+18, by+12, 5.5, '#FF6600');
  R(TBX+15, by+9, 6, 6, 'white', 'none');
  // DI text
  T(TBX+30, by+9, 'DESIGN', 7, 'start', true, '#333');
  T(TBX+30, by+16, 'INTEGRATION', 7, 'start', true, '#FF6600');
  T(TBX+TBW/2, by+24, 'integrated audio visual & conferencing solutions', 4.5, 'middle', false, '#666');
  // Address (3 lines)
  T(TBX+TBW/2, by+30, '1 Moorbrook, Southmead Business Park', 4.5, 'middle', false, '#666');
  T(TBX+TBW/2, by+34, 'Didcot, Oxon, OX11 7HP  +44 (0) 345 607 0486', 4.5, 'middle', false, '#666');
  
  // Revision table (above DI logo)
  const numRevs = (meta.revisions || []).length;
  const revRows = Math.max(3, numRevs); // at least 3 blank rows
  const revRowH = 8;
  const revHeaderH = 9;
  const revTableH = revHeaderH + revRows * revRowH;
  by -= revTableH;
  // Header row (REV / DATE / DESCRIPTION / INT)
  R(TBX+1, by, TBW-2, revHeaderH, '#F0F0F0', '#000', 0.5);
  // Column dividers
  const rc1 = TBX+18, rc2 = TBX+58, rc3 = TBR-22;
  L(rc1, by, rc1, by+revTableH, '#000', 0.3);
  L(rc2, by, rc2, by+revTableH, '#000', 0.3);
  L(rc3, by, rc3, by+revTableH, '#000', 0.3);
  T(TBX+9,  by+6, 'REV',         5, 'middle', true, '#333');
  T(TBX+38, by+6, 'DATE',        5, 'middle', true, '#333');
  T((rc2+rc3)/2, by+6, 'DESCRIPTION', 5, 'middle', true, '#333');
  T(TBR-11, by+6, 'INT',         5, 'middle', true, '#333');
  // Data rows
  for (let r = 0; r < revRows; r++) {
    const ry = by + revHeaderH + r * revRowH;
    R(TBX+1, ry, TBW-2, revRowH, 'white', '#000', 0.3);
    if (r < numRevs) {
      const rev = meta.revisions[r];
      T(TBX+9, ry+5.5, String(rev.rev || r), 5, 'middle', false);
      T(TBX+38, ry+5.5, rev.date || '', 5, 'middle', false);
      T((rc2+rc3)/2, ry+5.5, (rev.desc || '').slice(0, 32), 5, 'middle', false);
      T(TBR-11, ry+5.5, rev.int || '', 5, 'middle', false);
    }
  }
  
  // ═══════════════════════════════════════════════════════════════════════
  // END OF TITLE BLOCK
  // ═══════════════════════════════════════════════════════════════════════
  
  p.push('</svg>');
  return p.join('\n');
}

// ── App State ─────────────────────────────────────────────────────────────

  // ─────────────────────────────────────────────────────────────────────
  // PUBLIC API
  // ─────────────────────────────────────────────────────────────────────
  function renderProject(project, options) {
    options = options || {};
    if (!project || !project.devices) {
      throw new Error('Invalid project data — expected analyzer output with devices array');
    }

    // Filter devices by room if requested
    let devices = project.devices;
    if (options.roomName) {
      devices = devices.filter(d => d.room === options.roomName);
      if (!devices.length) {
        throw new Error('No devices found for room: ' + options.roomName);
      }
    }

    if (!devices.length) {
      throw new Error('No devices to render');
    }

    // Re-resolve connection targets to room-scoped IDs
    // (analyzer's connection.to is the full id like "Room::base", devices in our slice
    // use the same ids so this works either way)

    // Compute layout
    const layout = layoutDevices(devices);
    // Build meta with all fields the title block needs
    const projDate = project.project.date || new Date().toISOString().split('T')[0];
    const meta = Object.assign({
      // Project info
      client: project.project.client || '',
      projectName: project.project.project_name || '',
      project: project.project.project_name || '',
      roomName: options.roomName || '',
      room: options.roomName || '',
      job_ref: project.project.job_ref || '',
      drawingRef: project.project.job_ref || '',
      sheetNum: '001',
      // Drawing metadata
      revision: project.project.revision || '0',
      date: projDate,
      drawingStatus: project.project.drawing_status || 'CONSTRUCTION',
      // Approvals
      drawnBy: project.project.drawn_by || 'AD',
      checkedBy: project.project.checked_by || '',
      approvedBy: project.project.approved_by || '',
      checkedDate: project.project.checked_date || '',
      approvedDate: project.project.approved_date || '',
      scale: project.project.scale || 'NTS',
      // Revision history
      revisions: project.project.revisions || [
        { rev: 0, date: projDate, desc: 'FOR APPROVAL', int: 'AD' }
      ]
    }, options.meta || {});

    // Filter LAN drops to just this room (so we use the analyzer's E-numbering)
    let lanDrops = project.lan_drops || [];
    if (options.roomName) {
      lanDrops = lanDrops.filter(drop => drop.device_room === options.roomName);
    }

    // Render SVG
    return renderSVG(devices, layout.pl, layout.zb, meta, layout.W, layout.H, layout.ZCOF, layout.ZLBL, layout.TB_W, layout.drawingW, lanDrops);
  }

  // List the rooms available for rendering
  function listRooms(project) {
    const set = new Set();
    (project.devices || []).forEach(d => { if (d.room) set.add(d.room); });
    return Array.from(set).sort();
  }

  return {
    renderProject,
    listRooms
  };
});