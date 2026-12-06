<template>
  <div class="guess-area">
    <div class="input-row">
      <input
        ref="inputEl"
        class="guess-input"
        :value="modelValue"
        :disabled="disabled"
        @input="onInput"
        @keydown.enter="onSubmit"
        @keydown.down.prevent="moveHighlight(1)"
        @keydown.up.prevent="moveHighlight(-1)"
        placeholder="输入干员名、外号或拼音"
        autocomplete="off"
      />
      <button class="submit-btn" type="button" :disabled="disabled || !results.length" @click="onSubmit" aria-label="提交猜测">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>
        </svg>
      </button>
    </div>

    <div v-if="showDropdown && results.length" class="search-dropdown" role="listbox">
      <button
        v-for="(op, i) in results"
        :key="op.name"
        type="button"
        class="search-item"
        :class="{ highlighted: i === highlightedIndex }"
        @click="onSelect(op)"
        @mousemove="highlightedIndex = i"
      >
        <span class="search-name">{{ op.name }}</span>
        <span class="search-sub">{{ op.profession }}<template v-if="op.nameEn"> · {{ op.nameEn }}</template></span>
      </button>
    </div>

    <div v-if="history.length" class="history">
      <div class="history-title">猜错记录</div>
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
import { ref } from 'vue'
import { searchOperators } from '../logic/operatorSearch.js'

const props = defineProps({
  modelValue: { type: String, default: '' },
  operators: { type: Array, default: () => [] },
  history: { type: Array, default: () => [] },
  disabled: { type: Boolean, default: false }
})

const emit = defineEmits(['update:modelValue', 'submit'])

const inputEl = ref(null)
const results = ref([])
const showDropdown = ref(false)
const highlightedIndex = ref(0)

function onInput(e) {
  const value = e.target.value
  emit('update:modelValue', value)
  highlightedIndex.value = 0

  if (value.trim()) {
    results.value = searchOperators(value, props.operators)
    showDropdown.value = results.value.length > 0
  } else {
    results.value = []
    showDropdown.value = false
  }
}

function moveHighlight(delta) {
  if (!results.value.length) return
  highlightedIndex.value = (highlightedIndex.value + delta + results.value.length) % results.value.length
}

function onSelect(op) {
  emit('update:modelValue', op.name)
  showDropdown.value = false
  results.value = []
  emit('submit', op.name)
}

function onSubmit() {
  if (!results.value.length) return
  const op = results.value[highlightedIndex.value] || results.value[0]
  onSelect(op)
}

function focus() {
  inputEl.value?.focus()
}

defineExpose({ focus })
</script>

<style scoped>
.guess-area {
  background: var(--bg-white);
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  padding: 18px;
  position: relative;
}

.input-row {
  display: flex;
  gap: 8px;
  position: relative;
}

.guess-input {
  flex: 1;
  min-width: 0;
  height: 44px;
  padding: 0 14px;
  background: var(--bg-warm);
  border: 1px solid var(--border-strong);
  border-radius: var(--r-md);
  font-size: 14px;
  color: var(--text);
  outline: none;
  transition: border-color 150ms ease, background-color 150ms ease;
}

.guess-input:focus {
  border-color: var(--accent);
  background: var(--bg-white);
}

.guess-input::placeholder {
  color: var(--text-muted);
}

.submit-btn {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border: none;
  border-radius: var(--r-md);
  background: var(--accent);
  color: var(--accent-fg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: transform 150ms var(--ease-out), background-color 150ms ease;
}

.submit-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

@media (hover: hover) and (pointer: fine) {
  .submit-btn:hover:not(:disabled) {
    background: var(--accent-hover);
  }
}

.submit-btn:active:not(:disabled) {
  transform: scale(0.96);
}

.search-dropdown {
  margin-top: 8px;
  max-height: 248px;
  overflow-y: auto;
  border-radius: var(--r-md);
  border: 1px solid var(--border);
  background: var(--bg-white);
  box-shadow: var(--pop-shadow);
}

.search-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border: 0;
  border-bottom: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  text-align: left;
  cursor: pointer;
}

.search-item:last-child {
  border-bottom: none;
}

.search-item.highlighted {
  background: var(--accent-light);
  color: var(--accent);
}

.search-name {
  font-size: 14px;
  font-weight: 600;
}

.search-sub {
  font-size: 12px;
  color: var(--text-muted);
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

@media (prefers-reduced-motion: reduce) {
  .submit-btn,
  .guess-input {
    transition: none;
  }
  .submit-btn:active {
    transform: none;
  }
}
</style>
