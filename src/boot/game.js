import { defineBoot } from '#q-app'
import { syncGameWithReader } from 'src/stores/game-store'

// Load this browser's save before any page renders.
export default defineBoot(({ store }) => {
  syncGameWithReader(store)
})
