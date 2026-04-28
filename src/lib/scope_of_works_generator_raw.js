/**
 * di_scope_of_works_generator.js
 *
 * Generates a Technical Scope of Works (.docx) from analyzer output.
 * Uses the docx-js library loaded via CDN.
 *
 * Document structure:
 *   1. Cover / Title block
 *   2. Project Overview
 *   3. Document Notes & Conventions
 *   4. Per-room sections (Room name, Description, Equipment table, System operation)
 *   5. Cable infrastructure summary
 *   6. Verification notes (unverified devices)
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DIScopeOfWorks = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ─────────────────────────────────────────────────────────────────────
  // System operation prose - generated based on devices present
  // ─────────────────────────────────────────────────────────────────────
  function describeSystemOperation(room) {
    const cats = room.categories || {};
    const lines = [];

    const hasDisplay = (cats.display || []).length > 0 || (cats.projector || []).length > 0;
    const hasVcBar = (cats.video_bar || []).length > 0;
    const hasUcEngine = (cats.uc_engine || []).length > 0;
    const hasUcKit = (cats.uc_kit || []).length > 0;
    const hasUcTransmitter = (cats.uc_transmitter || []).length > 0;
    const hasWirelessPres = (cats.wireless_presentation || []).length > 0;
    const hasTouch = (cats.touch_panel || []).length > 0;
    const hasScheduler = (cats.room_scheduler || []).length > 0;
    const hasCeilingMic = (cats.ceiling_mic || []).length > 0;
    const hasExtenderMic = (cats.audio_hub || []).length > 0;
    const hasSoundbar = (cats.soundbar || []).length > 0;
    const hasSpeaker = (cats.loudspeaker || []).length > 0;
    const hasAmp = (cats.amplifier || []).length > 0;
    const hasDsp = (cats.dsp_core || []).length > 0;
    const hasUsbExt = (cats.usb_extender || cats.usb_converter || []).length > 0;

    // Opening summary
    if (hasUcKit) {
      lines.push('The room is equipped as a unified communications meeting space, supporting native Microsoft Teams or Zoom calls directly from a wall-mounted controller.');
    } else if (hasVcBar && hasDisplay) {
      lines.push('The room is configured as a video conferencing space using an all-in-one video bar with an integrated camera, microphones and loudspeakers.');
    } else if (hasUcEngine) {
      lines.push('The room is configured as a Microsoft Teams Rooms space with dedicated compute, camera, microphone array and loudspeakers.');
    } else if (hasDisplay && hasWirelessPres) {
      lines.push('The room is configured as a presentation space supporting wireless content sharing onto a single display.');
    } else if (hasDisplay) {
      lines.push('The room is configured as a presentation/meeting space with a wall-mounted display.');
    }

    // Display sentence
    const displays = (cats.display || []).concat(cats.projector || []);
    if (displays.length === 1) {
      lines.push(`A single ${displays[0].label.replace(/\n/g, ' ').toLowerCase()} is wall-mounted at the front of the room and serves as the primary display.`);
    } else if (displays.length > 1) {
      lines.push(`${displays.length} displays are wall-mounted at the front of the room providing the primary visual surface.`);
    }

    // Conferencing description
    if (hasVcBar) {
      const bar = (cats.video_bar || [])[0];
      const barName = bar ? bar.manufacturer + ' ' + bar.model : 'video bar';
      lines.push(`The ${barName} is mounted directly below the display and provides the camera, beamforming microphones, and loudspeakers for native UC calls. HDMI out from the video bar feeds the display.`);
    }
    if (hasCeilingMic) {
      const mics = cats.ceiling_mic || [];
      const desc = mics.length > 1 ? `${mics.length} ceiling microphone arrays are` : 'A ceiling microphone array is';
      lines.push(`${desc} installed in the ceiling above the meeting table to provide voice pickup across all seats.`);
    }
    if (hasExtenderMic) {
      lines.push('Tabletop microphone pods are installed in the table for additional voice pickup, daisy-chained together via the supplied extension cabling.');
    }
    if (hasUcTransmitter) {
      lines.push('A UC presentation transmitter is fitted at the table for laptop content sharing into the call.');
    }

    // Audio chain
    if (hasDsp && hasAmp && hasSpeaker) {
      lines.push('Audio is processed by a dedicated DSP and routed to ceiling loudspeakers via a multi-channel amplifier providing room-wide programme audio and speech reinforcement.');
    } else if (hasAmp && hasSpeaker) {
      lines.push('Audio is amplified and distributed to ceiling loudspeakers for programme audio.');
    } else if (hasSoundbar) {
      lines.push('A soundbar provides programme audio for the space.');
    }

    // Control
    if (hasTouch) {
      const touch = (cats.touch_panel || [])[0];
      const touchName = touch ? `${touch.manufacturer} ${touch.model}` : 'touch panel';
      lines.push(`The system is operated from a ${touchName} located on the meeting table, providing call controls, volume, and content switching.`);
    }

    // Scheduling
    if (hasScheduler) {
      lines.push('A room booking panel is installed adjacent to the room entrance, integrated with the client calendar system to display occupancy and allow ad-hoc bookings.');
    }

    // BYOD
    if (hasUsbExt) {
      lines.push('Bring-your-own-device (BYOD) presentation is supported via a USB-C extender system, allowing meeting participants to use the room\'s camera, microphones, and display with their own laptop.');
    } else if (hasWirelessPres) {
      lines.push('Wireless presentation is supported, allowing attendees to share laptop content onto the display without cables.');
    }

    // Network
    lines.push('All networked devices connect to the client network via dedicated CAT6A drops terminated at the local data outlet (refer to Cable Pull Schedule).');

    return lines;
  }

  // ─────────────────────────────────────────────────────────────────────
  // Generate cable infrastructure summary
  // ─────────────────────────────────────────────────────────────────────
  function summariseCabling(project) {
    const counts = {};
    project.cable_schedule.forEach(c => {
      const p = c.ref.charAt(0);
      counts[p] = (counts[p] || 0) + 1;
    });

    const types = {
      V: { label: 'Digital Video', spec: 'Premium HDMI 2.0 / Cat6A for HDBaseT' },
      A: { label: 'Audio',         spec: 'Belden 8451 balanced audio cable' },
      E: { label: 'Network (LAN)', spec: 'Cat6A U/FTP shielded' },
      U: { label: 'USB',           spec: 'Active USB 2.0/3.0 cable' },
      C: { label: 'Control',       spec: 'Belden 9504 RS-232 / Cat6 for IP' },
      S: { label: 'Loudspeaker',   spec: 'Belden 5T00UP 14AWG' },
      P: { label: 'Power',         spec: 'Mains/DC power as required' }
    };

    const summary = [];
    Object.keys(counts).sort().forEach(prefix => {
      const t = types[prefix];
      if (!t) return;
      summary.push({ prefix, count: counts[prefix], ...t });
    });
    return summary;
  }

  // Resolve the docx library from any of the common globals it might attach to
  function resolveDocxLib() {
    if (typeof window !== 'undefined') {
      if (window.docx) return window.docx;
      if (window.Docx) return window.Docx;
    }
    if (typeof globalThis !== 'undefined' && globalThis.docx) return globalThis.docx;
    if (typeof self !== 'undefined' && self.docx) return self.docx;
    return null;
  }

  // ─────────────────────────────────────────────────────────────────────
  // Build the document using docx-js
  // ─────────────────────────────────────────────────────────────────────
  function buildDocument(project, options) {
    const docx = resolveDocxLib();
    if (!docx) {
      throw new Error('docx library not found. The CDN script may have failed to load. Check browser console for network errors and confirm internet access on first use.');
    }

    const {
      Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
      Header, Footer, AlignmentType, HeadingLevel, BorderStyle,
      WidthType, ShadingType, LevelFormat, PageBreak, PageNumber
    } = docx;

    const ORANGE = 'C3440A';
    const LIGHT_GREY = 'F2F2F2';
    const TEXT_GREY = '666666';

    const meta = project.project;
    const dateStr = new Date(meta.date || Date.now()).toLocaleDateString('en-GB', {
      day: '2-digit', month: 'long', year: 'numeric'
    });

    // Helpers
    const para = (text, opts) => new Paragraph({
      children: [new TextRun({ text, ...((opts && opts.run) || {}) })],
      ...((opts && opts.paragraph) || {})
    });
    const heading = (text, level) => new Paragraph({
      heading: level,
      children: [new TextRun({ text })]
    });
    const cellBorders = (color) => {
      const b = { style: BorderStyle.SINGLE, size: 4, color: color || 'CCCCCC' };
      return { top: b, bottom: b, left: b, right: b };
    };

    // Equipment table for a room
    function equipmentTable(devices) {
      // Group identical devices
      const grouped = {};
      devices.forEach(d => {
        const key = `${d.manufacturer}|${d.model}|${d.label}`;
        if (!grouped[key]) {
          grouped[key] = {
            qty: 0,
            manufacturer: d.manufacturer,
            model: d.model,
            label: d.label.replace(/\n/g, ' / ')
          };
        }
        grouped[key].qty++;
      });

      const headerRow = new TableRow({
        children: ['Qty', 'Manufacturer', 'Model', 'Description'].map(text =>
          new TableCell({
            borders: cellBorders(ORANGE),
            width: { size: text === 'Qty' ? 800 : (text === 'Description' ? 4000 : 2280),
                     type: WidthType.DXA },
            shading: { fill: ORANGE, type: ShadingType.CLEAR },
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            children: [new Paragraph({
              children: [new TextRun({ text, bold: true, color: 'FFFFFF', size: 20 })]
            })]
          })
        )
      });

      const dataRows = Object.values(grouped).map(g =>
        new TableRow({
          children: [
            new TableCell({
              borders: cellBorders(),
              width: { size: 800, type: WidthType.DXA },
              margins: { top: 60, bottom: 60, left: 120, right: 120 },
              children: [new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: String(g.qty), bold: true, size: 20 })]
              })]
            }),
            new TableCell({
              borders: cellBorders(),
              width: { size: 2280, type: WidthType.DXA },
              margins: { top: 60, bottom: 60, left: 120, right: 120 },
              children: [new Paragraph({
                children: [new TextRun({ text: g.manufacturer || '—', size: 20 })]
              })]
            }),
            new TableCell({
              borders: cellBorders(),
              width: { size: 2280, type: WidthType.DXA },
              margins: { top: 60, bottom: 60, left: 120, right: 120 },
              children: [new Paragraph({
                children: [new TextRun({ text: g.model || '—', size: 20, font: 'Courier New' })]
              })]
            }),
            new TableCell({
              borders: cellBorders(),
              width: { size: 4000, type: WidthType.DXA },
              margins: { top: 60, bottom: 60, left: 120, right: 120 },
              children: [new Paragraph({
                children: [new TextRun({ text: g.label, size: 20 })]
              })]
            })
          ]
        })
      );

      return new Table({
        width: { size: 9360, type: WidthType.DXA },
        columnWidths: [800, 2280, 2280, 4000],
        rows: [headerRow, ...dataRows]
      });
    }

    // Build per-room section content
    function roomSection(room) {
      const children = [];

      // Room heading
      children.push(heading(room.name, HeadingLevel.HEADING_1));

      // Quick stats line
      children.push(new Paragraph({
        spacing: { before: 0, after: 240 },
        children: [
          new TextRun({ text: `${room.devices.length} devices`, color: TEXT_GREY, size: 20 }),
          new TextRun({ text: '   |   ', color: TEXT_GREY, size: 20 }),
          new TextRun({ text: `${room.cables.length} internal cables`, color: TEXT_GREY, size: 20 }),
          new TextRun({ text: '   |   ', color: TEXT_GREY, size: 20 }),
          new TextRun({ text: `${room.lan_drops.length} CLIENT LAN drops`, color: TEXT_GREY, size: 20 })
        ]
      }));

      // System operation prose
      children.push(heading('System Operation', HeadingLevel.HEADING_2));
      describeSystemOperation(room).forEach(line => {
        children.push(new Paragraph({
          spacing: { before: 0, after: 120 },
          children: [new TextRun({ text: line, size: 22 })]
        }));
      });

      // Equipment table
      children.push(heading('Equipment', HeadingLevel.HEADING_2));
      children.push(equipmentTable(room.devices));

      // Cable refs (ranges per signal type)
      if (room.cables.length || room.lan_drops.length) {
        children.push(heading('Cable References', HeadingLevel.HEADING_2));
        const refsByPrefix = {};
        const allRefs = [
          ...room.cables.map(c => c.ref).filter(Boolean),
          ...room.lan_drops.map(d => d.ref)
        ];
        allRefs.forEach(ref => {
          const p = ref.charAt(0);
          (refsByPrefix[p] = refsByPrefix[p] || []).push(ref);
        });
        const prefixLabels = { V: 'Video', A: 'Audio', E: 'Network/LAN', U: 'USB', C: 'Control', S: 'Speaker', P: 'Power' };
        Object.keys(refsByPrefix).sort().forEach(prefix => {
          const refs = refsByPrefix[prefix].sort();
          const range = refs.length > 1 ? `${refs[0]} – ${refs[refs.length-1]}` : refs[0];
          children.push(new Paragraph({
            spacing: { before: 0, after: 60 },
            children: [
              new TextRun({ text: `${prefixLabels[prefix] || prefix}: `, bold: true, size: 22 }),
              new TextRun({ text: `${range} (${refs.length} cable${refs.length>1?'s':''})`, size: 22 })
            ]
          }));
        });
      }

      // Page break before next room
      children.push(new Paragraph({ children: [new PageBreak()] }));

      return children;
    }

    // ─────────────────────────────────────────────────────────────────────
    // Document body
    // ─────────────────────────────────────────────────────────────────────
    const body = [];

    // Cover
    body.push(new Paragraph({
      spacing: { before: 0, after: 480 },
      children: [new TextRun({ text: 'TECHNICAL SCOPE OF WORKS', bold: true, size: 56, color: ORANGE })]
    }));

    body.push(new Paragraph({
      spacing: { before: 0, after: 240 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: ORANGE, space: 4 } },
      children: [new TextRun({ text: meta.project_name || 'Project Title', bold: true, size: 36 })]
    }));

    // Project metadata block
    const metaTable = new Table({
      width: { size: 9360, type: WidthType.DXA },
      columnWidths: [2400, 6960],
      rows: [
        ['Client', meta.client || '—'],
        ['Project', meta.project_name || '—'],
        ['Job Reference', meta.job_ref || '—'],
        ['Document Date', dateStr],
        ['Revision', meta.revision || '0'],
        ['Total Rooms', String(project.scope.summary.total_rooms)],
        ['Total Devices', String(project.scope.summary.total_devices)],
        ['Total Cables', String(project.scope.summary.total_cables)]
      ].map(([k, v]) => new TableRow({
        children: [
          new TableCell({
            borders: cellBorders(),
            width: { size: 2400, type: WidthType.DXA },
            shading: { fill: LIGHT_GREY, type: ShadingType.CLEAR },
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            children: [new Paragraph({
              children: [new TextRun({ text: k, bold: true, size: 22 })]
            })]
          }),
          new TableCell({
            borders: cellBorders(),
            width: { size: 6960, type: WidthType.DXA },
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            children: [new Paragraph({
              children: [new TextRun({ text: v, size: 22 })]
            })]
          })
        ]
      }))
    });
    body.push(metaTable);

    body.push(new Paragraph({ children: [new PageBreak()] }));

    // 1. Introduction
    body.push(heading('1. Introduction', HeadingLevel.HEADING_1));
    body.push(para(
      `This document describes the technical scope of works for the audio-visual systems being delivered as part of the ${meta.project_name || 'project'}. It is intended to be read alongside the accompanying schematic drawings and Cable Pull Schedule, all of which share the same cable reference numbering.`,
      { run: { size: 22 } }
    ));

    body.push(heading('1.1 Conventions', HeadingLevel.HEADING_2));
    body.push(para(
      'Cable references throughout this document, the Cable Pull Schedule, and the schematic drawings use a consistent project-wide numbering scheme:',
      { run: { size: 22 }, paragraph: { spacing: { after: 120 } } }
    ));
    [
      ['V###', 'Video — HDMI, DisplayPort, video over Cat (HDBaseT)'],
      ['A###', 'Audio — balanced/unbalanced analogue audio'],
      ['E###', 'Network — Client LAN drops and AV LAN'],
      ['U###', 'USB — USB 2.0 / 3.0 / USB-C'],
      ['C###', 'Control — RS-232 and IP control'],
      ['S###', 'Loudspeaker — 70/100V or low-impedance'],
      ['P###', 'Power — mains and low-voltage DC']
    ].forEach(([code, desc]) => {
      body.push(new Paragraph({
        spacing: { before: 0, after: 60 },
        children: [
          new TextRun({ text: code + '   ', bold: true, font: 'Courier New', size: 22 }),
          new TextRun({ text: desc, size: 22 })
        ]
      }));
    });

    body.push(new Paragraph({ children: [new PageBreak()] }));

    // 2. Per-Room Sections
    body.push(heading('2. Room-by-Room Scope', HeadingLevel.HEADING_1));
    body.push(para(
      'The following sections describe each space individually. Each section includes the equipment list, system operation, and the cable reference range allocated to that space.',
      { run: { size: 22 }, paragraph: { spacing: { after: 240 } } }
    ));

    project.scope.rooms.forEach(room => {
      roomSection(room).forEach(c => body.push(c));
    });

    // 3. Cable Infrastructure
    body.push(heading('3. Cable Infrastructure', HeadingLevel.HEADING_1));
    body.push(para(
      'The cable infrastructure across the project comprises the following cable types. A complete itemised list with cable references, source/destination terminations, and lengths is provided in the accompanying Cable Pull Schedule (.xlsx).',
      { run: { size: 22 }, paragraph: { spacing: { after: 240 } } }
    ));

    // Cable summary table
    const cableSummary = summariseCabling(project);
    if (cableSummary.length) {
      const headerRow = new TableRow({
        children: ['Prefix', 'Type', 'Specification', 'Count'].map(t =>
          new TableCell({
            borders: cellBorders(ORANGE),
            shading: { fill: ORANGE, type: ShadingType.CLEAR },
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            width: { size: t==='Specification' ? 4000 : (t==='Count' ? 1200 : 2080), type: WidthType.DXA },
            children: [new Paragraph({
              children: [new TextRun({ text: t, bold: true, color: 'FFFFFF', size: 20 })]
            })]
          })
        )
      });
      const summaryRows = cableSummary.map(s => new TableRow({
        children: [
          new TableCell({
            borders: cellBorders(),
            width: { size: 2080, type: WidthType.DXA },
            margins: { top: 60, bottom: 60, left: 120, right: 120 },
            children: [new Paragraph({
              children: [new TextRun({ text: s.prefix + '###', bold: true, font: 'Courier New', size: 20 })]
            })]
          }),
          new TableCell({
            borders: cellBorders(),
            width: { size: 2080, type: WidthType.DXA },
            margins: { top: 60, bottom: 60, left: 120, right: 120 },
            children: [new Paragraph({ children: [new TextRun({ text: s.label, size: 20 })] })]
          }),
          new TableCell({
            borders: cellBorders(),
            width: { size: 4000, type: WidthType.DXA },
            margins: { top: 60, bottom: 60, left: 120, right: 120 },
            children: [new Paragraph({ children: [new TextRun({ text: s.spec, size: 20 })] })]
          }),
          new TableCell({
            borders: cellBorders(),
            width: { size: 1200, type: WidthType.DXA },
            margins: { top: 60, bottom: 60, left: 120, right: 120 },
            children: [new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: String(s.count), bold: true, size: 20 })]
            })]
          })
        ]
      }));
      body.push(new Table({
        width: { size: 9360, type: WidthType.DXA },
        columnWidths: [2080, 2080, 4000, 1200],
        rows: [headerRow, ...summaryRows]
      }));
    }

    // 4. Notes
    const unverified = project.devices.filter(d => d.matched && !d.verified);
    const unknown = project.unknown_items || [];

    if (unverified.length || unknown.length) {
      body.push(new Paragraph({ children: [new PageBreak()] }));
      body.push(heading('4. Document Notes', HeadingLevel.HEADING_1));

      if (unverified.length) {
        body.push(heading('4.1 Equipment Pending Verification', HeadingLevel.HEADING_2));
        body.push(para(
          `The following ${unverified.length} device(s) were classified from general product knowledge and should be verified against the equipment library before this document is finalised:`,
          { run: { size: 22 }, paragraph: { spacing: { after: 120 } } }
        ));
        const seen = new Set();
        unverified.forEach(d => {
          const key = d.model;
          if (seen.has(key)) return;
          seen.add(key);
          body.push(new Paragraph({
            spacing: { before: 0, after: 60 },
            children: [
              new TextRun({ text: '• ', size: 22 }),
              new TextRun({ text: d.manufacturer + ' ' + d.model, bold: true, size: 22 }),
              new TextRun({ text: ' — ' + d.label.replace(/\n/g, ' / '), size: 22 })
            ]
          }));
        });
      }

      if (unknown.length) {
        body.push(heading('4.2 Unmatched BOM Items', HeadingLevel.HEADING_2));
        body.push(para(
          `${unknown.length} item(s) from the BOM did not match any device in the equipment library. These appear in this document with placeholder details and should be added to the library:`,
          { run: { size: 22 }, paragraph: { spacing: { after: 120 } } }
        ));
        unknown.forEach(u => {
          body.push(new Paragraph({
            spacing: { before: 0, after: 60 },
            children: [
              new TextRun({ text: '• ', size: 22 }),
              new TextRun({ text: u.description, size: 22 }),
              new TextRun({ text: '  [' + u.part + ']', font: 'Courier New', size: 20, color: TEXT_GREY })
            ]
          }));
        });
      }
    }

    // ─────────────────────────────────────────────────────────────────────
    // Document assembly
    // ─────────────────────────────────────────────────────────────────────
    return new Document({
      creator: 'Design Integration',
      title: 'Technical Scope of Works - ' + (meta.project_name || ''),
      styles: {
        default: {
          document: { run: { font: 'Arial', size: 22 } }
        },
        paragraphStyles: [
          {
            id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
            run: { size: 32, bold: true, font: 'Arial', color: ORANGE },
            paragraph: { spacing: { before: 360, after: 180 }, outlineLevel: 0 }
          },
          {
            id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
            run: { size: 26, bold: true, font: 'Arial' },
            paragraph: { spacing: { before: 240, after: 120 }, outlineLevel: 1 }
          }
        ]
      },
      sections: [{
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4 portrait
            margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 }
          }
        },
        headers: {
          default: new Header({
            children: [new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({ text: 'DESIGN INTEGRATION', bold: true, color: ORANGE, size: 18 }),
                new TextRun({ text: '   |   Technical Scope of Works', size: 16, color: TEXT_GREY })
              ]
            })]
          })
        },
        footers: {
          default: new Footer({
            children: [new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({ text: meta.job_ref || '', size: 16, color: TEXT_GREY }),
                new TextRun({ text: '   |   Page ', size: 16, color: TEXT_GREY }),
                new TextRun({ children: [PageNumber.CURRENT], size: 16, color: TEXT_GREY }),
                new TextRun({ text: ' of ', size: 16, color: TEXT_GREY }),
                new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: TEXT_GREY })
              ]
            })]
          })
        },
        children: body
      }]
    });
  }

  // Main entry point
  function generateScopeOfWorks(project, options) {
    options = options || {};
    const docx = resolveDocxLib();
    if (!docx) {
      throw new Error('docx library not loaded. The CDN script may have failed to load. Add <script src="https://unpkg.com/docx@9.6.1/dist/index.iife.js"><\/script> and check internet access.');
    }

    const doc = buildDocument(project, options);
    const filename = options.filename ||
      `Scope_of_Works_${(project.project.job_ref || 'project').replace(/[^a-z0-9]/gi, '_')}.docx`;

    return docx.Packer.toBlob(doc).then(blob => {
      // Trigger download
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      return filename;
    });
  }

  return {
    generateScopeOfWorks,
    describeSystemOperation,
    summariseCabling
  };
});