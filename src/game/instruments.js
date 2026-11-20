/* =====================================================
   Instruments beyond the guitar: bass, brass and strings.

   Like the drums, these are built from oscillators and noise rather than
   recordings, so they cost nothing to download. Unlike the drums, they play
   pitches: every voice takes a MIDI note and a length, and shapes itself
   the way that family of instruments does.

   A bass is plucked and dies away. A brass note leans in, holds, and stops.
   A bowed string swells, breathes a little, and fades. Those three shapes
   are most of what makes them recognisable.
===================================================== */

const freq = (midi, cents = 0) => 440 * 2 ** ((midi - 69) / 12 + cents / 1200)

/** The usual range of each family, so a part is never written out of reach. */
export const RANGES = {
  bassElectric: [28, 60], // E1 – C4
  bassUpright: [28, 57],
  trumpet: [55, 82], // G3 – A5
  trombone: [40, 72],
  sax: [49, 81],
  horn: [41, 77],
  tuba: [28, 60], // E1 – C4: the floor of the band
  flute: [60, 96], // C4 – C7
  clarinet: [50, 89],
  oboe: [58, 89],
  violin: [55, 96], // G3 – C7
  viola: [48, 88],
  cello: [36, 76],
  doubleBass: [28, 60],
  harp: [36, 96],
}

/* ---------- shapes ---------- */

/** Plucked: all at the start, then gone. */
function pluckEnv(g, t, { peak, decay }) {
  g.setValueAtTime(0.0001, t)
  g.exponentialRampToValueAtTime(peak, t + 0.006)
  g.exponentialRampToValueAtTime(0.0001, t + decay)
}

/** Blown: leans in, holds, and is cut off when the player stops. */
function blowEnv(g, t, { peak, hold, attack = 0.055 }) {
  g.setValueAtTime(0.0001, t)
  g.exponentialRampToValueAtTime(peak, t + attack)
  g.setValueAtTime(peak, t + Math.max(attack, hold - 0.06))
  g.exponentialRampToValueAtTime(0.0001, t + hold + 0.07)
}

/** Bowed: swells, stays alive, and is drawn away at the end. */
function bowEnv(g, t, { peak, hold, attack = 0.12 }) {
  g.setValueAtTime(0.0001, t)
  g.exponentialRampToValueAtTime(peak * 0.75, t + attack)
  g.linearRampToValueAtTime(peak, t + Math.max(attack + 0.05, hold * 0.6))
  g.exponentialRampToValueAtTime(0.0001, t + hold + 0.18)
}

/** A little wobble in the pitch: a player's vibrato, not a machine's. */
function vibrato(ctx, osc, t, { hold, depth, rate = 5.2, from = 0.25 }) {
  if (!depth) return
  const lfo = ctx.createOscillator()
  const amount = ctx.createGain()
  lfo.frequency.value = rate
  amount.gain.setValueAtTime(0, t)
  amount.gain.linearRampToValueAtTime(depth, t + from + 0.15)
  lfo.connect(amount).connect(osc.frequency)
  lfo.start(t)
  lfo.stop(t + hold + 0.3)
}

/** The breath or bow noise that sits under a sustained note. */
function air(ctx, dest, t, { hold, peak, freq: f, q = 1 }) {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * (hold + 0.3)), ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  src.buffer = buf
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = f
  filter.Q.value = q
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + 0.05)
  g.gain.exponentialRampToValueAtTime(0.0001, t + hold + 0.2)
  src.connect(filter).connect(g).connect(dest)
  src.start(t)
  src.stop(t + hold + 0.3)
}

/** One oscillator at a harmonic of the note, with its own envelope. */
function partial(ctx, dest, t, { f, type = 'sine', gain, env, detune = 0 }) {
  const osc = ctx.createOscillator()
  const g = ctx.createGain()
  osc.type = type
  osc.frequency.value = f
  if (detune) osc.detune.value = detune
  env(g.gain, t, gain)
  osc.connect(g).connect(dest)
  return { osc, g }
}

/* ---------- the voices ---------- */

/**
 * Each voice takes (ctx, dest, t, { midi, gain, hold }) and returns nothing;
 * everything it starts also stops by itself.
 */
export const INSTRUMENTS = {
  /* --- bass --- */
  bassElectric: {
    family: 'bass',
    icon: 'graphic_eq',
    play(ctx, dest, t, { midi, gain = 0.8, hold = 0.5, bright }) {
      const f = freq(midi)
      const decay = Math.max(0.35, hold * 1.1)
      const low = ctx.createOscillator()
      const g = ctx.createGain()
      const tone = ctx.createBiquadFilter()
      low.type = 'triangle'
      low.frequency.setValueAtTime(f * 1.02, t)
      low.frequency.exponentialRampToValueAtTime(f, t + 0.08)
      tone.type = 'lowpass'
      tone.frequency.setValueAtTime(f * 9 * (bright ?? 1), t)
      tone.frequency.exponentialRampToValueAtTime(f * 3 * (bright ?? 1), t + decay * 0.7)
      pluckEnv(g.gain, t, { peak: gain * 0.55, decay })
      low.connect(g).connect(tone).connect(dest)
      low.start(t)
      low.stop(t + decay + 0.1)
      // the click of a finger on a wound string
      air(ctx, dest, t, { hold: 0.03, peak: gain * 0.06, freq: 2400, q: 0.8 })
    },
  },
  bassUpright: {
    family: 'bass',
    icon: 'music_note',
    play(ctx, dest, t, { midi, gain = 0.8, hold = 0.5, bright }) {
      const f = freq(midi)
      const decay = Math.max(0.4, hold * 1.3)
      const { osc } = partial(ctx, dest, t, {
        f,
        type: 'sine',
        gain: { peak: gain * 0.6, decay },
        env: pluckEnv,
      })
      osc.start(t)
      osc.stop(t + decay + 0.1)
      const { osc: body } = partial(ctx, dest, t, {
        f: f * 2,
        type: 'triangle',
        gain: { peak: gain * 0.12 * (bright ?? 1), decay: decay * 0.5 },
        env: pluckEnv,
      })
      body.start(t)
      body.stop(t + decay)
      air(ctx, dest, t, { hold: 0.06, peak: gain * 0.05, freq: 900, q: 0.7 })
    },
  },

  /* --- brass --- */
  trumpet: {
    family: 'brass',
    icon: 'volume_up',
    play(ctx, dest, t, { midi, gain = 0.7, hold = 0.5, bright }) {
      const f = freq(midi)
      const tone = ctx.createBiquadFilter()
      tone.type = 'lowpass'
      // the brighter the louder: a trumpet opens up as it is pushed
      const open = bright ?? 1
      tone.frequency.setValueAtTime(f * 3 * open, t)
      tone.frequency.linearRampToValueAtTime(f * 9 * open, t + 0.09)
      tone.frequency.setValueAtTime(f * 9 * open, t + hold * 0.8)
      tone.connect(dest)
      for (const [mult, amp, type] of [
        [1, 0.5, 'sawtooth'],
        [2, 0.18, 'sine'],
        [3, 0.1, 'sine'],
      ]) {
        const { osc } = partial(ctx, tone, t, {
          f: f * mult,
          type,
          gain: { peak: gain * amp, hold },
          env: blowEnv,
        })
        if (mult === 1) vibrato(ctx, osc, t, { hold, depth: f * 0.004 })
        osc.start(t)
        osc.stop(t + hold + 0.2)
      }
      air(ctx, dest, t, { hold: Math.min(0.12, hold), peak: gain * 0.05, freq: f * 6, q: 0.8 })
    },
  },
  trombone: {
    family: 'brass',
    icon: 'swap_horiz',
    play(ctx, dest, t, { midi, gain = 0.7, hold = 0.5, bright }) {
      const f = freq(midi)
      const tone = ctx.createBiquadFilter()
      tone.type = 'lowpass'
      const open = bright ?? 1
      tone.frequency.setValueAtTime(f * 2.2 * open, t)
      tone.frequency.linearRampToValueAtTime(f * 6 * open, t + 0.12)
      tone.connect(dest)
      for (const [mult, amp] of [
        [1, 0.55],
        [2, 0.2],
        [3, 0.08],
      ]) {
        const { osc } = partial(ctx, tone, t, {
          f: f * mult,
          type: 'sawtooth',
          gain: { peak: gain * amp, hold, attack: 0.08 },
          env: blowEnv,
        })
        if (mult === 1) vibrato(ctx, osc, t, { hold, depth: f * 0.003, rate: 4.4 })
        osc.start(t)
        osc.stop(t + hold + 0.2)
      }
    },
  },
  sax: {
    family: 'brass',
    icon: 'waves',
    play(ctx, dest, t, { midi, gain = 0.7, hold = 0.5, bright }) {
      const f = freq(midi)
      const tone = ctx.createBiquadFilter()
      tone.type = 'bandpass'
      tone.frequency.value = f * 1.7 * (bright ?? 1)
      tone.Q.value = 0.7
      tone.connect(dest)
      // the reed through the band, and the note itself underneath it
      const { osc } = partial(ctx, tone, t, {
        f,
        type: 'square',
        gain: { peak: gain * 0.3, hold, attack: 0.04 },
        env: blowEnv,
      })
      const { osc: root } = partial(ctx, dest, t, {
        f,
        type: 'sine',
        gain: { peak: gain * 0.3, hold, attack: 0.04 },
        env: blowEnv,
      })
      root.start(t)
      root.stop(t + hold + 0.2)
      vibrato(ctx, osc, t, { hold, depth: f * 0.006, rate: 5.8 })
      osc.start(t)
      osc.stop(t + hold + 0.2)
      const { osc: reedy } = partial(ctx, dest, t, {
        f: f * 2,
        type: 'sawtooth',
        gain: { peak: gain * 0.12, hold, attack: 0.05 },
        env: blowEnv,
      })
      reedy.start(t)
      reedy.stop(t + hold + 0.2)
      air(ctx, dest, t, { hold: Math.min(0.15, hold), peak: gain * 0.06, freq: f * 4, q: 0.6 })
    },
  },
  horn: {
    family: 'brass',
    icon: 'campaign',
    play(ctx, dest, t, { midi, gain = 0.7, hold = 0.5, bright }) {
      const f = freq(midi)
      const tone = ctx.createBiquadFilter()
      tone.type = 'lowpass'
      const open = bright ?? 1
      tone.frequency.setValueAtTime(f * 2 * open, t)
      tone.frequency.linearRampToValueAtTime(f * 4.5 * open, t + 0.2)
      tone.connect(dest)
      for (const [mult, amp] of [
        [1, 0.5],
        [2, 0.22],
      ]) {
        const { osc } = partial(ctx, tone, t, {
          f: f * mult,
          type: 'sawtooth',
          gain: { peak: gain * amp, hold, attack: 0.14 },
          env: blowEnv,
        })
        osc.start(t)
        osc.stop(t + hold + 0.3)
      }
    },
  },

  tuba: {
    family: 'brass',
    icon: 'speaker',
    play(ctx, dest, t, { midi, gain = 0.7, hold = 0.5, bright }) {
      const f = freq(midi)
      const open = bright ?? 1
      const tone = ctx.createBiquadFilter()
      tone.type = 'lowpass'
      // a tuba is nearly all fundamental: wide, slow, and very low
      tone.frequency.setValueAtTime(f * 1.6 * open, t)
      tone.frequency.linearRampToValueAtTime(f * 3.4 * open, t + 0.18)
      tone.connect(dest)
      for (const [mult, amp] of [
        [1, 0.6],
        [2, 0.16],
      ]) {
        const { osc } = partial(ctx, tone, t, {
          f: f * mult,
          type: 'sawtooth',
          gain: { peak: gain * amp, hold, attack: 0.16 },
          env: blowEnv,
        })
        osc.start(t)
        osc.stop(t + hold + 0.35)
      }
      air(ctx, dest, t, { hold: Math.min(0.2, hold), peak: gain * 0.04, freq: f * 3, q: 0.5 })
    },
  },

  /* --- woodwind --- */
  flute: {
    family: 'brass',
    icon: 'air',
    play(ctx, dest, t, { midi, gain = 0.6, hold = 0.5, bright }) {
      const f = freq(midi)
      // a flute is a sine with breath on top: almost no harmonics
      const { osc } = partial(ctx, dest, t, {
        f,
        type: 'sine',
        gain: { peak: gain * 0.5, hold, attack: 0.06 },
        env: blowEnv,
      })
      vibrato(ctx, osc, t, { hold, depth: f * 0.004, rate: 5 })
      osc.start(t)
      osc.stop(t + hold + 0.2)
      const { osc: octave } = partial(ctx, dest, t, {
        f: f * 2,
        type: 'sine',
        gain: { peak: gain * 0.08 * (bright ?? 1), hold, attack: 0.07 },
        env: blowEnv,
      })
      octave.start(t)
      octave.stop(t + hold + 0.2)
      air(ctx, dest, t, { hold, peak: gain * 0.07 * (bright ?? 1), freq: f * 2.5, q: 0.4 })
    },
  },
  clarinet: {
    family: 'brass',
    icon: 'sort',
    play(ctx, dest, t, { midi, gain = 0.65, hold = 0.5, bright }) {
      const f = freq(midi)
      const tone = ctx.createBiquadFilter()
      tone.type = 'lowpass'
      tone.frequency.value = f * 5 * (bright ?? 1)
      tone.connect(dest)
      // a clarinet is a closed pipe: the odd harmonics, and hardly any even ones
      for (const [mult, amp] of [
        [1, 0.5],
        [3, 0.18],
        [5, 0.08],
      ]) {
        const { osc } = partial(ctx, tone, t, {
          f: f * mult,
          type: 'sine',
          gain: { peak: gain * amp, hold, attack: 0.05 },
          env: blowEnv,
        })
        osc.start(t)
        osc.stop(t + hold + 0.2)
      }
      air(ctx, dest, t, { hold: Math.min(0.1, hold), peak: gain * 0.04, freq: f * 4, q: 0.7 })
    },
  },
  oboe: {
    family: 'brass',
    icon: 'grass',
    play(ctx, dest, t, { midi, gain = 0.6, hold = 0.5, bright }) {
      const f = freq(midi)
      const tone = ctx.createBiquadFilter()
      tone.type = 'bandpass'
      // the oboe's nasal cry comes from a narrow band high above the note
      tone.frequency.value = f * 3.2 * (bright ?? 1)
      tone.Q.value = 1.6
      tone.connect(dest)
      const { osc } = partial(ctx, tone, t, {
        f,
        type: 'sawtooth',
        gain: { peak: gain * 0.55, hold, attack: 0.045 },
        env: blowEnv,
      })
      vibrato(ctx, osc, t, { hold, depth: f * 0.005, rate: 5.6 })
      osc.start(t)
      osc.stop(t + hold + 0.2)
      const { osc: root } = partial(ctx, dest, t, {
        f,
        type: 'sine',
        gain: { peak: gain * 0.22, hold, attack: 0.045 },
        env: blowEnv,
      })
      root.start(t)
      root.stop(t + hold + 0.2)
    },
  },

  /* --- strings --- */
  violin: {
    family: 'strings',
    icon: 'show_chart',
    play(ctx, dest, t, { midi, gain = 0.6, hold = 0.6, bright: tone }) {
      bowed(ctx, dest, t, { midi, gain, hold, bright: 7 * (tone ?? 1), rosin: 0.05 })
    },
  },
  viola: {
    family: 'strings',
    icon: 'timeline',
    play(ctx, dest, t, { midi, gain = 0.6, hold = 0.6, bright: tone }) {
      bowed(ctx, dest, t, {
        midi,
        gain: gain * 0.95,
        hold,
        bright: 5.5 * (tone ?? 1),
        rosin: 0.045,
      })
    },
  },
  cello: {
    family: 'strings',
    icon: 'stacked_line_chart',
    play(ctx, dest, t, { midi, gain = 0.6, hold = 0.6, bright: tone }) {
      bowed(ctx, dest, t, { midi, gain, hold, bright: 4.5 * (tone ?? 1), rosin: 0.04, rate: 4.6 })
    },
  },
  doubleBass: {
    family: 'strings',
    icon: 'height',
    play(ctx, dest, t, { midi, gain = 0.6, hold = 0.6, bright: tone }) {
      // the same bow as the cello, lower and with more wood under it
      bowed(ctx, dest, t, { midi, gain, hold, bright: 3.4 * (tone ?? 1), rosin: 0.05, rate: 4.2 })
    },
  },
  harp: {
    family: 'strings',
    icon: 'water',
    play(ctx, dest, t, { midi, gain = 0.65, hold = 0.6, bright }) {
      const f = freq(midi)
      // plucked and left to ring: a harp keeps sounding long after the hand
      const decay = Math.max(0.9, hold * 2.4)
      for (const [mult, amp] of [
        [1, 0.5],
        [2, 0.2],
        [3, 0.1],
        [4, 0.05],
      ]) {
        const { osc } = partial(ctx, dest, t, {
          f: f * mult,
          type: 'sine',
          gain: {
            peak: gain * amp * (mult > 1 ? (bright ?? 1) : 1),
            decay: decay / Math.sqrt(mult),
          },
          env: pluckEnv,
        })
        osc.start(t)
        osc.stop(t + decay + 0.2)
      }
      air(ctx, dest, t, { hold: 0.03, peak: gain * 0.04, freq: f * 6, q: 0.7 })
    },
  },

  // reached through the "pizzicato" way of playing, not chosen directly
  pizzicato: {
    family: 'strings',
    icon: 'touch_app',
    play(ctx, dest, t, { midi, gain = 0.7, hold = 0.4 }) {
      const f = freq(midi)
      const decay = Math.max(0.25, Math.min(0.9, hold))
      for (const [mult, amp] of [
        [1, 0.5],
        [2, 0.18],
        [3, 0.09],
      ]) {
        const { osc } = partial(ctx, dest, t, {
          f: f * mult,
          type: 'triangle',
          gain: { peak: gain * amp, decay: decay / mult },
          env: pluckEnv,
        })
        osc.start(t)
        osc.stop(t + decay + 0.1)
      }
      air(ctx, dest, t, { hold: 0.04, peak: gain * 0.05, freq: f * 5, q: 0.7 })
    },
  },
}

/** What the three bowed instruments share: a swell, harmonics and rosin. */
function bowed(ctx, dest, t, { midi, gain, hold, bright, rosin, rate = 5 }) {
  const f = freq(midi)
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.setValueAtTime(f * 2, t)
  tone.frequency.linearRampToValueAtTime(f * bright, t + 0.25)
  tone.connect(dest)
  // a plain sine carries the pitch; the sawtooths give it the bowed colour
  const { osc: root } = partial(ctx, dest, t, {
    f,
    type: 'sine',
    gain: { peak: gain * 0.34, hold },
    env: bowEnv,
  })
  vibrato(ctx, root, t, { hold, depth: f * 0.005, rate, from: 0.3 })
  root.start(t)
  root.stop(t + hold + 0.4)
  for (const [mult, amp, detune] of [
    [1, 0.3, 0],
    [1, 0.18, 6], // a second, slightly detuned voice: the body of the instrument
    [2, 0.16, 0],
    [3, 0.08, 0],
  ]) {
    const { osc } = partial(ctx, tone, t, {
      f: f * mult,
      type: 'sawtooth',
      detune,
      gain: { peak: gain * amp, hold },
      env: bowEnv,
    })
    osc.start(t)
    osc.stop(t + hold + 0.4)
  }
  air(ctx, dest, t, { hold, peak: gain * rosin, freq: f * 7, q: 0.5 })
}

export const INSTRUMENT_IDS = Object.keys(INSTRUMENTS)

/* =====================================================
   How a note is played, not which instrument plays it.

   A violin bowed and the same violin plucked are one instrument and two
   sounds, so the way of playing is chosen separately. Each way is a small
   change to what the voice is given: how long it rings, how hard it is
   struck, how bright it is – and for a few, a different voice altogether.
===================================================== */
export const STYLES = {
  // strings
  bowed: { family: 'strings', hold: 1, gain: 1 },
  pizzicato: { family: 'strings', voice: 'pizzicato', hold: 0.5, gain: 1.05 },
  staccato: { family: 'strings', hold: 0.28, gain: 1.1 },
  tremolo: { family: 'strings', repeat: 4, hold: 0.9, gain: 0.95 },
  sulPont: { family: 'strings', hold: 1, gain: 0.85, bright: 1.8 },

  // bass
  fingers: { family: 'bass', hold: 1, gain: 1 },
  pick: { family: 'bass', hold: 0.8, gain: 1.15, bright: 1.5 },
  slap: { family: 'bass', hold: 0.45, gain: 1.3, bright: 2.2 },
  muted: { family: 'bass', hold: 0.3, gain: 0.8, bright: 0.5 },
  bassBow: { family: 'bass', voice: 'cello', hold: 1.6, gain: 0.9 },

  // brass
  open: { family: 'brass', hold: 1, gain: 1 },
  brassStaccato: { family: 'brass', hold: 0.3, gain: 1.1 },
  mute: { family: 'brass', hold: 1, gain: 0.75, bright: 0.45 },
  accent: { family: 'brass', hold: 0.7, gain: 1.3 },
  sustained: { family: 'brass', hold: 1.8, gain: 0.9 },
}

export const STYLES_OF = (family) =>
  Object.entries(STYLES)
    .filter(([, s]) => s.family === family)
    .map(([key]) => key)

/**
 * Plays one note the chosen way. The style may ask for another voice (a
 * plucked string, a bowed bass), stretch or shorten it, press harder, or
 * repeat it quickly for a tremolo.
 */
export function playStyled(ctx, dest, t, { id, style, midi, gain = 0.7, hold = 0.5 }) {
  const st = STYLES[style] ?? {}
  const voice = INSTRUMENTS[st.voice ?? id] ?? INSTRUMENTS[id]
  if (!voice) return
  const opts = {
    midi,
    gain: Math.min(1, gain * (st.gain ?? 1)),
    hold: Math.max(0.08, hold * (st.hold ?? 1)),
    bright: st.bright,
  }
  if (!st.repeat) return voice.play(ctx, dest, t, opts)
  // tremolo: the same note struck again and again inside its own length
  const n = st.repeat
  const step = opts.hold / n
  for (let i = 0; i < n; i++) {
    voice.play(ctx, dest, t + i * step, {
      ...opts,
      hold: step * 0.9,
      gain: opts.gain * (i ? 0.8 : 1),
    })
  }
}

export const FAMILIES = {
  bass: ['bassElectric', 'bassUpright'],
  brass: ['trumpet', 'trombone', 'horn', 'tuba', 'flute', 'clarinet', 'oboe', 'sax'],
  strings: ['violin', 'viola', 'cello', 'doubleBass', 'harp'],
}

/** Keeps a note inside what the instrument can actually play. */
export function inRange(id, midi) {
  const [lo, hi] = RANGES[id] ?? [21, 108]
  let m = midi
  while (m < lo) m += 12
  while (m > hi) m -= 12
  return m
}

/* ---------- parts saved under a name ---------- */

export const PARTS_KEY = 'kitarista-parts'

/** Everything the reader has saved, newest first: [{ name, family, at, part }]. */
export function savedParts(family) {
  try {
    const list = JSON.parse(localStorage.getItem(PARTS_KEY) || '[]')
    if (!Array.isArray(list)) return []
    return list.filter((p) => p?.name && p?.part && (!family || p.family === family))
  } catch {
    return []
  }
}

/** Saves a part under a name, replacing one of the same name in that family. */
export function savePart(name, family, part) {
  const clean = String(name ?? '')
    .trim()
    .slice(0, 40)
  if (!clean) return savedParts(family)
  const all = savedParts()
  const list = [
    { name: clean, family, at: new Date().toISOString(), part },
    ...all.filter((p) => !(p.name === clean && p.family === family)),
  ].slice(0, 40)
  try {
    localStorage.setItem(PARTS_KEY, JSON.stringify(list))
  } catch {
    /* storage blocked – the box still works, it just won't remember */
  }
  return savedParts(family)
}

export function deletePart(name, family) {
  const list = savedParts().filter((p) => !(p.name === name && p.family === family))
  try {
    localStorage.setItem(PARTS_KEY, JSON.stringify(list))
  } catch {
    /* nothing to do */
  }
  return savedParts(family)
}

/**
 * One saved part by name, or whatever the box holds right now. Both come back
 * in the same shape – notes as [midi, step, accent] – because the box keeps a
 * copy in that form beside its own rows.
 */
export function partFor(family, name) {
  if (name) return savedParts(family).find((p) => p.name === name)?.part ?? null
  try {
    const raw = JSON.parse(localStorage.getItem(`kitarista-notes-${family}`) || 'null')
    return raw?.part?.notes?.length ? raw.part : null
  } catch {
    return null
  }
}
