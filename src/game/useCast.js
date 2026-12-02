import { computed } from 'vue'
import { useSettingsStore } from 'src/stores/settings-store'
import { useReaderStore } from 'src/stores/reader-store'
import { castFor } from 'src/story/cast'

/** The names for UI texts: t('…', names.value) fills {hero} and {friend}. */
export function useCast() {
  const settings = useSettingsStore()
  const reader = useReaderStore()
  return computed(() => {
    const c = castFor(settings.locale, reader.grammar)
    return { hero: c.hero, friend: c.friend }
  })
}
