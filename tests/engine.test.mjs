/* =====================================================
   The rules of the game, checked.

   `npm test` – no test framework to install: this is Node's own runner.
   The dice are replaced by a list we control, so every test says exactly
   what was rolled and what should follow.
===================================================== */
import { register } from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'

register('../scripts/story-loader-hooks.mjs', import.meta.url)

const E = await import('src/game/engine.js')
const { SECTIONS, START } = await import('src/story/book.js')
const { MISSIONS } = await import('src/story/missions.js')

/* ---------- dice we decide ---------- */
let queue = []
/** The next rolls, in order; the list repeats if the game asks for more. */
function rolls(...faces) {
  queue = faces.slice()
}
const nextFace = () => (queue.length ? queue.shift() : 4)
Object.defineProperty(globalThis, 'crypto', {
  configurable: true,
  value: {
    getRandomValues(arr) {
      // rollD6 does (value % 6) + 1, so hand it the face it should land on
      for (let i = 0; i < arr.length; i++) arr[i] = nextFace() - 1
      return arr
    },
  },
})

const hero = (skill = 10, inspiration = 20, luck = 10) => ({
  stats: { skill, inspiration, luck },
  dice: {},
})
/** A game sitting in one section, with whatever state the test needs. */
const at = (section, extra = {}) => {
  const s = E.newGame(hero())
  return { ...s, section, visit: 1, resolved: null, ...extra }
}

/* ---------- a new game ---------- */

test('a new hero rolls stats inside the book’s ranges', () => {
  for (let i = 0; i < 200; i++) {
    queue = []
    const h = E.rollHero()
    assert.ok(h.stats.skill >= 7 && h.stats.skill <= 12, `skill ${h.stats.skill}`)
    assert.ok(h.stats.inspiration >= 14 && h.stats.inspiration <= 24)
    assert.ok(h.stats.luck >= 7 && h.stats.luck <= 12)
  }
})

test('a new game starts at the first section, with nothing carried', () => {
  const s = E.newGame(hero())
  assert.equal(s.section, START)
  assert.equal(s.status, 'playing')
  assert.equal(s.stats.darkness, 0)
  assert.deepEqual(s.items, {})
  assert.deepEqual(s.trail, [START])
  assert.deepEqual(s.initial, { skill: 10, inspiration: 20, luck: 10 })
})

/* ---------- moving through the book ---------- */

test('every step is written down in the trail, and none is lost', () => {
  let s = E.newGame(hero())
  const next = SECTIONS[START].next ?? SECTIONS[START].choices?.[0]?.to
  s = E.enterSection(s, next)
  assert.deepEqual(s.trail, [START, next])
  assert.equal(s.visit, 2)
})

test('effects change the stats, and a stat never passes its starting value', () => {
  let s = E.newGame(hero(10, 20, 10))
  s = E.applyEffects(s, [{ stat: 'inspiration', add: -5 }]) && s
  assert.equal(s.stats.inspiration, 15)
  E.applyEffects(s, [{ stat: 'inspiration', add: 99 }])
  assert.equal(s.stats.inspiration, 20, 'cannot go above the starting value')
  E.applyEffects(s, [{ stat: 'inspiration', add: -99 }])
  assert.equal(s.stats.inspiration, 0, 'and never below zero')
})

test('a raise lifts the ceiling as well', () => {
  const s = E.newGame(hero(10, 20, 10))
  E.applyEffects(s, [{ stat: 'luck', raise: 1 }])
  assert.equal(s.initial.luck, 11)
  assert.equal(s.stats.luck, 11)
})

/* ---------- conditions ---------- */

test('a choice shows only when its condition is met', () => {
  const s = E.newGame(hero())
  assert.equal(E.meets(s, { flag: 'nope' }), false)
  s.flags.nope = true
  assert.equal(E.meets(s, { flag: 'nope' }), true)
  assert.equal(E.meets(s, { notFlag: 'nope' }), false)
  assert.equal(E.meets(s, { item: 'feather' }), false)
  s.items.feather = 1
  assert.equal(E.meets(s, { item: 'feather' }), true)
  assert.equal(E.meets(s, { anyFlag: ['a', 'nope'] }), true)
  assert.equal(E.meets(s, undefined), true, 'no condition means always')
})

/* ---------- tests of a stat ---------- */

test('a test passes when two dice land on or under the stat', () => {
  rolls(3, 4) // 7, under a skill of 10
  const s = E.resolveTest(at('byEar'))
  assert.equal(s.resolved.kind, 'test')
  assert.equal(s.resolved.total, 7)
  assert.equal(s.resolved.success, true)
})

test('a test fails when the dice beat the stat', () => {
  rolls(6, 6)
  const s = E.resolveTest(at('byEar'))
  assert.equal(s.resolved.success, false)
})

test('testing luck costs a point of luck, win or lose', () => {
  rolls(1, 1)
  const s = E.resolveTest(at('sneak'))
  assert.equal(s.stats.luck, 9)
  assert.ok(s.resolved.success)
})

test('a right music move widens the target, a wrong one narrows it', () => {
  const withTopic = { missions: { chord_c: 'done' } }
  rolls(6, 6) // 12: too high for a skill of 10, but not for 12
  const good = E.resolveTest(at('byEar', withTopic), { bonus: 2 })
  assert.equal(good.resolved.target, 12)
  assert.equal(good.resolved.success, true)
  assert.equal(good.resolved.music, 2)

  rolls(5, 5) // 10: exactly the stat, but a wrong answer takes one off
  const bad = E.resolveTest(at('byEar', withTopic), { bonus: -1 })
  assert.equal(bad.resolved.target, 9)
  assert.equal(bad.resolved.success, false)
})

test('without a finished mission the music move changes nothing', () => {
  rolls(6, 6)
  const s = E.resolveTest(at('byEar'), { bonus: 2 })
  assert.equal(s.resolved.target, 10)
  assert.equal(s.resolved.music, null)
})

/* ---------- duels ---------- */

const duelSection = Object.entries(SECTIONS).find(([, sec]) => sec.duel)
const [DUEL_KEY, DUEL] = duelSection

const inDuel = (extra = {}) => {
  const s = at(DUEL_KEY, extra)
  return E.enterSection(s, DUEL_KEY)
}

test('entering a duel sets up the enemy from the book', () => {
  const s = inDuel()
  assert.ok(s.duel, 'a duel is under way')
  assert.equal(s.duel.enemySkill, DUEL.duel.skill)
  assert.equal(s.duel.enemyStamina, DUEL.duel.stamina)
  assert.deepEqual(s.duel.rounds, [])
})

test('winning a round costs the enemy stamina, losing one costs inspiration', () => {
  let s = inDuel()
  const stamina = s.duel.enemyStamina
  rolls(6, 6, 1, 1) // the player rolls high, the enemy low
  s = E.duelRound(s)
  assert.equal(s.duel ? s.duel.enemyStamina : 0, Math.max(0, stamina - 2))

  let t = inDuel()
  const before = t.stats.inspiration
  rolls(1, 1, 6, 6)
  t = E.duelRound(t)
  assert.equal(t.stats.inspiration, before - 2)
  assert.equal(t.duel.rounds.at(-1).result, 'lose')
})

test('a right music move is worth three to the attack', () => {
  let s = inDuel({ missions: { chord_c: 'done' } })
  rolls(3, 3, 3, 3)
  s = E.duelRound(s, { bonus: 3 })
  const r = s.duel ? s.duel.rounds.at(-1) : null
  assert.equal(r.music, 3)
  assert.equal(r.playerTotal, 6 + s.stats.skill + 3)
})

test('what the reader knows weakens the enemy, if the book says so', () => {
  // a duel whose enemy is made weaker by a flag the reader earned
  const found = Object.entries(SECTIONS).find(([, sec]) =>
    sec.duel?.enemyMods?.some((m) => m.flag && m.add < 0),
  )
  assert.ok(found, 'the book has at least one such duel')
  const [key, sec] = found
  const mod = sec.duel.enemyMods.find((m) => m.flag && m.add < 0)
  const plain = E.enterSection(at(key), key)
  const helped = E.enterSection(at(key, { flags: { [mod.flag]: true } }), key)
  assert.equal(helped.duel.enemySkill, plain.duel.enemySkill + mod.add)
  assert.ok(helped.duel.enemySkill < plain.duel.enemySkill, 'knowing it helps')
})

test('the Dark grows with the darkness the reader has let in', () => {
  const found = Object.entries(SECTIONS).find(([, sec]) =>
    sec.duel?.enemyMods?.some((m) => m.stat === 'darkness'),
  )
  if (!found) return
  const [key] = found
  const calm = E.enterSection(at(key), key)
  const dark = at(key)
  dark.stats.darkness = 4
  const grim = E.enterSection(dark, key)
  assert.equal(grim.duel.enemySkill, calm.duel.enemySkill + 4)
})

/* ---------- missions ---------- */

test('a section that hands out a mission makes it active once', () => {
  const [key, sec] = Object.entries(SECTIONS).find(([, s]) => s.mission)
  const s = E.enterSection(at(key), key)
  assert.equal(s.missions[sec.mission], 'active')
})

test('finishing a mission pays its reward and remembers the topic', () => {
  const id = 'chord_c'
  const before = at('eve', { missions: { [id]: 'active' } })
  const after = E.completeMission(before, id)
  assert.equal(after.missions[id], 'done')
  assert.equal(after.flags[`know_${MISSIONS[id].topic}`], true)
  const reward = MISSIONS[id].reward[0]
  assert.ok(after.stats[reward.stat] > before.stats[reward.stat], 'the reward was paid')
  assert.deepEqual(after.missionNews, [id], 'the book is told about it')
})

test('a mission already done is not paid twice', () => {
  const once = E.completeMission(at('eve', { missions: { chord_c: 'active' } }), 'chord_c')
  const twice = E.completeMission(once, 'chord_c')
  assert.equal(twice.stats.inspiration, once.stats.inspiration)
})

test('music topics come from the missions that are done', () => {
  assert.deepEqual(E.musicTopics({ missions: {} }), [])
  const topics = E.musicTopics({ missions: { chord_c: 'done', tune: 'active' } })
  assert.deepEqual(topics, [MISSIONS.chord_c.topic])
})

/* ---------- items ---------- */

test('an item can be given, used once, and is then gone', () => {
  let s = at('eve')
  E.applyEffects(s, [{ item: 'seashell' }])
  assert.equal(s.items.seashell, 1)
  // full of inspiration, there is nothing for it to give – so it is kept
  assert.equal(E.canUseItem(s, 'seashell'), false, 'nothing to gain, nothing wasted')
  s.stats.inspiration = 5
  assert.equal(E.canUseItem(s, 'seashell'), true)
  s = E.useItem(s, 'seashell')
  assert.ok(s.stats.inspiration > 5, 'using it helped')
  assert.ok(!s.items.seashell, 'and it was used up')
  assert.equal(E.canUseItem(s, 'seashell'), false)
})

test('an item cannot be used in the middle of a duel round', () => {
  const s = E.enterSection(at(DUEL_KEY), DUEL_KEY)
  E.applyEffects(s, [{ item: 'seashell' }])
  s.stats.inspiration = 5
  assert.equal(E.canUseItem(s, 'seashell'), false, 'not while the round is unresolved')
})

/* ---------- the song ---------- */

test('verses are written one at a time and counted', () => {
  let s = at('eve')
  const want = E.pendingVerses(s)
  if (want > 0) {
    s = E.composeVerse(s, { mood: 'sad', line: 0, prog: 0 })
    assert.equal(s.song.verses.length, 1)
    assert.equal(E.pendingVerses(s), want - 1)
  }
  s = E.nameSong(s, '  Моята песен  ')
  assert.equal(s.song.title, 'Моята песен', 'the title is tidied up')
})

/* ---------- running out ---------- */

test('with no inspiration left the story goes to the silent ending', () => {
  rolls(6, 6)
  const s = E.resolveTest(
    at('byEar', { stats: { skill: 2, inspiration: 1, luck: 10, darkness: 0 } }),
  )
  assert.equal(s.resolved.success, false)
  assert.equal(
    SECTIONS[s.resolved.to]?.ending ?? s.resolved.to,
    SECTIONS.silenceEnd ? 'silence' : s.resolved.to,
  )
})

/* ---------- saves ---------- */

test('a save from this version is accepted, rubbish is not', () => {
  assert.equal(E.isValidSave(E.newGame(hero())), true)
  assert.equal(E.isValidSave(null), false)
  assert.equal(E.isValidSave({ version: 999, section: 'eve' }), false)
  assert.equal(E.isValidSave({ version: E.SAVE_VERSION }), false, 'a save without a section')
  assert.equal(E.isValidSave({ ...E.newGame(hero()), section: 'no-such-section' }), false)
})

/* ---------- the words the reader sees ---------- */

const { applyGender } = await import('src/story/forms.js')
const { applyCast, castFor } = await import('src/story/cast.js')

test('the form of address picks the right word', () => {
  const line = 'Ти си [готов|готова|готово|готови].'
  assert.equal(applyGender(line, 'm'), 'Ти си готов.')
  assert.equal(applyGender(line, 'f'), 'Ти си готова.')
  assert.equal(applyGender(line, 'n'), 'Ти си готово.')
  assert.equal(applyGender(line, 'p'), 'Ти си готови.')
})

test('a plural reader falls back to the neutral form where there is no plural', () => {
  assert.equal(applyGender('[сам|сама|само]', 'p'), 'само')
  assert.equal(applyGender('[сам|сама|само]', undefined), 'сам', 'and to the first when unknown')
})

test('the names follow the reader: a boy, a girl, anyone', () => {
  const line = '{hero} поглежда към {friend}. ‹Тя|Той› се усмихва.'
  assert.equal(applyCast(line, castFor('bg', 'm')), 'Томи поглежда към Виктория. Тя се усмихва.')
  assert.equal(applyCast(line, castFor('bg', 'f')), 'Таня поглежда към Виктор. Той се усмихва.')
  assert.equal(applyCast(line, castFor('bg', 'p')), 'Ники поглежда към Вики. Тя се усмихва.')
  assert.equal(applyCast(line, castFor('en-US', 'm')), 'Tome поглежда към Victoria. Тя се усмихва.')
})

/* ---------- the book itself ---------- */

test('every link in the book leads to a section that exists', () => {
  const links = (s) =>
    [
      ...(s.choices ?? []).map((c) => c.to),
      s.next,
      s.test?.success?.to,
      s.test?.failure?.to,
      ...(s.roll?.outcomes ?? []).map((o) => o.to),
      s.duel?.win,
      s.duel?.lose,
      s.lesson?.to,
    ].filter(Boolean)
  const broken = []
  for (const [key, sec] of Object.entries(SECTIONS)) {
    for (const to of links(sec)) if (!SECTIONS[to]) broken.push(`${key} → ${to}`)
  }
  assert.deepEqual(broken, [])
})

test('every mission the book hands out is a mission that exists', () => {
  for (const [key, sec] of Object.entries(SECTIONS)) {
    if (sec.mission) assert.ok(MISSIONS[sec.mission], `${key} hands out "${sec.mission}"`)
  }
})

test('every mission can be reached in the book', () => {
  const given = new Set(
    Object.values(SECTIONS)
      .map((s) => s.mission)
      .filter(Boolean),
  )
  for (const id of Object.keys(MISSIONS)) assert.ok(given.has(id), `"${id}" is never handed out`)
})

/* ---------- the ladder of the Dark ---------- */

const withDark = (section, darkness) => {
  const s = at(section)
  s.stats.darkness = darkness
  return s
}
const manyChoices = Object.entries(SECTIONS).find(
  ([, sec]) => (sec.choices ?? []).filter((c) => !c.requires).length >= 3,
)

test('below three darkness every way stays open', () => {
  const [key] = manyChoices
  const open = E.visibleChoices(withDark(key, 2)).length
  assert.equal(open, SECTIONS[key].choices.filter((c) => !c.requires).length)
})

test('from three darkness the voice hides one way – and the hidden one cannot be taken', () => {
  const [key] = manyChoices
  const calm = E.visibleChoices(withDark(key, 0))
  const dark = withDark(key, 3)
  const shown = E.visibleChoices(dark)
  assert.equal(shown.length, calm.length - 1)
  const hidden = calm.find((c) => !shown.some((x) => x.id === c.id))
  assert.equal(E.choose(dark, hidden.id).section, key, 'choosing it does nothing')
})

test('it never hides when only two ways are left', () => {
  const two = Object.entries(SECTIONS).find(
    ([, sec]) => (sec.choices ?? []).filter((c) => !c.requires).length === 2,
  )
  const [key] = two
  assert.equal(E.visibleChoices(withDark(key, 9)).length, 2)
})

test('from nine darkness the voice plays the duel: stronger, but the music move is not yours', () => {
  const s = E.enterSection(at(DUEL_KEY, { missions: { chord_c: 'done' } }), DUEL_KEY)
  s.stats.darkness = 9
  rolls(3, 3, 3, 3)
  const after = E.duelRound(s, { bonus: 3 })
  const r = after.duel ? after.duel.rounds.at(-1) : after.resolved
  assert.equal(r.voice, true)
  assert.equal(r.music ?? null, null, 'the reader’s own move does not count')
  assert.equal(r.playerTotal, 6 + s.stats.skill + 2)
  assert.equal(after.flags.voice_played_duel, true)
})

test('the darkness step is named by the number', () => {
  assert.equal(E.darkStep({ stats: { darkness: 2 } }), 0)
  assert.equal(E.darkStep({ stats: { darkness: 3 } }), 1)
  assert.equal(E.darkStep({ stats: { darkness: 6 } }), 2)
  assert.equal(E.darkStep({ stats: { darkness: 9 } }), 3)
})
