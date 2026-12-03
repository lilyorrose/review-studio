// 음성 입력(Web Speech API) 도우미
// - window.SpeechRecognition || window.webkitSpeechRecognition
// - 한국어(ko-KR), 연속 인식(continuous), 중간 결과(interimResults)
// - 확정된 말은 기존 메모 '뒤에' 안전하게 이어 붙인다(덮어쓰지 않음)

const FINAL_PUNCT = /[.!?。？！]$/

export function getRecognitionCtor() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

export function isDictationSupported() {
  return Boolean(getRecognitionCtor())
}

/**
 * 기존 메모(base) 뒤에 인식된 말(text)을 붙인다.
 * - base가 비어 있으면 text만
 * - base가 문장부호로 끝나면 줄바꿈, 아니면 공백 한 칸으로 이어 붙임
 * - 앞에 쓴 글은 절대 지우지 않는다.
 */
export function appendDictation(base, text) {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!clean) return String(base || '')

  const prev = String(base || '')
  if (!prev.trim()) return clean
  if (/\n[ \t]*$/.test(prev)) return prev + clean
  if (FINAL_PUNCT.test(prev.trimEnd())) return `${prev.trimEnd()}\n${clean}`
  return `${prev.replace(/[ \t]+$/, '')} ${clean}`
}

export const UNSUPPORTED_NOTICE =
  '이 브라우저에서는 직접 마이크 버튼이 지원되지 않아요. 크롬으로 열거나 키보드의 마이크 버튼을 이용해 주세요.'

export const SPEECH_ERROR_NOTICES = {
  'not-allowed':
    '마이크 사용이 막혀 있어요. 주소창 왼쪽 자물쇠(사이트 설정)에서 마이크를 "허용"으로 바꾼 뒤 다시 눌러 주세요.',
  'service-not-allowed':
    '이 브라우저에서 음성 인식을 막아 두었어요. 크롬으로 열어서 다시 시도해 주세요.',
  'audio-capture': '마이크를 찾지 못했어요. 마이크나 이어폰이 잘 연결됐는지 확인해 주세요.',
  'no-speech': '목소리가 잘 안 들렸어요. 마이크 가까이에서 다시 말해 주세요.',
  network: '음성 인식 서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.',
  aborted: '',
  'bad-grammar': '',
  'language-not-supported': '이 브라우저에서는 한국어 음성 인식을 쓸 수 없어요. 크롬으로 열어 주세요.',
}

export function speechErrorMessage(code) {
  if (!code) return '음성으로 듣지 못했어요. 잠시 뒤 다시 눌러 주세요.'
  return SPEECH_ERROR_NOTICES[code] ?? '음성으로 듣지 못했어요. 잠시 뒤 다시 눌러 주세요.'
}
