<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useGameStore } from 'src/stores/game-store'
import { firstTimeOn } from 'src/game/firstTimes'

/*
  The book explaining itself, once.

  Not a dialog: a dialog stops the reading and has to be dismissed before the
  page can even be seen. This sits in the page, beside the thing it is about,
  and the reader can ignore it and carry on. It closes for good when they
  press "Разбрах" – or quietly, the moment they do the thing it describes.
*/
const props = defineProps({
  /** What the page is showing, so the right moment can be picked. */
  songPending: { type: Boolean, default: false },
  choices: { type: Number, default: 0 },
})

const { t } = useI18n()
const game = useGameStore()

const moment = computed(() =>
  firstTimeOn(game.save, game.seen, {
    songPending: props.songPending,
    choices: props.choices,
  }),
)
const dismiss = () => game.markSeen(moment.value)
</script>

<template>
  <Transition name="first-time">
    <aside v-if="moment" class="first-time" role="note">
      <q-icon class="first-time__mark" name="lightbulb" size="19px" />
      <div class="first-time__body">
        <h2 class="first-time__title">{{ t(`firstTime.${moment}.title`) }}</h2>
        <p class="first-time__text">{{ t(`firstTime.${moment}.text`) }}</p>
      </div>
      <button type="button" class="first-time__ok" @click="dismiss">
        {{ t('firstTime.ok') }}
      </button>
    </aside>
  </Transition>
</template>

<style scoped>
.first-time {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 12px;
  align-items: start;
  margin: 20px 0;
  padding: 14px 16px;
  border-radius: var(--gb-radius, 12px);
  border: 1px solid color-mix(in srgb, var(--q-primary) 34%, transparent);
  background: color-mix(in srgb, var(--q-primary) 9%, transparent);
}

.first-time__mark {
  color: var(--q-primary);
  margin-top: 2px;
}

.first-time__title {
  margin: 0 0 3px;
  font-size: 1em;
  font-weight: 600;
  line-height: 1.3;
}

.first-time__text {
  margin: 0;
  font-size: 0.95em;
  line-height: 1.5;
  opacity: 0.9;
}

.first-time__ok {
  grid-column: 2;
  justify-self: start;
  margin-top: 10px;
  padding: 5px 14px;
  border: 1px solid color-mix(in srgb, var(--q-primary) 45%, transparent);
  border-radius: 999px;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 0.9em;
  cursor: pointer;
}

.first-time__ok:hover,
.first-time__ok:focus-visible {
  background: color-mix(in srgb, var(--q-primary) 16%, transparent);
}

.first-time-enter-active {
  transition:
    opacity 0.35s ease,
    transform 0.35s ease;
}

.first-time-enter-from {
  opacity: 0;
  transform: translateY(-6px);
}

@media (prefers-reduced-motion: reduce) {
  .first-time-enter-active {
    transition: none;
  }
}
</style>
