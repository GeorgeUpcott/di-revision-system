/**
 * di_cable_schedule_generator.js
 *
 * Generates an Excel (.xlsx) cable pull schedule from analyzer output.
 * Multiple sheets: All Cables, by Type, by Room, Summary.
 *
 * Requires SheetJS (XLSX) loaded globally.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DICableSchedule = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ─────────────────────────────────────────────────────────────────────
  // Column definitions for the main schedule
  // ─────────────────────────────────────────────────────────────────────
  const COLUMNS = [
    { key: 'ref',         label: 'Cable Ref',     width: 11 },
    { key: 'signal_name', label: 'Signal Type',   width: 18 },
    { key: 'cable_type',  label: 'Cable Spec',    width: 22 },
    { key: 'gauge',       label: 'Gauge',         width: 10 },
    { key: 'shielded',    label: 'Shielded',      width: 9 },
    { key: 'from_room',   label: 'From Room',     width: 22 },
    { key: 'from_device', label: 'From Device',   width: 28 },
    { key: 'from_model',  label: 'From Model',    width: 18 },
    { key: 'from_port',   label: 'From Port',     width: 16 },
    { key: 'to_room',     label: 'To Room',       width: 22 },
    { key: 'to_device',   label: 'To Device',     width: 28 },
    { key: 'to_model',    label: 'To Model',      width: 18 },
    { key: 'to_port',     label: 'To Port',       width: 16 },
    { key: 'length_m',    label: 'Length (m)',    width: 11 },
    { key: 'route',       label: 'Route',         width: 22 },
    { key: 'notes',       label: 'Notes',         width: 30 },
    { key: 'installed',   label: 'Installed ✓',   width: 11 },
    { key: 'tested',      label: 'Tested ✓',      width: 10 }
  ];

  const SIGNAL_NAMES = {
    video_hdmi:       'Digital Video (HDMI)',
    video_dp:         'Digital Video (DP)',
    video_dvi:        'Digital Video (DVI)',
    video_cat:        'Video over Cat (HDBaseT)',
    audio_balanced:   'Balanced Audio',
    audio_unbalanced: 'Unbalanced Audio',
    audio_usb:        'Audio over USB',
    loudspeaker_hiz:  'Loudspeaker 70/100V',
    loudspeaker_lowz: 'Loudspeaker Low-Z',
    usb2:             'USB 2.0',
    usb3:             'USB 3.0',
    lan_av:           'AV LAN',
    lan_client:       'Client LAN',
    control_rs232:    'RS-232 Control',
    control_cat:      'Control over Cat',
    power_hv:         'Power (230V AC)',
    power_lv:         'Power (Low Voltage)'
  };

  // Prepare a row for the schedule: flatten cable into exportable object
  function scheduleRowFromCable(cable) {
    return {
      ref:         cable.ref,
      signal_name: SIGNAL_NAMES[cable.signal_type] || cable.signal_type,
      cable_type:  cable.cable_type,
      gauge:       cable.gauge,
      shielded:    cable.shielded ? 'Yes' : 'No',
      from_room:   cable.from_room,
      from_device: cable.from_device,
      from_model:  cable.from_model,
      from_port:   cable.from_port,
      to_room:     cable.to_room,
      to_device:   cable.to_device,
      to_model:    cable.to_model,
      to_port:     cable.to_port,
      length_m:    cable.length_m || '',
      route:       cable.route || '',
      notes:       cable.notes || '',
      installed:   '',
      tested:      ''
    };
  }

  // Build the "All Cables" sheet
  function buildAllCablesSheet(schedule) {
    const headers = COLUMNS.map(c => c.label);
    const rows = schedule.map(c => COLUMNS.map(col => scheduleRowFromCable(c)[col.key]));
    const data = [headers, ...rows];
    const ws = XLSX.utils.aoa_to_sheet(data);

    // Column widths
    ws['!cols'] = COLUMNS.map(c => ({ wch: c.width }));

    // Freeze header + first column
    ws['!freeze'] = { xSplit: 1, ySplit: 1 };

    // Apply header formatting
    applyHeaderFormatting(ws, headers.length);

    // Apply conditional formatting via row colors (alternating rows + signal-type tinting)
    applyRowFormatting(ws, schedule);

    return ws;
  }

  // Build a per-signal-type summary sheet
  function buildSummarySheet(schedule, project) {
    const byType = {};
    schedule.forEach(c => {
      const name = SIGNAL_NAMES[c.signal_type] || c.signal_type;
      byType[name] = (byType[name] || 0) + 1;
    });

    const byPrefix = {};
    schedule.forEach(c => {
      const p = c.ref.charAt(0);
      byPrefix[p] = (byPrefix[p] || 0) + 1;
    });

    const rooms = new Set();
    schedule.forEach(c => { rooms.add(c.from_room); rooms.add(c.to_room); });

    const lines = [
      ['CABLE PULL SCHEDULE SUMMARY'],
      [],
      ['Project:',   project.project_name || ''],
      ['Client:',    project.client || ''],
      ['Job Ref:',   project.job_ref || ''],
      ['Date:',      project.date || ''],
      ['Revision:',  project.revision || ''],
      [],
      ['Total Cables:', schedule.length],
      ['Rooms:',        rooms.size],
      [],
      ['BY CABLE TYPE'],
      ['Signal Type',   'Count'],
      ...Object.entries(byType).sort((a,b) => b[1] - a[1]),
      [],
      ['BY CABLE PREFIX'],
      ['Prefix',        'Count',          'Description'],
      ...Object.entries(byPrefix).sort().map(([p, n]) => [
        p, n,
        ({V:'Video',A:'Audio',E:'Ethernet/LAN',U:'USB',C:'Control',S:'Speaker',P:'Power'}[p] || 'Other')
      ])
    ];

    const ws = XLSX.utils.aoa_to_sheet(lines);
    ws['!cols'] = [{ wch: 24 }, { wch: 14 }, { wch: 22 }];

    // Bold the section headers
    ['A1', 'A12', 'A17'].forEach(addr => {
      if (ws[addr]) ws[addr].s = { font: { bold: true, sz: 14 } };
    });

    return ws;
  }

  // Per-room sheet showing all cables involving that room
  function buildByRoomSheet(schedule) {
    // Determine "primary room" for each cable - prefer to_room if it's a real room,
    // otherwise from_room. This prevents cables appearing twice (once under Comms Room
    // as source, once under target room as destination).
    function primaryRoom(c) {
      // For LAN drops, the destination room is what matters
      if (c.from_room === 'Comms Room' && c.to_room) return c.to_room;
      // For room-to-room cables, list under source
      return c.from_room || c.to_room || 'Unassigned';
    }

    const grouped = {};
    schedule.forEach(c => {
      const room = primaryRoom(c);
      (grouped[room] = grouped[room] || []).push(c);
    });

    // One combined sheet with a Room column at the start for filtering
    const headers = ['Room', ...COLUMNS.map(c => c.label)];
    const data = [headers];
    Object.keys(grouped).sort().forEach(room => {
      grouped[room].forEach(c => {
        const row = scheduleRowFromCable(c);
        data.push([room, ...COLUMNS.map(col => row[col.key])]);
      });
    });

    const ws = XLSX.utils.aoa_to_sheet(data);
    ws['!cols'] = [{ wch: 24 }, ...COLUMNS.map(c => ({ wch: c.width }))];
    ws['!freeze'] = { xSplit: 1, ySplit: 1 };
    applyHeaderFormatting(ws, headers.length);
    return ws;
  }

  // Devices list sheet (so surveyor can see what's in each room)
  function buildDevicesSheet(devices) {
    const headers = ['Room', 'Device Label', 'Manufacturer', 'Model', 'Category', 'Zone', 'Verified'];
    const data = [headers];
    devices.forEach(d => {
      data.push([
        d.room || '',
        (d.label || '').replace(/\n/g, ' / '),
        d.manufacturer || '',
        d.model || '',
        d.category || '',
        d.zone || '',
        d.verified ? '✓' : (d.matched ? '?' : '✗')
      ]);
    });
    const ws = XLSX.utils.aoa_to_sheet(data);
    ws['!cols'] = [
      { wch: 24 }, { wch: 28 }, { wch: 16 }, { wch: 20 },
      { wch: 18 }, { wch: 16 }, { wch: 10 }
    ];
    ws['!freeze'] = { xSplit: 0, ySplit: 1 };
    applyHeaderFormatting(ws, headers.length);
    return ws;
  }

  // Apply basic formatting to the header row
  function applyHeaderFormatting(ws, numCols) {
    for (let c = 0; c < numCols; c++) {
      const addr = XLSX.utils.encode_cell({ r: 0, c: c });
      if (!ws[addr]) continue;
      ws[addr].s = {
        font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11, name: 'Arial' },
        fill: { patternType: 'solid', fgColor: { rgb: 'C3440A' } },
        alignment: { horizontal: 'left', vertical: 'center' },
        border: {
          bottom: { style: 'thin', color: { rgb: '000000' } }
        }
      };
    }
    ws['!rows'] = [{ hpt: 22 }];
  }

  // Row tinting by signal type for "All Cables" sheet
  function applyRowFormatting(ws, schedule) {
    // Signal type → background color mapping
    const colors = {
      V: 'FFE4E1', // light red – video
      A: 'E1E4FF', // light blue – audio
      E: 'E1FFE4', // light green – LAN
      U: 'F5E1FF', // light purple – USB
      C: 'FFF5E1', // light orange – control
      S: 'FFE1F5', // light pink – speaker
      P: 'E1F5FF'  // light cyan – power
    };

    schedule.forEach((cable, i) => {
      const rowIdx = i + 1; // skip header
      const tint = colors[cable.ref.charAt(0)] || 'FFFFFF';
      for (let c = 0; c < COLUMNS.length; c++) {
        const addr = XLSX.utils.encode_cell({ r: rowIdx, c: c });
        if (!ws[addr]) ws[addr] = { t: 's', v: '' };
        ws[addr].s = {
          fill: { patternType: 'solid', fgColor: { rgb: tint } },
          font: { name: 'Arial', sz: 10 },
          alignment: { vertical: 'center', wrapText: true },
          border: {
            top:    { style: 'thin', color: { rgb: 'DDDDDD' } },
            bottom: { style: 'thin', color: { rgb: 'DDDDDD' } },
            left:   { style: 'thin', color: { rgb: 'DDDDDD' } },
            right:  { style: 'thin', color: { rgb: 'DDDDDD' } }
          }
        };
        // Bold the cable ref
        if (c === 0) ws[addr].s.font = { ...ws[addr].s.font, bold: true };
      }
    });
  }

  // Main entry point
  function generateCableSchedule(project, filename) {
    if (typeof XLSX === 'undefined') {
      throw new Error('SheetJS (XLSX) library required. Load it before calling generateCableSchedule().');
    }

    const wb = XLSX.utils.book_new();

    // Sheet order: Summary → All Cables → By Room → Devices
    XLSX.utils.book_append_sheet(wb, buildSummarySheet(project.cable_schedule, project.project), 'Summary');
    XLSX.utils.book_append_sheet(wb, buildAllCablesSheet(project.cable_schedule), 'All Cables');
    XLSX.utils.book_append_sheet(wb, buildByRoomSheet(project.cable_schedule), 'By Room');
    XLSX.utils.book_append_sheet(wb, buildDevicesSheet(project.devices), 'Devices');

    const outputName = filename || `Cable_Schedule_${project.project.job_ref || 'project'}.xlsx`;
    XLSX.writeFile(wb, outputName, { cellStyles: true });
    return outputName;
  }

  return {
    generateCableSchedule,
    SIGNAL_NAMES,
    COLUMNS
  };
});