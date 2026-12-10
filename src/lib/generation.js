import { useCallback, useState } from 'react'
import { useApp } from '../context.js'
import { generateDraft, generateFree } from './api.js'
import { buildPrompt, splitDraft } from './prompt.js'
import { lengthChars } from './length.js'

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
      const META = /(교체해|배치해|골라|확인해)\s*주세요\.?$|적지 않았어요|적지 않을게요|본문에는 적지|확인하지 못해|영업시간으로 적지/
      text = String(text || '')
        .split('\n')
        .map((l) => l.replace(/[ \t]+$/, ''))
        .filter((l) => !(/^\s*사진\s*:/.test(l) && META.test(l)) && !(META.test(l) && !/^\s*\[/.test(l) && /적지|못해|영업시간으로/.test(l)))
        .join('\n')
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
