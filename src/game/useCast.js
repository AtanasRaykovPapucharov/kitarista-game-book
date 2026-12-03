import { computed } from 'vue'
import { useSettingsStore } from 'src/stores/settings-store'
import { useReaderStore } from 'src/stores/reader-store'
import { castFor } from 'src/story/cast'

/**
 * The names for UI texts: t('…', names.value) fills {hero} and {friend}.
 *
 * The reader's own name is passed in, exactly as the story does it: a reader
 * who wrote "Мира" should not be told on the next screen what Таня is about
 * to do. Left empty, the book's own name is used, as everywhere else.
 */
export function useCast() {
  const settings = useSettingsStore()
  const reader = useReaderStore()
  return computed(() => {
    const c = castFor(settings.locale, reader.grammar, reader.name)
    return { hero: c.hero, friend: c.friend }
  })
}
