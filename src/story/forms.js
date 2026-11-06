/* =====================================================
   Choosing a word form in the story text. Pure functions, no Vue:
   the book, the tests and the tools can all use them.
===================================================== */

const GENDER_FORM = /\[([^[\]|]*(?:\|[^[\]|]*)+)\]/g
const FORM_INDEX = { m: 0, f: 1, n: 2, p: 3 }

/**
 * Picks one form from "[m|f|n]" or "[m|f|n|p]".
 * Plural falls back to the neutral form where a word has no plural sense
 * (nouns such as "дете"); anything else missing falls back to the first.
 */
export function applyGender(text, form) {
  const i = FORM_INDEX[form] ?? 0
  return text.replace(GENDER_FORM, (m, body) => {
    const forms = body.split('|')
    return forms[i] ?? (form === 'p' ? forms[2] : undefined) ?? forms[0]
  })
}
