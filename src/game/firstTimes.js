import { SECTIONS } from 'src/story/book'

/* =====================================================
   The first time, and only the first time.

   A game-book teaches itself as it goes: the dice appear when there is
   something to roll for, the sheet matters when a number on it changes. So
   instead of a wall of rules at the start, each thing explains itself the
   first time the reader meets it, once, and then never again.

   One at a time. Two cards at once is a lesson, and nobody came here for a
   lesson – they came to find out what happens next. When several first
   times fall on the same page the most pressing one wins; the others will
   still be first times when they come round again.

   What has been seen is kept with the reader, not with the adventure: start
   a new game and the book does not explain the dice to you a second time.
===================================================== */

/** Every moment, most pressing first. `when` looks only at the save. */
const MOMENTS = [
  // the very first page: what all these numbers are
  { id: 'sheet', when: (s) => (s.visit ?? 0) <= 1 },

  // something is being asked of the reader right now
  { id: 'duel', when: (s) => !!SECTIONS[s.section]?.duel },
  { id: 'test', when: (s) => !!SECTIONS[s.section]?.test },
  { id: 'roll', when: (s) => !!SECTIONS[s.section]?.roll },
  { id: 'lesson', when: (s) => !!SECTIONS[s.section]?.lesson },
  { id: 'song', when: (s, { songPending }) => songPending },
  { id: 'mission', when: (s) => !!SECTIONS[s.section]?.mission },

  // something just happened to the reader
  { id: 'item', when: (s) => (s.lastChanges ?? []).some((c) => c.kind === 'item' && c.delta > 0) },
  {
    id: 'darkness',
    when: (s) =>
      (s.lastChanges ?? []).some((c) => c.kind === 'stat' && c.id === 'darkness' && c.delta > 0),
  },
  {
    id: 'inspiration',
    when: (s) =>
      (s.lastChanges ?? []).some((c) => c.kind === 'stat' && c.id === 'inspiration' && c.delta < 0),
  },

  // the ordinary business of a game-book, explained once
  { id: 'choice', when: (s, { choices }) => choices > 1 },
]

export const MOMENT_IDS = MOMENTS.map((m) => m.id)

/**
 * The one thing worth explaining on this page, or null.
 * @param save     the adventure as it stands
 * @param seen     { [id]: true } for everything already explained
 * @param context  { songPending, choices } – what the page is showing
 */
export function firstTimeOn(save, seen = {}, context = {}) {
  if (!save || save.status !== 'playing') return null
  const ctx = { songPending: false, choices: 0, ...context }
  return MOMENTS.find((m) => !seen[m.id] && m.when(save, ctx))?.id ?? null
}
