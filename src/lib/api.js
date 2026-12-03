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

const FREE_URL = 'https://text.pollinations.ai/openai'
const countChars = (t) => String(t || '').replace(/\s/g, '').length

async function callFree(messages) {
  let res
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await fetch(FREE_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'openai', messages }),
    })
    if (res.ok || ![402, 429, 500, 502, 503, 504].includes(res.status)) break
    await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)))
  }
  if (!res.ok) throw new Error('무료 AI가 잠시 바빠요 (' + res.status + '). 잠시 뒤에 다시 눌러 주세요.')
  const data = await res.json()
  return String(data.choices?.[0]?.message?.content || '').trim()
}

// 키 없이 0원으로 바로 초안을 만드는 경로. 글자 수가 모자라면 한 번 더 늘려 달라고 요청한다.
export async function generateFree({ prompt, minChars = 1300 }) {
  try {
    let text = await callFree([{ role: 'user', content: prompt }])
    if (!text) throw new Error('응답이 비어 있어요. 다시 시도해 주세요.')
    // 응답이 중간에 끊겼으면(해시태그 칸이 없으면) 이어서 마저 쓰게 한다 (최대 2번)
    for (let i = 0; i < 2 && !/\[?\s*해시태그\s*\]?\s*\n?\s*#/.test(text); i++) {
      let rest = ''
      try {
        rest = await callFree([
          {
            role: 'user',
            content:
              '네이버 블로그 초안이 중간에 끊겼어요. 아래는 끊기기 직전까지의 내용입니다. 끊긴 바로 다음부터 이어서 마저 써 주세요. 앞부분은 절대 반복하지 말고, 매장 정보 블록을 끝낸 뒤 다음 형식으로 마무리해 주세요.\n\n[해시태그]\n(한 줄, #태그들)\n\n확인 필요: …\n\n끊기기 직전 내용:\n"""\n' + text.slice(-1500) + '\n"""',
          },
        ])
      } catch (e) {
        rest = ''
      }
      if (!rest) break
      text = text + '\n' + rest
    }
    if (countChars(text) < minChars) {
      let more = ''
      try {
        more = await callFree([
        { role: 'user', content: prompt },
        { role: 'assistant', content: text },
        {
          role: 'user',
          content:
            '본문이 공백 제외 ' + minChars + '자보다 짧아요. 같은 형식([제목]/[본문]/[해시태그])을 그대로 지키고, 소제목별 설명과 정보를 더 풍부하게 늘려서 공백 제외 ' + (minChars + 200) + '자 이상이 되도록 전체를 다시 써 주세요. 겪지 않은 경험은 여전히 만들지 마세요.',
        },
      ])
      } catch (e) {
        more = ''
      }
      if (countChars(more) > countChars(text) && /해시태그/.test(more)) text = more
    }
    return { text }
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error('무료 AI에 연결하지 못했어요. 인터넷을 확인하거나 프롬프트 복사를 써 주세요.')
    }
    throw err
  }
}
