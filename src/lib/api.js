const ERRORS = {
  400: '요청 형식이 맞지 않아요. 모델 이름을 확인해 주세요.',
  401: 'API 키가 올바르지 않아요. 설정에서 다시 확인해 주세요.',
  403: '이 키로는 이 모델을 쓸 수 없어요. 모델 이름이나 키 권한을 확인해 주세요.',
  404: '모델 이름을 찾지 못했어요. 설정에서 모델 이름을 확인해 주세요.',
  429: '요청이 너무 잦거나 사용 한도에 걸렸어요. 잠시 뒤에 다시 해 보세요.',
  500: 'AI 서비스 쪽에 문제가 생겼어요. 잠시 뒤에 다시 해 보세요.',
  529: 'AI 서비스가 잠시 붐비고 있어요. 조금 뒤에 다시 해 보세요.',
}

const describe = (status, detail) =>
  ERRORS[status] ||
  `생성하지 못했어요 (${status}). ${detail ? String(detail).slice(0, 160) : ''}`

export async function generateDraft({ provider, key, model, prompt, maxTokens = 4000 }) {
  if (!key) throw new Error('설정에서 API 키를 먼저 넣어 주세요.')
  if (!model) throw new Error('모델 이름을 입력해 주세요.')

  try {
    if (provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          messages: [{ role: 'user', content: prompt }],
        }),
      })
      if (!res.ok) {
        const body = await res.text()
        throw new Error(describe(res.status, body))
      }
      const data = await res.json()
      const text = (data.content || [])
        .filter((b) => b.type === 'text')
        .map((b) => b.text)
        .join('\n')
        .trim()
      if (!text) throw new Error('응답이 비어 있어요. 다시 시도해 주세요.')
      return { text, usage: data.usage }
    }

    if (provider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.7,
        }),
      })
      if (!res.ok) {
        const body = await res.text()
        throw new Error(describe(res.status, body))
      }
      const data = await res.json()
      const text = (data.choices?.[0]?.message?.content || '').trim()
      if (!text) throw new Error('응답이 비어 있어요. 다시 시도해 주세요.')
      return { text, usage: data.usage }
    }

    throw new Error('설정에서 Claude 또는 OpenAI를 골라 주세요.')
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        '브라우저에서 API로 바로 연결하지 못했어요. 인터넷 연결을 확인하거나, 프롬프트 복사로 Claude에 붙여넣어 주세요.'
      )
    }
    throw err
  }
}

/* ------------------------------------------------------------------ */
/* 키 없이 0원으로 쓰는 무료 AI 경로 — 써니랩 Vercel(/api/review-draft)    */
/* ------------------------------------------------------------------ */

// 브라우저에서 text.pollinations.ai 를 직접 부르면 CORS·요청 거절로 실패한다.
// 써니랩 서버가 대신 불러 주고, 서버는 Vercel AI Gateway 무료 모델 → pollinations 순서로 시도한다.
export const DRAFT_API = 'https://sunnylab-site.vercel.app/api/review-draft'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const friendly = (status, data, raw) => {
  if (status === 429) {
    const sec = Number(data?.retryAfter) || 45
    return `무료 AI가 쉬는 시간이에요. ${sec}초 뒤에 다시 눌러 주세요. (같은 인터넷에서 45초에 1번만 답해요)`
  }
  if (status === 502) return data?.error || '무료 AI가 지금 답하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
  if (status === 413) return data?.error || '지시문이 너무 길어요.'
  if (status >= 500) return `무료 AI 서버에 문제가 생겼어요 (${status}). 잠시 뒤 다시 시도해 주세요.`
  const detail = data?.error || (raw ? String(raw).slice(0, 160) : '')
  return `무료 AI가 답하지 못했어요 (${status}). ${detail}`.trim()
}

async function callDraft({ prompt, maxTokens }) {
  let res
  try {
    res = await fetch(DRAFT_API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt, maxTokens }),
    })
  } catch (err) {
    const e = new Error('무료 AI 서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.')
    e.cause = err
    throw e
  }
  const raw = await res.text()
  let data = null
  try {
    data = raw ? JSON.parse(raw) : null
  } catch {
    data = null
  }
  if (!res.ok || !data?.ok || !data?.text) {
    const e = new Error(friendly(res.status, data, raw))
    e.status = res.status
    e.retryAfter = Number(data?.retryAfter) || 0
    e.detail = data
    throw e
  }
  return data
}

/**
 * 무료 AI로 원고 텍스트를 받는다.
 * - 지시문은 buildFreePrompt(짧은 판)을 쓴다. (긴 프롬프트는 무료 경로에서 잘린다)
 * - IP당 45초 제한에 걸리면(429) 한 번은 기다렸다가 다시 시도한다.
 */
export async function generateFree({ prompt, maxTokens = 3200, autoRetry = true, onWait }) {
  try {
    const data = await callDraft({ prompt, maxTokens })
    return { text: data.text, model: data.model || '무료 AI', chars: data.chars, ms: data.ms }
  } catch (err) {
    const wait = (Number(err.retryAfter) || (err.status === 429 ? 45 : 0)) + 1
    if (autoRetry && wait > 0 && wait <= 60) {
      if (onWait) onWait(wait)
      await sleep(wait * 1000)
      const data = await callDraft({ prompt, maxTokens })
      return { text: data.text, model: data.model || '무료 AI', chars: data.chars, ms: data.ms }
    }
    throw err
  }
}
