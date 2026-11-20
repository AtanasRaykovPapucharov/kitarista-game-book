<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useGameStore } from 'src/stores/game-store'
import { useSettingsStore } from 'src/stores/settings-store'
import { MISSIONS } from 'src/story/missions'
import { EXERCISES } from 'src/story/exercises'

/* What the reader has actually done. Only their own numbers, kept on this
   device: progress to look at, never a grade. */
const { t } = useI18n()
const settings = useSettingsStore()
const game = useGameStore()

const stats = computed(() => game.profile.stats ?? {})
const practice = computed(() => Object.entries(stats.value.practice ?? {}).filter(([, n]) => n > 0))
const moves = computed(() => stats.value.moves ?? { right: 0, wrong: 0 })
const movesTotal = computed(() => moves.value.right + moves.value.wrong)
const accuracy = computed(() =>
  movesTotal.value ? Math.round((moves.value.right * 100) / movesTotal.value) : null,
)
const duels = computed(() => stats.value.duels ?? { won: 0, lost: 0, rounds: 0 })
const coach = computed(() =>
  Object.entries(stats.value.coach ?? {}).filter(([id]) => EXERCISES[id] && MISSIONS[id]),
)

/** Days in a row up to today (or yesterday, so an evening's rest doesn't break it). */
const streak = computed(() => {
  const days = stats.value.days ?? []
  if (!days.length) return 0
  const asDay = (d) => Math.floor(new Date(`${d}T00:00:00`).getTime() / 86400000)
  const today = Math.floor(Date.now() / 86400000)
  let n = 0
  let expect = asDay(days.at(-1)) === today ? today : today - 1
  for (let i = days.length - 1; i >= 0; i--) {
    const d = asDay(days[i])
    if (d === expect) {
      n += 1
      expect -= 1
    } else if (d < expect) break
  }
  return n
})

const songs = computed(() => game.profile.songs?.length ?? 0)
const endings = computed(() => Object.keys(game.profile.endings ?? {}).length)
// the app's own language, so dates read the way the reader expects
const TAG = { bg: 'bg-BG', 'en-US': 'en-GB' }
const date = (iso) => new Date(iso).toLocaleDateString(TAG[settings.locale] ?? settings.locale)
const lastDay = computed(() => (stats.value.days?.length ? date(stats.value.days.at(-1)) : null))
const anything = computed(
  () => practice.value.length || movesTotal.value || duels.value.rounds || coach.value.length,
)

/** How much quicker the exercise goes now than the very first time. */
const faster = (c) => c.firstSeconds && c.bestSeconds && c.firstSeconds - c.bestSeconds >= 2
</script>

<template>
  <section class="stats">
    <p v-if="!anything" class="gb-note">{{ t('stats2.empty') }}</p>

    <template v-else>
      <ul class="stats__cards">
        <li class="stats__card">
          <span class="stats__n">{{ game.profile.adventures ?? 0 }}</span>
          <span>{{ t('stats2.adventures') }}</span>
        </li>
        <li class="stats__card">
          <span class="stats__n">{{ endings }}</span>
          <span>{{ t('stats2.endings') }}</span>
        </li>
        <li class="stats__card">
          <span class="stats__n">{{ songs }}</span>
          <span>{{ t('stats2.songs') }}</span>
        </li>
        <li class="stats__card">
          <span class="stats__n">{{ streak }}</span>
          <span>{{ t('stats2.streak') }}</span>
        </li>
      </ul>

      <template v-if="practice.length">
        <h3 class="stats__sub">{{ t('stats2.practiceTitle') }}</h3>
        <ul class="stats__list">
          <li v-for="[topic, n] in practice" :key="topic">
            <span>{{ t(`stats2.topics.${topic}`) }}</span>
            <b>{{ n }}</b>
          </li>
        </ul>
      </template>

      <template v-if="movesTotal || duels.rounds">
        <h3 class="stats__sub">{{ t('stats2.playTitle') }}</h3>
        <ul class="stats__list">
          <li v-if="movesTotal">
            <span>{{ t('stats2.moves') }}</span>
            <b>{{ t('stats2.ofTotal', { n: moves.right, total: movesTotal, pct: accuracy }) }}</b>
          </li>
          <li v-if="duels.rounds">
            <span>{{ t('stats2.duels') }}</span>
            <b>{{ t('stats2.wonLost', { won: duels.won, lost: duels.lost }) }}</b>
          </li>
          <li v-if="duels.rounds">
            <span>{{ t('stats2.rounds') }}</span>
            <b>{{ duels.rounds }}</b>
          </li>
        </ul>
      </template>

      <template v-if="coach.length">
        <h3 class="stats__sub">{{ t('stats2.coachTitle') }}</h3>
        <ul class="stats__list">
          <li v-for="[id, c] in coach" :key="id">
            <span>{{ t(`missions.list.${id}.title`) }}</span>
            <b>
              {{ t('stats2.coachRuns', c.runs, { n: c.runs }) }} ·
              {{ t('stats2.coachBestFirst', { first: c.bestFirstTry, total: c.total }) }}
              <template v-if="c.bestSeconds">
                · {{ t('stats2.best', { s: c.bestSeconds }) }}</template
              >
              <!-- the one number that shows the child is getting better -->
              <span v-if="faster(c)" class="stats__better">
                {{ t('stats2.faster', { was: c.firstSeconds, now: c.bestSeconds }) }}
              </span>
            </b>
          </li>
        </ul>
      </template>

      <p v-if="lastDay" class="gb-note">{{ t('stats2.lastDay', { date: lastDay }) }}</p>
    </template>
  </section>
</template>

<style scoped>
.stats__cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
  gap: 10px;
  margin: 0 0 14px;
  padding: 0;
  list-style: none;
}

.stats__card {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 14px;
  border: 1px solid var(--gb-rule);
  border-radius: 14px;
  font-size: 0.86rem;
  color: var(--gb-muted);
}

.stats__n {
  font-family: var(--gb-serif);
  font-size: 1.9rem;
  font-weight: 800;
  line-height: 1;
  color: var(--gb-accent);
  font-variant-numeric: lining-nums;
}

.stats__sub {
  margin: 16px 0 6px;
  font-family: var(--gb-serif);
  font-size: 1.05rem;
  font-weight: 700;
}

.stats__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.stats__list li {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 0;
  border-bottom: 1px solid var(--gb-rule);
}

.stats__list b {
  font-variant-numeric: lining-nums;
}

.stats__better {
  margin-left: 8px;
  padding: 1px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--gb-good) 16%, transparent);
  color: var(--gb-good);
  font-size: 0.78rem;
  font-weight: 700;
  font-variant-numeric: lining-nums;
  white-space: nowrap;
}
</style>
