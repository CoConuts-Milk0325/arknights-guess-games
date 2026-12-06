<template>
  <div class="audio-card" :class="{ 'is-active': active }">
    <div class="audio-header">
      <div class="audio-title-group">
        <span class="audio-clip-label">语音 {{ clipIndex }}</span>
        <span class="audio-lang-badge" :class="languageClass">{{ language }}</span>
        <span class="voice-type" v-if="voiceType">{{ voiceType }}</span>
      </div>
      <span class="guesses-left" v-if="guessesLeft > 0">
        还可猜 <strong>{{ guessesLeft }}</strong> 次
      </span>
    </div>

    <div class="player">
      <button class="play-btn" type="button" :aria-label="isPlaying ? '暂停语音' : '播放语音'" @click="togglePlay">
        <svg v-if="isPlaying" viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
          <rect x="6" y="5" width="4" height="14" rx="1"/>
          <rect x="14" y="5" width="4" height="14" rx="1"/>
        </svg>
        <svg v-else viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
          <path d="M8 5v14l11-7z"/>
        </svg>
      </button>
      <div class="progress-track" @click="seek" role="progressbar" :aria-valuenow="Math.round(progressPercent)" aria-valuemin="0" aria-valuemax="100">
        <div class="progress-fill" :style="{ width: progressPercent + '%' }"></div>
      </div>
      <span class="time-label">{{ formatTime(currentTime) }}</span>
    </div>

    <div class="audio-footer">
      <span class="load-status" :class="isLoaded ? 'status-loaded' : 'status-loading'" :title="isLoaded ? '音频已就绪' : '音频加载中'">
        <span class="status-icon"></span>
      </span>
      <span class="load-hint">{{ isLoaded ? '已就绪' : '加载中' }}</span>
    </div>

    <div v-if="text" class="voice-text">
      <div class="voice-text-content">「{{ text }}」</div>
    </div>

    <div v-if="loadError" class="voice-error" role="alert">
      <svg class="error-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10"/>
        <path d="M12 8v4M12 16h.01"/>
      </svg>
      <span class="error-text">{{ loadError }}</span>
      <button class="retry-btn" type="button" @click="retryAudio">重试</button>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, onUnmounted } from 'vue'
import { buildVoiceUrl } from '../logic/audioLoader.js'
import { getFallbackUrl } from '../config.js'

const props = defineProps({
  url: { type: String, required: true },
  alt: { type: String, default: '' },
  language: { type: String, default: '中文' },
  voiceType: { type: String, default: '' },
  clipIndex: { type: Number, default: 1 },
  guessesLeft: { type: Number, default: 3 },
  text: { type: String, default: '' },
  active: { type: Boolean, default: true }
})

const emit = defineEmits(['loaded', 'error', 'skip'])

const isPlaying = ref(false)
const currentTime = ref(0)
const duration = ref(0)
const progressPercent = ref(0)
const languageClass = ref('')
const loadError = ref('')
const isLoaded = ref(false)

let myAudio = null
let progressInterval = null
let playRequested = false
let playGeneration = 0

watch(() => props.language, (lang) => {
  languageClass.value = lang === '中文' ? 'lang-zh' : 'lang-jp'
}, { immediate: true })

// When this clip becomes inactive, pause audio
watch(() => props.active, (isActive) => {
  if (!isActive && playRequested && myAudio) {
    playRequested = false
    playGeneration++
    myAudio.pause()
    isPlaying.value = false
    stopProgress()
  }
})

watch(() => props.url, loadClip, { immediate: true })

function loadClip(newUrl) {
  stopMyAudio()
  isPlaying.value = false
  currentTime.value = 0
  duration.value = 0
  progressPercent.value = 0
  loadError.value = ''
  isLoaded.value = false

  if (!newUrl) {
    loadError.value = '无语音URL'
    return
  }

  const fullUrl = buildVoiceUrl(newUrl)
  const fallbackUrl = getFallbackUrl({ alt: props.alt })
  let usedFallback = false
  let failed = false

  try {
    const audio = new Audio()
    myAudio = audio
    audio.preload = 'auto'

    // 监听 duration 变化（用于进度条，不参与加载成败判定）
    const onDurationChange = () => {
      if (audio !== myAudio) return
      const dur = audio.duration
      if (Number.isFinite(dur) && dur > 0) duration.value = dur
    }
    audio.addEventListener('durationchange', onDurationChange)
    audio.addEventListener('loadedmetadata', onDurationChange)

    // 不阻塞等待任何加载事件：302/206 流式加载下
    // canplay/canplaythrough/loadedmetadata 都可能延迟或不触发，
    // 浏览器会在用户点击播放时自行处理缓冲。真正失败由 error 事件兜底。
    audio.addEventListener('error', () => {
      if (audio !== myAudio || failed) return
      const code = audio.error?.code
      // 主源网络或解码失败时回退到 PRTS 备用直链。
      if (!usedFallback && fallbackUrl && (code === 2 || code === 3 || code === 4)) {
        usedFallback = true
        isPlaying.value = false
        stopProgress()
        audio.src = fallbackUrl
        audio.load()
        if (playRequested) playCurrentAudio()
        return
      }
      if (code === 2 || code === 3 || code === 4) {
        failed = true
        failAudio()
      }
      // 1=ABORTED 可能由主动暂停或切源引起，不按资源失败处理。
    })

    audio.src = fullUrl

    isLoaded.value = true
    emit('loaded')
  } catch (e) {
    failAudio()
  }
}

function failAudio() {
  playRequested = false
  playGeneration++
  myAudio?.pause()
  isPlaying.value = false
  isLoaded.value = false
  stopProgress()
  loadError.value = '语音加载失败，可重试'
  if (props.active) emit('skip')
}

function retryAudio() {
  loadClip(props.url)
  if (myAudio) {
    playRequested = true
    playCurrentAudio()
  }
}

function togglePlay() {
  if (!myAudio) return

  if (playRequested && !loadError.value) {
    playRequested = false
    playGeneration++
    myAudio.pause()
    isPlaying.value = false
    stopProgress()
  } else {
    playRequested = true
    loadError.value = ''
    playCurrentAudio()
  }
}

function playCurrentAudio() {
  const audio = myAudio
  const generation = ++playGeneration
  audio.play().then(() => {
    if (audio !== myAudio || generation !== playGeneration) return
    loadError.value = ''
    isPlaying.value = true
    startProgress()
  }).catch(() => {
    if (audio !== myAudio || generation !== playGeneration) return
    isPlaying.value = false
    stopProgress()
    loadError.value = '播放失败，请点击页面后重试'
  })
}

function startProgress() {
  stopProgress()
  progressInterval = setInterval(() => {
    if (!myAudio) return
    currentTime.value = myAudio.currentTime
    const dur = myAudio.duration
    if (Number.isFinite(dur) && dur > 0) duration.value = dur
    progressPercent.value = duration.value > 0 ? (currentTime.value / duration.value) * 100 : 0

    if (myAudio.ended) {
      playRequested = false
      isPlaying.value = false
      stopProgress()
    }
  }, 100)
}

function stopProgress() {
  if (progressInterval) {
    clearInterval(progressInterval)
    progressInterval = null
  }
}

function stopMyAudio() {
  stopProgress()
  playRequested = false
  playGeneration++
  if (myAudio) {
    myAudio.pause()
    myAudio.currentTime = 0
    myAudio.removeAttribute('src')
    myAudio.load()
    myAudio = null
  }
}

function seek(e) {
  if (!myAudio) return
  const rect = e.currentTarget.getBoundingClientRect()
  const percent = (e.clientX - rect.left) / rect.width
  myAudio.currentTime = percent * (Number.isFinite(myAudio.duration) ? myAudio.duration : 0)
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

onUnmounted(() => {
  stopMyAudio()
})
</script>

<style scoped>
.audio-card {
  background: var(--bg-white);
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  padding: 18px 20px;
  transition: border-color 180ms ease;
}

.audio-card.is-active {
  border-color: var(--accent-line);
}

.audio-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.audio-title-group {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.audio-clip-label {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-secondary);
}

.audio-card.is-active .audio-clip-label {
  color: var(--accent);
}

.audio-lang-badge {
  padding: 2px 8px;
  border-radius: var(--r-sm);
  font-size: 12px;
  font-weight: 600;
}

.lang-zh {
  background: var(--blue-light);
  color: var(--blue);
}

.lang-jp {
  background: var(--jp-light);
  color: var(--jp);
}

.voice-type {
  font-size: 12px;
  color: var(--text-muted);
  font-weight: 500;
}

.guesses-left {
  padding: 3px 9px;
  border-radius: var(--r-full);
  background: var(--bg-warm);
  font-size: 12px;
  color: var(--text-secondary);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.guesses-left strong {
  font-family: var(--font-mono);
  color: var(--accent);
  font-weight: 700;
}

.player {
  display: flex;
  align-items: center;
  gap: 14px;
}

.play-btn {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 1px solid transparent;
  background: var(--accent);
  color: var(--accent-fg);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: transform 150ms var(--ease-out), background-color 150ms ease;
}

.audio-card:not(.is-active) .play-btn {
  width: 38px;
  height: 38px;
  background: var(--bg-warm);
  border-color: var(--border-strong);
  color: var(--text);
}

@media (hover: hover) and (pointer: fine) {
  .audio-card.is-active .play-btn:hover {
    background: var(--accent-hover);
  }
  .audio-card:not(.is-active) .play-btn:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
}

.play-btn:active {
  transform: scale(0.95);
}

.progress-track {
  flex: 1;
  height: 8px;
  background: var(--bg-warm);
  border-radius: var(--r-full);
  overflow: hidden;
  cursor: pointer;
}

.progress-fill {
  height: 100%;
  background: var(--accent);
  border-radius: var(--r-full);
  transition: width 100ms linear;
}

.audio-card:not(.is-active) .progress-fill {
  background: var(--text-muted);
}

.time-label {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  color: var(--text-muted);
  font-weight: 500;
  min-width: 36px;
  text-align: right;
}

.audio-footer {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
}

.load-status {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}

.status-icon {
  display: block;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  position: relative;
}

.status-loading .status-icon {
  border: 2px solid var(--border-strong);
  border-top-color: var(--accent);
  animation: spin 0.75s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.status-loaded .status-icon {
  background: var(--green);
}

.status-loaded .status-icon::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 3.5px;
  width: 3.5px;
  height: 6px;
  border: solid #FFFFFF;
  border-width: 0 1.8px 1.8px 0;
  transform: rotate(45deg);
}

.load-hint {
  font-size: 12px;
  color: var(--text-muted);
}

.voice-text {
  margin-top: 12px;
  padding: 12px 14px;
  background: var(--bg-warm);
  border-radius: var(--r-md);
}

.voice-text-content {
  font-size: 14px;
  color: var(--text);
  line-height: 1.6;
}

.voice-error {
  margin-top: 12px;
  padding: 10px 12px;
  background: var(--red-light);
  border: 1px solid rgba(220, 38, 38, 0.25);
  border-radius: var(--r-md);
  color: var(--red);
  display: flex;
  align-items: center;
  gap: 8px;
}

.error-icon {
  flex-shrink: 0;
}

.error-text {
  font-size: 12px;
  font-weight: 500;
}

.retry-btn {
  flex-shrink: 0;
  margin-left: auto;
  border: 1px solid var(--red);
  border-radius: var(--r-sm);
  background: var(--bg-white);
  color: var(--red);
  font-size: 12px;
  font-weight: 600;
  padding: 4px 10px;
  cursor: pointer;
  transition: transform 150ms var(--ease-out);
}

.retry-btn:active {
  transform: scale(0.96);
}

@media (prefers-reduced-motion: reduce) {
  .play-btn,
  .retry-btn {
    transition: none;
  }
  .play-btn:active,
  .retry-btn:active {
    transform: none;
  }
}
</style>
