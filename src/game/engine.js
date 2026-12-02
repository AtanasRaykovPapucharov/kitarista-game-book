/* =====================================================
   Game-book engine. Pure functions over a plain save
   object, so the store only has to persist the result.

   Rules (after the classic Fighting Fantasy books):
   - Skill       1d6 + 6   tests: roll 2d6, success if total ≤ Skill
   - Inspiration 2d6 + 12  your stamina; at 0 the guitar goes silent
   - Luck        1d6 + 6   tests: 2d6 ≤ Luck, then Luck drops by 1
   - Darkness    starts at 0; how much of you belongs to the voice
   A stat never rises above its starting value unless the book
   says it "rises" (raise effect), which lifts the ceiling too.
===================================================== */

import { SECTIONS, START, SILENCE, DARKNESS_MAX, ENDINGS } from 'src/story/book'
import { ITEMS } from 'src/story/items'
import { MISSIONS, topicsOf } from 'src/story/missions'

export const SAVE_VERSION = 1

// Saves are plain JSON. A JSON round-trip also works on Pinia's reactive
// proxies, which structuredClone refuses to copy.
const clone = (obj) => JSON.parse(JSON.stringify(obj))

/* ---------- dice ---------- */
export function rollD6() {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1)
    // rejection sampling keeps every face equally likely
    const limit = Math.floor(0xffffffff / 6) * 6
    do crypto.getRandomValues(buf)
    while (buf[0] >= limit)
    return (buf[0] % 6) + 1
  }
  return Math.floor(Math.random() * 6) + 1
}

export const rollDice = (n) => Array.from({ length: n }, rollD6)
export const sum = (arr) => arr.reduce((a, b) => a + b, 0)

/* ---------- hero creation ---------- */
export function rollHero() {
  const skill = rollDice(1)
  const inspiration = rollDice(2)
  const luck = rollDice(1)
  return {
    dice: { skill, inspiration, luck },
    stats: {
      skill: sum(skill) + 6,
      inspiration: sum(inspiration) + 12,
      luck: sum(luck) + 6,
    },
  }
}

export function newGame(hero) {
  const now = new Date().toISOString()
  const state = {
    version: SAVE_VERSION,
    status: 'playing',
    stats: { ...hero.stats, darkness: 0 },
    initial: { ...hero.stats },
    items: {},
    flags: {},
    counters: {},
    section: null,
    visit: 0,
    resolved: null,
    duel: null,
    trail: [],
    song: { title: '', verses: [] },
    missions: {}, // id → 'active' | 'done'
    endingId: null,
    startedAt: now,
    updatedAt: now,
  }
  return enterSection(state, START)
}

/* ---------- conditions ---------- */
export function meets(state, req) {
  if (!req) return true
  const has = (id) => (state.items[id] ?? 0) > 0
  if (req.item && !has(req.item)) return false
  if (req.notItem && has(req.notItem)) return false
  if (req.flag && !state.flags[req.flag]) return false
  if (req.notFlag && state.flags[req.notFlag]) return false
  if (req.anyFlag && !req.anyFlag.some((f) => state.flags[f])) return false
  for (const [k, v] of Object.entries(req.statMin ?? {})) if (state.stats[k] < v) return false
  for (const [k, v] of Object.entries(req.statMax ?? {})) if (state.stats[k] > v) return false
  for (const [k, v] of Object.entries(req.counterMin ?? {}))
    if ((state.counters[k] ?? 0) < v) return false
  for (const [k, v] of Object.entries(req.counterMax ?? {}))
    if ((state.counters[k] ?? 0) > v) return false
  return true
}

/* ---------- effects ---------- */
export function statCap(state, stat) {
  return stat === 'darkness' ? DARKNESS_MAX : state.initial[stat]
}

function clampStat(state, stat) {
  const cap = statCap(state, stat)
  state.stats[stat] = Math.max(0, Math.min(cap, state.stats[stat]))
}

/** Applies effects in place and returns a list of what changed, for the UI.
    An effect with `if` (a condition, like `requires`) only applies when it holds. */
export function applyEffects(state, effects = []) {
  const changes = []
  for (const e of effects) {
    if (e.if && !meets(state, e.if)) continue
    if (e.stat) {
      const before = state.stats[e.stat]
      if (e.raise) {
        state.initial[e.stat] += e.raise
        state.stats[e.stat] += e.raise
      } else if (e.restore) {
        state.stats[e.stat] = state.initial[e.stat]
      } else if (e.add) {
        state.stats[e.stat] += e.add
      }
      clampStat(state, e.stat)
      const delta = state.stats[e.stat] - before
      if (delta || e.raise) changes.push({ kind: 'stat', id: e.stat, delta, raised: !!e.raise })
    } else if (e.item) {
      const before = state.items[e.item] ?? 0
      if (e.remove) delete state.items[e.item]
      else state.items[e.item] = before + (e.add ?? 1)
      const after = state.items[e.item] ?? 0
      if (after !== before) changes.push({ kind: 'item', id: e.item, delta: after - before })
    } else if (e.flag) {
      state.flags[e.flag] = true
    } else if (e.unflag) {
      delete state.flags[e.unflag]
    } else if (e.counter) {
      const before = state.counters[e.counter] ?? 0
      state.counters[e.counter] = e.set ?? before + (e.add ?? 1)
      if (e.counter === 'song' && state.counters.song > before)
        changes.push({ kind: 'song', delta: state.counters.song - before })
    }
  }
  return changes
}

const outOfInspiration = (state) => state.stats.inspiration <= 0

/* ---------- moving through the book ---------- */
export function enterSection(state, key, viaEffects = []) {
  const s = clone(state)
  const changes = applyEffects(s, viaEffects)

  // a choice's own effects can already empty the reader
  const target = outOfInspiration(s) && !SECTIONS[key]?.ending ? SILENCE : key
  const section = SECTIONS[target]

  s.section = target
  s.visit += 1
  s.resolved = null
  s.duel = null
  s.missionNews = []
  // the whole path, from the first chapter to here
  s.trail = [...s.trail, target]
  s.lastChanges = [...changes, ...applyEffects(s, section.effects)]

  if (outOfInspiration(s) && !section.ending) return enterSection(s, SILENCE)

  if (section.ending) {
    s.status = 'ended'
    s.endingId = section.ending
  }
  if (section.duel) s.duel = startDuel(s, section.duel)
  // a section can hand the reader a practice-room mission
  if (section.mission && !(s.missions ?? {})[section.mission]) {
    s.missions = { ...(s.missions ?? {}), [section.mission]: 'active' }
  }

  s.updatedAt = new Date().toISOString()
  return s
}

export function choose(state, choiceId) {
  const section = SECTIONS[state.section]
  const choice = section.choices?.find((c) => c.id === choiceId)
  if (!choice || !meets(state, choice.requires)) return state
  if (!visibleChoices(state).some((c) => c.id === choiceId)) return state
  if (hasPendingChallenge(state) || pendingVerses(state) > 0) return state
  return enterSection(state, choice.to, choice.effects)
}

export function continueOn(state) {
  const section = SECTIONS[state.section]
  if (pendingVerses(state) > 0) return state
  if (state.resolved?.to) return enterSection(state, state.resolved.to)
  if (section.next && !hasPendingChallenge(state)) return enterSection(state, section.next)
  return state
}

export function hasPendingChallenge(state) {
  const section = SECTIONS[state.section]
  return !!(section.test || section.roll || section.duel || section.lesson) && !state.resolved
}

/* ---------- the reader's own song ----------
   Every verse the story grants (the "song" counter) is written
   by the reader: a mood, a line of lyrics and a chord progression.
   The book waits until each earned verse has been written. */
export const songOf = (state) => state.song ?? { title: '', verses: [] }

export function pendingVerses(state) {
  return Math.max(0, (state.counters?.song ?? 0) - songOf(state).verses.length)
}

export function composeVerse(state, { mood, line, prog }) {
  if (pendingVerses(state) <= 0 || !mood || line == null || prog == null) return state
  const s = clone(state)
  s.song = songOf(s)
  s.song.verses.push({ mood, line, prog })
  s.lastChanges = []
  s.updatedAt = new Date().toISOString()
  return s
}

export function nameSong(state, title) {
  const clean = String(title ?? '')
    .trim()
    .slice(0, 60)
  if (!clean) return state
  const s = clone(state)
  s.song = { ...songOf(s), title: clean }
  s.updatedAt = new Date().toISOString()
  return s
}

/* ---------- lessons ----------
   A lesson is played in the UI (a short quiz or exercise); the UI
   reports the score and the book applies success or failure. */
export function resolveLesson(state, { score, total }) {
  const section = SECTIONS[state.section]
  if (!section.lesson || state.resolved) return state
  const s = clone(state)
  const pass = section.lesson.pass ?? Math.ceil(total * 0.6)
  const success = score >= pass
  const outcome = success ? section.lesson.success : section.lesson.failure
  s.lastChanges = applyEffects(s, outcome.effects)
  s.resolved = {
    kind: 'lesson',
    id: section.lesson.id,
    score,
    total,
    success,
    to: outOfInspiration(s) ? SILENCE : outcome.to,
  }
  s.updatedAt = new Date().toISOString()
  return s
}

/* =====================================================
   The ladder of the Dark. The more the reader leans on the voice, the more
   of the book it takes:
     3+  it hides one of the ways forward (never the last two);
     6+  it speaks in the reader's place – a line of its own in each scene;
     9+  it plays the duels: stronger hands, but not the reader's.
===================================================== */
export const DARK_STEPS = { hides: 3, speaks: 6, plays: 9 }
export const darkStep = (state) => {
  const d = state.stats?.darkness ?? 0
  return d >= DARK_STEPS.plays ? 3 : d >= DARK_STEPS.speaks ? 2 : d >= DARK_STEPS.hides ? 1 : 0
}

/** The way the voice hides: the last choice that does not lead to it. */
export function hiddenChoice(state, choices) {
  if (darkStep(state) < 1 || choices.length < 3) return null
  const own = choices.filter((c) => !c.effects?.some((e) => e.stat === 'darkness' && e.add > 0))
  return own.length ? own[own.length - 1].id : null
}

export function visibleChoices(state) {
  const section = SECTIONS[state.section]
  if (!section.choices || hasPendingChallenge(state)) return []
  const open = section.choices.filter((c) => meets(state, c.requires))
  const hidden = hiddenChoice(state, open)
  return hidden ? open.filter((c) => c.id !== hidden) : open
}

/**
 * Ways the reader can see but cannot take, with the reason shown beside them.
 * Only choices the book marks `showClosed`: everything else stays out of sight,
 * because a book that lists every door it kept shut tells its own story away.
 */
export function closedChoices(state) {
  const section = SECTIONS[state.section]
  if (!section.choices || hasPendingChallenge(state)) return []
  return section.choices.filter((c) => c.showClosed && !meets(state, c.requires))
}

/* ---------- tests (2d6 against a stat) ---------- */
/**
 * A test. `bonus` comes from a music move: what was learned in the practice
 * room widens the target, so knowing your instrument makes a test easier.
 */
export function resolveTest(state, { bonus = 0 } = {}) {
  const section = SECTIONS[state.section]
  if (!section.test || state.resolved) return state
  const s = clone(state)
  const { stat } = section.test
  const dice = rollDice(2)
  const total = sum(dice)
  const music = musicTopics(s).length ? Math.max(-1, Math.min(2, Math.round(bonus) || 0)) : 0
  const target = s.stats[stat] + music
  const success = total <= target
  if (stat === 'luck') {
    s.stats.luck = Math.max(0, s.stats.luck - 1)
  }
  const outcome = success ? section.test.success : section.test.failure
  const changes = applyEffects(s, outcome.effects)
  if (stat === 'luck') changes.unshift({ kind: 'stat', id: 'luck', delta: -1 })
  s.resolved = {
    kind: 'test',
    stat,
    dice,
    total,
    target,
    music: music || null,
    success,
    to: outOfInspiration(s) ? SILENCE : outcome.to,
  }
  s.lastChanges = changes
  s.updatedAt = new Date().toISOString()
  return s
}

/* ---------- dice tables ---------- */
export function resolveRoll(state) {
  const section = SECTIONS[state.section]
  if (!section.roll || state.resolved) return state
  const s = clone(state)
  const dice = rollDice(section.roll.dice)
  const total = sum(dice)
  const outcome = section.roll.outcomes.find((o) => total >= o.range[0] && total <= o.range[1])
  s.lastChanges = applyEffects(s, outcome.effects)
  s.resolved = {
    kind: 'roll',
    dice,
    total,
    outcomeId: outcome.id,
    to: outOfInspiration(s) ? SILENCE : outcome.to,
  }
  s.updatedAt = new Date().toISOString()
  return s
}

/* ---------- duels ----------
   Each round both sides roll 2d6 and add their Skill.
   Higher total wins the round: the loser loses 2 points
   (the opponent's Nerve, or the reader's Inspiration).
   After a decided round the reader may test Luck once:
     won  + lucky → 2 more damage,   won  + unlucky → 1 back
     lost + lucky → 1 Inspiration back, lost + unlucky → 1 more lost
   The reader wins at 0 Nerve and loses after `yieldAfter` lost rounds.
-------------------------------- */
function modsTotal(state, mods = []) {
  let total = 0
  for (const m of mods) {
    if (m.stat) total += state.stats[m.stat] ?? 0
    else if (m.flag && state.flags[m.flag]) total += m.add
    else if (m.item && (state.items[m.item] ?? 0) > 0) total += m.add
  }
  return total
}

export function playerAttackBonus(state, def) {
  let bonus = modsTotal(state, def.playerMods)
  for (const [id, n] of Object.entries(state.items))
    if (n > 0 && ITEMS[id]?.attack) bonus += ITEMS[id].attack
  return bonus
}

function startDuel(state, def) {
  return {
    enemy: def.enemy,
    enemySkill: Math.max(1, def.skill + modsTotal(state, def.enemyMods)),
    enemyStamina: def.stamina,
    enemyStaminaMax: def.stamina,
    playerBonus: playerAttackBonus(state, def),
    yieldAfter: def.yieldAfter,
    lost: 0,
    won: 0,
    rounds: [],
  }
}

function finishDuelIfOver(s, def) {
  const d = s.duel
  if (d.enemyStamina <= 0) s.resolved = { kind: 'duel', won: true, to: def.win }
  else if (outOfInspiration(s)) s.resolved = { kind: 'duel', won: false, to: SILENCE }
  else if (d.lost >= d.yieldAfter) s.resolved = { kind: 'duel', won: false, to: def.lose }
}

/* ---------- practice-room missions ---------- */
export const musicTopics = (state) => topicsOf(state.missions)

/** Finishes an active mission: its reward, and a "know_<topic>" flag. */
export function completeMission(state, id) {
  if (state.missions?.[id] !== 'active' || !MISSIONS[id]) return state
  const s = clone(state)
  s.missions = { ...s.missions, [id]: 'done' }
  // shown in the book until the reader dismisses it or turns the page
  s.missionNews = [...(s.missionNews ?? []).filter((x) => x !== id), id]
  applyEffects(s, [...MISSIONS[id].reward, { flag: `know_${MISSIONS[id].topic}` }])
  s.updatedAt = new Date().toISOString()
  return s
}

/**
 * One duel round. A "music move" (a question answered in the duel panel)
 * adds `bonus` to this round's attack: +3 when right, −1 when wrong –
 * only possible once a mission has unlocked a topic.
 */
export function duelRound(state, { bonus = 0 } = {}) {
  const def = SECTIONS[state.section].duel
  if (!def || state.resolved || !state.duel) return state
  const s = clone(state)
  const d = s.duel
  const playerDice = rollDice(2)
  const enemyDice = rollDice(2)
  const voicePlays = darkStep(s) >= 3
  // when the voice plays, the reader's own music move is not theirs to make
  const music =
    !voicePlays && musicTopics(s).length ? Math.max(-1, Math.min(3, Math.round(bonus) || 0)) : 0
  const playerTotal = sum(playerDice) + s.stats.skill + d.playerBonus + music + (voicePlays ? 2 : 0)
  if (voicePlays) {
    s.counters.listener = (s.counters.listener ?? 0) + 1
    s.flags.voice_played_duel = true
  }
  const enemyTotal = sum(enemyDice) + d.enemySkill
  let result = 'tie'
  if (playerTotal > enemyTotal) {
    result = 'win'
    d.won += 1
    d.enemyStamina = Math.max(0, d.enemyStamina - 2)
  } else if (enemyTotal > playerTotal) {
    result = 'lose'
    d.lost += 1
    s.stats.inspiration = Math.max(0, s.stats.inspiration - 2)
  }
  d.rounds.push({
    playerDice,
    enemyDice,
    playerTotal,
    enemyTotal,
    result,
    luck: null,
    music: music || null,
    voice: voicePlays || null,
  })
  s.lastChanges = result === 'lose' ? [{ kind: 'stat', id: 'inspiration', delta: -2 }] : []
  finishDuelIfOver(s, def)
  s.updatedAt = new Date().toISOString()
  return s
}

export function canDuelLuck(state) {
  const round = state.duel?.rounds.at(-1)
  return (
    !!round &&
    round.result !== 'tie' &&
    round.luck === null &&
    !state.resolved &&
    state.stats.luck > 0
  )
}

export function duelLuck(state) {
  if (!canDuelLuck(state)) return state
  const def = SECTIONS[state.section].duel
  const s = clone(state)
  const d = s.duel
  const round = d.rounds.at(-1)
  const dice = rollDice(2)
  const lucky = sum(dice) <= s.stats.luck
  s.stats.luck = Math.max(0, s.stats.luck - 1)
  const changes = [{ kind: 'stat', id: 'luck', delta: -1 }]
  if (round.result === 'win') {
    d.enemyStamina = Math.max(0, Math.min(d.enemyStaminaMax, d.enemyStamina + (lucky ? -2 : 1)))
  } else {
    const delta = lucky ? 1 : -1
    s.stats.inspiration = Math.max(0, Math.min(s.initial.inspiration, s.stats.inspiration + delta))
    changes.push({ kind: 'stat', id: 'inspiration', delta })
  }
  round.luck = { dice, lucky }
  s.lastChanges = changes
  finishDuelIfOver(s, def)
  s.updatedAt = new Date().toISOString()
  return s
}

/* ---------- items ---------- */
export function canUseItem(state, id) {
  const use = ITEMS[id]?.use
  if (!use || !(state.items[id] > 0) || state.status !== 'playing') return false
  if (state.duel && !state.resolved) return false
  if (use.once && state.flags[use.once]) return false
  // pointless uses are blocked so a pancake isn't wasted
  return use.effects.some((e) => e.stat && state.stats[e.stat] < statCap(state, e.stat))
}

export function useItem(state, id) {
  if (!canUseItem(state, id)) return state
  const s = clone(state)
  const use = ITEMS[id].use
  const changes = applyEffects(s, use.effects)
  if (use.consume) {
    s.items[id] -= 1
    if (s.items[id] <= 0) delete s.items[id]
  }
  if (use.once) s.flags[use.once] = true
  s.lastChanges = changes
  s.updatedAt = new Date().toISOString()
  return s
}

/* ---------- validation of old saves ---------- */
export function isValidSave(save) {
  return !!(
    save &&
    save.version === SAVE_VERSION &&
    typeof save.section === 'string' &&
    !!SECTIONS[save.section] &&
    save.stats &&
    save.initial
  )
}

export const endingIds = Object.keys(ENDINGS)
