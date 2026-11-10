/* =====================================================
   A drum kit made of sound, not samples.

   Every voice is built from oscillators and noise, so the whole kit costs
   nothing to download. Each one takes the audio destination and the time
   it should sound at, so a pattern can be scheduled ahead and stay in time.

   The voices follow a classic box: kick, snare, two toms, rim, clap,
   closed and open hat, ride and crash.
===================================================== */

/* ---------- small helpers ---------- */

const env = (ctx, node, t, { peak = 1, attack = 0.001, decay = 0.2, hold = 0 }) => {
  const g = node.gain
  g.setValueAtTime(0.0001, t)
  g.exponentialRampToValueAtTime(Math.max(0.0001, peak), t + attack)
  if (hold) g.setValueAtTime(Math.max(0.0001, peak), t + attack + hold)
  g.exponentialRampToValueAtTime(0.0001, t + attack + hold + decay)
}

let noiseBuf = null
function noise(ctx) {
  if (!noiseBuf || noiseBuf.sampleRate !== ctx.sampleRate) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const src = ctx.createBufferSource()
  src.buffer = noiseBuf
  src.loop = true
  return src
}

/** A tuned body: a sine that drops in pitch, as a drum head does. */
function body(ctx, dest, t, { from, to, decay, peak, type = 'sine', stopAt }) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + decay * 0.9)
  env(ctx, gain, t, { peak, decay })
  osc.connect(gain).connect(dest)
  osc.start(t)
  osc.stop(t + (stopAt ?? decay + 0.1))
  return osc
}

/** A burst of filtered noise: skins, metal, hands. */
function hit(ctx, dest, t, { type = 'highpass', freq, q = 0.8, decay, peak, hold = 0 }) {
  const src = noise(ctx)
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  filter.type = type
  filter.frequency.value = freq
  filter.Q.value = q
  env(ctx, gain, t, { peak, decay, hold })
  src.connect(filter).connect(gain).connect(dest)
  src.start(t)
  src.stop(t + hold + decay + 0.1)
  return src
}

/* ---------- the voices ---------- */

/**
 * Each voice takes (ctx, dest, t, opts) where opts has:
 *   gain  – how hard it was hit (0…1)
 *   tune  – a little higher or lower (−1…1)
 *   decay – shorter or longer (0.4…2 of its own length)
 */
export const DRUMS = {
  kick: {
    icon: 'radio_button_checked',
    play(ctx, dest, t, { gain = 1, tune = 0, decay = 1 }) {
      const f = 52 * 2 ** (tune * 0.5)
      body(ctx, dest, t, { from: f * 3.4, to: f * 0.62, decay: 0.42 * decay, peak: gain })
      hit(ctx, dest, t, { type: 'lowpass', freq: 2200, decay: 0.03, peak: gain * 0.25 })
    },
  },
  snare: {
    icon: 'graphic_eq',
    play(ctx, dest, t, { gain = 1, tune = 0, decay = 1 }) {
      const f = 185 * 2 ** (tune * 0.4)
      body(ctx, dest, t, { from: f, to: f * 0.78, decay: 0.12 * decay, peak: gain * 0.5 })
      hit(ctx, dest, t, { type: 'highpass', freq: 1500, decay: 0.19 * decay, peak: gain * 0.7 })
    },
  },
  rim: {
    icon: 'remove',
    play(ctx, dest, t, { gain = 1, tune = 0 }) {
      const f = 420 * 2 ** (tune * 0.5)
      body(ctx, dest, t, { from: f, to: f * 0.9, decay: 0.035, peak: gain * 0.6, type: 'square' })
      hit(ctx, dest, t, { type: 'bandpass', freq: 2400, q: 6, decay: 0.04, peak: gain * 0.5 })
    },
  },
  clap: {
    icon: 'back_hand',
    play(ctx, dest, t, { gain = 1, decay = 1 }) {
      // three quick slaps and a tail: a room full of hands
      for (const d of [0, 0.011, 0.023]) {
        hit(ctx, dest, t + d, {
          type: 'bandpass',
          freq: 1300,
          q: 1.2,
          decay: 0.035,
          peak: gain * 0.6,
        })
      }
      hit(ctx, dest, t + 0.034, {
        type: 'bandpass',
        freq: 1100,
        q: 1,
        decay: 0.22 * decay,
        peak: gain * 0.45,
      })
    },
  },
  tomLow: {
    icon: 'album',
    play(ctx, dest, t, { gain = 1, tune = 0, decay = 1 }) {
      const f = 110 * 2 ** (tune * 0.5)
      body(ctx, dest, t, { from: f * 1.6, to: f * 0.8, decay: 0.38 * decay, peak: gain * 0.9 })
      hit(ctx, dest, t, { type: 'bandpass', freq: f * 4, q: 1, decay: 0.08, peak: gain * 0.15 })
    },
  },
  tomHigh: {
    icon: 'album',
    play(ctx, dest, t, { gain = 1, tune = 0, decay = 1 }) {
      const f = 196 * 2 ** (tune * 0.5)
      body(ctx, dest, t, { from: f * 1.6, to: f * 0.8, decay: 0.28 * decay, peak: gain * 0.85 })
      hit(ctx, dest, t, { type: 'bandpass', freq: f * 4, q: 1, decay: 0.06, peak: gain * 0.15 })
    },
  },
  hatClosed: {
    icon: 'close_fullscreen',
    play(ctx, dest, t, { gain = 1, tune = 0, decay = 1 }) {
      hit(ctx, dest, t, {
        type: 'highpass',
        freq: 7000 * 2 ** (tune * 0.3),
        decay: 0.045 * decay,
        peak: gain * 0.5,
      })
    },
  },
  hatOpen: {
    icon: 'open_in_full',
    play(ctx, dest, t, { gain = 1, tune = 0, decay = 1 }) {
      hit(ctx, dest, t, {
        type: 'highpass',
        freq: 6500 * 2 ** (tune * 0.3),
        decay: 0.5 * decay,
        peak: gain * 0.4,
        hold: 0.03,
      })
    },
  },
  ride: {
    icon: 'adjust',
    play(ctx, dest, t, { gain = 1, decay = 1 }) {
      hit(ctx, dest, t, {
        type: 'bandpass',
        freq: 5200,
        q: 0.6,
        decay: 0.7 * decay,
        peak: gain * 0.3,
      })
      body(ctx, dest, t, { from: 1980, to: 1940, decay: 0.5 * decay, peak: gain * 0.07 })
    },
  },
  crash: {
    icon: 'bubble_chart',
    play(ctx, dest, t, { gain = 1, decay = 1 }) {
      hit(ctx, dest, t, {
        type: 'highpass',
        freq: 3400,
        decay: 1.6 * decay,
        peak: gain * 0.45,
        hold: 0.05,
      })
    },
  },
}

export const DRUM_IDS = Object.keys(DRUMS)

/** A few patterns to start from, so the box is never empty. */
export const DRUM_PATTERNS = {
  rock: {
    kick: [0, 6, 8, 14],
    snare: [4, 12],
    hatClosed: [0, 2, 4, 6, 8, 10, 12, 14],
  },
  pop: {
    kick: [0, 8, 10],
    clap: [4, 12],
    hatClosed: [2, 6, 10, 14],
    hatOpen: [7],
  },
  bulerias: {
    // twelve beats over sixteen steps: the accents of the compás
    kick: [0, 4, 8, 11],
    clap: [3, 6, 10, 14],
    rim: [1, 5, 9, 13],
  },
  slow: {
    kick: [0, 10],
    snare: [8],
    ride: [0, 4, 8, 12],
  },
}

/* ---------- the pattern the reader built in the drum box ---------- */

export const DRUM_SAVE_KEY = 'kitarista-drums' // the box as it stands now
export const DRUM_KITS_KEY = 'kitarista-drum-kits' // the ones saved under a name

/** Everything the reader has saved, newest first: [{ name, at, kit }]. */
export function savedKits() {
  try {
    const list = JSON.parse(localStorage.getItem(DRUM_KITS_KEY) || '[]')
    return Array.isArray(list) ? list.filter((k) => k?.name && k?.kit) : []
  } catch {
    return []
  }
}

/** Saves the box under a name, replacing one of the same name. */
export function saveKit(name, kit) {
  const clean = String(name ?? '')
    .trim()
    .slice(0, 40)
  if (!clean) return savedKits()
  const list = [
    { name: clean, at: new Date().toISOString(), kit },
    ...savedKits().filter((k) => k.name !== clean),
  ].slice(0, 20)
  try {
    localStorage.setItem(DRUM_KITS_KEY, JSON.stringify(list))
  } catch {
    /* storage blocked – the box still works, it just won't remember */
  }
  return list
}

export function deleteKit(name) {
  const list = savedKits().filter((k) => k.name !== name)
  try {
    localStorage.setItem(DRUM_KITS_KEY, JSON.stringify(list))
  } catch {
    /* nothing to do */
  }
  return list
}

/**
 * Reads what is in the drum machine right now, as a plain pattern:
 * { steps, rows: [{ id, steps: [i…], accents: [i…], level, tune, decay }] }
 * or null when the box has never been used. Silenced rows are left out, so
 * what is heard elsewhere is what is heard there.
 */
export function savedDrumKit(name) {
  try {
    const raw = name
      ? savedKits().find((k) => k.name === name)?.kit
      : JSON.parse(localStorage.getItem(DRUM_SAVE_KEY) || 'null')
    if (!raw?.rows?.length) return null
    const soloed = raw.rows.some((r) => r.solo)
    const rows = raw.rows
      .filter((r) => DRUMS[r.id] && (soloed ? r.solo : !r.muted))
      .map((r) => ({
        id: r.id,
        steps: (r.steps ?? []).map((on, i) => (on ? i : -1)).filter((i) => i >= 0),
        accents: (r.accents ?? []).map((on, i) => (on ? i : -1)).filter((i) => i >= 0),
        level: Number(r.level ?? 0.8),
        tune: Number(r.tune ?? 0),
        decay: Number(r.decay ?? 1),
      }))
      .filter((r) => r.steps.length)
    if (!rows.length) return null
    return { steps: Math.max(16, Number(raw.steps) || 16), rows }
  } catch {
    return null // nothing kept, or unreadable
  }
}
