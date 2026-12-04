import React, { useState } from 'react'
import { useApp } from '../context.js'
import { generateDraft, generateFree } from '../lib/api.js'
import { buildPrompt, splitDraft } from '../lib/prompt.js'
import {
  INDUSTRIES,
  industryLabel,
  industryPhotoTemplate,
  REFERENCE_STYLES,
  referenceStyle,
  isPohangStyle,
} from '../lib/templates.js'
import { Badge, Icon, Seg } from '../ui.jsx'
import { DictationStatus, MicButton, useMemoDictation } from './VoiceMemo.jsx'

const INTERVIEW = {
  party: [
    '누구랑, 몇 명이서, 어떤 날(생일·모임·촬영 등)에 갔어요?',
    '들어갔을 때 첫인상은 어땠어요? (공간 크기·분위기·청결)',
    '4시간 동안 뭘 하면서 놀았어요?',
    '제일 좋았던 점 하나와 아쉬웠던 점 하나를 말해 주세요.',
    '찾아가는 길·주차는 어땠어요? 그리고 누구한테 추천하고 싶어요?',
  ],
  food: [
    '누구랑, 언제 갔고 몇 시쯤이었어요?',
    '시킨 메뉴와 제일 맛있었던 메뉴는 뭐예요?',
    '가게 분위기와 자리는 어땠어요?',
    '아쉬웠던 점이나 알아두면 좋은 점이 있나요?',
    '다시 간다면 뭘 먹고 싶고, 누구한테 추천하고 싶어요?',
  ],
  beauty: [
    '어떤 시술·서비스를 받았어요? 얼마나 걸렸어요?',
    '상담 과정과 원장님(선생님) 응대는 어땠어요?',
    '받는 동안 편했던 점이나 불편했던 점이 있나요?',
    '결과물은 마음에 들었어요? 어떤 점이 좋았어요?',
    '어떤 분께 추천하고 싶어요?',
  ],
  product: [
    '언제부터 써 봤고, 어디에 썼어요?',
    '받자마자 첫인상은 어땠어요? (포장·크기·냄새 등)',
    '써 보니 좋았던 점 하나는?',
    '아쉬웠던 점이나 주의할 점은?',
    '어떤 분께 추천하고 싶어요?',
  ],
}

// 초안의 [사진]/[동영상] 자리에 올린 파일을 순서대로 고르게 나눠 넣어 보여 준다. (확인) 표시는 노란색으로 강조.
function DraftView({ body, media }) {
  const lines = String(body || '').split('\n')
  const photoIdx = []
  const videoIdx = []
  lines.forEach((l, i) => {
    if (/^\s*\[사진\]/.test(l)) photoIdx.push(i)
    else if (/^\s*\[동영상\]/.test(l)) videoIdx.push(i)
  })
  const images = media.filter((m) => m.type === 'image')
  const videos = media.filter((m) => m.type === 'video')
  const share = (list, slots) => {
    const map = {}
    const M = slots.length
    if (!M) return map
    slots.forEach((lineNo, k) => {
      const from = Math.floor((k * list.length) / M)
      const to = Math.floor(((k + 1) * list.length) / M)
      map[lineNo] = list.slice(from, to)
    })
    return map
  }
  const photoMap = share(images, photoIdx)
  const videoSlots = videoIdx.length ? videoIdx : photoIdx.slice(0, 1)
  const videoMap = share(videos, videoSlots)
  const mark = (text) =>
    text.split(/(\(확인\))/g).map((part, i) =>
      part === '(확인)' ? (
        <mark key={i} className="rounded bg-[#fff3bf] px-1 text-[11px] font-bold text-[#8f6623]">
          확인
        </mark>
      ) : (
        <React.Fragment key={i}>{part}</React.Fragment>
      )
    )
  const mediaEl = (m) =>
    m.type === 'video' ? (
      <video key={m.url} src={m.url} controls className="my-1 max-h-[320px] rounded-lg" />
    ) : (
      <img key={m.url} src={m.url} alt={m.name} className="my-1 max-h-[320px] rounded-lg object-contain" />
    )
  return (
    <div className="text-[13px] leading-relaxed text-[#333d4b]">
      {lines.map((l, i) => {
        const isSlot = photoIdx.includes(i) || videoIdx.includes(i)
        const vids = (videoMap[i] || [])
        const imgs = photoMap[i] || []
        if (isSlot) {
          return (
            <div key={i} className="my-2 text-center">
              {vids.map(mediaEl)}
              {imgs.map(mediaEl)}
              {!vids.length && !imgs.length && (
                <div className="mx-auto my-1 rounded-lg border border-dashed border-[#d1d6db] bg-white px-3 py-2 text-[11.5px] text-[#8b95a1]">
                  {l}
                </div>
              )}
              {(vids.length > 0 || imgs.length > 0) && (
                <p className="text-[11px] text-[#8b95a1]">{l.replace(/^\s*\[(사진|동영상)\]\s*/, '')}</p>
              )}
            </div>
          )
        }
        return (
          <div key={i} className="min-h-[1.2em] whitespace-pre-wrap">
            {mark(l)}
          </div>
        )
      })}
    </div>
  )
}

const SCOPE_OPTIONS = [
  {
    value: 'blog',
    title: '블로그 글만',
    desc: '조건에 맞는 블로그 초안 하나',
    items: ['제목 후보 3개', '본문 (소제목·사진 자리 포함)', '필수 해시태그'],
  },
  {
    value: 'bundle',
    title: '원샷 풀세트',
    desc: '한 번에 네 가지를 받아요',
    items: ['블로그 초안', '네이버 영수증 리뷰', '클립 자막 3줄', '인스타·스레드 캡션'],
  },
]

export default function Step2() {
  const {
    campaign,
    patch,
    promptText,
    state,
    copy,
    openClaude,
    openChatGPT,
    showToast,
    go,
  } = useApp()
  const [paste, setPaste] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const dictation = useMemoDictation()
  const settings = state.settings
  const provider = settings.provider
  const key = provider === 'anthropic' ? settings.anthropicKey : settings.openaiKey
  const model = provider === 'anthropic' ? settings.anthropicModel : settings.openaiModel
  const canGenerate = provider !== 'none' && Boolean(key)

  const [answers, setAnswers] = useState({})
  const [media, setMedia] = useState([])
  const addFiles = (fileList) => {
    const picked = Array.from(fileList || [])
      .filter((f) => /^(image|video)\//.test(f.type))
      .sort((a, b) => a.lastModified - b.lastModified || a.name.localeCompare(b.name))
      .map((f) => ({
        url: URL.createObjectURL(f),
        type: f.type.startsWith('video') ? 'video' : 'image',
        name: f.name,
      }))
    if (!picked.length) {
      showToast('사진이나 동영상 파일을 고르세요.')
      return
    }
    setMedia((prev) => [...prev, ...picked])
    showToast(`${picked.length}개를 올렸어요. 초안 자리에 순서대로 넣었어요.`)
  }
  const questions = INTERVIEW[campaign.industry] || INTERVIEW.product
  const style = referenceStyle(campaign.tone?.referenceStyle)
  const ph = isPohangStyle(style.id)
  const draftChars = (campaign.draft?.body || '').replace(/\s/g, '').length

  const applyText = (text, silent = false, goPreview = true) => {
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
        titleCandidates: parts.titleCandidates?.length
          ? parts.titleCandidates
          : c.draft.titleCandidates,
      },
      extras: {
        receipt: parts.receipt || c.extras.receipt,
        clip: parts.clip || c.extras.clip,
        caption: parts.caption || c.extras.caption,
        thread: parts.thread || c.extras.thread,
      },
      ...(goPreview ? { step: 3 } : {}),
    }))
    if (!silent) showToast('제목·본문·해시태그로 나눠 담았어요.')
    return true
  }

  const runGenerate = async (promptOverride) => {
    setError('')
    setLoading(true)
    try {
      const usePrompt = typeof promptOverride === 'string' ? promptOverride : promptText
      const minChars = Math.max(Number(campaign.conditions.minChars) || 0, 1300)
      const { text } = canGenerate
        ? await generateDraft({ provider, key, model, prompt: usePrompt })
        : await generateFree({ prompt: usePrompt, minChars })
      const ok = applyText(text, true, false)
      if (ok) showToast('초안을 만들었어요. 아래에서 확인하고 질문에 답해 보세요.')
    } catch (err) {
      setError(err.message || '생성하지 못했어요.')
    } finally {
      setLoading(false)
    }
  }

  const reviseWithAnswers = async () => {
    const filled = questions
      .map((q, i) => (answers[i] && answers[i].trim() ? `- ${q} → ${answers[i].trim()}` : ''))
      .filter(Boolean)
    if (!filled.length) {
      showToast('답을 한 줄이라도 적어 주세요.')
      return
    }
    const newMemo = [campaign.memo?.trim(), ...filled].filter(Boolean).join('\n')
    patch({ memo: newMemo })
    const next = buildPrompt({
      campaign: { ...campaign, memo: newMemo },
      settings: state.settings,
      voice: state.voice,
    })
    await runGenerate(next)
  }

  const included = [
    { label: '캠페인 조건·안내문', ok: Boolean(campaign.noticeText && campaign.conditions.keywords?.length) },
    { label: '업체 기본 정보', ok: Boolean(campaign.business.name) },
    { label: '내 방문 메모', ok: Boolean(campaign.memo) },
    { label: '필수 해시태그', ok: Boolean(campaign.conditions.hashtags?.length) },
    { label: `${style.label} 글쓰기 규칙`, ok: true },
    { label: `사진 ${industryPhotoTemplate(campaign.industry).length}컷 템플릿`, ok: true },
    { label: '내 말투 참고 글', ok: Boolean(state.voice.samples) },
    { label: '[확인 필요] 규칙', ok: true },
  ]

  const extras = campaign.extras || {}

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_324px]">
      <div className="space-y-3">
        <section className="card border-[#3182f6] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-bold text-[#191f28]">바로 초안 만들기</h2>
              <p className="hint mt-0.5">
                조건만으로 바로 써 드려요. 키도 비용도 필요 없어요. 방문 메모가 없으면 경험 부분은 비워 두고, 아래 질문으로 채워요.
              </p>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => runGenerate()} disabled={loading}>
              {loading ? '초안 쓰는 중… (1~2분 걸려요, 창을 닫지 마세요)' : campaign.draft?.body ? '초안 다시 만들기' : '초안 바로 만들기'}
            </button>
          </div>
          <div className="mt-3 rounded-xl border border-[#e5e8eb] bg-[#fbfcfd] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[12.5px] font-semibold text-[#4e5968]">글쓰기 스타일</p>
              <Badge tone={ph ? 'brand' : 'gray'}>
                {ph ? 'ph_theflower 형식으로 써요' : '기본 형식으로 써요'}
              </Badge>
            </div>
            <div className="mt-2">
              <Seg
                options={REFERENCE_STYLES.map((r) => ({ value: r.id, label: r.label }))}
                value={style.id}
                onChange={(v) => patch((c) => ({ tone: { ...c.tone, referenceStyle: v } }))}
                size="sm"
              />
            </div>
            <p className="hint mt-1.5">{style.desc}</p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {style.points.map((t) => (
                <span key={t} className="chip">
                  {t}
                </span>
              ))}
            </div>
          </div>

          <label className="mt-3 block text-[12.5px] font-semibold text-[#4e5968]">
            다른 블로그 상위 노출 글 (선택)
          </label>
          <textarea
            className="input mt-1 min-h-[90px] resize-y text-[12.5px] leading-relaxed"
            placeholder="같은 키워드로 상위에 노출되는 다른 블로그 글의 제목·소제목·본문 일부를 붙여넣으면, 구성과 다루는 정보만 참고해요. 문장은 따라 쓰지 않아요."
            value={campaign.references || ''}
            onChange={(e) => patch({ references: e.target.value })}
          />
          <label className="mt-3 block text-[12.5px] font-semibold text-[#4e5968]">
            내 최근 체험단 글 2개 (말투·구성 기준, 선택)
          </label>
          <textarea
            className="input mt-1 min-h-[90px] resize-y text-[12.5px] leading-relaxed"
            placeholder="내가 쓴 최근 체험단 글 본문을 붙여넣으면 그 말투·소제목 형식·구성을 따라 써요. 업체·메뉴·가격 같은 사실은 가져오지 않아요."
            value={campaign.myRefs || ''}
            onChange={(e) => patch({ myRefs: e.target.value })}
          />
          <label className="mt-3 block text-[12.5px] font-semibold text-[#4e5968]">
            사진·동영상 올리기 (내 PC / MYBOX 동기화 폴더)
          </label>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <input
              type="file"
              multiple
              accept="image/*,video/*"
              className="text-[12px]"
              onChange={(e) => addFiles(e.target.files)}
            />
            {media.length > 0 && (
              <>
                <Badge tone="ok">
                  사진 {media.filter((m) => m.type === 'image').length} · 동영상 {media.filter((m) => m.type === 'video').length}
                </Badge>
                <button type="button" className="btn btn-line btn-xs" onClick={() => setMedia([])}>
                  비우기
                </button>
              </>
            )}
          </div>
          <p className="hint mt-1">
            찍은 시간 순서대로 글의 [사진]·[동영상] 자리에 고르게 나눠 넣어 보여 드려요. 파일은 이 브라우저 안에서만 쓰고 어디로도 보내지 않아요.
          </p>
          {error && (
            <p className="mt-2 rounded-lg bg-[#fbf3f2] px-2.5 py-2 text-[11.5px] leading-relaxed text-[#b9473f]">
              {error}
            </p>
          )}
        </section>

        {Boolean(campaign.draft?.body) && (
          <section className="card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-bold text-[#191f28]">만들어진 초안</h2>
              <div className="flex items-center gap-2">
                <Badge tone={draftChars >= Math.max(Number(campaign.conditions.minChars) || 0, 1300) ? 'ok' : 'gray'}>
                  공백 제외 {draftChars.toLocaleString()}자
                </Badge>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => copy(`${campaign.draft.title}\n\n${campaign.draft.body}\n\n${campaign.draft.hashtags}`, '초안을 복사했어요.')}
                >
                  복사
                </button>
                <button type="button" className="btn btn-line btn-sm" onClick={() => patch({ step: 3 })}>
                  미리보기·검수로
                </button>
              </div>
            </div>
            <p className="mt-3 text-[14px] font-bold text-[#191f28]">{campaign.draft.title}</p>
            <div className="mt-2 max-h-[520px] overflow-y-auto rounded-lg bg-[#fbfcfd] p-3 thin-scroll">
              <DraftView body={campaign.draft.body} media={media} />
            </div>
            <p className="mt-2 text-[12px] text-[#6b7684]">{campaign.draft.hashtags}</p>
          </section>
        )}

        {Boolean(campaign.draft?.body) && (
          <section className="card p-4">
            <h2 className="text-[15px] font-bold text-[#191f28]">어땠어요? 몇 가지만 물어볼게요</h2>
            <p className="hint mt-0.5">
              편하게 한두 줄씩만 적어 주세요. 비워 둔 건 [내 경험] 자리로 남겨요. 적은 내용만 사실로 반영해서 다시 써 드려요.
            </p>
            <div className="mt-3 space-y-2.5">
              {questions.map((q, i) => (
                <div key={q}>
                  <p className="text-[12.5px] font-semibold text-[#333d4b]">
                    {i + 1}. {q}
                  </p>
                  <textarea
                    className="input mt-1 min-h-[52px] resize-y text-[13px]"
                    value={answers[i] || ''}
                    onChange={(e) => setAnswers((a) => ({ ...a, [i]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
            <button type="button" className="btn btn-primary mt-3" onClick={reviseWithAnswers} disabled={loading}>
              {loading ? '다시 쓰는 중…' : '답변 반영해서 다시 쓰기'}
            </button>
          </section>
        )}

        <section className="card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-bold text-[#191f28]">내 방문 메모</h2>
              <p className="hint mt-0.5">
                1단계와 같은 메모예요. 여기서 말해도 프롬프트에 바로 반영돼요.
              </p>
            </div>
            <MicButton dictation={dictation} />
          </div>
          <textarea
            className="input mt-2.5 min-h-[112px] resize-y text-[13px] leading-relaxed"
            placeholder={`예)\n- 4명이서 방문, 룸 넓고 조용했음\n- 생일 데코 미리 해 주심`}
            value={campaign.memo}
            onChange={(e) => patch({ memo: e.target.value })}
          />
          <DictationStatus dictation={dictation} />
          <p className="hint mt-1.5">
            말한 내용은 앞에 쓴 메모를 지우지 않고 뒤에 이어 붙습니다.
          </p>
        </section>

        <section className="card p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-[#191f28]">출력 범위</h2>
            <Badge tone="brand">프롬프트에 바로 반영</Badge>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {SCOPE_OPTIONS.map((opt) => {
              const selected = (campaign.outputScope || 'blog') === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => patch({ outputScope: opt.value })}
                  className={`rounded-[14px] border p-3 text-left transition-colors ${
                    selected
                      ? 'border-[#3182f6] bg-[#f5f9ff]'
                      : 'border-[#e5e8eb] bg-white hover:bg-[#fbfcfd]'
                  }`}
                  aria-pressed={selected}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[13.5px] font-bold text-[#191f28]">{opt.title}</span>
                    <span
                      className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border ${
                        selected
                          ? 'border-[#3182f6] bg-[#3182f6] text-white'
                          : 'border-[#d1d6db] bg-white'
                      }`}
                    >
                      {selected && <Icon name="check" className="h-3 w-3" strokeWidth={2.6} />}
                    </span>
                  </div>
                  <p className="hint mt-0.5">{opt.desc}</p>
                  <ul className="mt-2 space-y-1">
                    {opt.items.map((item) => (
                      <li key={item} className="flex items-center gap-1.5 text-[11.5px] text-[#4e5968]">
                        <span
                          className={`h-[3px] w-[3px] rounded-full ${
                            selected ? 'bg-[#3182f6]' : 'bg-[#b0b8c1]'
                          }`}
                        />
                        {item}
                      </li>
                    ))}
                  </ul>
                </button>
              )
            })}
          </div>
          <p className="hint mt-2.5">
            풀세트를 고르면 같은 방문 기록으로 영수증 리뷰·클립 자막·캡션까지 한 번에 받아요. 받은
            글은 2단계 아래 '부가 산출물'에 따로 담깁니다.
          </p>
        </section>

        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e8eb] px-4 py-3">
            <div>
              <h2 className="text-[15px] font-bold text-[#191f28]">맞춤 프롬프트</h2>
              <p className="hint mt-0.5">
                {promptText.length.toLocaleString()}자 · 비용 0원 · 복사해서 Claude에 붙여넣기
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => copy(promptText, '프롬프트를 복사했어요. Claude에 붙여넣으면 돼요.')}
              >
                <Icon name="copy" className="h-3.5 w-3.5" />
                프롬프트 복사
              </button>
              <button type="button" className="btn btn-line btn-sm" onClick={openClaude}>
                Claude 열기
                <Icon name="external" className="h-3.5 w-3.5" />
              </button>
              <button type="button" className="btn btn-line btn-sm" onClick={openChatGPT}>
                ChatGPT
                <Icon name="external" className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="max-h-[440px] overflow-y-auto bg-[#fbfcfd] px-4 py-3 thin-scroll">
            <pre className="pre">{promptText}</pre>
          </div>
          <div className="border-t border-[#e5e8eb] px-4 py-2.5">
            <p className="hint">
              Claude에 붙여넣고 초안을 받은 뒤, 아래 칸에 결과를 그대로 붙여넣으면 제목·본문·해시태그로
              나눠 담아 드려요.
            </p>
          </div>
        </section>

        <section className="card p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-[#191f28]">AI 결과 붙여넣기</h2>
            <Badge tone="gray">제목 / 본문 / 해시태그 자동 분리</Badge>
          </div>
          <textarea
            className="input mt-3 min-h-[150px] resize-y text-[12.5px] leading-relaxed"
            placeholder={'[제목]\n...\n\n[본문]\n...\n\n[해시태그]\n...'}
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
          />
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn btn-soft"
              disabled={!paste.trim()}
              onClick={() => applyText(paste)}
            >
              <Icon name="spark" className="h-4 w-4" />
              나눠서 담기
            </button>
            <button type="button" className="btn btn-line btn-sm" onClick={() => setPaste('')}>
              비우기
            </button>
            <span className="hint">표시가 없으면 전체를 본문으로 담아요.</span>
          </div>

          {Boolean(extras.receipt || extras.clip || extras.caption || extras.thread) && (
            <div className="mt-4 rounded-xl border border-[#e5e8eb] bg-[#f9fafb] p-3">
              <p className="text-[12.5px] font-semibold text-[#4e5968]">부가 산출물</p>
              <div className="mt-2 space-y-2">
                {[
                  ['영수증 리뷰', extras.receipt, 'receipt'],
                  ['클립 자막', extras.clip, 'clip'],
                  ['인스타 캡션', extras.caption, 'caption'],
                  ['스레드 캡션', extras.thread, 'thread'],
                ]
                  .filter(([, value]) => value)
                  .map(([label, value, key]) => (
                    <div key={key} className="rounded-lg border border-[#e5e8eb] bg-white p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11.5px] font-semibold text-[#6b7684]">{label}</span>
                        <button
                          type="button"
                          className="btn btn-soft btn-xs"
                          onClick={() => copy(value, `${label}를 복사했어요.`)}
                        >
                          복사
                        </button>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-[#333d4b]">
                        {value}
                      </p>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </section>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-[92px] lg:self-start">
        <section className="card p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-bold text-[#191f28]">API로 바로 생성</h3>
            <Badge tone={canGenerate ? 'ok' : 'gray'}>{canGenerate ? '연결됨' : '선택'}</Badge>
          </div>

          {canGenerate ? (
            <>
              <p className="hint mt-1">
                {provider === 'anthropic' ? 'Claude' : 'OpenAI'} · {model}
              </p>
              <button
                type="button"
                className="btn btn-primary mt-3 w-full"
                onClick={runGenerate}
                disabled={loading}
              >
                {loading ? (
                  <>
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    초안 쓰는 중…
                  </>
                ) : (
                  <>
                    <Icon name="spark" className="h-4 w-4" />
                    초안 생성
                  </>
                )}
              </button>
              {error && (
                <p className="mt-2 rounded-lg bg-[#fbf3f2] px-2.5 py-2 text-[11.5px] leading-relaxed text-[#b9473f]">
                  {error}
                </p>
              )}
              <p className="hint mt-2">
                키는 이 브라우저(localStorage)에만 저장돼요. 회사·학교 계정과 섞이지 않게 개인 키를
                쓰세요.
              </p>
            </>
          ) : (
            <>
              <p className="hint mt-1">
                키를 넣으면 프롬프트 복사 없이 사이트 안에서 초안을 만들 수 있어요. 없어도 위
                프롬프트로 0원에 쓸 수 있습니다.
              </p>
              <button type="button" className="btn btn-line mt-3 w-full" onClick={() => go('settings')}>
                설정에서 키 넣기
                <Icon name="chevron" className="h-4 w-4" />
              </button>
            </>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="border-b border-[#e5e8eb] px-4 py-3">
            <h3 className="text-[14px] font-bold text-[#191f28]">프롬프트에 들어간 것</h3>
          </div>
          <ul className="divide-y divide-[#f2f4f6]">
            {included.map((item) => (
              <li key={item.label} className="flex items-center gap-2 px-4 py-2.5">
                <span
                  className={`flex h-4 w-4 flex-none items-center justify-center rounded-full ${
                    item.ok ? 'bg-[#f1f7f3] text-[#2f855a]' : 'bg-[#f2f4f6] text-[#b0b8c1]'
                  }`}
                >
                  <Icon name={item.ok ? 'check' : 'x'} className="h-2.5 w-2.5" strokeWidth={2.6} />
                </span>
                <span className={`text-[12px] ${item.ok ? 'text-[#4e5968]' : 'text-[#b0b8c1]'}`}>
                  {item.label}
                </span>
              </li>
            ))}
          </ul>
          <div className="border-t border-[#f2f4f6] px-4 py-2.5">
            <p className="hint">
              {industryLabel(campaign.industry)} 사진 구성표가 들어가요. 업종을 바꾸면 함께
              바뀝니다.
            </p>
          </div>
        </section>

        {(!campaign.conditions.keywords?.length || !campaign.memo) && (
          <section className="card border-[#f3ead5] bg-[#fdf9ef] p-4">
            <p className="text-[12.5px] font-semibold text-[#8f6623]">프롬프트가 비어 있어요</p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-[#8f6623]/80">
              1단계에서 안내문을 붙여넣고 조건을 채우면 프롬프트 품질이 확 올라가요.
            </p>
            <button
              type="button"
              className="btn btn-line btn-sm mt-2"
              onClick={() => patch({ step: 1 })}
            >
              1단계로
            </button>
          </section>
        )}

        <button type="button" className="btn btn-primary w-full" onClick={() => patch({ step: 3 })}>
          초안 받았어요 · 미리보기로
          <Icon name="chevron" className="h-4 w-4" />
        </button>
      </aside>
    </div>
  )
}
