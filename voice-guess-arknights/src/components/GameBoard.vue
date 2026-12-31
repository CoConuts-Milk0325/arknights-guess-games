<template>
  <div class="voice-page">
    <header class="topbar">
      <div class="topbar-inner">
        <div class="topbar-left">
          <a class="home-link" href="/" aria-label="返回总站首页">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
              <path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>
            </svg>
            <span>首页</span>
          </a>
          <span class="topbar-sep" aria-hidden="true"></span>
          <div class="brand">
            <span class="brand-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 12h2l2-5 3 10 3-8 2 5 2-2h4"/>
              </svg>
            </span>
            <h1 class="logo">语音猜干员</h1>
          </div>
        </div>

        <div class="top-controls" v-if="!showChallengeSetup">
          <div class="mode-switch" role="group" aria-label="作答方式">
            <button type="button" class="mode-btn" :class="{ active: settings.inputMode === 'choice' }" @click="settings.inputMode = 'choice'">选择</button>
            <button type="button" class="mode-btn" :class="{ active: settings.inputMode === 'typing' }" @click="settings.inputMode = 'typing'">输入</button>
          </div>
          <button type="button" class="ctrl-btn" :class="{ active: showText }" @click="showText = !showText">
            {{ showText ? '台词 开' : '台词' }}
          </button>
          <button type="button" class="ctrl-btn" @click="showChallengeSetup = true">挑战</button>
          <button type="button" class="ctrl-btn" @click="showSettings = true">设置</button>
          <button type="button" class="theme-toggle-btn" :aria-label="isDark ? '切换至浅色模式' : '切换至深色模式'" :title="isDark ? '切换至浅色模式' : '切换至深色模式'" @click="toggleTheme">
            <svg v-if="isDark" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4"/>
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>
            </svg>
            <svg v-else viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>
            </svg>
          </button>
        </div>

        <div class="top-controls" v-else>
          <button type="button" class="ctrl-btn" @click="showChallengeSetup = false">← 返回</button>
          <button type="button" class="theme-toggle-btn" :aria-label="isDark ? '切换至浅色模式' : '切换至深色模式'" @click="toggleTheme">
            <svg v-if="isDark" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4"/>
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>
            </svg>
            <svg v-else viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>
            </svg>
          </button>
        </div>
      </div>
    </header>

    <main class="game-board">
      <!-- 挑战设置页面 -->
      <template v-if="showChallengeSetup">
        <div class="challenge-setup">
          <div class="setup-card">
            <h2 class="setup-title">挑战模式</h2>
            <p class="setup-desc">{{ settings.questionCount }} 道题连续作答，看你能拿多少分。</p>

            <div class="setup-grid">
              <div class="setting-group">
                <div class="setting-label">作答方式</div>
                <div class="toggle-group">
                  <button type="button" class="toggle-option" :class="{ active: settings.inputMode === 'choice' }" @click="settings.inputMode = 'choice'">选择模式</button>
                  <button type="button" class="toggle-option" :class="{ active: settings.inputMode === 'typing' }" @click="settings.inputMode = 'typing'">输入模式</button>
                </div>
              </div>

              <div class="setting-group">
                <div class="setting-label">语音语言</div>
                <div class="check-group">
                  <button type="button" class="check-item" :class="{ checked: settings.languages.includes('中文') }" @click="toggleLang('中文')">中文配音</button>
                  <button type="button" class="check-item" :class="{ checked: settings.languages.includes('日文') }" @click="toggleLang('日文')">日文配音</button>
                </div>
              </div>
            </div>

            <div class="setting-group">
              <div class="setting-label">干员星级</div>
              <div class="check-group">
                <button v-for="star in 6" :key="star" type="button" class="check-item" :class="{ checked: settings.selectedStars.includes(star) }" @click="toggleStar(star)">
                  {{ star }}★
                </button>
              </div>
            </div>

            <div class="setup-sliders">
              <div class="slider-container">
                <div class="slider-header">
                  <span class="slider-desc">题目数量</span>
                  <span class="slider-value">{{ settings.questionCount }}</span>
                </div>
                <input type="range" class="slider" min="3" max="20" v-model.number="settings.questionCount" />
                <div class="slider-labels"><span>3</span><span>11</span><span>20</span></div>
              </div>

              <div class="slider-container">
                <div class="slider-header">
                  <span class="slider-desc">每题最多猜几次</span>
                  <span class="slider-value">{{ settings.maxGuesses }}</span>
                </div>
                <input type="range" class="slider" min="3" max="30" v-model.number="settings.maxGuesses" />
                <div class="slider-labels"><span>3</span><span>15</span><span>30</span></div>
              </div>

              <div class="slider-container">
                <div class="slider-header">
                  <span class="slider-desc">猜错几次换下一条</span>
                  <span class="slider-value">{{ settings.guessesPerClip }}</span>
                </div>
                <input type="range" class="slider" min="1" max="10" v-model.number="settings.guessesPerClip" />
                <div class="slider-labels"><span>1</span><span>5</span><span>10</span></div>
              </div>
            </div>

            <div class="setting-group">
              <div class="setting-label">语音类型</div>
              <div class="check-group">
                <button v-for="vt in voiceTypesList" :key="vt" type="button" class="check-item" :class="{ checked: settings.voiceTypes.includes(vt) }" @click="toggleVoiceType(vt)">
                  {{ vt }}
                </button>
              </div>
            </div>

            <button type="button" class="start-btn" :disabled="checkingChallenge" @click="startChallenge">
              {{ checkingChallenge ? '检查题目中…' : '开始挑战 →' }}
            </button>
            <div v-if="setupError" class="setup-error" role="alert">{{ setupError }}</div>
          </div>
        </div>
      </template>

      <!-- 主页面 -->
      <template v-else>
        <div v-if="loading" class="loading-state">
          <div class="loading-text">正在加载题目…</div>
        </div>
        <div v-else-if="questionError" class="error-panel" role="alert">
          <p>{{ questionError }}</p>
          <button type="button" class="ctrl-btn" @click="startNewQuestion">重试</button>
        </div>

        <template v-else>
          <ChallengeBar v-if="inChallenge" :streak="challenge.streak" :score="challenge.score" :current="challenge.currentQuestion" :total="challenge.totalQuestions" />

          <SummaryReport v-if="inChallenge && challenge.isComplete && showSummary" v-bind="summaryData" @restart="showChallengeSetup = true" />

          <div v-else-if="currentQuestion" class="workbench">
            <!-- 左栏：递进式语音播放器列表 -->
            <div class="clips-column">
              <div v-for="(clip, idx) in displayedClips" :key="'clip-' + idx" class="clip-wrapper">
                <AudioPlayer
                  :url="clip.url"
                  :alt="clip.alt || ''"
                  :language="clip.language"
                  :voiceType="clip.type"
                  :clipIndex="idx + 1"
                  :guessesLeft="idx === displayedClips.length - 1 ? guessesLeftForClip : 0"
                  :text="showText ? (clip.text || '') : ''"
                  :active="idx === displayedClips.length - 1"
                  @skip="onAudioSkip(idx)"
                />
              </div>
            </div>

            <!-- 右栏：作答区或带干员头像的结算卡片 -->
            <div class="answer-column">
              <ResultCard v-if="showResult" :operator="currentQuestion.operator" :correct="lastGuessCorrect" :clipsUsed="currentClipIndex" :isLast="inChallenge && challenge.isComplete" @next="nextQuestion" />

              <template v-else>
                <GuessInput v-if="settings.inputMode === 'typing'" v-model="guessText" :operators="operators" :history="currentHistory" :disabled="showResult" @submit="onGuess" ref="guessInputRef" />
                <ChoiceMode v-else :choices="currentChoices" :history="currentHistory" @select="onGuess" />
              </template>
            </div>
          </div>
        </template>
      </template>
    </main>

    <footer class="site-footer">
      <div class="footer-inner">
        <span class="credit">数据来源 <a href="https://prts.wiki" target="_blank" rel="noopener noreferrer">prts.wiki</a> · 音频来自 <a href="https://wiki.biligame.com/arknights" target="_blank" rel="noopener noreferrer">明日方舟BWiki</a></span>
        <nav class="creator-links" aria-label="创作者链接">
          <a href="https://space.bilibili.com/389249150" target="_blank" rel="noopener noreferrer">B站</a>
          <a href="https://www.douyin.com/user/MS4wLjABAAAA10EENdMMtzEytWZPzF2JCIGRJuP30J1V7nXfERlqHH4" target="_blank" rel="noopener noreferrer">抖音</a>
          <a href="https://github.com/CoConuts-Milk0325/arknights-guess-games" target="_blank" rel="noopener noreferrer">GitHub</a>
        </nav>
      </div>
    </footer>

    <SettingsDrawer
      v-model="showSettings"
      v-model:inputMode="settings.inputMode"
      v-model:languages="settings.languages"
      v-model:selectedStars="settings.selectedStars"
      v-model:maxGuesses="settings.maxGuesses"
      v-model:guessesPerClip="settings.guessesPerClip"
      v-model:selectedVoiceTypes="settings.voiceTypes"
      @confirm="onSettingsConfirm"
    />
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch, nextTick } from 'vue'
import { loadOperators, searchOperators } from '../logic/operatorSearch.js'
import { getCached, setCache } from '../cache.js'
import { selectRandomOperator, getVoiceClips, generateChoices, getAvatarSources, preloadAvatar } from '../logic/gameEngine.js'
import { createChallenge, recordQuestion, generateSummary } from '../logic/challenge.js'
import { buildVoiceUrl, preloadAudio } from '../logic/audioLoader.js'
import { VOICE_TYPES } from '../utils/constants.js'
import { DATA_VERSION } from '../dataVersion.js'

import AudioPlayer from './AudioPlayer.vue'
import GuessInput from './GuessInput.vue'
import ChoiceMode from './ChoiceMode.vue'
import ResultCard from './ResultCard.vue'
import SettingsDrawer from './SettingsDrawer.vue'
import ChallengeBar from './ChallengeBar.vue'
import SummaryReport from './SummaryReport.vue'

const loading = ref(true)
const questionError = ref('')
const operators = ref([])
const showSettings = ref(false)
const showText = ref(false)
const showChallengeSetup = ref(false)
const guessText = ref('')
const guessInputRef = ref(null)
const inChallenge = ref(false)
const lastOperatorName = ref(null)
const targetOperator = ref(null)
const audioKey = ref(0)
const isDark = ref(false)

function applyThemeState(theme) {
  const next = theme === 'dark' ? 'dark' : 'light'
  isDark.value = next === 'dark'
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = next
    const schemeMeta = document.querySelector('meta[name="color-scheme"]')
    if (schemeMeta) schemeMeta.setAttribute('content', next)
    const colorMeta = document.querySelector('meta[name="theme-color"]')
    if (colorMeta) colorMeta.setAttribute('content', next === 'dark' ? '#101318' : '#F6F7F8')
  }
}

function readSavedTheme() {
  try {
    const saved = localStorage.getItem('ri-terminal-theme')
    if (saved === 'dark' || saved === 'light') return saved
  } catch (_) {}
  return 'light'
}

function toggleTheme() {
  const next = isDark.value ? 'light' : 'dark'
  try { localStorage.setItem('ri-terminal-theme', next) } catch (_) {}
  applyThemeState(next)
}

const voiceTypesList = VOICE_TYPES

const settings = reactive({
  inputMode: 'choice',
  languages: ['中文', '日文'],
  selectedStars: [1, 2, 3, 4, 5, 6],
  maxGuesses: 10,
  guessesPerClip: 3,
  questionCount: 10,
  voiceTypes: [...VOICE_TYPES]
})

const challenge = ref(createChallenge())
const showSummary = ref(false)
const checkingChallenge = ref(false)
const availabilityError = ref('')
const availabilityErrorSnapshot = ref('')

const setupError = computed(() => {
  const available = getFilteredOperators().length
  if (available < settings.questionCount) {
    return `可用干员不足：当前筛选后仅 ${available} 个干员，需要 ${settings.questionCount} 个`
  }
  return availabilityErrorSnapshot.value === challengeAvailabilitySnapshot() ? availabilityError.value : ''
})

const currentQuestion = ref(null)
const currentClipIndex = ref(1)
const currentClips = ref([])
const currentChoices = ref([])
const currentHistory = ref([])
const showResult = ref(false)
const lastGuessCorrect = ref(false)
const questionGuessCount = ref(0)
const questionStartTime = ref(0)

const preloadedQuestion = ref(null)
const preloadSettingsSnapshot = ref('')
let preloadEpoch = 0

const currentClip = computed(() => {
  return currentClips.value[currentClipIndex.value - 1] || null
})

// 显示所有已加载的语音（递进式）
const displayedClips = computed(() => {
  return currentClips.value.slice(0, currentClipIndex.value)
})

const guessesLeftForClip = computed(() => {
  return Math.max(0, settings.guessesPerClip - (questionGuessCount.value % settings.guessesPerClip))
})

const summaryData = computed(() => generateSummary(challenge.value))

// Load voice index (small file)
onMounted(async () => {
  applyThemeState(readSavedTheme())
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', (event) => {
      if (event.key === 'ri-terminal-theme') applyThemeState(readSavedTheme())
    })
  }
  try {
    operators.value = await loadOperators()
    // Index file loaded - voice data loaded on-demand per operator
  } catch (e) {
    console.error('Failed to load data:', e)
  } finally {
    loading.value = false
    resolveTargetOperator()
    startNewQuestion()
  }
})

// Parse ?target=xxx from URL and resolve to an operator
function resolveTargetOperator() {
  const params = new URLSearchParams(window.location.search)
  const target = params.get('target')
  if (!target) return
  const matches = searchOperators(target, operators.value)
  if (matches.length) {
    targetOperator.value = matches[0]
    console.log('Target operator:', targetOperator.value.name)
  }
}

// 校验缓存语音数据是否完整（防止因缓存了旧版缺失文本的数据而无法展示）
function isValidVoiceData(data) {
  if (!data || typeof data !== 'object') return false
  if (data['日文']) {
    let hasClips = false
    let hasAnyText = false
    for (const type in data['日文']) {
      const list = data['日文'][type]
      if (Array.isArray(list) && list.length > 0) {
        hasClips = true
        if (list.some(clip => clip && typeof clip.text === 'string' && clip.text.trim().length > 0)) {
          hasAnyText = true
          break
        }
      }
    }
    if (hasClips && !hasAnyText) {
      return false
    }
  }
  return true
}

// Load voice data for a specific operator (on-demand)
async function loadOperatorVoices(operatorName) {
  const cacheKey = `voice-${operatorName}`
  const cached = getCached(cacheKey)
  if (cached && isValidVoiceData(cached)) return cached

  try {
    const resp = await fetch(`./data/voices/${encodeURIComponent(operatorName)}.json?v=${DATA_VERSION}`)
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
    const data = await resp.json()
    setCache(cacheKey, data)
    return data
  } catch (e) {
    console.error(`Failed to load voice data for ${operatorName}:`, e)
    return null
  }
}

function toggleLang(lang) {
  const idx = settings.languages.indexOf(lang)
  if (idx >= 0) {
    if (settings.languages.length > 1) settings.languages.splice(idx, 1)
  } else {
    settings.languages.push(lang)
  }
}

function toggleVoiceType(vt) {
  const idx = settings.voiceTypes.indexOf(vt)
  if (idx >= 0) settings.voiceTypes.splice(idx, 1)
  else settings.voiceTypes.push(vt)
}

function toggleStar(star) {
  const idx = settings.selectedStars.indexOf(star)
  if (idx >= 0) {
    if (settings.selectedStars.length > 1) settings.selectedStars.splice(idx, 1)
  } else {
    settings.selectedStars.push(star)
  }
}

function challengeAvailabilitySnapshot() {
  return `${settingsSnapshot()}|${settings.questionCount}`
}

async function startChallenge() {
  if (checkingChallenge.value || getFilteredOperators().length < settings.questionCount) return
  checkingChallenge.value = true
  availabilityError.value = ''
  availabilityErrorSnapshot.value = ''
  const snapshot = challengeAvailabilitySnapshot()
  let available = 0
  try {
    const candidates = getFilteredOperators()
    // Check only as many shards as needed, in small batches to limit concurrent requests.
    for (let i = 0; i < candidates.length && available < settings.questionCount; i += 8) {
      const playable = await Promise.all(candidates.slice(i, i + 8).map(async op => {
        const voiceData = await loadOperatorVoices(op.name)
        if (!voiceData) return false
        return getVoiceClips(op.name, { [op.name]: voiceData }, settings)
          .some(clip => typeof clip.url === 'string' && clip.url.trim())
      }))
      if (snapshot !== challengeAvailabilitySnapshot() || !showChallengeSetup.value) return
      available += playable.filter(Boolean).length
    }
    if (available < settings.questionCount) {
      availabilityErrorSnapshot.value = snapshot
      availabilityError.value = `可用干员不足：当前语音筛选后仅 ${available} 个干员有可播放语音，需要 ${settings.questionCount} 个；也请检查网络后重试。`
      return
    }
    inChallenge.value = true
    showChallengeSetup.value = false
    showSummary.value = false
    challenge.value = createChallenge(settings.questionCount)
    startNewQuestion()
  } finally {
    checkingChallenge.value = false
  }
}

function onSettingsConfirm() {
  showSettings.value = false
  // Keep the current challenge question; a fresh question would consume an operator without recording a result.
  if (!inChallenge.value || questionError.value || !currentQuestion.value) startNewQuestion()
}

// Filter operators by star rating
function getFilteredOperators() {
  return operators.value.filter(op => {
    const rarity = parseInt(op.rarity) || 0
    return settings.selectedStars.includes(rarity + 1)
  })
}

async function startNewQuestion() {
  const epoch = ++preloadEpoch
  loading.value = true
  questionError.value = ''
  if (!operators.value.length) {
    try {
      const data = await loadOperators()
      if (epoch !== preloadEpoch) return
      operators.value = data
      resolveTargetOperator()
    } catch {
      if (epoch === preloadEpoch) {
        questionError.value = '干员数据加载失败，请检查网络后重试。'
        loading.value = false
      }
      return
    }
  }
  const filteredOperators = getFilteredOperators()

  // Try to reuse the preloaded next question (discard if settings changed meanwhile)
  const snapshot = settingsSnapshot()
  const candidate = preloadedQuestion.value && preloadSettingsSnapshot.value === snapshot
    ? preloadedQuestion.value
    : null
  preloadedQuestion.value = null
  preloadSettingsSnapshot.value = ''

  // Use target operator from URL if set (and it passes star filter), otherwise reuse preload or pick random
  const exclude = new Set(inChallenge.value ? challenge.value.usedOperators : [])
  try {
    // Each candidate is attempted at most once. Empty selections cannot recurse forever.
    while (true) {
      const eligible = filteredOperators.filter(op => !exclude.has(op.name))
      const target = targetOperator.value
      const op = target && eligible.some(o => o.name === target.name)
        ? target
        : candidate && eligible.some(o => o.name === candidate.operator.name)
          ? candidate.operator
          : selectRandomOperator(eligible, lastOperatorName.value)
      if (!op) break
      exclude.add(op.name)
      const question = candidate?.operator.name === op.name ? candidate : await prepareQuestion(op)
      if (epoch !== preloadEpoch) return
      if (snapshot !== settingsSnapshot()) return startNewQuestion()
      if (!question) continue
      lastOperatorName.value = op.name
      applyQuestion(question)
      preloadNextQuestion()
      return
    }
    currentQuestion.value = null
    questionError.value = '当前筛选下没有可用的新题目，请调整语音类型或星级；若加载失败，请重试。'
  } finally {
    if (epoch === preloadEpoch) loading.value = false
  }
}

function settingsSnapshot() {
  return JSON.stringify({
    inputMode: settings.inputMode,
    maxGuesses: settings.maxGuesses,
    languages: [...settings.languages].sort(),
    stars: [...settings.selectedStars].sort(),
    voiceTypes: [...settings.voiceTypes].sort()
  })
}

async function prepareQuestion(op) {
  const voiceData = await loadOperatorVoices(op.name)
  if (!voiceData) return null

  const clips = getVoiceClips(op.name, { [op.name]: voiceData }, settings)
    .filter(clip => typeof clip.url === 'string' && clip.url.trim())
  if (!clips.length) return null
  const numChoices = settings.inputMode === 'choice' ? settings.maxGuesses : 4
  const choices = generateChoices(op, getFilteredOperators(), numChoices)

  return {
    operator: op,
    clips,
    choices
  }
}

function applyQuestion(question) {
  if (inChallenge.value && !challenge.value.usedOperators.includes(question.operator.name)) {
    challenge.value.usedOperators.push(question.operator.name)
  }
  currentQuestion.value = { operator: question.operator }
  currentClips.value = question.clips
  currentClipIndex.value = 1
  currentChoices.value = question.choices
  currentHistory.value = []
  showResult.value = false
  lastGuessCorrect.value = false
  questionGuessCount.value = 0
  questionStartTime.value = Date.now()
  guessText.value = ''
  audioKey.value++
  preloadAvatar(question.operator)

  nextTick(() => {
    guessInputRef.value?.focus()
  })
}

// Pre-generate the next question and preload its first clip while guessing the current one
async function preloadNextQuestion() {
  if (targetOperator.value) return
  if (inChallenge.value && challenge.value.currentQuestion >= challenge.value.totalQuestions - 1) return
  if (!currentQuestion.value) return

  const filteredOperators = getFilteredOperators()
  const exclude = inChallenge.value ? challenge.value.usedOperators : []
  const op = selectRandomOperator(filteredOperators, currentQuestion.value.operator.name, exclude)
  if (!op) return

  const epoch = preloadEpoch
  const snapshot = settingsSnapshot()
  const question = await prepareQuestion(op)

  // Discard if a new question started or settings changed while we were preparing
  if (epoch !== preloadEpoch) return
  if (snapshot !== settingsSnapshot()) return
  if (!question) return

  preloadedQuestion.value = question
  preloadSettingsSnapshot.value = snapshot

  const firstClip = question.clips[0]
  if (firstClip?.url) preloadAudio(buildVoiceUrl(firstClip.url))
  preloadAvatar(question.operator)
}

function onGuess(name) {
  if (showResult.value || loading.value || !currentQuestion.value) return
  if (questionGuessCount.value >= settings.maxGuesses) {
    finishQuestion(false, currentHistory.value.at(-1)?.name || '')
    return
  }

  const correct = name === currentQuestion.value.operator.name
  questionGuessCount.value++

  currentHistory.value.push({ name, correct })

  if (correct) {
    finishQuestion(true, name)
  } else {
    if (questionGuessCount.value >= settings.maxGuesses) {
      finishQuestion(false, name)
    } else if (questionGuessCount.value % settings.guessesPerClip === 0 && currentClipIndex.value < currentClips.value.length) {
      currentClipIndex.value++
      audioKey.value++
    }

    guessText.value = ''
  }
}

function finishQuestion(correct, guessed) {
  if (showResult.value || !currentQuestion.value) return
  lastGuessCorrect.value = correct
  showResult.value = true
  if (inChallenge.value) {
    const timeUsed = Math.round((Date.now() - questionStartTime.value) / 1000)
    const avatar = getAvatarSources(currentQuestion.value.operator)
    challenge.value = recordQuestion(challenge.value, {
      operatorName: currentQuestion.value.operator.name,
      guessed,
      correct,
      clipsUsed: currentClipIndex.value,
      language: currentClip.value?.language || '中文',
      timeUsed: `${timeUsed}s`,
      isChoiceMode: settings.inputMode === 'choice',
      avatarUrl: avatar.primary,
      avatarFallbackUrl: avatar.fallback
    })
  }
}

function nextQuestion() {
  if (inChallenge.value && challenge.value.isComplete) {
    showSummary.value = true
    return
  }
  startNewQuestion()
}

function onAudioSkip(index) {
  if (loading.value || showResult.value || index !== currentClipIndex.value - 1) return
  // 语音加载失败，自动跳到下一条
  if (currentClipIndex.value < currentClips.value.length) {
    currentClipIndex.value++
    audioKey.value++
  }
}

// 输入模式和猜测上限实时影响当前题，保持选项数与次数限制一致。
watch([() => settings.inputMode, () => settings.maxGuesses], () => {
  if (currentQuestion.value && !showResult.value && !loading.value) {
    if (questionGuessCount.value >= settings.maxGuesses) {
      finishQuestion(false, currentHistory.value.at(-1)?.name || '')
      return
    }
    const filteredOperators = getFilteredOperators()
    const numChoices = settings.inputMode === 'choice' ? settings.maxGuesses : 4
    currentChoices.value = generateChoices(currentQuestion.value.operator, filteredOperators, numChoices)
  }
})
</script>

<style scoped>
.voice-page {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  background: var(--glass);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border);
}

.topbar-inner {
  max-width: 980px;
  margin: 0 auto;
  padding: 10px clamp(16px, 4vw, 28px);
  min-height: 64px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 16px;
}

.topbar-left {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.topbar-sep {
  width: 1px;
  height: 18px;
  background: var(--border);
  flex-shrink: 0;
}

.home-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: var(--r-sm);
  background: var(--bg-white);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  text-decoration: none;
  white-space: nowrap;
  flex-shrink: 0;
  transition: transform 150ms var(--ease-out), border-color 150ms ease, color 150ms ease, background-color 150ms ease;
}

.home-link svg {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}

.home-link:active {
  transform: scale(0.96);
}

@media (hover: hover) and (pointer: fine) {
  .home-link:hover {
    border-color: var(--accent);
    color: var(--accent);
    background: var(--accent-light);
  }
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.brand-icon {
  width: 32px;
  height: 32px;
  border-radius: var(--r-sm);
  background: var(--accent-light);
  color: var(--accent);
  display: inline-grid;
  place-items: center;
  flex-shrink: 0;
}

.logo {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.top-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.mode-switch {
  display: inline-flex;
  padding: 2px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-warm);
}

.mode-btn {
  padding: 5px 11px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}

.mode-btn.active {
  background: var(--bg-white);
  color: var(--text);
}

.ctrl-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 34px;
  padding: 0 12px;
  background: var(--bg-white);
  border: 1px solid var(--border);
  border-radius: var(--r-sm);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  cursor: pointer;
  transition: transform 150ms var(--ease-out), border-color 150ms ease, color 150ms ease, background-color 150ms ease;
}

.ctrl-btn:active {
  transform: scale(0.96);
}

@media (hover: hover) and (pointer: fine) {
  .ctrl-btn:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
}

.ctrl-btn.active {
  background: var(--accent-light);
  border-color: var(--accent-line);
  color: var(--accent);
}

.theme-toggle-btn {
  width: 34px;
  height: 34px;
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

.theme-toggle-btn:active {
  transform: scale(0.95);
}

@media (hover: hover) and (pointer: fine) {
  .theme-toggle-btn:hover {
    border-color: var(--border-strong);
    color: var(--text);
  }
}

.game-board {
  flex: 1;
  width: 100%;
  max-width: 980px;
  margin: 0 auto;
  padding: clamp(20px, 4vh, 36px) clamp(16px, 4vw, 28px) 44px;
}

.workbench {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
  gap: 22px;
  align-items: start;
}

.clips-column {
  display: grid;
  gap: 12px;
}

.answer-column {
  position: sticky;
  top: 82px;
}

.loading-state {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 220px;
}

.loading-text {
  font-size: 14px;
  color: var(--text-muted);
}

.error-panel {
  max-width: 480px;
  margin: 32px auto;
  padding: 20px;
  border-radius: var(--r-lg);
  border: 1px solid rgba(220, 38, 38, 0.25);
  background: var(--red-light);
  color: var(--red);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  font-size: 14px;
}

/* 挑战设置页 */
.challenge-setup {
  max-width: 660px;
  margin: 0 auto;
}

.setup-card {
  background: var(--bg-white);
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  padding: 24px;
}

.setup-title {
  font-size: 22px;
  font-weight: 800;
  margin-bottom: 4px;
}

.setup-desc {
  color: var(--text-secondary);
  font-size: 13px;
  margin-bottom: 22px;
}

.setup-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.setup-sliders {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 18px;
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
  padding: 12px 14px;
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

.start-btn {
  width: 100%;
  margin-top: 6px;
  min-height: 46px;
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
  .start-btn:hover:not(:disabled) {
    background: var(--accent-hover);
  }
}

.start-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.start-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.setup-error {
  margin-top: 12px;
  padding: 10px 14px;
  background: var(--red-light);
  border: 1px solid rgba(220, 38, 38, 0.25);
  color: var(--red);
  border-radius: var(--r-md);
  font-size: 13px;
  font-weight: 500;
  text-align: center;
}

/* 底栏 */
.site-footer {
  margin-top: auto;
  border-top: 1px solid var(--border);
}

.footer-inner {
  max-width: 980px;
  margin: 0 auto;
  padding: 16px clamp(16px, 4vw, 28px);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 20px;
  font-size: 12px;
  color: var(--text-muted);
}

.credit a {
  color: var(--text-secondary);
  text-decoration: none;
}

@media (hover: hover) and (pointer: fine) {
  .credit a:hover {
    color: var(--accent);
    text-decoration: underline;
  }
}

.creator-links {
  display: inline-flex;
  align-items: center;
  gap: 16px;
}

.creator-links a {
  color: var(--text-secondary);
  text-decoration: none;
  padding: 4px 0;
}

@media (hover: hover) and (pointer: fine) {
  .creator-links a:hover {
    color: var(--text);
    text-decoration: underline;
  }
}

@media (max-width: 820px) {
  .workbench {
    grid-template-columns: 1fr;
    gap: 16px;
  }
  .answer-column {
    position: static;
  }
  .setup-grid,
  .setup-sliders {
    grid-template-columns: 1fr;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-link,
  .ctrl-btn,
  .theme-toggle-btn,
  .check-item,
  .start-btn {
    transition: none;
  }
  .home-link:active,
  .ctrl-btn:active,
  .theme-toggle-btn:active,
  .check-item:active,
  .start-btn:active {
    transform: none;
  }
}
</style>
