<template>
  <div class="result-card" :class="correct ? 'success' : 'fail'">
    <div class="result-top">
      <div class="result-badge" :class="correct ? 'badge-ok' : 'badge-err'" aria-hidden="true">
        <svg v-if="correct" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 6 9 17l-5-5"/>
        </svg>
        <svg v-else viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18 6 6 18M6 6l12 12"/>
        </svg>
      </div>
      <div class="result-heading">
        <div class="result-text" :class="correct ? 'text-green' : 'text-red'">
          {{ correct ? '猜对了！' : '没猜到' }}
        </div>
        <div class="result-sub">{{ subTitle }}</div>
      </div>
    </div>

    <div class="operator-row">
      <div class="op-avatar">
        <img
          v-if="avatarUrl"
          :key="`${operator.name}:${avatarStage}`"
          :src="avatarUrl"
          :crossorigin="avatarCrossorigin"
          :alt="operator.name"
          @error="onAvatarError"
        />
        <span v-else class="avatar-placeholder">?</span>
      </div>
      <div class="op-info">
        <div class="op-name">{{ operator.name }}</div>
        <div class="op-name-en" v-if="operator.nameEn">{{ operator.nameEn }}</div>
        <div class="op-tags">
          <span class="op-tag stars">{{ '★'.repeat(parseInt(operator.rarity) + 1) }}</span>
          <span class="op-tag">{{ operator.profession }}</span>
          <span v-if="operator.subProfession" class="op-tag">{{ operator.subProfession }}</span>
          <span v-if="operator.country" class="op-tag">{{ operator.country }}</span>
          <span v-if="operator.race" class="op-tag">{{ operator.race }}</span>
        </div>
      </div>
    </div>

    <button class="next-btn" type="button" @click="$emit('next')">
      {{ isLast ? '查看总结' : '下一题 →' }}
    </button>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { getAvatarSources } from '../logic/gameEngine.js'

const props = defineProps({
  operator: { type: Object, required: true },
  correct: { type: Boolean, default: true },
  clipsUsed: { type: Number, default: 1 },
  isLast: { type: Boolean, default: false }
})

const emit = defineEmits(['next'])

const avatarStage = ref('primary')
const mountedAt = ref(0)

watch(() => props.operator?.name, () => {
  avatarStage.value = 'primary'
})

function onAvatarError() {
  if (avatarStage.value === 'primary' && avatarSources.value.fallback) {
    avatarStage.value = 'fallback'
    return
  }
  avatarStage.value = 'failed'
}

function onEnterKey(e) {
  if (e.key !== 'Enter' || e.repeat) return
  // 焦点在输入框时的回车是提交答案，不触发下一题
  const t = e.target
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
  // 忽略挂载初期（<500ms）的 Enter，避免提交答案后快速连按误触发下一题
  if (Date.now() - mountedAt.value < 500) return
  emit('next')
}

onMounted(() => {
  mountedAt.value = Date.now()
  window.addEventListener('keydown', onEnterKey)
})
onUnmounted(() => window.removeEventListener('keydown', onEnterKey))

const subTitle = computed(() => {
  if (props.correct) {
    return `第 ${props.clipsUsed} 条语音猜中`
  }
  return '下次再接再厉'
})

const avatarSources = computed(() => getAvatarSources(props.operator))

const avatarUrl = computed(() => {
  if (avatarStage.value === 'failed') return null
  if (avatarStage.value === 'fallback') return avatarSources.value.fallback || null
  return avatarSources.value.primary || avatarSources.value.fallback || null
})

const avatarCrossorigin = computed(() => {
  if (avatarStage.value === 'primary' && avatarSources.value.primary) return 'anonymous'
  return null
})
</script>

<style scoped>
.result-card {
  border-radius: var(--r-lg);
  border: 1px solid var(--border);
  padding: 20px;
  background: var(--bg-white);
  animation: resultIn 220ms var(--ease-out);
}

@keyframes resultIn {
  from { opacity: 0; transform: translateY(6px) scale(0.97); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.result-top {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.result-badge {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.badge-ok {
  background: var(--green-light);
  color: var(--green);
}

.badge-err {
  background: var(--red-light);
  color: var(--red);
}

.result-heading {
  min-width: 0;
}

.result-text {
  font-size: 17px;
  font-weight: 700;
  line-height: 1.25;
}

.text-green { color: var(--green); }
.text-red { color: var(--red); }

.result-sub {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 2px;
}

.operator-row {
  display: flex;
  align-items: center;
  gap: 14px;
  background: var(--bg-warm);
  padding: 14px;
  border-radius: var(--r-md);
}

.op-avatar {
  width: 68px;
  height: 68px;
  background: var(--bg-white);
  border-radius: var(--r-md);
  border: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
}

.op-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.avatar-placeholder {
  font-size: 24px;
  font-weight: 700;
  color: var(--text-muted);
}

.op-info {
  flex: 1;
  min-width: 0;
}

.op-name {
  font-size: 19px;
  font-weight: 700;
  line-height: 1.25;
}

.op-name-en {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 2px;
}

.op-tags {
  display: flex;
  gap: 6px;
  margin-top: 8px;
  flex-wrap: wrap;
}

.op-tag {
  padding: 2px 8px;
  border-radius: var(--r-sm);
  font-size: 11px;
  font-weight: 600;
  background: var(--bg-white);
  color: var(--text-secondary);
  border: 1px solid var(--border);
}

.op-tag.stars {
  background: var(--gold-light);
  color: var(--gold);
  border-color: transparent;
}

.next-btn {
  width: 100%;
  margin-top: 16px;
  min-height: 44px;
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
  .next-btn:hover {
    background: var(--accent-hover);
  }
}

.next-btn:active {
  transform: scale(0.97);
}

@media (prefers-reduced-motion: reduce) {
  .result-card { animation: none; }
  .next-btn { transition: none; }
  .next-btn:active { transform: none; }
}
</style>
