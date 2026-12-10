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

// 무료 AI는 'IP당 45초에 답변 1개' 제한이 있어서, 한도에 걸리면 기다렸다가 다시 시도한다.
async function callFree(messages) {
  let res
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await fetch(FREE_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'openai', messages }),
    })
    if (res.ok || ![402, 429, 500, 502, 503, 504].includes(res.status)) break
    await new Promise((r) => setTimeout(r, 46000))
  }
  if (!res.ok) throw new Error('무료 AI가 잠시 바빠요 (' + res.status + '). 1분 뒤에 다시 눌러 주세요.')
  const data = await res.json()
  return String(data.choices?.[0]?.message?.content || '').trim()
}

const clean = (t, marks) =>
  String(t || '')
    .replace(new RegExp('^\\s*\\[(' + marks + ')\\]\\s*$', 'gm'), '')
    .replace(/^\s*```.*$/gm, '')
    .trim()

// 키 없이 0원으로 바로 초안을 만드는 경로.
// 무료 AI는 한 번에 길게 못 쓰므로 '제목+본문 앞쪽 / 본문 뒤쪽+해시태그' 2번으로 나눠 받아 합친다.
export async function generateFree({ prompt, mode }) {
  const promo = mode === 'promo'
  try {
    const refHint = promo
      ? '반드시 홍보 글 규칙을 따라 사장님·원장님 1인칭으로 써 줘. 공정위·체험단·배너 문구는 넣지 말고, 근거 없는 구체 경험 문장 끝에는 " (확인)"을 붙여 줘. "확인되지 않았어요" 같은 문장은 반복하지 마.'
      : '반드시 "후기 모드" 규칙을 따라 1인칭 방문 체험담으로 써 줘. 레퍼런스에 나온 시설·구성·흐름을 뼈대로 쓰되 문장은 베끼지 말고, 근거 없는 구체 경험 문장 끝에는 " (확인)"을 붙여 줘. "확인되지 않았어요" 같은 문장은 반복하지 마.'

    const partA = clean(
      await callFree([
        {
          role: 'user',
          content:
            prompt +
            `\n\n[이번 요청] 먼저 [제목]을 한 줄로 쓰고, 이어서 [본문]의 앞쪽 절반만 써 줘: ${
              promo ? '인사·도입 문단' : '공정위 문구, 도입 문단'
            }, 소제목 2~3개까지. 해시태그·안내 블록·마무리 인사는 쓰지 마. 본문은 공백 제외 900자 이상. ` +
            refHint +
            '\n형식:\n[제목]\n(한 줄)\n\n[본문]\n(앞쪽 절반)',
        },
      ]),
      '해시태그'
    )
    if (!partA) throw new Error('응답이 비어 있어요. 다시 시도해 주세요.')
    const bodyA = partA.split(/\[본문\]/)[1] || partA

    let partB = ''
    try {
      partB = clean(
        await callFree([
          {
            role: 'user',
            content:
              prompt +
              `\n\n[이번 요청] 아래는 이미 쓴 본문 앞쪽 절반이에요(내용 반복 금지). 그 바로 뒤에 이어서 나머지 소제목들, ${
                promo ? '이용 안내 블록' : '매장 정보 블록'
              }만 쓰고(마지막 소제목은 '다녀온 소감'으로 닫기, 소제목은 2개까지), 그 다음 [해시태그] 한 줄, 마지막으로 "확인 필요: …" 한 줄을 써 줘. 제목은 쓰지 마. 이어 쓰는 본문은 공백 제외 900자 안팎. 앞에서 이미 쓴 이야기(샴푸 느낌, 결제 이유 등)는 다시 쓰지 말고, 예약 안내·게시 전 확인·사진 장수 안내·[매장 정보] 블록은 쓰지 마. ` +
              refHint +
              '\n\n앞쪽 절반:\n"""\n' +
              bodyA.slice(-1800) +
              '\n"""',
          },
        ]),
        '제목|본문'
      )
    } catch (e) {
      partB = ''
    }
    const text = partA + (partB ? '\n\n' + partB : '')
    return { text }
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error('무료 AI에 연결하지 못했어요. 인터넷을 확인하거나 프롬프트 복사를 써 주세요.')
    }
    throw err
  }
}
