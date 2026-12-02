<script setup>
import { useStory } from 'src/game/useStory'
import TurnToButton from './TurnToButton.vue'

defineProps({
  section: { type: String, required: true },
  choices: { type: Array, required: true },
  /* Ways the reader can see but cannot take. A game-book says "if you have the
     bone pick, turn to 95" – it does not quietly leave the line out. */
  closed: { type: Array, default: () => [] },
})
defineEmits(['choose'])
const { choiceText, lockedText } = useStory()
</script>

<template>
  <nav class="choice-list">
    <TurnToButton
      v-for="c in choices"
      :key="c.id"
      :to="c.to"
      :label="choiceText(section, c.id)"
      @go="$emit('choose', c.id)"
    />
    <p v-for="c in closed" :key="`shut-${c.id}`" class="choice-list__shut">
      <q-icon name="lock" size="15px" />
      <span>
        <span class="choice-list__shut-label">{{ choiceText(section, c.id) }}</span>
        <span v-if="lockedText(section, c.id)" class="choice-list__shut-why">{{
          lockedText(section, c.id)
        }}</span>
      </span>
    </p>
  </nav>
</template>

<style scoped>
.choice-list {
  display: flex;
  flex-direction: column;
}

.choice-list__shut {
  display: flex;
  gap: 10px;
  align-items: baseline;
  margin: 10px 0 0;
  padding: 10px 14px;
  border: 1px dashed color-mix(in srgb, currentColor 28%, transparent);
  border-radius: var(--gb-radius, 10px);
  opacity: 0.72;
  font-size: 0.95em;
  line-height: 1.45;
}

.choice-list__shut-label {
  display: block;
  text-decoration: line-through;
  text-decoration-thickness: 1px;
}

.choice-list__shut-why {
  display: block;
  margin-top: 2px;
  font-size: 0.92em;
  opacity: 0.85;
}
</style>
