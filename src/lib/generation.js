import { useCallback, useState } from 'react'
import { useApp } from '../context.js'
import { generateDraft, generateFree } from './api.js'
import { buildPrompt, splitDraft } from './prompt.js'
import { lengthChars } from './length.js'

// AI 결과 정리: 본문에 섞인 '게시 전 확인'·중복 매장 정보 블록을 지우고, 앞 내용과 거의 같은 소제목 구간을 덜어 낸다.
function tidyAiBody(input) {
  let t = String(input || '').replace(/물물회/g, '물회')
  // 공정위 문구의 제공 내역에서 가격·합계 같은 안내문 찌꺼기를 걷어 낸다.
  t = t.replace(/^(이 포스팅은 .+?에서 )(.+?)(?:을\(를\)|을|를) 제공받아 작성했습니다\.?/m, (m, head, prov) => {
    const items = prov
      .replace(/\d[\d,]*\s*원/g, ' ')
      .replace(/합\s*\S*\s*이용권/g, ' ')
      .replace(/음료\s*(\d+)\s*(개)?/g, '음료$1개')
      .split(/[\s,+·]+/)
      .filter(Boolean)
    const last = items[items.length - 1] || ''
    const code = last.charCodeAt(last.length - 1) - 0xac00
    const jo = code >= 0 && code < 11172 && code % 28 !== 0 ? '을' : '를'
    const fixed = items.map((x) => x.replace(/^음료(\d+)개$/, '음료 $1개'))
    return head + fixed.join(', ') + jo + ' 제공받아 작성했습니다.'
  })
  t = t.replace(/\n[ \t]*(\[구분선\][ \t]*\n)?[ \t]*■[^\n]*게시 전 확인[\s\S]*?(?=\n[ \t]*\[구분선\]|\n[ \t]*\[해시태그\]|\n[ \t]*확인 필요\s*:|$)/, '\n')
  t = t.replace(/\n[ \t]*\[매장 정보\][\s\S]*?(?=\n[ \t]*\[해시태그\]|\n[ \t]*확인 필요\s*:|$)/, '\n')
  // 문단 끝이 조사로 끊긴 미완성 줄("맛과 식감에 대한 자세한 평가는")은 지운다.
  {
    const ls0 = t.split('\n')
    t = ls0
      .filter((l, i) => {
        const next = ls0[i + 1]
        const endOfPara = next === undefined || next.trim() === ''
        if (!endOfPara) return true
        const s = l.trim()
        if (s.length < 6 || /^[\[■#(\-]/.test(s) || /^[\p{Extended_Pictographic}]/u.test(s)) return true
        return !/[은는이가을를의에와과도]$/.test(s)
      })
      .join('\n')
  }
  const tagAt = t.search(/\n[ \t]*\[해시태그\]/)
  const head = tagAt >= 0 ? t.slice(0, tagAt) : t
  const tail = tagAt >= 0 ? t.slice(tagAt) : ''
  const chunks = head.split(/\n[ \t]*\[구분선\][ \t]*(?=\n)/)
  const grams = (s) => {
    const x = s.split('\n').filter((l) => !/^\s*(\[|사진\s*:|[🏠📍☎️⏰🔒🅿️📌💰])/u.test(l)).join('').replace(/\s/g, '')
    const set = new Set()
    for (let i = 0; i + 3 <= x.length; i += 1) set.add(x.slice(i, i + 3))
    return set
  }
  const seen = []
  const kept = chunks.filter((c, i) => {
    if (i < 2) { seen.push(grams(c)); return true }
    const g = grams(c)
    const dup = seen.some((o) => {
      let hit = 0
      g.forEach((k) => { if (o.has(k)) hit += 1 })
      return g.size > 30 && hit / g.size > 0.3
    })
    if (!dup) seen.push(g)
    return !dup
  })
  return kept.join('\n[구분선]\n').replace(/\n{3,}/g, '\n\n') + tail
}

// 1단계 '바로 만들기'와 2단계 '다시 쓰기'가 같은 규칙으로 초안을 담도록 모아 둔다.
export function useGeneration() {
  const { campaign, state, patch, showToast } = useApp()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const settings = state.settings || {}
  const provider = settings.provider
  const key = provider === 'anthropic' ? settings.anthropicKey : settings.openaiKey
  const model = provider === 'anthropic' ? settings.anthropicModel : settings.openaiModel
  const canGenerate = provider !== 'none' && Boolean(key)

  // AI 결과를 제목·본문·해시태그(+부가 산출물)로 나눠 담는다.
  const apply = useCallback(
    (text, { goComplete = true } = {}) => {
      // 작성 과정 설명·사진 교체 안내처럼 글에 남으면 안 되는 줄은 지우고, 줄 끝 공백을 정리한다.
      const META = /주세요\.?$|가려\s*주세요|적지(는)?\s*않|본문에는 적지|확인하지 못해|영업시간으로 적지|않을게요|직접 겪은 일이 아니|메모에 (남기지|없)|덧붙이지|다듬을 부분/
      text = String(text || '')
        .split('\n')
        .map((l) => l.replace(/[ \t]+$/, ''))
        .filter((l) => !(/^\s*사진\s*:/.test(l) && META.test(l)) && !(META.test(l) && !/^\s*\[/.test(l) && /적지|못해|영업시간으로|않을게요|겪은 일이|메모에|덧붙이지|다듬을 부분/.test(l)))
        .join('\n')
      text = tidyAiBody(text)
      const parts = splitDraft(text)
      if (!parts.body && !parts.title) {
        showToast('나눌 내용이 없어요. 결과를 붙여넣어 주세요.')
        return false
      }
      patch((c) => ({
        draft: {
          ...c.draft,
          title: parts.title || c.draft.title,
          body: parts.body || c.draft.body,
          hashtags: parts.hashtags || c.draft.hashtags,
          titleCandidates: parts.titleCandidates?.length ? parts.titleCandidates : c.draft.titleCandidates,
        },
        extras: {
          receipt: parts.receipt || c.extras.receipt,
          clip: parts.clip || c.extras.clip,
          caption: parts.caption || c.extras.caption,
          thread: parts.thread || c.extras.thread,
          tips: parts.tips || c.extras.tips,
          postCheck: parts.postCheck || c.extras.postCheck,
          checkList: parts.checkList || c.extras.checkList || '',
        },
        ...(goComplete ? { step: 2 } : {}),
      }))
      return true
    },
    [patch, showToast]
  )

  const generate = useCallback(
    async (promptOverride, { goComplete = true } = {}) => {
      setError('')
      setLoading(true)
      try {
        const usePrompt =
          typeof promptOverride === 'string'
            ? promptOverride
            : buildPrompt({ campaign, settings: state.settings, voice: state.voice })
        const minChars = Math.max(
          Number(campaign.conditions?.minChars) || 0,
          campaign.mode === 'promo' ? 1200 : lengthChars(campaign.length)
        )
        const { text } = canGenerate
          ? await generateDraft({ provider, key, model, prompt: usePrompt })
          : await generateFree({ prompt: usePrompt, mode: campaign.mode, minChars })
        const ok = apply(text, { goComplete })
        if (ok) showToast('초안을 만들었어요. 2단계에서 검수하고 썸네일까지 마무리하세요.')
        return ok
      } catch (err) {
        setError(err.message || '생성하지 못했어요.')
        return false
      } finally {
        setLoading(false)
      }
    },
    [campaign, state.settings, state.voice, canGenerate, provider, key, model, apply, showToast]
  )

  return { loading, error, setError, canGenerate, provider, model, generate, apply }
}
