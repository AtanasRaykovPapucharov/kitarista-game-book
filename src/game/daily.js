/* =====================================================
   Today's two minutes.

   One exercise a day, the same for everyone, chosen by the date itself – so
   there is nothing to store, nothing to sync, and the same date always gives
   the same task. It is short on purpose: the point is to pick the guitar up,
   not to spend the evening here.

   The streak is forgiving. A missed day does not wipe the count, because a
   child who loses twenty days for one forgotten evening simply stops.
===================================================== */

const ROOTS = ['A', 'Adiez', 'B', 'C', 'Cdiez', 'D', 'Ddiez', 'E', 'F', 'Fdiez', 'G', 'Gdiez']
const CHORD_KINDS = ['', 'm', '7', 'm7', 'maj7', 'sus4', '6', 'add9']
const SCALE_KEYS = ['minorPentatonic', 'majorPentatonic', 'ionian', 'aeolian', 'dorian', 'blues']
const INTERVALS = [3, 4, 5, 7, 8, 9, 12]

/** The day as a number, so a date always gives the same task. */
export const dayNumber = (date = new Date()) =>
  Math.floor(
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() / 86400000,
  )

export const dayTag = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`

/* A small spread of the day number, so consecutive days are not neighbours
   in the lists above and the week does not feel like a march. */
const spread = (n, salt) => {
  let x = (n + salt * 7919) >>> 0
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  return (x >>> 0) % 1000003
}

/**
 * Today's task: which kind, with what, and where it is done.
 * `kind` is 'chord' | 'scale' | 'interval'.
 */
export function taskFor(date = new Date()) {
  const n = dayNumber(date)
  const kind = ['chord', 'scale', 'interval'][n % 3]
  const root = ROOTS[spread(n, 1) % ROOTS.length]

  if (kind === 'chord') {
    const chord = CHORD_KINDS[spread(n, 2) % CHORD_KINDS.length]
    return { kind, root, chord, to: { path: '/coach', query: { ex: 'any' } } }
  }
  if (kind === 'scale') {
    const scale = SCALE_KEYS[spread(n, 3) % SCALE_KEYS.length]
    return { kind, root, scale, to: { path: '/coach', query: { ex: 'scale' } } }
  }
  const size = INTERVALS[spread(n, 4) % INTERVALS.length]
  return { kind, root, size, to: { path: '/coach', query: { ex: 'interval' } } }
}

/* ---------- how steadily it is being done ---------- */

/**
 * The run of days up to today, where one missed day is forgiven. Two missed
 * days in a row end it: a week off should not look like a week of practice.
 */
export function streakOf(days = [], today = dayTag()) {
  if (!days.length) return 0
  const have = new Set(days)
  const asDate = (tag) => {
    const [y, m, d] = tag.split('-').map(Number)
    return new Date(y, m - 1, d)
  }
  const tagOf = (date) => dayTag(date)

  let count = 0
  let missedInARow = 0
  const cursor = asDate(today)
  for (let i = 0; i < 400; i++) {
    if (have.has(tagOf(cursor))) {
      count += 1
      missedInARow = 0
    } else {
      missedInARow += 1
      // today not being done yet is not a miss: the day is not over
      if (!(i === 0)) {
        if (missedInARow > 1) break
      }
    }
    cursor.setDate(cursor.getDate() - 1)
  }
  return count
}

/** How many of the last `window` days were practised. */
export function recentDays(days = [], window = 20, today = dayTag()) {
  const have = new Set(days)
  const [y, m, d] = today.split('-').map(Number)
  const cursor = new Date(y, m - 1, d)
  let n = 0
  for (let i = 0; i < window; i++) {
    if (have.has(dayTag(cursor))) n += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return n
}
