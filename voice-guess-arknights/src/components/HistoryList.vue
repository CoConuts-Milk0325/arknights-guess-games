<template>
  <div class="history-list-container">
    <div v-for="(item, index) in history" :key="index" class="history-row" :class="item.correct ? 'correct' : 'wrong'">
      <div class="row-index">{{ index + 1 }}</div>
      <div class="row-avatar">
        <img
          v-if="item.avatarUrl"
          :src="item.avatarUrl"
          crossorigin="anonymous"
          :alt="item.operatorName"
          @error="onAvatarError($event, item)"
        />
      </div>
      <div class="row-info">
        <div class="row-name">
          {{ item.operatorName }}
          <span v-if="!item.correct" class="row-correct-answer">（{{ item.guessed || '未猜' }} → 正确）</span>
        </div>
        <div class="row-meta">
          <span :class="item.correct ? 'mark-ok' : 'mark-err'">{{ item.correct ? '✓' : '✗' }}</span>
          · {{ item.clipsUsed }}条语音
          · {{ item.timeUsed }}
          · {{ item.language }}
          <span v-if="item.score > 0" class="row-score">+{{ item.score }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  history: { type: Array, default: () => [] }
})

function onAvatarError(event, item) {
  const img = event.target
  if (!img) return
  if (img.dataset.fallbackApplied !== '1' && item?.avatarFallbackUrl && img.src !== item.avatarFallbackUrl) {
    img.dataset.fallbackApplied = '1'
    img.crossOrigin = null
    img.removeAttribute('crossorigin')
    img.src = item.avatarFallbackUrl
    return
  }
  img.style.display = 'none'
}
</script>

<style scoped>
.history-list-container {
  max-height: 400px;
  overflow-y: auto;
  border-radius: var(--r-md);
  border: 1px solid var(--border);
  background: var(--bg-white);
}

.history-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
}

.history-row:last-child {
  border-bottom: none;
}

.history-row.correct {
  background: var(--green-light);
}

.history-row.wrong {
  background: var(--red-light);
}

.row-index {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-muted);
  width: 22px;
  text-align: center;
  flex-shrink: 0;
}

.row-avatar {
  width: 38px;
  height: 38px;
  border-radius: var(--r-sm);
  overflow: hidden;
  background: var(--bg-white);
  border: 1px solid var(--border);
  flex-shrink: 0;
}

.row-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.row-info {
  flex: 1;
  min-width: 0;
}

.row-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.row-correct-answer {
  font-size: 12px;
  color: var(--text-muted);
  font-weight: 400;
}

.row-meta {
  font-size: 12px;
  color: var(--text-secondary);
  margin-top: 2px;
  font-variant-numeric: tabular-nums;
}

.mark-ok {
  color: var(--green);
  font-weight: 700;
}

.mark-err {
  color: var(--red);
  font-weight: 700;
}

.row-score {
  color: var(--accent);
  font-family: var(--font-mono);
  font-weight: 700;
  margin-left: 4px;
}
</style>
