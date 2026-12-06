<template>
  <div class="summary-card">
    <div class="summary-header">
      <div class="grade-badge">{{ grade }}</div>
      <div class="summary-title">挑战完成</div>
    </div>

    <div class="stats-grid">
      <div class="stat-item">
        <div class="stat-value">{{ score }}<span class="stat-max">/{{ maxPossible }}</span></div>
        <div class="stat-label">总分</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">{{ correctCount }}/{{ totalQuestions }}</div>
        <div class="stat-label">猜对</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">{{ accuracy }}%</div>
        <div class="stat-label">正确率</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">{{ maxStreak }}</div>
        <div class="stat-label">最高连胜</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">{{ timeUsed }}</div>
        <div class="stat-label">用时</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">{{ chineseCorrect }}/{{ totalQuestions }}</div>
        <div class="stat-label">中文猜对</div>
      </div>
      <div class="stat-item">
        <div class="stat-value">{{ japaneseCorrect }}/{{ totalQuestions }}</div>
        <div class="stat-label">日文猜对</div>
      </div>
    </div>

    <div class="history-section">
      <div class="history-title">题目回顾</div>
      <HistoryList :history="history" />
    </div>

    <button class="restart-btn" type="button" @click="$emit('restart')">再来一轮</button>
  </div>
</template>

<script setup>
import HistoryList from './HistoryList.vue'

defineProps({
  score: { type: Number, default: 0 },
  maxPossible: { type: Number, default: 3000 },
  correctCount: { type: Number, default: 0 },
  totalQuestions: { type: Number, default: 20 },
  accuracy: { type: Number, default: 0 },
  maxStreak: { type: Number, default: 0 },
  timeUsed: { type: String, default: '0:00' },
  grade: { type: String, default: 'D' },
  chineseCorrect: { type: Number, default: 0 },
  japaneseCorrect: { type: Number, default: 0 },
  history: { type: Array, default: () => [] }
})

defineEmits(['restart'])
</script>

<style scoped>
.summary-card {
  max-width: 680px;
  margin: 0 auto;
  background: var(--bg-white);
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  padding: 24px;
  animation: resultIn 220ms var(--ease-out);
}

@keyframes resultIn {
  from { opacity: 0; transform: translateY(6px) scale(0.97); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.summary-header {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 20px;
}

.grade-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border-radius: var(--r-md);
  background: var(--accent-light);
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: 26px;
  font-weight: 800;
  flex-shrink: 0;
}

.summary-title {
  font-size: 22px;
  font-weight: 800;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 10px;
  margin-bottom: 22px;
}

.stat-item {
  padding: 12px;
  background: var(--bg-warm);
  border-radius: var(--r-md);
}

.stat-value {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 18px;
  font-weight: 700;
  color: var(--text);
}

.stat-max {
  font-size: 12px;
  color: var(--text-muted);
  font-weight: 500;
}

.stat-label {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 4px;
}

.history-section {
  margin-top: 18px;
}

.history-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--text);
  margin-bottom: 10px;
}

.restart-btn {
  width: 100%;
  margin-top: 20px;
  min-height: 46px;
  padding: 10px 16px;
  background: var(--accent);
  color: var(--accent-fg);
  border: none;
  border-radius: var(--r-md);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 150ms var(--ease-out), background-color 150ms ease;
}

@media (hover: hover) and (pointer: fine) {
  .restart-btn:hover {
    background: var(--accent-hover);
  }
}

.restart-btn:active {
  transform: scale(0.97);
}

@media (prefers-reduced-motion: reduce) {
  .summary-card { animation: none; }
  .restart-btn { transition: none; }
  .restart-btn:active { transform: none; }
}
</style>
