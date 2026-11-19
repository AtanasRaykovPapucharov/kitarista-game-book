/* =====================================================
   The page's own head, in the reader's language.

   index.html is written once, in Bulgarian, and a single-page app never
   loads it again. So when the language changes the title, the description
   and the preview tags for shared links have to be rewritten here – and
   with them the lang attribute, which tells the browser how to hyphenate
   and how a screen reader should pronounce the page.
===================================================== */

const OG_LOCALE = { bg: 'bg_BG', 'en-US': 'en_US' }

const setMeta = (selector, content) => {
  const tag = document.head.querySelector(selector)
  if (tag) tag.setAttribute('content', content)
}

/** Writes the head for this locale. `t` is the translator. */
export function applyHead(locale, t) {
  if (typeof document === 'undefined') return
  document.documentElement.lang = locale
  document.title = t('head.title')
  setMeta('meta[name="description"]', t('head.description'))
  setMeta('meta[property="og:title"]', t('head.title'))
  setMeta('meta[property="og:description"]', t('head.share'))
  setMeta('meta[property="og:site_name"]', t('head.site'))
  setMeta('meta[property="og:locale"]', OG_LOCALE[locale] ?? 'bg_BG')
}
