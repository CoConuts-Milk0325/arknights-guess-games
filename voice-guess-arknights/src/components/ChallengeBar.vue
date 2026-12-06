<template>
  <div class="challenge-bar">
    <div class="challenge-tag">
      <span class="tag-dot" aria-hidden="true"></span>
      <span>挑战模式</span>
    </div>
    <div class="challenge-metrics">
      <div class="challenge-item">
        <span class="challenge-label">连胜</span>
        <strong class="challenge-value">{{ streak }}</strong>
      </div>
      <div class="challenge-divider" aria-hidden="true"></div>
      <div class="challenge-item">
        <span class="challenge-label">得分</span>
        <strong class="challenge-value">{{ score }}</strong>
      </div>
      <div class="challenge-divider" aria-hidden="true"></div>
      <div class="challenge-item">
        <span class="challenge-label">进度</span>
        <strong class="challenge-value">{{ current }}<small>/{{ total }}</small></strong>
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  streak: { type: Number, default: 0 },
  score: { type: Number, default: 0 },
  current: { type: Number, default: 0 },
  total: { type: Number, default: 20 }
})
</script>

<style scoped>
.challenge-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 20px;
  padding: 12px 18px;
  background: var(--bg-white);
  border: 1px solid var(--border);
  border-radius: var(--r-md);
  margin-bottom: 20px;
}

.challenge-tag {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--accent);
}

.tag-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
}

.challenge-metrics {
  display: flex;
  align-items: center;
  gap: 18px;
}

.challenge-item {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
}

.challenge-label {
  font-size: 12px;
  color: var(--text-muted);
}

.challenge-value {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 16px;
  font-weight: 700;
  color: var(--text);
}

.challenge-value small {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-muted);
}

.challenge-divider {
  width: 1px;
  height: 16px;
  background: var(--border);
}
</style>
