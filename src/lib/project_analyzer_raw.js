/**
 * di_project_analyzer.js
 *
 * Shared core engine used by:
 *   1. Schematic generator (visual)
 *   2. Scope of Works document generator
 *   3. Cable Pull Schedule generator
 *
 * Takes a JSON BOM in, produces a structured project model out.
 * Cable IDs are project-wide unique (V001, V002, A001, A002, E001, etc.)
 *
 * Usage in browser:
 *   <script src="di_project_analyzer.js"><\/script>
 *   const project = analyzeProject(bomJSON, deviceLibrary);
 *
 * Usage in Node.js:
 *   const { analyzeProject } = require('./di_project_analyzer.js');
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DIAnalyzer = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ─────────────────────────────────────────────────────────────────────
  // SKIP PATTERNS - items that are not signal equipment
  // ─────────────────────────────────────────────────────────────────────
  const SKIP_RE = /Labour|Professional Services|^Mount\b|Subscription|Software|Installation|Commissioning|Programming|Delivery|Freight|Expenses|PPE|Provision|Articulating Mount|Flush Mount|TV Mount|VESA|Bracket|Column\b|Suspension|Pole\b|Ceiling Plate|Ceiling Mount|Floor Stand|Trolley|Cart\b|Conduit|Backbox|Back Box|Back-Box|Rack Shelf|Blanking|Faceplate|Face Plate|Grommet|Gland|Lanyard|Charger Pad|Carry Case|Strap|Fixing|Screw\b|Bolt\b|Washer|Training|Warranty|Commission\b|Configuration|Testing|Labelling|Labeling|Stencil|Sticker|Extension Cable|Pod Mount|TV Mount|Display Mount/i;

  // Roles from room_spec format that should be skipped (mounts, cables, accessories)
  const SKIP_ROLES = /^(display_mount|mic_extension_cable|mic_extension_mount|cable_management|rack_accessory|power_outlet|floor_plate|cable_cubby_blank|consumable)$/i;

  function isSkippable(item) {
    const d = item.description || '';
    const c = item.category || '';
    const p = item.part_number || item.partNo || '';
    const r = item.role || '';
    if (/UNICOL/i.test(d)) return true;
    if (/^GEN/i.test(p)) return true;
    if (SKIP_ROLES.test(r) || SKIP_ROLES.test(c.toLowerCase().replace(/\s+/g, '_'))) return true;
    return SKIP_RE.test(d) || SKIP_RE.test(c);
  }

  // ─────────────────────────────────────────────────────────────────────
  // CABLE TYPE METADATA
  // Maps signal type → cable spec for the schedule
  // ─────────────────────────────────────────────────────────────────────
  const CABLE_SPECS = {
    video_hdmi:        { type: 'HDMI 2.0',          gauge: '24AWG',   shielded: true,  prefix: 'V', desc: 'High-speed HDMI cable' },
    video_dp:          { type: 'DisplayPort 1.4',   gauge: '24AWG',   shielded: true,  prefix: 'V', desc: 'DisplayPort cable' },
    video_dvi:         { type: 'DVI-D Dual Link',   gauge: '24AWG',   shielded: true,  prefix: 'V', desc: 'DVI-D cable' },
    video_cat:         { type: 'Cat6A U/FTP',       gauge: '23AWG',   shielded: true,  prefix: 'V', desc: 'Video over Cat6A (HDBaseT)' },
    audio_balanced:    { type: 'Belden 8451',       gauge: '22AWG',   shielded: true,  prefix: 'A', desc: 'Balanced audio shielded' },
    audio_unbalanced:  { type: 'Belden 8412',       gauge: '20AWG',   shielded: true,  prefix: 'A', desc: 'Unbalanced audio shielded' },
    audio_usb:         { type: 'USB 2.0',           gauge: '28/24AWG',shielded: true,  prefix: 'U', desc: 'USB audio cable' },
    loudspeaker_hiz:   { type: 'Belden 5T00UP',     gauge: '14AWG',   shielded: false, prefix: 'S', desc: '70/100V speaker cable' },
    loudspeaker_lowz:  { type: 'Belden 5200UP',     gauge: '12AWG',   shielded: false, prefix: 'S', desc: 'Low-impedance speaker cable' },
    usb2:              { type: 'USB 2.0 A-B',       gauge: '28/24AWG',shielded: true,  prefix: 'U', desc: 'USB 2.0 cable' },
    usb3:              { type: 'USB 3.0 A-B',       gauge: '24AWG',   shielded: true,  prefix: 'U', desc: 'USB 3.0 cable' },
    lan_av:            { type: 'Cat6A U/FTP',       gauge: '23AWG',   shielded: true,  prefix: 'E', desc: 'AV network (isolated VLAN)' },
    lan_client:        { type: 'Cat6A U/FTP',       gauge: '23AWG',   shielded: true,  prefix: 'E', desc: 'Client network drop' },
    control_rs232:     { type: 'Belden 9504',       gauge: '24AWG',   shielded: true,  prefix: 'C', desc: 'RS-232 control cable' },
    control_cat:       { type: 'Cat6 U/UTP',        gauge: '24AWG',   shielded: false, prefix: 'C', desc: 'Control over Cat (IP)' },
    power_hv:          { type: '3-core mains',      gauge: '1.5mm²',  shielded: false, prefix: 'P', desc: '230V AC mains' },
    power_lv:          { type: 'DC power lead',     gauge: 'OEM',     shielded: false, prefix: 'P', desc: 'DC low-voltage power' }
  };

  // ─────────────────────────────────────────────────────────────────────
  // ZONE / CATEGORY DESCRIPTIONS (used by SoW)
  // ─────────────────────────────────────────────────────────────────────
  const CATEGORY_DESCRIPTIONS = {
    display:                 'Visual display device',
    projector:               'Laser projection system',
    video_codec:             'Video conferencing codec',
    video_bar:               'All-in-one video conferencing bar',
    uc_engine:               'Unified communications compute engine',
    uc_kit:                  'Unified communications meeting room kit',
    uc_transmitter:          'Wireless presentation transmitter',
    touch_panel:             'Capacitive touch control panel',
    room_scheduler:          'Room booking and scheduling panel',
    presentation_controller: 'Hard-button presentation controller',
    control_processor:       'Control system processor',
    control_module:          'Distributed control I/O module',
    presentation_switcher:   'Multi-input presentation switcher',
    hdmi_switcher:           'HDMI matrix switcher',
    hdmi_da:                 'HDMI distribution amplifier',
    encoder_decoder:         'Network AV encoder/decoder',
    dm_switcher:             'DigitalMedia matrix switcher',
    dm_transmitter:          'DigitalMedia transmitter',
    dm_receiver:             'DigitalMedia receiver',
    nvx_director:            'NVX network director',
    network_switch:          'Managed network switch',
    network_video:           'Network video processor',
    wireless_presentation:   'Wireless content sharing receiver',
    wireless_transmitter:    'Wireless content adapter',
    usb_converter:           'USB-over-network converter',
    ceiling_mic:             'Ceiling microphone array',
    loudspeaker:             'Loudspeaker',
    amplifier:               'Audio power amplifier',
    dsp_core:                'Digital signal processor',
    soundbar:                'Audio soundbar',
    audio_conference:        'Tabletop audio conferencing system',
    camera:                  'Video conferencing camera',
    camera_tracker:          'Auto camera tracking system',
    charging_station:        'Wireless mic charging station',
    wireless_ap:             'Wireless microphone access point',
    dante_adapter:           'Dante network audio adapter',
    hdmi_capture:            'HDMI to USB capture device',
    signage_player:          'Digital signage media player',
    sensor:                  'Occupancy or environmental sensor',
    keypad:                  'Wall-mounted keypad',
    remote:                  'Handheld remote control',
    lighting_control:        'Lighting control module',
    ipad:                    'iPad with charging dock',
    presentation:            'Wireless presentation system'
  };

  // ─────────────────────────────────────────────────────────────────────
  // STAGE 1: CLASSIFY ALL DEVICES
  // ─────────────────────────────────────────────────────────────────────
  function classifyItem(item, library) {
    const desc = item.description || '';
    const part = item.part_number || item.partNo || '';
    const cat = item.category || '';

    // Try external library first
    const devices = (library && library.devices) || [];
    for (const def of devices) {
      const patterns = def.patterns || [];
      for (const pat of patterns) {
        try {
          if (new RegExp(pat, 'i').test(desc + ' ' + part)) {
            return {
              matched: true,
              verified: !!def.verified,
              label: def.label,
              manufacturer: def.manufacturer,
              model: def.model,
              category: def.category,
              zone: def.zone,
              inputs: def.inputs || [],
              outputs: def.outputs || [],
              lan_ports: def.lan_ports || [],
              has_transformer: !!def.has_transformer
            };
          }
        } catch (e) { /* invalid regex - skip */ }
      }
    }

    // Unmatched - mark as unknown
    return {
      matched: false,
      verified: false,
      label: desc.toUpperCase().slice(0, 40),
      manufacturer: 'UNKNOWN',
      model: part,
      category: cat || 'other',
      zone: 'display_wall',
      inputs: [['IN', 'hdmi']],
      outputs: [],
      lan_ports: []
    };
  }

  // ─────────────────────────────────────────────────────────────────────
  // STAGE 2: BUILD DEVICE INSTANCES (handle quantity)
  // ─────────────────────────────────────────────────────────────────────
  function buildDevices(items, library, roomName) {
    const devices = [];
    const counter = {};
    const unknownItems = [];
    let skippedCount = 0;

    items.forEach((item) => {
      if (isSkippable(item)) { skippedCount++; return; }

      const def = classifyItem(item, library);
      if (!def.matched) {
        unknownItems.push({ description: item.description, part: item.part_number || item.partNo });
      }

      const qty = Math.max(1, Math.round(item.qty || item.quantity || 1));
      const baseId = def.label.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24);

      for (let i = 0; i < qty; i++) {
        counter[baseId] = (counter[baseId] || 0) + 1;
        const seq = counter[baseId];
        const instanceId = qty > 1 || seq > 1 ? `${baseId}_${seq}` : baseId;

        devices.push({
          id: roomName ? `${roomName}::${instanceId}` : instanceId,
          instance_id: instanceId,
          room: roomName || null,
          original_description: item.description,
          original_part: item.part_number || item.partNo || '',
          ...def,
          connections: []
        });
      }
    });

    return { devices, unknownItems, skippedCount };
  }

  // ─────────────────────────────────────────────────────────────────────
  // STAGE 3: APPLY CONNECTION RULES
  // ─────────────────────────────────────────────────────────────────────
  function matchPort(portName, pattern) {
    if (pattern instanceof RegExp) return pattern.test(portName);
    return portName === pattern;
  }

  function applyRules(devices, rules) {
    const byCategory = {};
    devices.forEach((d) => {
      (byCategory[d.category] = byCategory[d.category] || []).push(d);
    });

    const used = new Set();

    rules.forEach((rule) => {
      const sources = byCategory[rule.from] || [];
      const dests = byCategory[rule.to] || [];
      if (!sources.length || !dests.length) return;

      // Self-chain mode: when from === to and there are multiple devices,
      // connect each device's output to the PREVIOUS device's input (daisy chain).
      // E.g. mic[1].LOOP → mic[0].IN, mic[2].LOOP → mic[1].IN, etc.
      if (rule.from === rule.to && sources.length > 1) {
        for (let i = 1; i < sources.length; i++) {
          const src = sources[i];
          const dst = sources[i - 1];
          if (src.id === dst.id) continue;
          if (src.room && dst.room && src.room !== dst.room) continue;

          const srcPort = (src.outputs || []).find(([l]) => matchPort(l, rule.fp));
          const dstPort = (dst.inputs || []).find(([l]) => matchPort(l, rule.tp));
          if (!srcPort || !dstPort) continue;

          const fromPortName = srcPort[0];
          const toPortName = dstPort[0];
          const dedupeKey = `${src.id}|${fromPortName}|${dst.id}|${toPortName}`;
          if (used.has(dedupeKey)) continue;
          used.add(dedupeKey);

          src.connections.push({
            to: dst.id,
            from_port: fromPortName,
            to_port: toPortName,
            signal: rule.sig,
            ref: null
          });
        }
        return;
      }

      sources.forEach((src, si) => {
        // firstOnly: only the first source of this category gets this rule applied
        // (used e.g. for mic chain: only first mic connects to bar; rest daisy-chain)
        if (rule.firstOnly && si > 0) return;
        // Pair source with corresponding destination index
        const di = rule.sec ? Math.min(si + 1, dests.length - 1) : Math.min(si, dests.length - 1);
        const dst = dests[di];
        if (!dst || src.id === dst.id) return;

        // For multi-room projects, only connect within same room
        if (src.room && dst.room && src.room !== dst.room) return;

        const srcPort = (src.outputs || []).find(([l]) => matchPort(l, rule.fp));
        const dstPort = (dst.inputs || []).find(([l]) => matchPort(l, rule.tp));
        if (!srcPort || !dstPort) return;

        const fromPortName = srcPort[0];
        const toPortName = dstPort[0];
        const dedupeKey = `${src.id}|${fromPortName}|${dst.id}|${toPortName}`;
        if (used.has(dedupeKey)) return;
        used.add(dedupeKey);

        src.connections.push({
          to: dst.id,
          from_port: fromPortName,
          to_port: toPortName,
          signal: rule.sig,
          ref: null  // assigned in stage 4
        });
      });
    });
  }

  // ─────────────────────────────────────────────────────────────────────
  // STAGE 4: ASSIGN PROJECT-WIDE UNIQUE CABLE IDs
  // Cables are numbered in left-to-right order based on source device zone.
  // This matches the way the schematic is read.
  // ─────────────────────────────────────────────────────────────────────
  function assignCableIds(devices) {
    // Zone reading order (must match schematic generator's ZORD)
    const ZONE_ORDER = ['tabletop', 'under_tabletop', 'display_wall', 'ceiling', 'door_entry', 'tech_position', 'rack'];
    const zoneIndex = (z) => {
      const i = ZONE_ORDER.indexOf(z);
      return i < 0 ? 99 : i;
    };

    const counters = {};
    function nextId(prefix) {
      counters[prefix] = (counters[prefix] || 0) + 1;
      return prefix + String(counters[prefix]).padStart(2, '0');
    }

    // Build a sorted list of (sourceDevice, connection) tuples
    const allConns = [];
    devices.forEach((src) => {
      (src.connections || []).forEach((cn) => {
        const dst = devices.find(d => d.id === cn.to);
        const dstZone = dst ? dst.zone : src.zone;
        // Sort key: leftmost zone of either end first (so cables originating
        // or terminating in the leftmost zone get numbered first)
        const minZ = Math.min(zoneIndex(src.zone), zoneIndex(dstZone));
        allConns.push({ src, cn, sortKey: minZ });
      });
    });

    // Stable sort by zone reading order
    allConns.sort((a, b) => a.sortKey - b.sortKey);

    // Assign IDs in sorted order
    allConns.forEach(({ cn }) => {
      const spec = CABLE_SPECS[cn.signal];
      const prefix = (spec && spec.prefix) || 'X';
      cn.ref = nextId(prefix);
    });

    return counters;
  }

  // ─────────────────────────────────────────────────────────────────────
  // STAGE 5: AUTO-ADD CLIENT LAN DROPS
  // Each device's lan_ports become CLIENT LAN connections (with E-prefix IDs)
  // ─────────────────────────────────────────────────────────────────────
  function assignLanDrops(devices, startCounter) {
    let eCounter = startCounter || 0;
    const drops = [];
    const ZONE_ORDER = ['tabletop', 'under_tabletop', 'display_wall', 'ceiling', 'door_entry', 'tech_position', 'rack'];
    const zoneIndex = (z) => { const i = ZONE_ORDER.indexOf(z); return i < 0 ? 99 : i; };

    // Sort devices by zone first so LAN drops are numbered left-to-right
    const sortedDevices = devices.slice().sort((a, b) => zoneIndex(a.zone) - zoneIndex(b.zone));

    sortedDevices.forEach((d) => {
      const lanPorts = d.lan_ports || [];
      lanPorts.forEach((portName) => {
        eCounter++;
        const ref = 'E' + String(eCounter).padStart(2, '0');
        drops.push({
          device_id: d.id,
          device_label: d.label,
          device_room: d.room,
          port: portName,
          ref: ref,
          type: 'CLIENT LAN'
        });
      });
    });

    return { drops, finalCounter: eCounter };
  }

  // ─────────────────────────────────────────────────────────────────────
  // STAGE 6: BUILD CABLE SCHEDULE
  // Flat list of every cable in the project
  // ─────────────────────────────────────────────────────────────────────
  function buildCableSchedule(devices, lanDrops) {
    const schedule = [];

    // Device-to-device cables
    devices.forEach((src) => {
      (src.connections || []).forEach((cn) => {
        const dst = devices.find((d) => d.id === cn.to);
        if (!dst) return;
        const spec = CABLE_SPECS[cn.signal] || {};

        schedule.push({
          ref: cn.ref,
          signal_type: cn.signal,
          cable_type: spec.type || '',
          gauge: spec.gauge || '',
          shielded: spec.shielded || false,
          description: spec.desc || '',
          from_room: src.room || '',
          from_device: src.label.replace(/\n/g, ' '),
          from_model: src.model || '',
          from_port: cn.from_port,
          to_room: dst.room || '',
          to_device: dst.label.replace(/\n/g, ' '),
          to_model: dst.model || '',
          to_port: cn.to_port,
          length_m: '',  // user fills in
          notes: ''
        });
      });
    });

    // CLIENT LAN drops (origin = patch panel / IT room)
    lanDrops.forEach((drop) => {
      const dev = devices.find((d) => d.id === drop.device_id);
      if (!dev) return;
      const spec = CABLE_SPECS.lan_client;
      schedule.push({
        ref: drop.ref,
        signal_type: 'lan_client',
        cable_type: spec.type,
        gauge: spec.gauge,
        shielded: spec.shielded,
        description: spec.desc,
        from_room: 'Comms Room',
        from_device: 'Client Network Switch',
        from_model: '',
        from_port: 'Patch Panel',
        to_room: dev.room || '',
        to_device: dev.label.replace(/\n/g, ' '),
        to_model: dev.model || '',
        to_port: drop.port,
        length_m: '',
        notes: 'Client LAN drop - terminate at patch panel'
      });
    });

    // Sort by ref (V001, V002, ..., A001, ..., E001, ...)
    schedule.sort((a, b) => {
      const pa = a.ref.charAt(0), pb = b.ref.charAt(0);
      if (pa !== pb) return pa.localeCompare(pb);
      return parseInt(a.ref.slice(1)) - parseInt(b.ref.slice(1));
    });

    return schedule;
  }

  // ─────────────────────────────────────────────────────────────────────
  // STAGE 7: BUILD ROOM-BASED SoW STRUCTURE
  // ─────────────────────────────────────────────────────────────────────
  function buildScopeStructure(devices, lanDrops, project) {
    // Group devices by room
    const rooms = {};
    devices.forEach((d) => {
      const r = d.room || 'Unassigned';
      if (!rooms[r]) rooms[r] = { name: r, devices: [], categories: {}, cables: [], lan_drops: [] };
      rooms[r].devices.push(d);
      // Group within room by category
      const cat = d.category || 'other';
      (rooms[r].categories[cat] = rooms[r].categories[cat] || []).push(d);
    });

    // Attribute LAN drops to rooms
    lanDrops.forEach((drop) => {
      const dev = devices.find((d) => d.id === drop.device_id);
      if (!dev) return;
      const r = dev.room || 'Unassigned';
      if (rooms[r]) rooms[r].lan_drops.push(drop);
    });

    // Attribute cables to rooms (cables go in the source's room since we restrict cross-room)
    devices.forEach((src) => {
      const r = src.room || 'Unassigned';
      (src.connections || []).forEach((cn) => {
        if (rooms[r]) rooms[r].cables.push(cn);
      });
    });

    // Project-level totals
    const totalDevices = devices.length;
    const totalCables = devices.reduce((n, d) => n + (d.connections || []).length, 0) + lanDrops.length;
    const unverifiedCount = devices.filter((d) => !d.verified).length;

    return {
      project: project || {},
      rooms: Object.values(rooms),
      summary: {
        total_devices: totalDevices,
        total_cables: totalCables,
        total_rooms: Object.keys(rooms).length,
        unverified_devices: unverifiedCount
      }
    };
  }

  // ─────────────────────────────────────────────────────────────────────
  // MAIN ENTRY POINT
  // ─────────────────────────────────────────────────────────────────────
  // ─────────────────────────────────────────────────────────────────────
  // FORMAT NORMALIZER
  // Detects various input formats and converts to internal format:
  //   1. Standard: { metadata, bill_of_materials: [{description, part_number, quantity, room}] }
  //   2. Room spec: { archetype, archetype_name, brief, bom: [{pn, manufacturer, description, qty, role}], byod_items: [...] }
  //   3. Multi-room spec: { metadata, rooms: [{room_spec...}, ...] }
  //   4. Array of room specs: [{room_spec}, {room_spec}]
  // ─────────────────────────────────────────────────────────────────────
  function normalizeBom(input) {
    // Case 4: array of room specs
    if (Array.isArray(input)) {
      const merged = { metadata: {}, bill_of_materials: [] };
      input.forEach(spec => {
        const norm = normalizeBom(spec);
        if (!merged.metadata.project_name && norm.metadata.project_name) {
          merged.metadata = norm.metadata;
        }
        merged.bill_of_materials.push(...norm.bill_of_materials);
      });
      return merged;
    }

    // Case 2: Room spec format (has 'archetype' and 'bom' with 'pn' field)
    if (input && input.archetype && Array.isArray(input.bom)) {
      const roomName = input.archetype_name || input.archetype;
      const items = [];

      // Main BOM
      (input.bom || []).forEach(item => {
        items.push({
          description: item.description || '',
          part_number: item.pn || item.part_number || '',
          quantity: item.qty || item.quantity || 1,
          category: (item.role || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
          role: item.role || '',
          room: roomName
        });
      });

      // BYOD additions
      (input.byod_items || []).forEach(item => {
        items.push({
          description: item.description || '',
          part_number: item.pn || item.part_number || '',
          quantity: item.qty || item.quantity || 1,
          category: (item.role || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
          role: item.role || '',
          room: roomName
        });
      });

      return {
        metadata: {
          project_name: input.archetype_name || input.archetype,
          job_ref: input.archetype || '',
          archetype: input.archetype,
          fit_confidence: input.fit_confidence,
          brief: input.brief
        },
        bill_of_materials: items
      };
    }

    // Case 3: Multi-room spec wrapper
    if (input && Array.isArray(input.rooms)) {
      const merged = { metadata: input.metadata || {}, bill_of_materials: [] };
      input.rooms.forEach(spec => {
        const norm = normalizeBom(spec);
        merged.bill_of_materials.push(...norm.bill_of_materials);
      });
      return merged;
    }

    // Case 1: Standard format - return as-is (with sane defaults)
    return {
      metadata: input.metadata || {},
      bill_of_materials: input.bill_of_materials || input.items || []
    };
  }

  function analyzeProject(bom, options) {
    options = options || {};
    const library = options.library || { devices: [] };
    const rules = options.rules || [];

    // Normalize various input formats to internal structure
    bom = normalizeBom(bom);

    // Project metadata
    const projectMeta = {
      client: bom.metadata?.client_name || bom.metadata?.client || '',
      project_name: bom.metadata?.project_name || '',
      job_ref: bom.metadata?.job_ref || bom.metadata?.quote_ref || '',
      date: bom.metadata?.date || new Date().toISOString().split('T')[0],
      revision: bom.metadata?.revision || '0',
      ...options.projectOverrides
    };

    const items = bom.bill_of_materials || bom.items || [];

    // Detect rooms - either from items having .room property or from bom.rooms structure
    let allDevices = [];
    let allUnknown = [];
    let totalSkipped = 0;

    if (items.length > 0 && items[0].room) {
      // Items tagged with room
      const byRoom = {};
      items.forEach((item) => {
        const r = item.room || item.room_type || 'Main';
        (byRoom[r] = byRoom[r] || []).push(item);
      });

      Object.keys(byRoom).forEach((roomName) => {
        const result = buildDevices(byRoom[roomName], library, roomName);
        allDevices = allDevices.concat(result.devices);
        allUnknown = allUnknown.concat(result.unknownItems);
        totalSkipped += result.skippedCount || 0;
      });
    } else {
      // Single-room or untagged items
      const result = buildDevices(items, library, options.defaultRoom || 'Main');
      allDevices = result.devices;
      allUnknown = result.unknownItems;
      totalSkipped = result.skippedCount || 0;
    }

    // Apply connection rules (per-room implicitly because cross-room is blocked)
    applyRules(allDevices, rules);

    // Assign cable IDs (project-wide unique)
    const cableCounters = assignCableIds(allDevices);

    // Assign client LAN drops (continues E-numbering)
    const lanResult = assignLanDrops(allDevices, cableCounters.E || 0);

    // Build derived structures
    const cableSchedule = buildCableSchedule(allDevices, lanResult.drops);
    const scopeStructure = buildScopeStructure(allDevices, lanResult.drops, projectMeta);

    return {
      project: projectMeta,
      devices: allDevices,
      lan_drops: lanResult.drops,
      cable_schedule: cableSchedule,
      scope: scopeStructure,
      unknown_items: allUnknown,
      stats: {
        total_items_in_bom: items.length,
        skipped_items: totalSkipped,
        device_instances: allDevices.length,
        unknown_devices: allUnknown.length,
        cables: cableSchedule.length,
        lan_drops: lanResult.drops.length,
        rooms: scopeStructure.rooms.length
      }
    };
  }

  return {
    analyzeProject,
    isSkippable,
    classifyItem,
    CABLE_SPECS,
    CATEGORY_DESCRIPTIONS
  };
});