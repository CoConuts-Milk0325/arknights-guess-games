import MD5 from 'md5'

export const R2_MEDIA_ENDPOINT = 'https://assets.coconutsmilk.top'
export const PRTS_MEDIA_ENDPOINT = 'https://media.prts.wiki'

export function getAvatarFilename(operator) {
  const name = operator?.name
  const rarity = operator?.rarity
  if (!name) return ''
  return parseInt(rarity) >= 3
    ? `头像_${name}_2.png`
    : `头像_${name}.png`
}

export function getPrtsAvatarUrl(operator) {
  const filename = getAvatarFilename(operator)
  if (!filename) return ''
  const md5 = MD5(filename)
  return `${PRTS_MEDIA_ENDPOINT}/${md5[0]}/${md5.slice(0, 2)}/${encodeURIComponent(filename)}`
}

export function getAvatarSources(operator) {
  const filename = getAvatarFilename(operator)
  if (!filename) return { primary: '', fallback: '' }
  const md5 = MD5(filename)
  return {
    primary: `${R2_MEDIA_ENDPOINT}/avatar/${md5}.webp`,
    fallback: `${PRTS_MEDIA_ENDPOINT}/${md5[0]}/${md5.slice(0, 2)}/${encodeURIComponent(filename)}`
  }
}

export function getAvatarUrl(operator) {
  return getAvatarSources(operator).primary
}

const AVATAR_PRELOAD_CACHE_LIMIT = 16
const preloadedAvatarCache = new Map()

export function preloadAvatar(operator) {
  if (typeof Image === 'undefined' || !operator?.name) return
  const { primary, fallback } = getAvatarSources(operator)
  const cacheKey = primary || fallback
  if (!cacheKey || preloadedAvatarCache.has(cacheKey)) return

  const img = new Image()
  img.decoding = 'async'
  if (primary) {
    img.onerror = () => {
      img.onerror = null
      if (!fallback || img.src === fallback) return
      img.crossOrigin = null
      if (typeof img.removeAttribute === 'function') img.removeAttribute('crossorigin')
      img.src = fallback
    }
    img.crossOrigin = 'anonymous'
    img.src = primary
  } else {
    img.src = fallback
  }

  preloadedAvatarCache.set(cacheKey, img)
  if (preloadedAvatarCache.size > AVATAR_PRELOAD_CACHE_LIMIT) {
    const oldestKey = preloadedAvatarCache.keys().next().value
    preloadedAvatarCache.delete(oldestKey)
  }
}

export function selectRandomOperator(operators, lastName = null, exclude = []) {
  if (!operators.length) return null

  let pool = operators
  if (exclude.length) {
    const excluded = new Set(exclude)
    const filtered = operators.filter(op => !excluded.has(op.name))
    if (!filtered.length) return null
    pool = filtered
  }

  // Try to avoid consecutive same operator
  if (lastName && pool.length > 1) {
    const filtered = pool.filter(op => op.name !== lastName)
    if (filtered.length > 0) {
      return filtered[Math.floor(Math.random() * filtered.length)]
    }
  }

  return pool[Math.floor(Math.random() * pool.length)]
}

export function getVoiceClips(operatorName, voiceMapping, settings) {
  const voices = voiceMapping[operatorName]
  if (!voices) return []

  const { languages, voiceTypes } = settings
  const clips = []

  const availableLanguages = Object.keys(voices).filter(lang => {
    if (Object.keys(voices).length === 1) return true
    return languages.includes(lang)
  })

  for (const lang of availableLanguages) {
    const types = Object.keys(voices[lang])
    const filteredTypes = voiceTypes.length > 0
      ? types.filter(t => voiceTypes.includes(t) || voiceTypes.includes(t.replace(/（皮肤）$/, '')))
      : types

    for (const type of filteredTypes) {
      for (const entry of voices[lang][type]) {
        // Support both old format (string) and new format (object with url and text)
        const url = typeof entry === 'string' ? entry : entry.url
        const text = typeof entry === 'string' ? '' : (entry.text || '')
        const alt = typeof entry === 'string' ? '' : (entry.alt || '')
        clips.push({ language: lang, type, url, text, alt })
      }
    }
  }

  return shuffleArray(clips)
}

function shuffleArray(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function generateChoices(correctOperator, operators, numChoices = 4) {
  const others = operators.filter(op => op.name !== correctOperator.name)
  const shuffled = shuffleArray(others)
  const wrongCount = Math.max(1, numChoices - 1)
  const wrongOptions = shuffled.slice(0, wrongCount)

  const options = [correctOperator, ...wrongOptions]
  return shuffleArray(options)
}

export function calculateScore(clipsUsed, isChoiceMode) {
  let score = 100

  if (clipsUsed === 1) score += 50
  else if (clipsUsed === 2) score += 30
  else if (clipsUsed === 3) score += 10

  if (isChoiceMode) {
    score = 100
  }

  return score
}
