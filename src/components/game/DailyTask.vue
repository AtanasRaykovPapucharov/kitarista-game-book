<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useGameStore } from 'src/stores/game-store'
import { dayTag, recentDays, streakOf, taskFor } from 'src/game/daily'

/* Two minutes a day, and a count that forgives. The card is quiet when the
   day is done: a tick, not a fanfare, because the reward is the guitar. */
const { t } = useI18n()
const game = useGameStore()

const task = computed(() => taskFor())
const days = computed(() => game.profile?.stats?.days ?? [])
const doneToday = computed(() => days.value.at(-1) === dayTag())
const streak = computed(() => streakOf(days.value))
const recent = computed(() => recentDays(days.value, 20))

const pretty = (root) => root.replace('diez', '♯')

const what = computed(() => {
  const d = task.value
  if (d.kind === 'chord') return `${pretty(d.root)}${d.chord}`
  if (d.kind === 'scale') return `${pretty(d.root)} ${t(`tones.scales.${d.scale}`)}`
  return `${pretty(d.root)} · ${t(`tones.intervals.s${d.size}`)}`
})
</script>

<template>
  <section class="daily gb-panel" :class="{ 'is-done': doneToday }">
    <div class="daily__head">
      <q-icon :name="doneToday ? 'check_circle' : 'today'" size="22px" class="daily__icon" />
      <h2 class="daily__title">{{ t('daily.title') }}</h2>
      <span v-if="streak > 1" class="daily__streak" :title="t('daily.streakHelp')">
        {{ t('daily.streak', { n: streak }) }}
      </span>
    </div>

    <p class="daily__what">
      <span class="daily__kind">{{ t(`daily.kind.${task.kind}`) }}</span>
      <strong>{{ what }}</strong>
    </p>

    <div class="daily__foot">
      <router-link :to="task.to" class="gb-btn gb-btn--primary daily__go">
        <q-icon name="play_arrow" size="18px" class="q-mr-xs" />
        {{ doneToday ? t('daily.again') : t('daily.go') }}
      </router-link>
      <span class="daily__recent">{{ t('daily.recent', { n: recent, of: 20 }) }}</span>
    </div>
  </section>
</template>

<style scoped>
.daily {
  display: block;
  margin: 0 0 20px;
}

.daily.is-done .daily__icon {
  color: var(--gb-good);
}

.daily__head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 6px;
}

.daily__icon {
  color: var(--gb-warm);
}

.daily__title {
  margin: 0;
  font-family: var(--gb-serif);
  font-size: 1.15rem;
}

.daily__streak {
  margin-left: auto;
  padding: 2px 10px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--gb-warm) 16%, transparent);
  color: var(--gb-warm);
  font-size: 0.82rem;
  font-weight: 700;
  font-variant-numeric: lining-nums;
}

.daily__what {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 10px;
  margin: 0 0 12px;
}

.daily__kind {
  color: var(--gb-muted);
  font-size: 0.86rem;
}

.daily__what strong {
  font-family: var(--gb-serif);
  font-size: 1.5rem;
}

.daily__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.daily__recent {
  color: var(--gb-muted);
  font-size: 0.84rem;
  font-variant-numeric: lining-nums;
}
</style>
