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

const stripMarks = (t) =>
  String(t || '')
    .replace(/^\s*\[(제목|본문|해시태그)\]\s*$/gm, '')
    .replace(/^\s*```.*$/gm, '')
    .trim()

// 키 없이 0원으로 바로 초안을 만드는 경로.
// 무료 AI는 한 번에 길게 못 쓰므로 '제목·해시태그 / 본문 앞쪽 / 본문 뒤쪽'으로 나눠 받아 합친다.
export async function generateFree({ prompt }) {
  try {
    const refHint =
      '레퍼런스에 나온 시설·구성 정보(보드게임, 넷플릭스, 냉장고, 배달 가능 등)가 있으면 "다른 후기에서는 ~라고 소개돼요. 방문해서 직접 확인해 볼게요"처럼 출처를 밝히고 약하게 2~3곳에 활용해 줘. "확인되지 않았어요" 같은 문장은 반복하지 마.'

    const meta = await callFree([
      {
        role: 'user',
        content:
          prompt +
          '\n\n[이번 요청] 본문은 쓰지 말고 아래 형식으로만 답해 줘.\n[제목]\n(제목 한 줄)\n\n[해시태그]\n(한 줄)',
      },
    ])

    const part1 = stripMarks(
      await callFree([
        {
          role: 'user',
          content:
            prompt +
            '\n\n[이번 요청] 전체 글의 앞쪽 절반만 써 줘: 공정위 문구, 도입 문단, 소제목 2~3개까지. 제목·해시태그·매장 정보 블록·마무리 인사는 쓰지 마. 공백 제외 800자 이상. ' +
            refHint +
            ' 설명 없이 본문 텍스트만 답해 줘.',
        },
      ])
    )
    if (!part1) throw new Error('응답이 비어 있어요. 다시 시도해 주세요.')

    let part2 = ''
    try {
      part2 = stripMarks(
        await callFree([
          {
            role: 'user',
            content:
              prompt +
              '\n\n[이번 요청] 아래는 이미 쓴 앞쪽 절반이에요(내용 반복 금지). 그 바로 뒤에 이어서 나머지 소제목들, 매장 정보 블록, 게시 전 확인 문장, 마지막 "확인 필요: …" 줄까지 써 줘. 제목·해시태그는 쓰지 마. 공백 제외 800자 이상. ' +
              refHint +
              ' 설명 없이 본문 텍스트만 답해 줘.\n\n앞쪽 절반:\n"""\n' +
              part1.slice(-1800) +
              '\n"""',
          },
        ])
      )
    } catch (e) {
      part2 = ''
    }

    const text = [meta.includes('[제목]') ? meta.split(/\[해시태그\]/)[0] : '[제목]\n' + meta.split('\n')[0], '[본문]\n' + part1 + (part2 ? '\n\n' + part2 : ''), '[해시태그]' + (meta.split(/\[해시태그\]/)[1] || '\n')].join('\n\n')
    return { text }
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error('무료 AI에 연결하지 못했어요. 인터넷을 확인하거나 프롬프트 복사를 써 주세요.')
    }
    throw err
  }
}
