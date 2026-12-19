import React, { useRef, useState } from 'react'
import { useApp } from '../context.js'
import { useGeneration } from '../lib/generation.js'
import { buildPrompt } from '../lib/prompt.js'
import { promoQuestions } from '../lib/promo.js'
import { stripMarkers } from '../lib/checks.js'
import { toSentenceLines, toShortLines } from '../lib/shortline.js'
import { industryLabel } from '../lib/templates.js'
import { toReadableLines } from '../lib/readable.js'
import { compareInvariants, snapshot } from '../lib/invariants.js'
import { Badge, Icon, Seg } from '../ui.jsx'
import BlogPreview from './BlogPreview.jsx'
import DraftView from './DraftView.jsx'
import ReviewRail from './ReviewRail.jsx'
import ThumbnailMaker from './ThumbnailMaker.jsx'
import SummaryCardMaker from './SummaryCardMaker.jsx'
import PasteCourse from './PasteCourse.jsx'
import ImagePromptPanel from './ImagePromptPanel.jsx'
import { cutTitle, mergeTitleCandidates, titleChipLabels } from '../lib/titleGen.js'
import BannerWarning from './BannerWarning.jsx'
import WriteBar from './WriteBar.jsx'
import { DictationStatus, MicButton, useMemoDictation } from './VoiceMemo.jsx'
import { MAX_MEDIA, gifCount, mediaCountText, readMediaFiles } from '../lib/media.js'
import {
  GIF_PRESET,
  GIF_TRIM,
  clampStart,
  formatSec,
  gifFileName,
  gifSizeText,
  gifStoreCap,
  isGifUrl,
  trimLabel,
  trimUiState,
  videoToGif,
} from '../lib/gif.js'
import { clearVideoFiles, hasVideoFile, videoFileOf } from '../lib/gifSources.js'
import { downloadDataUrl } from '../lib/clipboard.js'
import { saveState, withCampaignPatch } from '../lib/store.js'

const VIEWS = [
  { value: 'editor', label: '원고' },
  { value: 'pc', label: '블로그 PC' },
  { value: 'mobile', label: '모바일' },
]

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

export default function Step2() {
  const { campaign, analysis, patch, copy, copyAll, showToast, saveVersion, state, mode, reportSaveIssue } = useApp()
  const promo = mode === 'promo'
  const photoMode = mode === 'photo'
  const { loading, error, generate, apply } = useGeneration()
  const dictation = useMemoDictation()
  const [view, setView] = useState('editor')
  const [undoBody, setUndoBody] = useState(null)
  const [titleRound, setTitleRound] = useState(0)
  const [paste, setPaste] = useState('')
  const [mediaOpen, setMediaOpen] = useState(() => (campaign?.media || []).length > 0)
  const [mediaBusy, setMediaBusy] = useState(false)
  const [mediaError, setMediaError] = useState('')
  const [savingGifs, setSavingGifs] = useState(false)
  const mediaRef = useRef(null)
  // 보관함에 담기엔 커서 담지 못한 움짤 — 이 화면에서만 바로 저장할 수 있게 들고 있는다.
  const liveGifs = useRef({})
  // 구간 슬라이더를 움직이는 동안의 값 (아직 다시 만들지 않은 값) — id별
  const [trimPicks, setTrimPicks] = useState({})
  // 구간을 다시 만드는 중인 동영상 — id별 true
  const [reMaking, setReMaking] = useState({})
  const [answers, setAnswers] = useState({})
  const draft = campaign.draft
  const cond = campaign.conditions
  const extras = campaign.extras || {}
  // 해시태그 입력칸 예시 — 고정된 '#포항맛집 #포항데이트'가 아니라 이 캠페인의 필수 해시태그·키워드에서 가져온다.
  const tagPlaceholder =
    (cond.hashtags || []).slice(0, 2).join(' ') ||
    (cond.keywords || []).slice(0, 2).map((k) => `#${String(k).replace(/\s+/g, '')}`).join(' ') ||
    '#지역 #업종'

  // 줄바꿈만 바꾸는 변환 — 바꾼 뒤 숫자·키워드·소제목·글자 수가 그대로인지 코드로 확인한다.
  // (원고AI_라이트 restyle의 불변 검증과 같은 잠금장치)
  const convert = (fn, message) => {
    const before = draft.body
    const { text, changed } = fn(before)
    if (!changed) {
      showToast('이미 그 형태로 되어 있어요.')
      return
    }
    const keywords = campaign.conditions?.keywords || []
    const invariant = compareInvariants(snapshot({ body: before }, keywords), snapshot({ body: text }, keywords))
    setUndoBody(before)
    patch((c) => ({ draft: { ...c.draft, body: text } }))
    showToast(
      invariant.ok
        ? `${message} 글자 수·필수 키워드·숫자는 그대로예요.`
        : `${message} 다만 ${invariant.changes[0]} 확인해 주세요.`,
      invariant.ok ? 'default' : 'danger'
    )
  }

  const addFiles = async (fileList) => {
    const files = Array.from(fileList || [])
    if (!files.length) return
    setMediaBusy(true)
    try {
      const existingVideos = mediaList.filter((m) => m.type === 'video').length
      const { media: picked, skipped, notImage, noPoster, gifMade, gifLiveOnly, gifFailed, liveGifs: fresh } =
        await readMediaFiles(files, { existing: mediaList.length, existingVideos })
      if (!picked.length) {
        showToast(
          notImage
            ? '사진·동영상 파일만 올릴 수 있어요.'
            : `사진은 ${MAX_MEDIA}개까지 올릴 수 있어요.`,
          'danger'
        )
        return
      }
      if (fresh) liveGifs.current = { ...liveGifs.current, ...fresh }
      if (!commitMedia([...mediaList, ...picked])) return
      setMediaOpen(true)
      showToast(`${picked.length}개를 올렸어요. 초안 자리에 순서대로 넣었어요.`)
      if (gifMade > 0)
        showToast(
          `동영상 ${gifMade}개를 움짤(GIF)로 바꿨어요. 아래 '움짤 저장(.gif)'로 내려받아 블로그에 올리세요.`
        )
      if (skipped > 0)
        showToast(`사진은 ${MAX_MEDIA}개까지예요. ${skipped}개는 넣지 못했어요.`, 'danger')
      if (gifLiveOnly > 0)
        showToast(
          `동영상 ${gifLiveOnly}개는 보관함에 담기엔 커서 지금 화면에서만 저장할 수 있어요. (새로고침하면 미리보기만 남아요)`,
          'danger'
        )
      if (gifFailed > 0)
        showToast(`동영상 ${gifFailed}개는 움짤로 바꾸지 못해 첫 장면만 담았어요.`, 'danger')
      if (noPoster > 0)
        showToast(
          `동영상 ${noPoster}개는 미리보기 그림을 만들지 못해 이름만 저장했어요.`,
          'danger'
        )
    } finally {
      setMediaBusy(false)
      if (mediaRef.current) mediaRef.current.value = ''
    }
  }

  /**
   * 사진 목록을 캠페인에 저장한다. 저장이 안 되면 화면에도 반영하지 않는다.
   * (용량이 모자란데 올린 것처럼 보이면, 새로고침 뒤에 사라져서 더 당황한다)
   */
  const commitMedia = (nextList) => {
    const nextState = withCampaignPatch(state, () => ({ media: nextList }))
    const res = saveState(nextState)
    if (!res.ok && res.reason !== 'no-storage') {
      reportSaveIssue(res)
      setMediaError(
        '저장 공간이 부족해 사진을 보관함에 넣지 못했어요. 사진 수를 줄이거나 보관함의 오래된 글을 지운 뒤 다시 올려 주세요.'
      )
      showToast('저장 공간이 부족해 사진을 저장하지 못했어요. 사진 수를 줄인 뒤 다시 시도해 주세요.', 'danger')
      return false
    }
    reportSaveIssue(null)
    setMediaError('')
    patch(() => ({ media: nextList }))
    return true
  }

  /* ------------------------------------------------------------------ */
  /* 움짤(GIF) 저장                                                      */
  /* ------------------------------------------------------------------ */
  // 보관함에 담지 못한 움짤은 이 화면이 들고 있다가 바로 저장하게 해 준다.
  const gifOf = (media) => (media?.id && liveGifs.current[media.id]) || media?.gif || ''

  const gifInfoText = (m) => {
    const trim = Number(m.duration) > GIF_PRESET.maxSeconds ? trimLabel(m.duration, m.startSec) : ''
    if (isGifUrl(m.gif)) {
      const size = gifSizeText(m)
      return `움짤 ${Number(m.gifFrames) || 0}장면${trim ? ` · ${trim}` : ''}${size ? ` · ${size}` : ''}${m.gifQuality === 'light' ? ' · 가볍게 담음' : ''}`
    }
    if (gifOf(m) || m.gifLiveOnly) return '보관함에 담기엔 커서 이 화면에서만 저장할 수 있어요'
    return '움짤을 만들지 못해 첫 장면만 담겼어요'
  }

  /* ------------------------------------------------------------------ */
  /* 움짤 시작 구간 고르기                                               */
  /* ------------------------------------------------------------------ */
  // 슬라이더가 가리키는 값 — 아직 안 건드렸으면 저장된 시작 지점
  const trimValue = (m) => {
    const picked = trimPicks[m?.id]
    return picked === undefined ? Number(m?.startSec) || 0 : picked
  }

  // 카드에 무엇을 보여 줄지: 슬라이더 / 4초 이하 / 원본 없음(새로고침)
  const trimFor = (m) =>
    trimUiState({ duration: m?.duration, startSec: trimValue(m) }, Boolean(m?.id) && hasVideoFile(m.id))

  const changeTrim = (m, value) => {
    const next = clampStart(value, m.duration)
    setTrimPicks((prev) => ({ ...prev, [m.id]: next }))
  }

  /**
   * 고른 구간으로 이 동영상의 움짤을 다시 만든다.
   * 원본은 이 화면 메모리에만 있으니, 새로고침 뒤에는 다시 올려야 한다.
   */
  const remakeGif = async (m) => {
    const file = videoFileOf(m.id)
    if (!file) {
      showToast('새로고침 후에는 구간을 바꾸려면 동영상을 다시 올려야 해요.', 'danger')
      return
    }
    const startSec = clampStart(trimValue(m), m.duration)
    setReMaking((prev) => ({ ...prev, [m.id]: true }))
    try {
      // 동영상 수가 그대로니 처음 올릴 때와 같은 보관함 몫을 쓴다.
      const cap = gifStoreCap(Math.max(1, videoItems.length))
      const out = await videoToGif(file, { maxDataUrl: cap, startSec })
      const next = mediaList.map((x) =>
        x.id === m.id
          ? {
              ...x,
              gif: out.stored,
              gifW: out.width,
              gifH: out.height,
              gifFrames: out.frames,
              gifQuality: out.quality,
              gifLiveOnly: out.liveOnly,
              startSec: out.startSec,
              duration: out.videoDuration || x.duration,
            }
          : x
      )
      // 저장이 실패하면 화면도 바꾸지 않는다 (보관함과 화면이 어긋나지 않게)
      if (!commitMedia(next)) return
      if (out.gif && out.gif !== out.stored) liveGifs.current = { ...liveGifs.current, [m.id]: out.gif }
      else if (liveGifs.current[m.id]) {
        const rest = { ...liveGifs.current }
        delete rest[m.id]
        liveGifs.current = rest
      }
      setTrimPicks((prev) => ({ ...prev, [m.id]: out.startSec }))
      showToast(
        `${trimLabel(out.videoDuration, out.startSec)} 구간으로 다시 만들었어요. '움짤 저장(.gif)'로 내려받으세요.`
      )
    } catch (err) {
      showToast(`이 구간으로는 움짤을 만들지 못했어요. ${String(err?.message || '').trim()}`.trim(), 'danger')
    } finally {
      setReMaking((prev) => {
        const rest = { ...prev }
        delete rest[m.id]
        return rest
      })
    }
  }

  /** 카드 아래 구간 칸 — 슬라이더·짧은 영상 안내·새로고침 안내 */
  const trimBlock = (m) => {
    const trim = trimFor(m)
    const busy = Boolean(reMaking[m.id])
    if (trim.kind === 'slider') {
      return (
        <div
          className="mt-1 rounded-lg border border-[#e5e8eb] bg-[#fbfcfd] px-2 py-1.5"
          data-testid="gif-trim"
          data-trim-kind="slider"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[12.5px] font-semibold text-[#4e5968]">시작 지점</span>
            <input
              type="range"
              min={0}
              max={trim.max}
              step={GIF_TRIM.step}
              value={trimValue(m)}
              onChange={(e) => changeTrim(m, e.target.value)}
              disabled={busy}
              aria-label={`${m.name || '동영상'} 움짤 시작 지점`}
              data-testid="gif-trim-range"
              className="h-4 min-w-[90px] flex-1 accent-[#3182f6]"
            />
            <span className="text-[12.5px] font-bold text-[#3182f6]" data-testid="gif-trim-label">
              {trim.label}
            </span>
            <button
              type="button"
              data-testid="gif-trim-remake"
              className="btn btn-soft btn-xs w-full flex-none sm:w-auto"
              onClick={() => remakeGif(m)}
              disabled={busy || trimValue(m) === Number(m.startSec || 0)}
            >
              {busy ? '다시 만드는 중…' : '이 구간으로 다시 만들기'}
            </button>
          </div>
          <p className="hint mt-0.5">{`전체 ${formatSec(trim.duration)}초 중 ${formatSec(trim.seconds)}초를 담아요.`}</p>
        </div>
      )
    }
    if (trim.kind === 'short') {
      return (
        <p className="hint mt-1" data-testid="gif-trim-short">
          {trim.label} · 4초 이하라 구간을 고르지 않고 전체를 담아요.
        </p>
      )
    }
    if (trim.kind === 'reupload' || trim.kind === 'unknown') {
      return (
        <p className="hint mt-1" data-testid="gif-trim-reupload">
          {trim.kind === 'reupload'
            ? `새로고침 후에는 구간 변경을 위해 동영상을 다시 올려야 해요. (지금 ${trim.label})`
            : '구간을 바꾸려면 동영상을 다시 올려 주세요.'}
        </p>
      )
    }
    return null
  }

  const saveGif = (m, i) => {
    const url = gifOf(m)
    if (!url) {
      showToast('이 동영상에는 움짤이 없어요. 다시 올려 주세요.', 'danger')
      return
    }
    const name = gifFileName(m, i)
    if (downloadDataUrl(name, url))
      showToast(`${name}로 저장했어요. 블로그 사진 넣기에서 고르면 움직여요.`)
    else showToast('저장하지 못했어요. 브라우저를 바꿔 다시 해 보세요.', 'danger')
  }

  const saveAllGifs = async (items) => {
    if (!items.length) return
    setSavingGifs(true)
    let saved = 0
    try {
      for (const { m, i } of items) {
        if (downloadDataUrl(gifFileName(m, i), gifOf(m))) saved += 1
        // 브라우저가 연달아 내려받지 못하게 한 장씩 조금씩 띄운다.
        await new Promise((resolve) => setTimeout(resolve, 300))
      }
      showToast(
        `움짤 ${saved}개를 .gif로 저장했어요.${
          saved < items.length ? ' 나머지는 브라우저가 막았어요. 하나씩 저장해 주세요.' : ''
        }`
      )
    } finally {
      setSavingGifs(false)
    }
  }

  const questions = promo ? promoQuestions(campaign) : INTERVIEW[campaign.industry] || INTERVIEW.product
  const aiCount = analysis.aiHits.length + analysis.forbiddenHits.length + analysis.certaintyHits.length
  const metaCount = (analysis.metaTalk || []).length
  const regCount = (analysis.regulated?.issues || []).length + (analysis.regulated?.firstPerson || []).length
  const hasDraft = Boolean(draft?.body)
  const titleLabels = titleChipLabels(campaign, draft.titleCandidates || [])
  const rerollTitles = () => {
    const next = mergeTitleCandidates(campaign, [], { variant: titleRound + 1 })
    patch((c) => ({
      draft: { ...c.draft, title: next[0] || c.draft.title, titleCandidates: next },
    }))
    setTitleRound((n) => n + 1)
    showToast('제목 5안을 새로 뽑았어요. 1순위(추천)를 제목에 넣었어요.')
  }
  // 사진 넣고 쓰기 모드 — 올린 사진 썸네일을 [사진] 자리에 그대로 붙여 미리 본다.
  const keptPhotos = (campaign.photos || []).map((p) => ({
    url: p.thumb,
    type: 'image',
    name: p.caption || p.name || '사진',
  }))
  // 체험단 리뷰 모드 — 보관함에 저장해 둔 사진 미리보기(thumb)를 그대로 쓴다.
  // (예전에는 화면 메모리의 blob 주소라, 새로고침하면 사라졌다)
  const mediaList = photoMode ? [] : campaign.media || []
  const keptMedia = mediaList.map((m) => ({
    // 움짤이 있으면 그 주소를 쓴다 — 미리보기에서도 실제로 움직인다.
    url: m.gif || m.thumb || '',
    type: m.type === 'video' ? 'video' : 'image',
    name: m.name || (m.type === 'video' ? '동영상' : '사진'),
    poster: m.type === 'video' && !m.gif,
    gif: m.gif || '',
  }))
  const previewMedia = photoMode ? keptPhotos : [...keptPhotos, ...keptMedia]
  // 동영상·움짤 목록 — mediaList가 정해진 뒤에 센다.
  const videoItems = mediaList.map((m, i) => ({ m, i })).filter(({ m }) => m.type === 'video')
  const gifItems = videoItems.filter(({ m }) => gifOf(m))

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
    await generate(next, { goComplete: false })
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_324px]">
      <div className="min-w-0 space-y-3">
        {!promo && <BannerWarning campaign={campaign} issues={analysis.bannerIssues || []} compact />}

        {(analysis.timeIssues || []).length > 0 && (
          <section className="rounded-2xl border border-[#f0c9c4] bg-[#fdf1ef] px-4 py-3">
            <p className="flex items-center gap-1.5 text-[15px] font-bold text-[#b9473f]">
              <Icon name="alert" className="h-4 w-4" />
              ⚠️ 체험단 방문시간과 실제 영업시간 혼동 주의
            </p>
            <ul className="mt-1.5 space-y-1">
              {(analysis.timeIssues || []).map((issue, i) => (
                <li key={`${issue.type}-${i}`} className="text-[13.5px] leading-relaxed text-[#8a3c34]">
                  · {issue.reason}
                  {issue.line ? ` — “${issue.line}”` : ''}
                </li>
              ))}
            </ul>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#8a3c34]/80">
              ⏰ 영업시간에는 고객용 실제 영업시간만 넣어 주세요. 체험단 방문 가능 시간은 1단계에만 두고,
              확인되지 않은 영업시간은 [확인 필요]로 남깁니다.
            </p>
          </section>
        )}

        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e8eb] px-4 py-3">
            <div>
              <h2 className="text-[16.5px] font-bold text-[#191f28]">
                {analysis.ready ? '완성본' : '작성 중인 글'}
              </h2>
              <p className="hint mt-0.5">
                {analysis.ready
                  ? '검수를 모두 통과했어요. 오른쪽 자동 검수로 마지막으로 확인하세요.'
                  : '아직 완성본이 아니에요. 오른쪽 자동 검수에서 남은 항목을 채우면 완성본이 됩니다.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={analysis.ready ? 'ok' : 'warn'}>
                {analysis.ready ? '검수 통과' : '검수 중'}
              </Badge>
              <Badge tone={analysis.charPct !== null && analysis.charPct >= 100 ? 'ok' : 'gray'}>
                공백 제외 {analysis.chars.noSpace.toLocaleString()}자 · 공백 포함 {analysis.chars.withSpace.toLocaleString()}자
              </Badge>
              <Badge tone={analysis.pct === 100 ? 'ok' : 'brand'}>
                검수 {analysis.done}/{analysis.total}
              </Badge>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-3">
            <Seg options={VIEWS} value={view} onChange={setView} />
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" className="btn btn-line btn-xs" onClick={() => convert(toShortLines, '모바일 짧은 줄형으로 바꿨어요.')}>
                <Icon name="refresh" className="h-3.5 w-3.5" />
                짧은 줄로
              </button>
              <button
                type="button"
                className="btn btn-line btn-xs"
                onClick={() => convert((body) => toReadableLines(body), '가독성 좋게 줄을 다시 나눴어요.')}
                title="한 문장 한 줄, 36자가 넘는 긴 문장은 쉼표·연결어미에서 끊고 3문장마다 빈 줄을 넣어요."
              >
                <Icon name="align" className="h-3.5 w-3.5" />
                가독성 줄바꿈
              </button>
              <button type="button" className="btn btn-line btn-xs" onClick={() => convert(toSentenceLines, '문장형으로 바꿨어요.')}>
                문장형으로
              </button>
              <button
                type="button"
                className="btn btn-soft btn-xs"
                onClick={() =>
                  showToast(
                    aiCount || metaCount || regCount
                      ? [
                          aiCount ? `AI 상투구·금지어 ${aiCount}종` : '',
                          metaCount ? `작성 과정 문장 ${metaCount}개` : '',
                          regCount ? `규제 업종 위험 문장 ${regCount}개` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') + '를 찾았어요. 오른쪽 검수 레일에서 문장을 확인해 주세요.'
                      : '걸리는 것이 없어요. AI 상투구·금지어·작성 과정 문장을 찾지 못했어요.'
                  )
                }
              >
                <Icon name="target" className="h-3.5 w-3.5" />
                AI 상투구 찾기
              </button>
              {undoBody !== null && (
                <button
                  type="button"
                  className="btn btn-line btn-xs"
                  onClick={() => {
                    patch((c) => ({ draft: { ...c.draft, body: undoBody } }))
                    setUndoBody(null)
                    showToast('바꾸기 전으로 되돌렸어요.')
                  }}
                >
                  되돌리기
                </button>
              )}
            </div>
          </div>

          <div className="px-3 pt-3">
            <WriteBar campaign={campaign} compact />
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#f2f4f6] px-3 pt-2">
            <button
              type="button"
              data-testid="copy-all-inline"
              className="btn btn-primary btn-xs"
              onClick={copyAll}
            >
              <Icon name="copy" className="h-3.5 w-3.5" />
              제목+본문+해시태그 한 번에 복사
            </button>
            <button type="button" className="btn btn-soft btn-xs" onClick={() => copy(draft.title, '제목을 복사했어요.')}>
              제목 복사
            </button>
            <button
              type="button"
              className="btn btn-soft btn-xs"
              onClick={() => copy(stripMarkers(draft.body), '본문을 복사했어요. 사진 자리 표시는 남겨 두었어요.')}
            >
              본문 복사
            </button>
            <button type="button" className="btn btn-soft btn-xs" onClick={() => copy(draft.hashtags, '해시태그를 복사했어요.')}>
              해시태그 복사
            </button>
            <span className="mx-1 hidden h-3 w-px bg-[#e5e8eb] sm:block" />
            <button type="button" className="btn btn-line btn-xs" onClick={saveVersion}>
              <Icon name="archive" className="h-3.5 w-3.5" />
              보관함에 저장
            </button>
            <button
              type="button"
              className="btn btn-line btn-xs"
              onClick={() => patch({ status: campaign.status === '게시 완료' ? '검수 중' : '게시 완료' })}
            >
              <Icon name={campaign.status === '게시 완료' ? 'refresh' : 'check'} className="h-3.5 w-3.5" />
              {campaign.status === '게시 완료' ? '게시 완료 취소' : '게시 완료로 표시'}
            </button>
            <span className="ml-auto flex items-center gap-1.5 text-[13px] text-[#8b95a1]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2f855a]" />
              자동 저장됨
            </span>
          </div>

          {view === 'editor' && (
            <div className="mt-2">
              <div className="border-b border-[#e5e8eb] px-4 py-3">
                <textarea
                  rows={2}
                  className="w-full resize-none bg-transparent text-[18px] font-bold leading-[1.55] text-[#191f28] outline-none placeholder:text-[#b0b8c1] sm:text-[19px]"
                  value={draft.title}
                  placeholder="제목을 입력하세요"
                  onChange={(e) => patch((c) => ({ draft: { ...c.draft, title: e.target.value } }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault()
                  }}
                />
                <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    data-testid="title-len"
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] font-bold ${
                      draft.title.length > 25
                        ? 'bg-[#fbf3f2] text-[#b9473f]'
                        : draft.title.length === 0
                        ? 'bg-[#f2f4f6] text-[#6b7684]'
                        : 'bg-[#f1f7f3] text-[#2f855a]'
                    }`}
                  >
                    {draft.title.length === 0
                      ? '제목을 넣어 주세요'
                      : draft.title.length <= 25
                      ? `✓ 25자 이내 · ${draft.title.length}/25자`
                      : `25자 초과 · ${draft.title.length}/25자 (${draft.title.length - 25}자 넘음)`}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {draft.title.length > 25 && (
                      <button
                        type="button"
                        data-testid="title-cut"
                        className="btn btn-soft btn-xs"
                        onClick={() => {
                          patch((c) => ({ draft: { ...c.draft, title: cutTitle(c.draft.title) } }))
                          showToast('뒤쪽 꼬리부터 덜어 25자에 맞췄어요.')
                        }}
                      >
                        25자로 자르기
                      </button>
                    )}
                    <button type="button" data-testid="title-reroll" className="btn btn-line btn-xs" onClick={rerollTitles}>
                      제목 다시 뽑기
                    </button>
                  </div>
                </div>
                {draft.titleCandidates?.length > 1 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {draft.titleCandidates.map((t, i) => {
                      const active = draft.title === t
                      return (
                        <button
                          key={`${t}-${i}`}
                          type="button"
                          data-testid={`title-chip-${i}`}
                          aria-pressed={active}
                          className={`chip ${active ? 'bg-[#e8f3ff] font-bold text-[#1b64da]' : 'hover:bg-[#e8f3ff]'}`}
                          onClick={() => patch((c) => ({ draft: { ...c.draft, title: t } }))}
                          title="이 제목으로 바꾸기"
                        >
                          <span className="mr-1 font-bold">{titleLabels[i] || `후보 ${i + 1}`}</span>
                          {t.length > 26 ? `${t.slice(0, 26)}…` : t}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              <textarea
                className="input thin-scroll min-h-[460px] resize-y rounded-none border-0 px-4 py-4 text-[16px] leading-[1.9] focus:shadow-none"
                value={draft.body}
                placeholder={'■ 📍 소제목 (필수 키워드)\n본문…\n[사진] 사진 설명\n[지도] 네이버 지도'}
                onChange={(e) => patch((c) => ({ draft: { ...c.draft, body: e.target.value } }))}
              />

              <div className="border-t border-[#e5e8eb] px-4 py-3">
                <label className="mb-1 block text-[13.5px] font-semibold text-[#6b7684]">해시태그</label>
                <input
                  className="input input-sm"
                  value={draft.hashtags}
                  placeholder={tagPlaceholder}
                  onChange={(e) => patch((c) => ({ draft: { ...c.draft, hashtags: e.target.value } }))}
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 border-t border-[#e5e8eb] px-4 py-2.5">
                <span
                  data-testid="body-len"
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] font-bold ${
                    analysis.chars.noSpace >= (Number(cond.minChars) || 0) && (Number(cond.minChars) || 0) > 0
                      ? 'bg-[#f1f7f3] text-[#2f855a]'
                      : 'bg-[#f2f4f6] text-[#4e5968]'
                  }`}
                >
                  본문 공백 포함 {analysis.chars.withSpace.toLocaleString()}자 · 공백 제외 {analysis.chars.noSpace.toLocaleString()}자
                  {Number(cond.minChars) > 0
                    ? analysis.chars.noSpace >= Number(cond.minChars)
                      ? ` · 체험단 최소 ${Number(cond.minChars).toLocaleString()}자 충족`
                      : ` · 최소까지 ${(Number(cond.minChars) - analysis.chars.noSpace).toLocaleString()}자 남음`
                    : ''}
                </span>
                <Badge tone="gray">사진 자리 {analysis.counts.photos}</Badge>
                <Badge tone="gray">소제목 {analysis.counts.headings}</Badge>
                <span className="hint ml-auto">
                  소제목은 <b className="font-semibold">■ 📍 </b>처럼 표시해요. 서식 복사하면 네이버 <b className="font-semibold">인용구</b>로 들어갑니다.
                </span>
              </div>
            </div>
          )}

          {view === 'pc' && <div className="p-3"><BlogPreview campaign={campaign} mode="pc" /></div>}
          {view === 'mobile' && <div className="p-3"><BlogPreview campaign={campaign} mode="mobile" /></div>}

          <div className="border-t border-[#f2f4f6] p-3">
            <WriteBar campaign={campaign} />
          </div>
        </section>

        {promo && <ImagePromptPanel />}

        <section className="card overflow-hidden" id="thumb-card" data-testid="thumbnail-section">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e8eb] px-4 py-3">
            <div className="min-w-0">
              <h2 className="flex flex-wrap items-center gap-1.5 text-[16.5px] font-bold text-[#191f28]">
                {promo ? '해폭칼형 통일 썸네일' : `${industryLabel(campaign.industry)} 해폭칼형 통일 썸네일`}
                <Badge tone="brand">1080×1080 · 1클릭</Badge>
              </h2>
              <p className="hint mt-0.5">
                ★대표사진(1단계 사진 카드의 별)이 자동으로 들어가요. 프리셋 2종(다크·크림) 중 하나를 고르고 저장한
                JPG를 네이버 글쓰기에서 <b className="font-semibold">‘대표사진’</b>으로 지정하세요.
              </p>
            </div>
          </div>
          <div className="border-t border-[#e5e8eb]">
            <ThumbnailMaker />
          </div>
        </section>

        <section className="card overflow-hidden" id="summary-card-section" data-testid="summary-card-section">
          <SummaryCardMaker />
        </section>

        <section className="card p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[16.5px] font-bold text-[#191f28]">원고 붙여넣기</h2>
            <Badge tone="gray">제목 / 본문 / 해시태그 자동 분리</Badge>
          </div>
          <p className="hint mt-0.5">
            Claude·ChatGPT가 만든 결과를 그대로 붙여넣으면 제목·본문·해시태그로 나눠 담아요.
          </p>
          <textarea
            className="input mt-2.5 min-h-[140px] resize-y text-[14px] leading-relaxed"
            placeholder={'[제목]\n...\n\n[본문]\n...\n\n[해시태그]\n...'}
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
          />
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn btn-soft"
              disabled={!paste.trim()}
              onClick={() => {
                if (apply(paste, { goComplete: false })) {
                  showToast('제목·본문·해시태그로 나눠 담았어요.')
                  setPaste('')
                }
              }}
            >
              <Icon name="spark" className="h-4 w-4" />
              나눠서 담기
            </button>
            <button type="button" className="btn btn-line btn-sm" onClick={() => setPaste('')}>
              비우기
            </button>
            <span className="hint">표시가 없으면 전체를 본문으로 담아요.</span>
          </div>

          {Boolean(extras.receipt || extras.clip || extras.caption || extras.thread || extras.tips || extras.postCheck || extras.checkList) && (
            <div className="mt-4 rounded-xl border border-[#e5e8eb] bg-[#f9fafb] p-3">
              <p className="text-[14px] font-semibold text-[#4e5968]">부가 산출물</p>
              <div className="mt-2 space-y-2">
                {[
                  ['사진 배치 팁', extras.tips, 'tips'],
                  ['게시 전 확인', extras.postCheck, 'postCheck'],
                  ['확인 필요 목록', extras.checkList, 'checkList'],
                  ['영수증 리뷰', extras.receipt, 'receipt'],
                  ['클립 자막', extras.clip, 'clip'],
                  ['인스타 캡션', extras.caption, 'caption'],
                  ['스레드 캡션', extras.thread, 'thread'],
                ]
                  .filter(([, value]) => value)
                  .map(([label, value, key]) => (
                    <div key={key} className="rounded-lg border border-[#e5e8eb] bg-white p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[13.5px] font-semibold text-[#6b7684]">{label}</span>
                        <button type="button" className="btn btn-soft btn-xs" onClick={() => copy(value, `${label}를 복사했어요.`)}>
                          복사
                        </button>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#333d4b]">{value}</p>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </section>

        {hasDraft && (
          <section className="card p-4" data-testid="media-preview-section">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[16.5px] font-bold text-[#191f28]">사진 자리 미리보기</h2>
                <p className="hint mt-0.5">
                  {photoMode
                    ? '올린 사진이 글의 [사진] 자리에 순서대로 들어가요. 사진을 바꾸려면 1단계로 돌아가세요.'
                    : '사진·영상을 올리면 글의 [사진]·[동영상] 자리에 나눠 넣어 보여 드려요. 동영상은 4초를 움짤(GIF·가로 480px)로 바꿔 담고, 카드의 슬라이더로 어느 4초를 담을지 고를 수 있어요. 원본 파일은 서버로 보내지 않고, 만든 미리보기만 이 기기 보관함에 저장해 다시 열어도 보여요.'}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {previewMedia.length > 0 && (
                  <>
                    <Badge tone="ok">{mediaCountText(previewMedia)}</Badge>
                    {!photoMode && gifCount(mediaList) > 0 && (
                      <Badge tone="brand">움짤 {gifCount(mediaList)}개</Badge>
                    )}
                  </>
                )}
                {!photoMode && previewMedia.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-line btn-xs"
                    onClick={() => {
                      // 원본 동영상도 함께 버린다 (더 이상 구간을 고를 수 없다)
                      clearVideoFiles()
                      setTrimPicks({})
                      commitMedia([])
                      if ((campaign.photos || []).length) patch(() => ({ photos: [] }))
                    }}
                  >
                    비우기
                  </button>
                )}
                <button type="button" className="btn btn-line btn-xs" onClick={() => setMediaOpen((v) => !v)}>
                  {mediaOpen ? '접기' : '펼치기'}
                </button>
              </div>
            </div>
            {!photoMode && (
              <>
                <input
                  ref={mediaRef}
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  className="mt-2 text-[13.5px]"
                  onChange={(e) => addFiles(e.target.files)}
                  disabled={mediaBusy}
                />
                <p className="hint mt-1">
                  {mediaBusy
                    ? '동영상은 장면을 뽑아 움짤(GIF)로 바꾸는 중… 사진은 줄여서 보관함에 담는 중…'
                    : `올린 사진은 작은 미리보기로 보관함에 저장돼요. 동영상은 블로그용 움짤(GIF)로 바꿔 담고, 아래 '움짤 저장(.gif)'으로 바로 내려받을 수 있어요. 최대 ${MAX_MEDIA}개.`}
                </p>
                {mediaError && (
                  <p
                    role="alert"
                    data-testid="media-save-error"
                    className="mt-1.5 rounded-lg border border-[#f0c9c4] bg-[#fdf1ef] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#b9473f]"
                  >
                    {mediaError}
                  </p>
                )}
              </>
            )}
            {previewMedia.length > 0 && (
              <div data-testid="media-strip" className="mt-2 flex flex-wrap gap-1.5">
                {previewMedia.map((m, i) =>
                  m.url ? (
                    <span key={i} className="relative inline-block">
                      <img
                        src={m.url}
                        alt={m.name}
                        className="h-16 w-16 rounded-lg border border-[#e5e8eb] object-cover"
                      />
                      {m.type === 'video' && (
                        <span className="absolute bottom-0.5 left-0.5 rounded bg-[#191f28]/80 px-1 text-[10.5px] font-bold text-white">
                          {m.gif ? '움짤' : '🎬'}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span
                      key={i}
                      className="flex h-16 w-16 flex-col items-center justify-center rounded-lg border border-dashed border-[#d1d6db] text-[11.5px] leading-tight text-[#8b95a1]"
                    >
                      {m.type === 'video' ? '🎬' : ''}
                      {i + 1}번
                    </span>
                  )
                )}
              </div>
            )}
            {!photoMode && videoItems.length > 0 && (
              <div data-testid="gif-save" className="mt-2 rounded-xl bg-[#f7f9fc] p-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <p className="text-[13.5px] font-bold text-[#333d4b]">🎞️ 움짤(GIF) 저장</p>
                  <button
                    type="button"
                    data-testid="gif-save-all"
                    className="btn btn-soft btn-xs"
                    onClick={() => saveAllGifs(gifItems)}
                    disabled={savingGifs || !gifItems.length}
                  >
                    {savingGifs ? '저장 중…' : `움짤 일괄 저장 (${gifItems.length}개)`}
                  </button>
                </div>
                <div className="mt-1.5 space-y-1.5">
                  {videoItems.map(({ m, i }) => (
                    <div
                      key={m.id || i}
                      className="rounded-lg border border-[#e5e8eb] bg-white px-2 py-1.5"
                    >
                      <div className="flex items-center gap-2">
                        {m.gif || m.thumb ? (
                          <img
                            src={m.gif || m.thumb}
                            alt={m.name || '동영상'}
                            className="h-11 w-11 flex-none rounded-md border border-[#e5e8eb] object-cover"
                          />
                        ) : (
                          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-md border border-dashed border-[#d1d6db] text-[11.5px] text-[#8b95a1]">
                            🎬
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13.5px] font-semibold text-[#333d4b]">
                            {i + 1}번 · {m.name || '동영상'}
                          </p>
                          <p className="hint truncate">{gifInfoText(m)}</p>
                        </div>
                        <button
                          type="button"
                          data-testid="gif-save-one"
                          className="btn btn-line btn-xs flex-none"
                          onClick={() => saveGif(m, i)}
                          disabled={!gifOf(m)}
                        >
                          움짤 저장(.gif)
                        </button>
                      </div>
                      {trimBlock(m)}
                    </div>
                  ))}
                </div>
                <p className="hint mt-1">
                  블로그 글쓰기에서 ‘사진 추가’로 이 .gif를 고르면 본문에서 그대로 움직여요. 구간을 바꾸면 새 움짤을 다시 내려받으세요.
                </p>
              </div>
            )}
            {mediaOpen && previewMedia.length > 0 && (
              <div className="thin-scroll mt-2 max-h-[420px] overflow-y-auto rounded-lg bg-[#fbfcfd] p-3">
                <DraftView body={draft.body} media={previewMedia} />
              </div>
            )}
          </section>
        )}

        {hasDraft && (
          <section className="card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[16.5px] font-bold text-[#191f28]">
                  {promo ? '조금만 더 알려주시면 다시 써 드려요' : '어땠어요? 몇 가지만 물어볼게요'}
                </h2>
                <p className="hint mt-0.5">
                  편하게 한두 줄씩만 적어 주세요. 적은 내용만 사실로 반영해서 다시 써 드려요.
                </p>
              </div>
              <MicButton dictation={dictation} />
            </div>
            <div className="mt-3 space-y-2.5">
              {questions.map((q, i) => (
                <div key={q}>
                  <p className="text-[14px] font-semibold text-[#333d4b]">
                    {i + 1}. {q}
                  </p>
                  <textarea
                    className="input mt-1 min-h-[52px] resize-y text-[15px]"
                    value={answers[i] || ''}
                    onChange={(e) => setAnswers((a) => ({ ...a, [i]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-primary" onClick={reviseWithAnswers} disabled={loading}>
                {loading ? '다시 쓰는 중…' : '답변 반영해서 다시 쓰기'}
              </button>
              <span className="hint">답은 내 방문 메모 끝에 붙어서 프롬프트에 들어가요.</span>
            </div>
            {error && (
              <p className="mt-2 rounded-lg bg-[#fbf3f2] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#b9473f]">{error}</p>
            )}
            <DictationStatus dictation={dictation} />
          </section>
        )}
        <PasteCourse campaign={campaign} />
      </div>

      <aside className="min-w-0 lg:sticky lg:top-[92px] lg:max-h-[calc(100vh-108px)] lg:self-start lg:overflow-y-auto lg:pr-0.5 thin-scroll">
        <ReviewRail campaign={campaign} analysis={analysis} />
        <p className="hint mt-3 px-1">
          이 검수는 브라우저에서 글자만 보고 판정해요. 사진 장수·지도·공개 범위는 올리기 전에 직접 확인해 주세요.
        </p>
        <button type="button" className="btn btn-line btn-sm mt-2 w-full" onClick={() => patch({ step: 1 })}>
          {promo ? '1단계로 (기본 설정·오늘 이야기)' : photoMode ? '1단계로 (사진·소감)' : '1단계로 (안내문·메모)'}
        </button>
      </aside>
    </div>
  )
}
