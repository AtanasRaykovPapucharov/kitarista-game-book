<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useGameStore } from 'src/stores/game-store'
import { MISSIONS } from 'src/story/missions'

/* Back in the book: what the finished mission gave, plainly. */
const { t } = useI18n()
const game = useGameStore()

/* This is a notice, not a question: there is nothing to confirm. Reading it
   is enough, and leaving the page clears it – which also keeps the green
   banner from greeting the reader again in the practice room. */
onBeforeUnmount(() => game.dismissMissionNews())
/* The reader can fold it away and open it again: the news stays until the
   page turns, so a glance at the reward is always one click away. */
const open = ref(true)
watch(
  () => game.missionNews.join(),
  () => {
    open.value = true
  },
)

const statOf = (id) => MISSIONS[id].reward[0].stat
</script>

<template>
  <section
    v-if="game.missionNews.length"
    class="mission-result"
    :class="{ 'is-folded': !open }"
    role="status"
    aria-live="polite"
  >
    <button
      type="button"
      class="mission-result__fold"
      :aria-expanded="open"
      :aria-label="open ? t('missions.hideResult') : t('missions.showResult')"
      :title="open ? t('missions.hideResult') : t('missions.showResult')"
      @click="open = !open"
    >
      <q-icon :name="open ? 'expand_less' : 'expand_more'" size="20px" />
    </button>

    <div v-for="id in game.missionNews" :key="id" class="mission-result__item">
      <q-icon name="military_tech" size="30px" class="mission-result__icon" />
      <div>
        <p class="mission-result__kicker">{{ t('missions.done') }}</p>
        <p class="mission-result__title">{{ t(`missions.list.${id}.title`) }}</p>
        <!-- what the mission asked for, so the whole thing is in one place -->
        <p v-show="open" class="mission-result__task">{{ t(`missions.list.${id}.task`) }}</p>
        <ul v-show="open" class="mission-result__list">
          <li>
            {{ t('missions.rewardIs', { reward: t(`missions.reward.${id}`) }) }}
            {{
              t('missions.now', {
                stat: t('stats.' + statOf(id)),
                value: game.save.stats[statOf(id)],
                max: game.save.initial[statOf(id)],
              })
            }}
          </li>
          <li>
            {{ t('missions.unlocked', { topic: t(`missions.topics.${MISSIONS[id].topic}`) }) }}
          </li>
        </ul>
        <ul v-show="open" class="mission-result__list mission-result__links">
          <li>
            <!-- a finished mission can still be visited: the tool remembers it -->
            <router-link :to="{ path: MISSIONS[id].tool, query: { m: id } }" class="gb-link">
              {{ t('missions.revisit') }}
            </router-link>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped>
.mission-result {
  margin: 0 0 22px;
  padding: 14px 16px;
  border: 1.5px solid var(--gb-good);
  border-radius: 14px;
  background: color-mix(in srgb, var(--gb-good) 10%, transparent);
  animation: mission-in 0.5s ease-out both;
}

.mission-result__item {
  display: flex;
  gap: 12px;
}

.mission-result__item + .mission-result__item {
  margin-top: 12px;
}

.mission-result__icon {
  flex: none;
  color: var(--gb-good);
}

.mission-result p {
  margin: 0;
}

.mission-result__kicker {
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--gb-good);
}

.mission-result__title {
  font-family: var(--gb-serif);
  font-size: 1.2rem;
  font-weight: 700;
}

.mission-result {
  position: relative;
}

.mission-result__fold {
  position: absolute;
  top: 8px;
  right: 8px;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--gb-muted);
  cursor: pointer;
}

.mission-result__fold:hover,
.mission-result__fold:focus-visible {
  color: var(--gb-accent);
}

.mission-result.is-folded {
  padding-bottom: 8px;
}

.mission-result__links {
  margin-top: 2px;
}

.mission-result__task {
  margin: 2px 0 6px;
  color: var(--gb-muted);
}

.mission-result__list {
  margin: 6px 0 0;
  padding-left: 1.1em;
  line-height: 1.5;
}

@keyframes mission-in {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .mission-result {
    animation: none;
  }
}
</style>
