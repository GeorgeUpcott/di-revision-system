/**
 * di_connection_rules.js
 *
 * Standard signal-flow rules used to automatically connect devices.
 * Each rule says: "if there's a [from] device and a [to] device,
 * connect output [fp] to input [tp] using [sig] signal type."
 *
 * IMPORTANT: When using "(...)?" for optional groups in port patterns,
 * include the SPACE inside the optional group. e.g. /^HDMI OUT( 1)?$/i
 * matches both "HDMI OUT" and "HDMI OUT 1".
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DIRules = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  return [
    // ═══ VIDEO CHAIN ═══
    // Source → Display (direct HDMI). The optional " 1" allows ports named
    // "HDMI OUT", "HDMI OUT 1", "HDMI OUTPUT" etc.
    { from: 'uc_engine', to: 'display', sig: 'video_hdmi', fp: /^HDMI OUT(PUT)?( 1)?$/i, tp: /^HDMI IN 1$/i },
    { from: 'uc_engine', to: 'projector', sig: 'video_hdmi', fp: /^HDMI OUT(PUT)?( 1)?$/i, tp: /^HDMI 1$/i },
    { from: 'video_codec', to: 'display', sig: 'video_hdmi', fp: /^HDMI OUT(PUT)?( 1)?$/i, tp: /^HDMI IN 1$/i },
    { from: 'video_codec', to: 'projector', sig: 'video_hdmi', fp: /^HDMI OUT(PUT)?( 1)?$/i, tp: /^HDMI 1$/i },
    { from: 'video_bar', to: 'display', sig: 'video_hdmi', fp: /^HDMI OUT(PUT)?( 1)?$/i, tp: /^HDMI IN 1$/i },
    { from: 'video_bar', to: 'projector', sig: 'video_hdmi', fp: /^HDMI OUT(PUT)?( 1)?$/i, tp: /^HDMI 1$/i },
    { from: 'signage_player', to: 'display', sig: 'video_hdmi', fp: /^HDMI OUT(PUT)?( 1)?$/i, tp: /^HDMI IN 1$/i },
    { from: 'presentation_switcher', to: 'display', sig: 'video_hdmi', fp: /^HDMI( OUT)?( 1)?$/i, tp: /^HDMI IN 1$/i },
    { from: 'hdmi_switcher', to: 'display', sig: 'video_hdmi', fp: /^HDMI OUT(PUT)?( 1)?$/i, tp: /^HDMI IN 1$/i },

    // UC Transmitter → UC Engine (HDBaseT link)
    { from: 'uc_transmitter', to: 'uc_engine', sig: 'video_cat', fp: /^TO RX$/i, tp: /^LAN$/i },

    // Wireless presentation → Display
    { from: 'wireless_presentation', to: 'display', sig: 'video_hdmi', fp: /^HDMI OUT(PUT)?( 1)?$/i, tp: /^HDMI IN 1$/i },
    { from: 'wireless_presentation', to: 'projector', sig: 'video_hdmi', fp: /^HDMI OUT(PUT)?( 1)?$/i, tp: /^HDMI 1$/i },

    // Encoder/Decoder → Display
    { from: 'encoder_decoder', to: 'display', sig: 'video_hdmi', fp: /^(HDMI )?OUT(PUT)?$/i, tp: /^HDMI IN 1$/i },
    { from: 'encoder_decoder', to: 'projector', sig: 'video_hdmi', fp: /^(HDMI )?OUT(PUT)?$/i, tp: /^HDMI 1$/i },

    // HDMI DA → Display (multiple outputs)
    { from: 'hdmi_da', to: 'display', sig: 'video_hdmi', fp: /^(HDMI )?OUT(PUT)?( 1)?$/i, tp: /^HDMI IN 1$/i },

    // DM Receiver / Room Controller → Display
    { from: 'dm_receiver', to: 'display', sig: 'video_hdmi', fp: /^HDMI OUT$/i, tp: /^HDMI IN 1$/i },

    // Network Video Processor → Display
    { from: 'network_video', to: 'display', sig: 'video_hdmi', fp: /^HDMI OUT( 1)?$/i, tp: /^HDMI IN 1$/i },

    // ═══ AUDIO CHAIN — direct (mic to video bar) ═══
    // Logitech Rally Mic Pods connect directly to the Rally Bar.
    // Only the FIRST mic pod connects to the bar; additional pods daisy-chain
    // off it via the rule below.
    { from: 'ceiling_mic', to: 'video_bar', sig: 'audio_balanced', fp: /^LOOP$/i, tp: /^(MIC|MIC IN|AUDIO IN)$/i, firstOnly: true },

    // Mic Pod daisy chain: each subsequent mic LOOPs into the previous mic's IN
    // (handled by the analyzer's chain-mode for self-category rules)
    { from: 'ceiling_mic', to: 'ceiling_mic', sig: 'audio_balanced', fp: /^LOOP$/i, tp: /^IN$/i },

    // ═══ AUDIO CHAIN — full DSP path ═══
    // Mic → DSP → Amp → Speaker
    { from: 'ceiling_mic', to: 'dsp_core', sig: 'audio_balanced', fp: /^AUDIO OUT$/i, tp: /^CH1 IN$/i },
    { from: 'dsp_core', to: 'amplifier', sig: 'audio_balanced', fp: /^CH1 OUT$/i, tp: /^(INPUT 1|CH1 IN)$/i },
    { from: 'dsp_core', to: 'amplifier', sig: 'audio_balanced', fp: /^CH2 OUT$/i, tp: /^(INPUT 2|CH2 IN)$/i, sec: true },

    // Amp → Speaker (loop chain)
    { from: 'amplifier', to: 'loudspeaker', sig: 'loudspeaker_hiz', fp: /^(CH1 OUT|OUTPUT 1)$/i, tp: /^IN$/i },
    { from: 'amplifier', to: 'loudspeaker', sig: 'loudspeaker_hiz', fp: /^(CH2 OUT|OUTPUT 2)$/i, tp: /^IN$/i, sec: true },
    { from: 'loudspeaker', to: 'loudspeaker', sig: 'loudspeaker_hiz', fp: /^LOOP$/i, tp: /^IN$/i },

    // ═══ USB CHAIN ═══
    // USB Converter → UC Engine
    { from: 'usb_converter', to: 'uc_engine', sig: 'usb2', fp: /^CAM$/i, tp: /^CAMERA$/i },
    { from: 'usb_converter', to: 'uc_engine', sig: 'usb2', fp: /^USB-A$/i, tp: /^CONTENT$/i },

    // Video Bar → UC Engine
    { from: 'video_bar', to: 'uc_engine', sig: 'usb2', fp: /^USB$/i, tp: /^USB-A$/i },

    // BYOD Extender → Video Bar (USB-C content into bar's USB-C input)
    { from: 'usb_extender', to: 'video_bar', sig: 'usb3', fp: /^USB-C OUT \(RX\)$/i, tp: /^USB-C$/i },

    // ═══ CONTROL CHAIN ═══
    { from: 'control_processor', to: 'display', sig: 'control_rs232', fp: /^COM( 1)?$/i, tp: /^RS-232$/i },
    { from: 'control_processor', to: 'projector', sig: 'control_rs232', fp: /^COM( 1)?$/i, tp: /^RS-232$/i }
  ];
});