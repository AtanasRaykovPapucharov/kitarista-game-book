/* =====================================================
   The story text, one language at a time.

   All three editions together are the heaviest thing in the app, and a
   reader needs exactly one of them, so each is its own chunk and is
   fetched when it is first asked for. Until it arrives, `storyContent`
   returns the small cover edition (title, byline, pitch), which is enough
   for the first screen; `ensureStory` resolves when the full text is in.
===================================================== */
import { ref } from 'vue'
import { COVER } from './cover'

const LOADERS = {
  bg: () => import('./bg'),
  bgPlural: () => import('./bg-plural'),
  en: () => import('./en'),
}

const loaded = {} // key → the edition, once it has arrived
const pending = {} // key → the promise, so it is fetched only once

/** Which edition a reader needs: language plus form of address. */
export function editionKey(locale, address) {
  const isBg = locale === 'bg' || String(locale ?? '').startsWith('bg')
  if (!isBg) return 'en'
  return address === 'p' ? 'bgPlural' : 'bg'
}

/** Bumped whenever an edition arrives, so computed text updates by itself. */
export const storyVersion = ref(0)

export function ensureStory(locale, address) {
  const key = editionKey(locale, address)
  if (loaded[key]) return Promise.resolve(loaded[key])
  pending[key] ??= LOADERS[key]().then((m) => {
    loaded[key] = m.default
    storyVersion.value += 1
    return m.default
  })
  return pending[key]
}

/**
 * The story text for a language and a form of address. While the edition is
 * still on its way this is the cover edition, and the fetch is started.
 */
/* The cover edition has a title and a byline and nothing else, so anything
   that reaches for a section, an item or an ending before the full text has
   landed would find nothing there. These empty rooms turn that from a thrown
   error into a page with no words in it yet, which is what it is. */
const NO_TEXT_YET = {
  sections: {},
  items: {},
  enemies: {},
  endings: {},
  illustrations: {},
  song: {},
}

export function storyContent(locale, address) {
  const key = editionKey(locale, address)
  if (loaded[key]) return loaded[key]
  return { ...NO_TEXT_YET, ...(key === 'en' ? COVER.en : COVER.bg) }
}

/** True once the reader's edition is in and the book can be read. */
export const storyReady = (locale, address) => !!loaded[editionKey(locale, address)]
