<template>
  <div>
    <div class="settings-overlay" :class="{ open: modelValue }" @click="$emit('update:modelValue', false)"></div>
    <div class="settings-drawer" :class="{ open: modelValue }" role="dialog" aria-modal="true" aria-label="游戏设置">
      <div class="settings-header">
        <div class="settings-title">设置</div>
        <button class="close-btn" type="button" aria-label="关闭设置" @click="$emit('update:modelValue', false)">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <path d="M18 6 6 18M6 6l12 12"/>
          </svg>
        </button>
      </div>

      <div class="setting-group">
        <div class="setting-label">作答方式</div>
        <div class="toggle-group">
          <button type="button" class="toggle-option" :class="{ active: inputMode === 'choice' }" @click="$emit('update:inputMode', 'choice')">选择模式</button>
          <button type="button" class="toggle-option" :class="{ active: inputMode === 'typing' }" @click="$emit('update:inputMode', 'typing')">输入模式</button>
        </div>
      </div>

      <div class="setting-group">
        <div class="setting-label">语音语言</div>
        <div class="check-group">
          <button type="button" class="check-item" :class="{ checked: languages.includes('中文') }" @click="toggleLang('中文')">中文配音</button>
          <button type="button" class="check-item" :class="{ checked: languages.includes('日文') }" @click="toggleLang('日文')">日文配音</button>
        </div>
      </div>

      <div class="setting-group">
        <div class="setting-label">干员星级</div>
        <div class="check-group">
          <button v-for="star in 6" :key="star" type="button" class="check-item" :class="{ checked: selectedStars.includes(star) }" @click="toggleStar(star)">
            {{ star }}★
          </button>
        </div>
      </div>

      <div class="setting-group">
        <div class="slider-container">
          <div class="slider-header">
            <span class="slider-desc">每题最多猜几次</span>
            <span class="slider-value">{{ maxGuesses }}</span>
          </div>
          <input type="range" class="slider" min="3" max="30" :value="maxGuesses" @input="$emit('update:maxGuesses', +$event.target.value)" />
          <div class="slider-labels"><span>3</span><span>15</span><span>30</span></div>
        </div>
      </div>

      <div class="setting-group">
        <div class="slider-container">
          <div class="slider-header">
            <span class="slider-desc">猜错几次换下一条语音</span>
            <span class="slider-value">{{ guessesPerClip }}</span>
          </div>
          <input type="range" class="slider" min="1" max="10" :value="guessesPerClip" @input="$emit('update:guessesPerClip', +$event.target.value)" />
          <div class="slider-labels"><span>1</span><span>5</span><span>10</span></div>
        </div>
      </div>

      <div class="setting-group">
        <div class="setting-label">语音类型</div>
        <div class="check-group">
          <button v-for="vt in voiceTypes" :key="vt" type="button" class="check-item" :class="{ checked: selectedVoiceTypes.includes(vt) }" @click="toggleVoiceType(vt)">
            {{ vt }}
          </button>
        </div>
      </div>

      <button class="confirm-btn" type="button" @click="handleConfirm">确定</button>
    </div>
  </div>
</template>

<script setup>
import { VOICE_TYPES } from '../utils/constants.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  inputMode: { type: String, default: 'typing' },
  languages: { type: Array, default: () => ['中文', '日文'] },
  selectedStars: { type: Array, default: () => [1, 2, 3, 4, 5, 6] },
  maxGuesses: { type: Number, default: 10 },
  guessesPerClip: { type: Number, default: 3 },
  selectedVoiceTypes: { type: Array, default: () => [] }
})

const emit = defineEmits([
  'update:modelValue',
  'update:inputMode',
  'update:languages',
  'update:selectedStars',
  'update:maxGuesses',
  'update:guessesPerClip',
  'update:selectedVoiceTypes',
  'confirm'
])

const voiceTypes = VOICE_TYPES

function toggleLang(lang) {
  const current = [...props.languages]
  const idx = current.indexOf(lang)
  if (idx >= 0) {
    current.splice(idx, 1)
  } else {
    current.push(lang)
  }
  if (current.length > 0) {
    emit('update:languages', current)
  }
}

function toggleStar(star) {
  const current = [...props.selectedStars]
  const idx = current.indexOf(star)
  if (idx >= 0) {
    current.splice(idx, 1)
  } else {
    current.push(star)
  }
  if (current.length > 0) {
    emit('update:selectedStars', current)
  }
}

function toggleVoiceType(vt) {
  const current = [...props.selectedVoiceTypes]
  const idx = current.indexOf(vt)
  if (idx >= 0) {
    current.splice(idx, 1)
  } else {
    current.push(vt)
  }
  emit('update:selectedVoiceTypes', current)
}

function handleConfirm() {
  emit('confirm')
}
</script>

<style scoped>
.settings-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.36);
  backdrop-filter: blur(2px);
  z-index: 100;
  opacity: 0;
  pointer-events: none;
  transition: opacity 200ms ease;
}

.settings-overlay.open {
  opacity: 1;
  pointer-events: auto;
}

.settings-drawer {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(100vw, 392px);
  background: var(--bg-white);
  border-left: 1px solid var(--border);
  padding: 20px 22px 28px;
  z-index: 101;
  transform: translateX(100%);
  transition: transform 300ms var(--ease-drawer);
  box-shadow: var(--pop-shadow);
  overflow-y: auto;
}

.settings-drawer.open {
  transform: translateX(0);
}

.settings-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 14px;
  margin-bottom: 18px;
  border-bottom: 1px solid var(--border);
}

.settings-title {
  font-size: 16px;
  font-weight: 700;
}

.close-btn {
  width: 32px;
  height: 32px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-white);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: transform 150ms var(--ease-out), border-color 150ms ease, color 150ms ease;
}

.close-btn:active {
  transform: scale(0.95);
}

.setting-group {
  margin-bottom: 18px;
}

.setting-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 8px;
}

.toggle-group {
  display: flex;
  background: var(--bg-warm);
  border-radius: var(--r-md);
  padding: 3px;
  gap: 3px;
}

.toggle-option {
  flex: 1;
  padding: 8px 10px;
  border-radius: var(--r-sm);
  border: none;
  background: transparent;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}

.toggle-option.active {
  background: var(--bg-white);
  color: var(--text);
}

.check-group {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.check-item {
  padding: 7px 12px;
  background: var(--bg-warm);
  border: 1px solid transparent;
  border-radius: var(--r-sm);
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  transition: transform 150ms var(--ease-out), border-color 150ms ease, background-color 150ms ease, color 150ms ease;
}

.check-item:active {
  transform: scale(0.96);
}

.check-item.checked {
  background: var(--accent-light);
  color: var(--accent);
  border-color: var(--accent-line);
}

.slider-container {
  background: var(--bg-warm);
  border-radius: var(--r-md);
  padding: 14px;
}

.slider-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.slider-desc {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.slider-value {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 18px;
  font-weight: 700;
  color: var(--accent);
}

.slider-labels {
  display: flex;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 6px;
}

.slider {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 4px;
  background: var(--border-strong);
  border-radius: 999px;
  outline: none;
}

.slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--accent);
  border: 2px solid var(--bg-white);
  cursor: pointer;
}

.confirm-btn {
  width: 100%;
  margin-top: 6px;
  min-height: 44px;
  background: var(--accent);
  color: var(--accent-fg);
  border: none;
  border-radius: var(--r-md);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 150ms var(--ease-out), background-color 150ms ease;
}

.confirm-btn:active {
  transform: scale(0.97);
}

@media (max-width: 640px) {
  .settings-drawer {
    top: auto;
    left: 0;
    right: 0;
    width: 100%;
    max-height: 85dvh;
    border-left: none;
    border-top: 1px solid var(--border);
    border-radius: var(--r-lg) var(--r-lg) 0 0;
    transform: translateY(100%);
  }
  .settings-drawer.open {
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .settings-overlay,
  .settings-drawer,
  .confirm-btn,
  .check-item,
  .close-btn {
    transition: none;
  }
}
</style>
