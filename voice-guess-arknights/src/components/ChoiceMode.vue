<template>
  <div class="guess-area">
    <div class="choice-row">
      <button
        v-for="(opt, i) in choices"
        :key="opt.name"
        type="button"
        class="choice-card"
        :class="{ wrong: wrongNames.has(opt.name) }"
        :disabled="wrongNames.has(opt.name)"
        @click="$emit('select', opt.name)"
      >
        <span class="choice-letter">{{ letters[i] || (i + 1) }}</span>
        <span class="choice-text">{{ opt.name }}</span>
      </button>
    </div>

    <div v-if="history.length" class="history">
      <div class="history-title">已猜过</div>
      <div class="history-list">
        <span
          v-for="(item, i) in history"
          :key="i"
          class="history-chip"
          :class="item.correct ? 'correct' : 'wrong'"
        >
          <span class="chip-icon">{{ item.correct ? '✓' : '✗' }}</span>
          {{ item.name }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  choices: { type: Array, default: () => [] },
  history: { type: Array, default: () => [] }
})

defineEmits(['select'])

const wrongNames = computed(() => new Set(
  props.history.filter(h => !h.correct).map(h => h.name)
))

const letters = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10',
  '11', '12', '13', '14', '15', '16', '17', '18', '19', '20',
  '21', '22', '23', '24', '25', '26', '27', '28', '29', '30']
</script>

<style scoped>
.guess-area {
  background: var(--bg-white);
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  padding: 18px;
}

.choice-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.choice-card {
  width: 100%;
  min-height: 46px;
  padding: 10px 12px;
  background: var(--bg-white);
  border: 1px solid var(--border);
  border-radius: var(--r-md);
  color: var(--text);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  transition: transform 150ms var(--ease-out), border-color 150ms ease, background-color 150ms ease, color 150ms ease;
}

@media (hover: hover) and (pointer: fine) {
  .choice-card:hover:not(.wrong) {
    border-color: var(--accent);
    background: var(--accent-light);
  }
}

.choice-card:active:not(.wrong) {
  transform: scale(0.97);
}

.choice-letter {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  background: var(--bg-warm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-secondary);
  flex-shrink: 0;
}

@media (hover: hover) and (pointer: fine) {
  .choice-card:hover:not(.wrong) .choice-letter {
    background: var(--bg-white);
    color: var(--accent);
  }
}

.choice-card.wrong {
  border-color: rgba(220, 38, 38, 0.35);
  background: var(--red-light);
  color: var(--red);
  cursor: default;
  opacity: 0.78;
}

.choice-card.wrong .choice-letter {
  background: var(--red);
  color: #FFFFFF;
}

.choice-text {
  font-size: 14px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.history {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.history-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  margin-bottom: 8px;
}

.history-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.history-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: var(--r-sm);
  font-size: 12px;
  font-weight: 600;
}

.history-chip.wrong {
  background: var(--red-light);
  color: var(--red);
}

.history-chip.correct {
  background: var(--green-light);
  color: var(--green);
}

@media (max-width: 460px) {
  .choice-row {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  .choice-card { transition: none; }
  .choice-card:active { transform: none; }
}
</style>
