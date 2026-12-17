import { computed } from 'vue'
import { useSettingsStore } from 'src/stores/settings-store'
import { useReaderStore } from 'src/stores/reader-store'
import { storyContent, storyReady, storyVersion } from 'src/story/content'
import { applyCast, castFor } from 'src/story/cast'
import { applyGender } from 'src/story/forms'

/* =====================================================
   Story text for the current language, with the small
   amount of logic paragraphs need:
     [masculine|feminine|neutral|plural] → the form of address the reader chose
     {hero} {friend} ‹her|him› → names and the friend's word forms (story/cast.js)
     {counter} placeholders → values from the save
     { ifFlag | ifNotFlag | ifItem, text } → shown when true
===================================================== */

function interpolate(text, save) {
  return text.replace(/\{(\w+)\}/g, (m, key) => String(save?.counters?.[key] ?? m))
}

function paragraphVisible(p, save) {
  if (typeof p === 'string') return true
  if (p.ifFlag) return !!save?.flags?.[p.ifFlag]
  if (p.ifNotFlag) return !save?.flags?.[p.ifNotFlag]
  if (p.ifItem) return (save?.items?.[p.ifItem] ?? 0) > 0
  return true
}

export { applyGender }

export function useStory() {
  // the settings store owns the app language (vue-i18n runs in legacy mode)
  const settings = useSettingsStore()
  const reader = useReaderStore()
  // storyVersion makes the text recompute when the edition lands (PlayPage asks for it)
  const content = computed(() => {
    storyVersion.value
    return storyContent(settings.locale, reader.grammar)
  })
  const ready = computed(() => {
    storyVersion.value
    return storyReady(settings.locale, reader.grammar)
  })
  const gender = computed(() => reader.grammar)

  const cast = computed(() => castFor(settings.locale, reader.grammar, reader.name))
  const fmt = (text, save) =>
    interpolate(applyCast(applyGender(text ?? '', gender.value), cast.value), save)
  const sectionText = (key) => content.value.sections?.[key] ?? {}

  return {
    content,
    ready,
    gender,
    cast,
    fmt,
    sectionText,
    bookTitle: () => content.value.title,
    byline: () => content.value.byline,
    bylineParts: () =>
      content.value.bylineParts ?? { before: content.value.byline, link: '', after: '' },
    pitch: () => fmt(content.value.pitch),
    title: (key, save) => fmt(sectionText(key).title, save),
    paragraphs: (key, save) =>
      (sectionText(key).text ?? [])
        .filter((p) => paragraphVisible(p, save))
        .map((p) => fmt(typeof p === 'string' ? p : p.text, save)),
    choiceText: (key, id) => fmt(sectionText(key).choices?.[id] ?? id),
    // why a way the reader can see is not open to them
    lockedText: (key, id) => fmt(sectionText(key).locked?.[id] ?? ''),
    outcomeText: (key, id) => fmt(sectionText(key).outcomes?.[id]),
    testText: (key, success) => fmt(sectionText(key)[success ? 'success' : 'failure']),
    itemName: (id) => fmt(content.value.items?.[id]?.name ?? id),
    itemDesc: (id) => fmt(content.value.items?.[id]?.desc),
    enemyName: (id) => content.value.enemies?.[id] ?? id,
    illustrationAlt: (name) => content.value.illustrations?.[name] ?? '',
    moodName: (mood) => content.value.song?.moods?.[mood]?.name ?? mood,
    moodHint: (mood) => content.value.song?.moods?.[mood]?.hint ?? '',
    lyric: (mood, line) => fmt(content.value.song?.lines?.[mood]?.[line] ?? ''),
    ending: (id) => {
      const e = content.value.endings?.[id] ?? { title: '', summary: '' }
      return { title: fmt(e.title), summary: fmt(e.summary) }
    },
  }
}
