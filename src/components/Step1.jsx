import React, { useEffect, useRef, useState } from 'react'
import { useApp } from '../context.js'
import { parseNotice, parsePlacePaste } from '../lib/parse.js'
import { applyPlace, fetchPlaceInfo, isPlaceLink, placeSummaryLines, placeToCampaign } from '../lib/placeInfo.js'
import { BIZ_FIELDS, noticeToPatch, noticeFoundText } from '../lib/noticeMerge.js'
import { useGeneration } from '../lib/generation.js'
import { INDUSTRIES, REFERENCE_STYLES, referenceStyle } from '../lib/templates.js'
import { buildQuickDraft, quickExtras } from '../lib/quickdraft.js'
import { buildPhotoDraft, photoExtras } from '../lib/photoDraft.js'
import { buildPrompt } from '../lib/prompt.js'
import { mergePhotoNotes } from '../lib/photo.js'
import PhotoPad from './PhotoPad.jsx'
import { countChars } from '../lib/checks.js'
import { isMissing } from '../lib/store.js'
import { blogPreset } from '../lib/blogTone.js'
import { lengthLabel } from '../lib/length.js'
import WriteBar from './WriteBar.jsx'
import StyleChips from './StyleChips.jsx'
import { SAMPLE_NOTICE, SAMPLE_PLACE } from '../lib/sample.js'
import { Badge, Field, Icon, Seg, Toggle } from '../ui.jsx'
import ConditionSummary from './ConditionSummary.jsx'
import BannerWarning from './BannerWarning.jsx'
import { DictationStatus, MicButton, useMemoDictation } from './VoiceMemo.jsx'

function Tri({ label, value, onChange }) {
  const options = [
    { v: true, t: '필요' },
    { v: false, t: '없음' },
    { v: null, t: '모름' },
  ]
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-[#e5e8eb] px-2.5 py-[7px]">
      <span className="truncate text-[13.5px] font-medium text-[#4e5968]">{label}</span>
      <div className="flex flex-none gap-0.5">
        {options.map((o) => (
          <button
            key={String(o.v)}
            type="button"
            onClick={() => onChange(o.v)}
            className={`rounded-md px-1.5 py-[3px] text-[13px] font-semibold transition-colors ${
              value === o.v
                ? o.v === null
                  ? 'bg-[#f2f4f6] text-[#4e5968]'
                  : 'bg-[#e8f3ff] text-[#1b64da]'
                : 'text-[#b0b8c1] hover:bg-[#f7f8fa]'
            }`}
          >
            {o.t}
          </button>
        ))}
      </div>
    </div>
  )
}

export default function Step1() {
  const { campaign, patch, showToast, setCheckOpen, promptText, copy, copyAll, openClaude, openChatGPT, state } = useApp()
  const { loading, error, canGenerate, provider, model, generate } = useGeneration()
  const quickRef = useRef(null)
  const dictation = useMemoDictation({
    onStop: () => {
      // 말하기를 직접 멈추면 바로 아래에 글을 뽑아 준다.
      setTimeout(() => quickRef.current?.(true), 120)
    },
  })
  const cond = campaign.conditions
  const biz = campaign.business
  const photos = campaign.photos || []
  const [kwText, setKwText] = useState((cond.keywords || []).join(', '))
  const [placeText, setPlaceText] = useState('')
  const [placeResult, setPlaceResult] = useState(null)
  const [placeBusy, setPlaceBusy] = useState(false)
  const [placeLinkError, setPlaceLinkError] = useState('')
  const lastPlaceLink = useRef('')
  const [quickBusy, setQuickBusy] = useState(false)
  const [quickOpen, setQuickOpen] = useState(true)
  const [photoBusy, setPhotoBusy] = useState(false)

  useEffect(() => {
    setKwText((campaign.conditions.keywords || []).join(', '))
  }, [campaign.id])

  // '예시로 바로 채우기'처럼 밖에서 키워드를 채워도 입력칸이 따라오게
  const keywordsKey = (campaign.conditions.keywords || []).join(', ')
  useEffect(() => {
    setKwText((prev) => {
      const norm = prev.split(/[,，、\n]/).map((s) => s.trim()).filter(Boolean).join(', ')
      return norm === keywordsKey ? prev : keywordsKey
    })
  }, [keywordsKey])

  const setCond = (key, value) => patch((c) => ({ conditions: { ...c.conditions, [key]: value } }))
  const setBiz = (key, value) => patch((c) => ({ business: { ...c.business, [key]: value } }))

  const commitKeywords = () => {
    const list = kwText
      .split(/[,，、\n]/)
      .map((s) => s.trim().replace(/^["'“”]|["'“”]$/g, ''))
      .filter(Boolean)
    setCond('keywords', Array.from(new Set(list)))
  }

  // 안내문 → 조건 + 매장 정보 자동 채움
  const runParse = (textOverride) => {
    const text = typeof textOverride === 'string' ? textOverride : campaign.noticeText
    if (!text.trim()) {
      showToast('안내문을 먼저 붙여넣어 주세요.')
      return
    }
    const result = parseNotice(text)
    patch((c) => noticeToPatch(c, result, text))
    setKwText(result.conditions.keywords.join(', '))
    showToast(
      result.recognized === 0
        ? '조건을 찾지 못했어요. 아래 조건표에 직접 적어 주세요.'
        : noticeFoundText(result)
    )
  }

  // 네이버 플레이스 복붙 → 빈 칸만 채움
  const runPlaceParse = () => {
    if (!placeText.trim()) {
      showToast('플레이스 화면에서 복사한 내용을 먼저 붙여넣어 주세요.')
      return
    }
    const result = parsePlacePaste(placeText)
    const fillable = BIZ_FIELDS.map(([k]) => k).filter(
      (k) => result.fields[k] && !String(campaign.business?.[k] || '').trim()
    )
    if (!fillable.length) {
      setPlaceResult({ count: result.count, fields: [], filled: [] })
      showToast('빈 칸이 없어요. 다시 읽어 오려면 해당 칸을 비우고 눌러 주세요.')
      return
    }
    patch((c) => {
      const nextBiz = { ...c.business }
      fillable.forEach((k) => {
        nextBiz[k] = result.fields[k]
      })
      return {
        business: nextBiz,
        industry: result.industry || c.industry,
        name: c.name === '새 캠페인' && result.fields.name ? result.fields.name : c.name,
      }
    })
    setPlaceResult({ count: result.count, fields: result.found, filled: fillable })
    showToast(`${fillable.length}칸을 플레이스 정보로 채웠어요. (${fillable.map((k) => BIZ_FIELDS.find(([x]) => x === k)[1]).join(' · ')})`)
  }

  /* ---------------------------------------------------------------- */
  /* 플레이스 링크만 붙여넣으면 빈 칸을 채운다 (0단계와 같은 서버 API)       */
  /* ---------------------------------------------------------------- */
  const loadPlaceLink = async (linkOverride) => {
    const link = String(linkOverride ?? campaign.placeLink ?? '').trim()
    if (!link) {
      showToast('플레이스 링크를 먼저 붙여넣어 주세요.', 'danger')
      return null
    }
    if (!isPlaceLink(link)) {
      showToast('네이버 플레이스 주소를 넣어 주세요. (예: https://naver.me/XXXX)', 'danger')
      return null
    }
    setPlaceBusy(true)
    setPlaceLinkError('')
    try {
      const place = await fetchPlaceInfo(link)
      lastPlaceLink.current = link
      const mapped = placeToCampaign(place)
      const filled = BIZ_FIELDS.map(([k]) => k).filter(
        (k) => String(mapped?.business?.[k] || '').trim() && !String(campaign.business?.[k] || '').trim()
      )
      patch((c) => {
        const next = applyPlace(c, place)
        return {
          business: next.business,
          conditions: next.conditions,
          industry: next.industry,
          placeInfo: { ...next.placeInfo, link, sourceUrl: place.sourceUrl },
          name: next.name,
          placeLink: link,
        }
      })
      setPlaceResult({ count: filled.length, fields: filled, filled, place })
      showToast(
        filled.length
          ? `${place.name} 정보를 불러와 ${filled.length}칸을 채웠어요. (${
              filled.map((k) => BIZ_FIELDS.find(([x]) => x === k)[1]).join(' · ')
            })`
          : `${place.name} 정보를 불러왔어요. 빈 칸이 없어 적어 둔 값은 그대로 뒀어요.`
      )
      return place
    } catch (err) {
      setPlaceLinkError(err.message || '가게 정보를 읽지 못했어요.')
      return null
    } finally {
      setPlaceBusy(false)
    }
  }

  // 링크를 붙여넣으면 바로 읽어 온다.
  const onPlaceLinkPaste = (e) => {
    const el = e.currentTarget
    setTimeout(() => {
      const value = String(el.value || '').trim()
      if (value && isPlaceLink(value) && value !== lastPlaceLink.current) loadPlaceLink(value)
    }, 40)
  }

  const industryOptions = INDUSTRIES.map((i) => ({ value: i.id, label: i.label }))
  const searchQuery = (biz.name || campaign.name || cond.keywords?.[0] || '').replace(/새 캠페인/, '').trim()
  const placeSearchUrl = `https://map.naver.com/p/search/${encodeURIComponent(searchQuery || '포항 맛집')}`

  const bizCount = BIZ_FIELDS.filter(([k]) => String(biz[k] || '').trim()).length

  /* ------------------------------------------------------------------ */
  /* 음성 메모 → 바로 아래에 완성글 (3박자 흐름)                           */
  /* ------------------------------------------------------------------ */
  const applyQuick = (q, extras = quickExtras(q)) => {
    patch((c) => ({
      draft: {
        ...c.draft,
        title: q.title,
        body: q.body,
        hashtags: q.hashtags,
        titleCandidates: q.titleCandidates || [],
      },
      extras: { ...c.extras, ...extras },
    }))
    setQuickOpen(true)
    showToast(
      q.short
        ? '말한 내용이 적어 초안이 짧아요. 한두 문장만 더 말해 보세요.'
        : '바로 아래에 글을 만들었어요. 마음에 안 드는 부분은 고쳐 주세요.'
    )
  }

  const runQuick = async (auto = false) => {
    // 사진별 소감(note)이 있으면 방문 메모에 이어 붙이고, 사진이 있으면 사진 자리까지 잡는다.
    const merged = { ...campaign, memo: mergePhotoNotes(campaign.memo, campaign.photos) }
    const memo = String(merged.memo || '').trim()
    if (memo.length < 12) {
      if (!auto) showToast('먼저 오늘 소감을 🎤 음성으로 말해 주세요.', 'danger')
      return
    }
    setQuickOpen(true)
    setQuickBusy(true)
    try {
      const hasPhotos = (campaign.photos || []).length > 0
      const q = hasPhotos ? buildPhotoDraft(merged) : buildQuickDraft(merged)
      const extras = hasPhotos ? photoExtras(q) : quickExtras(q)
      if (merged.memo !== campaign.memo) patch({ memo: merged.memo })
      if (canGenerate) {
        const prompt = buildPrompt({ campaign: merged, settings: state.settings, voice: state.voice })
        const ok = await generate(prompt, { goComplete: false, campaignOverride: merged })
        if (ok) setQuickOpen(true)
        else applyQuick(q, extras) // API가 실패해도 바로 보여 준다
      } else {
        applyQuick(q, extras)
      }
    } finally {
      setQuickBusy(false)
    }
  }
  quickRef.current = runQuick

  /* ------------------------------------------------------------------ */
  /* 사진 먼저 → 사진별 소감 → 한 번에 글 (어사이드 흐름)                    */
  /* ------------------------------------------------------------------ */
  const applyPhotoFirst = (camp, q) => {
    patch((c) => ({
      draft: {
        ...c.draft,
        title: q.title,
        body: q.body,
        hashtags: q.hashtags,
        titleCandidates: q.titleCandidates || [],
      },
      extras: { ...c.extras, ...photoExtras(q) },
      thumb: { ...(c.thumb || {}), store: c.thumb?.store || c.business?.name || '' },
      step: 2,
    }))
    showToast(
      `사진 ${(camp.photos || []).length}장과 사진별 소감으로 글을 만들었어요. 검수·썸네일 화면에서 마무리하세요.`
    )
    window.scrollTo({ top: 0 })
  }

  const runPhotoFirst = async () => {
    const list = campaign.photos || []
    if (!list.length) {
      showToast('사진을 먼저 올려 주세요.', 'danger')
      return
    }
    setPhotoBusy(true)
    try {
      const merged = { ...campaign, memo: mergePhotoNotes(campaign.memo, list) }
      if (merged.memo !== campaign.memo) patch({ memo: merged.memo })
      const q = buildPhotoDraft(merged)
      if (canGenerate) {
        const prompt = buildPrompt({ campaign: merged, settings: state.settings, voice: state.voice })
        const ok = await generate(prompt, { goComplete: true, campaignOverride: merged })
        if (!ok) applyPhotoFirst(merged, q)
      } else {
        applyPhotoFirst(merged, q)
      }
    } finally {
      setPhotoBusy(false)
    }
  }

  const draftChars = countChars(campaign.draft?.body).noSpace
  const draftCharsWithSpace = countChars(campaign.draft?.body).withSpace

  // 체험단 신청 코멘트 2줄 — 캠페인 조건에서 숫자를 가져온다
  const photoN = Number(cond.photoMin) || 15
  const charN = Number(cond.minChars) || 1000
  const applyComment = `사진 ${photoN}컷·후기 ${charN.toLocaleString()}자 이상 꼼꼼히 작성하겠습니다!\n대표 포스팅: [링크]`

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_324px]">
      <div className="space-y-3">
        {/* 📷 사진 먼저 + 사진별 소감 — 어사이드 흐름 */}
        <section className="card border-[#3182f6] p-4" data-testid="photo-first-section">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[16.5px] font-bold text-[#191f28]">
                <span className="flex h-5 items-center rounded-md bg-[#e8f3ff] px-2 text-[12.5px] font-bold text-[#1b64da]">
                  사진 먼저
                </span>
                📷 사진 올리고 사진별 소감 → 한 번에 글
              </h2>
              <p className="hint mt-1">
                사진 먼저 올리고 각 사진에 짧은 소감을 적거나 🎤로 말하세요. 사진 카드의{' '}
                <b className="font-semibold text-[#7a5c00]">★ 대표</b>를 누르면 그 사진이 썸네일과 대표사진이 돼요.
                소감이 없어도 안내문·메뉴·가격 정보로 1,500자 이상 채워 드려요.
              </p>
            </div>
            <Badge tone={photos.length ? 'ok' : 'gray'}>사진 {photos.length}장</Badge>
          </div>

          <div className="mt-3">
            <PhotoPad
              photos={photos}
              onChange={(next) => patch({ photos: next })}
              showBulk={false}
              emptyText="여러 장을 한 번에 고르면 올린 순서대로 [사진] 자리가 잡혀요"
            />
          </div>

          <button
            type="button"
            data-testid="photo-first-generate"
            onClick={runPhotoFirst}
            disabled={photoBusy || loading || !photos.length}
            className="btn btn-primary mt-3 h-[52px] w-full text-[17px] font-bold"
          >
            <Icon name="spark" className="h-5 w-5" />
            {photoBusy || loading ? '사진으로 글을 쓰는 중…' : '✨ 이 사진들로 글 만들기'}
          </button>
          <p className="mt-1.5 text-center text-[13px] leading-relaxed text-[#2b6fd6]">
            {photos.length
              ? `사진 ${photos.length}장 · ★대표사진 ${photos.findIndex((p) => p.starred) >= 0 ? `${photos.findIndex((p) => p.starred) + 1}번` : '첫 사진'} · 소제목과 [사진] 자리를 소감 위치에 맞춰 배치해요`
              : '사진을 올리면 이 버튼이 켜져요.'}
          </p>
        </section>

        <section className="card flex flex-wrap items-center gap-2 px-4 py-2.5">
          <Icon name="voice" className="h-4 w-4 text-[#6b7684]" />
          <span className="text-[13.5px] text-[#4e5968]">
            말투 <b className="font-semibold">{blogPreset(campaign.blog?.presetId).label}</b> ·{' '}
            {lengthLabel(campaign.length)}
          </span>
          <button
            type="button"
            className="ml-auto text-[13px] font-semibold text-[#2b6fd6]"
            onClick={() => patch({ step: 0 })}
          >
            0단계에서 바꾸기
          </button>
        </section>

        <section className="card p-4" data-testid="step1-style-chips">
          <h2 className="text-[16.5px] font-bold text-[#191f28]">말투 · 글 길이 · 소제목 개수</h2>
          <p className="hint mt-1">한눈에 보고 누르면 바로 반영돼요. AI 프롬프트와 내장 생성기 모두에 적용됩니다.</p>
          <div className="mt-3">
            <StyleChips rows={['voice', 'length', 'headings']} />
          </div>
        </section>

        <section className="card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[16.5px] font-bold text-[#191f28]">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#e8f3ff] text-[13px] font-bold text-[#1b64da]">
                  1
                </span>
                캠페인 안내문
              </h2>
              <p className="hint mt-1">
                리뷰노트·디너의여왕 안내문을 <b className="font-semibold text-[#6b7684]">통째로</b> 붙여넣으세요. 조건과 매장 정보(주소·영업시간·휴무·전화·주차)가 함께 채워집니다.
              </p>
            </div>
            {!campaign.noticeText && (
              <button type="button" className="btn btn-soft btn-xs" onClick={() => patch({ noticeText: SAMPLE_NOTICE })}>
                예시 안내문 넣어 보기
              </button>
            )}
          </div>

          <textarea
            className="input mt-3 min-h-[180px] resize-y text-[15px] leading-relaxed"
            placeholder={`[리뷰노트] ○○ 맛집 체험단 모집\n\n■ 제공 내역 : ...\n■ 영업시간 : 매일 11:00~21:00\n■ 정기휴무 : 매주 월요일\n■ 체험 가능 요일 : 수~일 17:00~21:00\n■ 필수 키워드 : ...\n■ 미션 : 사진 15장, 1,000자, 지도, 동영상, 공정위 문구`}
            value={campaign.noticeText}
            onChange={(e) => patch({ noticeText: e.target.value })}
            onPaste={(e) => {
              const el = e.currentTarget
              setTimeout(() => {
                const next = el.value || ''
                if (next.trim().length >= 40) runParse(next)
              }, 30)
            }}
          />

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-primary" onClick={() => runParse()}>
              <Icon name="spark" className="h-4 w-4" />
              조건 자동 추출
            </button>
            {campaign.noticeText && (
              <button
                type="button"
                className="btn btn-line btn-sm"
                onClick={() => patch({ noticeText: '', parsed: null })}
              >
                지우기
              </button>
            )}
            <span className="hint">
              {campaign.parsed
                ? `${campaign.parsed.total}개 중 ${campaign.parsed.recognized}개 인식 · 빈칸은 아래에서 고칠 수 있어요`
                : '업체명·키워드·글자 수·마감·영업시간·주소·전화·주차를 찾아냅니다'}
            </span>
          </div>
        </section>

        <BannerWarning campaign={campaign} />

        <section className="card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[16.5px] font-bold text-[#191f28]">
                <span className="flex h-5 items-center gap-1 rounded-md bg-[#e8f3ff] px-1.5 text-[12.5px] font-bold text-[#1b64da]">
                  플레이스
                </span>
                복붙 자동 채움
              </h2>
              <p className="hint mt-1">
                네이버 지도에서 <b className="font-semibold text-[#6b7684]">공유 &gt; 링크 복사</b>한 주소만 붙여넣으면 상호·주소·전화·영업시간·휴무·주차·메뉴를 읽어 <b className="font-semibold text-[#6b7684]">빈 칸만</b> 채워요. 매장 정보를 직접 복사해 붙여넣어도 돼요.
              </p>
            </div>
            <a
              className="btn btn-line btn-sm"
              href={placeSearchUrl}
              target="_blank"
              rel="noreferrer"
              title="네이버 지도·플레이스에서 매장을 검색합니다"
            >
              <Icon name="external" className="h-3.5 w-3.5" />
              네이버 플레이스 검색 열기
            </a>
          </div>

          {/* ① 링크만 붙여넣기 — 가장 빠른 길을 맨 위에 둔다 */}
          <div
            className="mt-3 rounded-xl border-2 border-dashed px-3 py-3"
            style={{ borderColor: 'var(--d-line, #dbe3ec)', background: 'var(--d-paper-2, #f8fafc)' }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="chip chip-brand">🔗 링크로 자동 채우기</span>
              <span className="hint">naver.me · m.place.naver.com · map.naver.com 주소 모두 돼요</span>
            </div>
            <div className="mt-2 flex flex-col gap-1.5 sm:flex-row">
              <input
                className="input flex-1 text-[14px]"
                placeholder="https://naver.me/XXXX"
                value={campaign.placeLink || ''}
                onChange={(e) => {
                  patch({ placeLink: e.target.value })
                  if (placeLinkError) setPlaceLinkError('')
                }}
                onPaste={onPlaceLinkPaste}
                onBlur={() => {
                  const v = String(campaign.placeLink || '').trim()
                  if (v && isPlaceLink(v) && v !== lastPlaceLink.current && !placeBusy) loadPlaceLink(v)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    loadPlaceLink()
                  }
                }}
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
              />
              <button
                type="button"
                className="btn btn-primary flex-none"
                onClick={() => loadPlaceLink()}
                disabled={placeBusy}
              >
                <Icon name="link" className="h-4 w-4" />
                {placeBusy ? '읽는 중…' : '자동 채우기'}
              </button>
            </div>

            {placeLinkError && (
              <p className="mt-1.5 rounded-lg bg-[#fbf3f2] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#b9473f]">
                {placeLinkError}
              </p>
            )}

            {campaign.placeInfo && !placeLinkError && (
              <div className="mt-2 rounded-xl border border-[#d7e7db] bg-[#f6fbf7] px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="flex items-center gap-1 text-[14.5px] font-bold text-[#1f6b45]">
                    <Icon name="check" className="h-4 w-4" />
                    {campaign.placeInfo.name}
                  </span>
                  {campaign.placeInfo.category && <span className="chip">{campaign.placeInfo.category}</span>}
                  {campaign.placeInfo.rating ? <span className="chip">★ {campaign.placeInfo.rating}</span> : null}
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] leading-relaxed text-[#4e5968]">
                  {placeSummaryLines(campaign.placeInfo).map((line) => (
                    <span key={line}>· {line}</span>
                  ))}
                </div>
                {campaign.placeInfo.menuText && (
                  <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-[#4e5968]">
                    메뉴: {campaign.placeInfo.menuText}
                  </p>
                )}
              </div>
            )}
          </div>

          <p className="hint mt-3">링크가 없으면 아래에 매장 정보를 통째로 복사해 붙여넣어도 돼요.</p>

          <textarea
            className="input mt-1.5 min-h-[110px] resize-y text-[14px] leading-relaxed"
            placeholder={'예)\n포항 오션뷰 파티룸\n포항시 북구 해안로 12 2층\n영업시간\n매일 10:00 - 22:00\n휴무일\n매주 화요일\n전화번호\n054-242-7777\n주차\n건물 뒤 2시간 무료\n메뉴\n기본 3시간 60,000원'}
            value={placeText}
            onChange={(e) => setPlaceText(e.target.value)}
            onPaste={(e) => {
              const el = e.currentTarget
              setTimeout(() => {
                const next = String(el.value || '').trim()
                // 주소 하나만 붙여넣었으면 복붙 파서 대신 링크로 바로 읽어 온다.
                if (next.length < 200 && isPlaceLink(next) && !/\n/.test(next)) {
                  patch({ placeLink: next })
                  setPlaceText('')
                  loadPlaceLink(next)
                }
              }, 30)
            }}
          />

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-soft" onClick={runPlaceParse}>
              <Icon name="clipboard" className="h-4 w-4" />
              빈 칸만 채우기
            </button>
            <button
              type="button"
              className="btn btn-line btn-sm"
              onClick={() => {
                setPlaceText(SAMPLE_PLACE)
                setPlaceResult(null)
              }}
            >
              예시 붙여넣기
            </button>
            {placeText && (
              <button
                type="button"
                className="btn btn-line btn-sm"
                onClick={() => {
                  setPlaceText('')
                  setPlaceResult(null)
                }}
              >
                비우기
              </button>
            )}
            <span className="hint">
              {placeResult
                ? placeResult.filled.length
                  ? `${placeResult.filled.length}칸 채움 · ${placeResult.filled
                      .map((k) => BIZ_FIELDS.find(([x]) => x === k)[1])
                      .join(' · ')}`
                  : '읽을 수 있는 칸이 없었어요'
                : '붙여넣으면 영업시간·주소·전화·주차·메뉴를 자동으로 나눠 담아요'}
            </span>
          </div>
        </section>

        <section className="card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[16.5px] font-bold text-[#191f28]">추출된 조건</h2>
            <Badge tone="gray">직접 고칠 수 있어요</Badge>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="필수 키워드" hint="쉼표로 구분해요. 본문 검수는 이 키워드로 셉니다." className="sm:col-span-2">
              <input
                className="input"
                value={kwText}
                placeholder="예: 포항 파티룸, 포항 파티룸 추천"
                onChange={(e) => setKwText(e.target.value)}
                onBlur={commitKeywords}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    commitKeywords()
                  }
                }}
              />
            </Field>

            <Field label="필수 해시태그" hint="한 글자도 바꾸지 말아야 하는 태그예요." className="sm:col-span-2">
              <input
                className="input"
                value={(cond.hashtags || []).join(' ')}
                placeholder={
                  (cond.keywords || []).slice(0, 2).map((k) => `#${String(k).replace(/\s+/g, '')}`).join(' ') ||
                  '#지역 #업종'
                }
                onChange={(e) =>
                  setCond(
                    'hashtags',
                    Array.from(
                      new Set(
                        e.target.value
                          .split(/\s+/)
                          .filter(Boolean)
                          .map((t) => (t.startsWith('#') ? t : `#${t}`))
                      )
                    )
                  )
                }
              />
            </Field>

            <Field label="최소 글자 수 (공백 제외)">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  className="input"
                  value={cond.minChars ?? ''}
                  placeholder="1000"
                  onChange={(e) => setCond('minChars', e.target.value === '' ? null : Number(e.target.value))}
                />
                <span className="flex-none text-[14px] text-[#6b7684]">자</span>
              </div>
            </Field>

            <Field label="사진 장수">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  className="input"
                  value={cond.photoMin ?? ''}
                  placeholder="15"
                  onChange={(e) => setCond('photoMin', e.target.value === '' ? null : Number(e.target.value))}
                />
                <span className="flex-none text-[14px] text-[#6b7684]">장</span>
              </div>
            </Field>

            <Field label="마감일">
              <input
                type="date"
                className="input"
                value={cond.deadline || ''}
                onChange={(e) => setCond('deadline', e.target.value)}
              />
            </Field>

            <Field label="체험 기간">
              <input
                className="input"
                value={cond.visitWindow || ''}
                placeholder="2026-12-01 ~ 2026-12-20"
                onChange={(e) => setCond('visitWindow', e.target.value)}
              />
            </Field>

            <Field label="체험 가능 요일" hint="고객용 영업시간과 따로 적어요.">
              <input
                className="input"
                value={cond.visitDays || ''}
                placeholder="예: 토 / 일"
                onChange={(e) => setCond('visitDays', e.target.value)}
              />
            </Field>

            <Field label="체험 가능 시간">
              <input
                className="input"
                value={cond.visitTime || ''}
                placeholder="예: 오후 1시 ~ 오후 4시 30분"
                onChange={(e) => setCond('visitTime', e.target.value)}
              />
            </Field>

            <Field label="예약 안내" className="sm:col-span-2">
              <input
                className="input"
                value={cond.reservation || ''}
                placeholder="예: 당일 예약 및 방문 가능"
                onChange={(e) => setCond('reservation', e.target.value)}
              />
            </Field>

            <Field label="제공 내역" className="sm:col-span-2">
              <input
                className="input"
                value={cond.provide || ''}
                placeholder="예: 파티룸 3시간 이용 (4인 기준)"
                onChange={(e) => setCond('provide', e.target.value)}
              />
            </Field>
          </div>

          <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
            <Tri label="동영상·GIF 필요" value={cond.needVideo} onChange={(v) => setCond('needVideo', v)} />
            <Tri label="네이버 지도 필요" value={cond.needMap} onChange={(v) => setCond('needMap', v)} />
            <Tri label="공정위 문구 필요" value={cond.needFairTrade} onChange={(v) => setCond('needFairTrade', v)} />
            <Tri label="배너 삽입 필요" value={cond.needBanner} onChange={(v) => setCond('needBanner', v)} />
            <Tri label="영수증 리뷰 필요" value={cond.needReceipt} onChange={(v) => setCond('needReceipt', v)} />
            <Tri label="AI 리뷰 금지" value={cond.aiBanned} onChange={(v) => setCond('aiBanned', v)} />
          </div>

          <Field label="주의사항" hint="금지 문구·표기 규칙이 있으면 적어 두세요." className="mt-3">
            <input
              className="input"
              value={cond.cautions || ''}
              placeholder="예: AI 리뷰 금지 · 직접 찍은 사진만 · 전체 공개 6개월 유지"
              onChange={(e) => setCond('cautions', e.target.value)}
            />
          </Field>

          <Field
            label="사장님 요청 사항"
            hint="강조해 달라는 점·꼭 언급할 내용. 글에 따로 적지 않고 본문 흐름에 자연스럽게 녹여요."
            className="mt-3"
          >
            <input
              className="input"
              value={cond.ownerRequests || ''}
              placeholder="예: 국내산 재료 사용 강조 · 단체석 있다는 점 언급"
              onChange={(e) => setCond('ownerRequests', e.target.value)}
            />
          </Field>
        </section>

        <section className="card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16.5px] font-bold text-[#191f28]">업체 기본 정보</h2>
              <p className="hint mt-1">
                안내문·플레이스에서 찾은 값이 자동으로 들어와요. 확인되지 않은 값은 글에{' '}
                <b className="font-semibold">[확인 필요]</b>로 나가고, 지어내지 않아요.
              </p>
            </div>
            <Badge tone={bizCount >= 5 ? 'ok' : bizCount >= 3 ? 'brand' : 'warn'}>{bizCount}/7 채움</Badge>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="상호" className="sm:col-span-2" right={isMissing(biz.name) ? <Badge tone="warn">확인 필요</Badge> : null}>
              <input
                className="input"
                value={biz.name}
                placeholder="업체명"
                onChange={(e) => setBiz('name', e.target.value)}
              />
            </Field>
            <Field
              label="주소"
              className="sm:col-span-2"
              right={isMissing(biz.address) ? <Badge tone="warn">확인 필요</Badge> : null}
              hint="네이버 플레이스 주소(m.place.naver.com)를 붙여 넣으면 좋아요."
            >
              <input className="input" value={biz.address} placeholder="주소" onChange={(e) => setBiz('address', e.target.value)} />
            </Field>
            <Field label="전화" right={isMissing(biz.phone) ? <Badge tone="warn">확인 필요</Badge> : null}>
              <input className="input" value={biz.phone} placeholder="전화번호" onChange={(e) => setBiz('phone', e.target.value)} />
            </Field>
            <Field
              label="영업시간 (고객용 실제)"
              right={isMissing(biz.hours) ? <Badge tone="warn">확인 필요</Badge> : null}
              hint="체험단 방문 시간이 아니라, 손님이 실제로 이용할 수 있는 시간이에요."
            >
              <input
                className="input"
                value={biz.hours}
                placeholder="예: 매일 11:00~21:00"
                onChange={(e) => setBiz('hours', e.target.value)}
              />
            </Field>
            <Field label="정기휴무" right={isMissing(biz.holiday) ? <Badge tone="warn">확인 필요</Badge> : null}>
              <input
                className="input"
                value={biz.holiday}
                placeholder="예: 매주 월요일"
                onChange={(e) => setBiz('holiday', e.target.value)}
              />
            </Field>
            <Field label="주차" right={isMissing(biz.parking) ? <Badge tone="warn">확인 필요</Badge> : null}>
              <input
                className="input"
                value={biz.parking}
                placeholder="예: 건물 뒤 2시간 무료"
                onChange={(e) => setBiz('parking', e.target.value)}
              />
            </Field>
            <Field label="메뉴·가격" className="sm:col-span-2" hint="플레이스 복붙에서 읽은 메뉴를 그대로 넣어 두면 원고에 가격이 들어가요.">
              <input
                className="input"
                value={biz.menus}
                placeholder="예: 물회 15,000원 · 오징어통숙회 20,000원"
                onChange={(e) => setBiz('menus', e.target.value)}
              />
            </Field>
          </div>

          <div className="mt-3 rounded-xl border border-[#f3ead5] bg-[#fdf9ef] px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[14px] font-semibold text-[#8f6623]">
                <Icon name="clock" className="h-4 w-4" />
                체험단 방문 가능 시간
              </span>
              <Badge tone="warn">영업시간 아님</Badge>
            </div>
            <input
              className="input mt-2"
              value={cond.visitTime || ''}
              placeholder="예: 수~일 17:00~21:00 (토요일 제외)"
              onChange={(e) => setCond('visitTime', e.target.value)}
            />
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#8f6623]/85">
              이 시간은 내가 체험단으로 방문할 수 있는 시간이에요. 고객용 영업시간 칸과 섞이지 않게 따로 보관하고, 원고의 ⏰ 영업시간 줄에는 쓰지 않아요.
            </p>
          </div>
        </section>

        <section className="card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[16.5px] font-bold text-[#191f28]">내 방문 메모</h2>
            <div className="flex flex-wrap items-center gap-2">
              <span className="hint hidden sm:inline">말하듯 편하게</span>
              <MicButton dictation={dictation} />
            </div>
          </div>
          <p className="hint mt-1">
            실제로 겪은 일만 적어 주세요. 여기 적힌 것만 사실로 쓰고, 사진 자리도 이 내용에 맞춰 잡아 드려요.
          </p>

          <div className="mt-3">
            <p className="mb-1.5 text-[13.5px] font-semibold text-[#6b7684]">업종 프리셋</p>
            <Seg options={industryOptions} value={campaign.industry} onChange={(v) => patch({ industry: v })} />
            <p className="hint mt-1.5">업종마다 사진 컷 구성표가 달라져요. 프롬프트에 함께 들어갑니다.</p>
          </div>

          <textarea
            className="input mt-3 min-h-[150px] resize-y text-[15px] leading-relaxed"
            placeholder={`예)\n- 4명이서 방문, 룸 넓고 조용했음\n- 생일 데코 미리 해 주심\n- 주차는 건물 뒤 (요금은 확인 필요)`}
            value={campaign.memo}
            onChange={(e) => patch({ memo: e.target.value })}
          />
          <DictationStatus dictation={dictation} />
          <p className="hint mt-1.5">음성은 크롬에서 잘 돼요. 말한 내용은 앞에 쓴 메모를 지우지 않고 뒤에 이어 붙습니다.</p>

          <div className="mt-3 rounded-2xl border border-[#cfe0fb] bg-[#f5f9ff] p-3">
            <button
              type="button"
              onClick={() => runQuick()}
              disabled={quickBusy || loading}
              className="btn btn-primary h-[52px] w-full text-[17px] font-bold"
            >
              {quickBusy || loading ? '글이 나오는 중…' : '✨ 바로 글 뽑기'}
            </button>
            <p className="mt-1.5 text-center text-[13px] leading-relaxed text-[#2b6fd6]">
              {canGenerate
                ? `${
                    provider === 'anthropic' ? 'Claude' : 'GPT'
                  }가 말한 메모로 매번 새롭게 써 줘요. 마이크를 끄면 자동으로 쓰기 시작해요.`
                : '지금은 내장 생성기로 바로 써 드려요. API 키를 한 번 넣어 두면 매번 새롭게 GPT가 써 줘요.'}
            </p>

            {campaign.draft?.body && (
              <div className="mt-3 overflow-hidden rounded-xl border border-[#e5e8eb] bg-white">
                <div className="flex items-center justify-between gap-2 border-b border-[#e5e8eb] px-3 py-2">
                  <p className="text-[14px] font-bold text-[#191f28]">
                    완성 글{' '}
                    <span className="font-medium text-[#8b95a1]">
                      · 공백 포함 {draftCharsWithSpace.toLocaleString()}자 · 공백 제외 {draftChars.toLocaleString()}자
                    </span>
                  </p>
                  <div className="flex flex-none items-center gap-1">
                    <button
                      type="button"
                      className="btn btn-soft btn-xs"
                      onClick={() => copy(campaign.draft.body, '본문을 복사했어요.')}
                    >
                      본문 복사
                    </button>
                    <button type="button" className="btn btn-primary btn-xs" onClick={copyAll}>
                      제목+본문+해시태그 한 번에 복사
                    </button>
                    <button type="button" className="btn btn-line btn-xs" onClick={() => setQuickOpen((v) => !v)}>
                      {quickOpen ? '접기' : '펼치기'}
                    </button>
                  </div>
                </div>
                {quickOpen && (
                  <div className="px-3 py-3">
                    <WriteBar campaign={campaign} compact />
                    <p className="mt-3 text-[17px] font-bold leading-snug text-[#191f28]">
                      {campaign.draft.title || '제목 없음'}
                    </p>
                    <div className="thin-scroll mt-2 max-h-[62vh] overflow-y-auto whitespace-pre-wrap rounded-lg bg-[#fbfcfd] px-3 py-3 text-[15px] leading-[1.85] text-[#333d4b]">
                      {campaign.draft.body}
                    </div>
                    {campaign.draft.hashtags && (
                      <p className="mt-2 break-words text-[13.5px] leading-relaxed text-[#3182f6]">
                        {campaign.draft.hashtags}
                      </p>
                    )}
                    {cond.minChars && draftChars < cond.minChars && (
                      <p className="mt-2 rounded-lg bg-[#fdf9ef] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#8f6623]">
                        최소 {cond.minChars.toLocaleString()}자보다 {(cond.minChars - draftChars).toLocaleString()}자 적어요.
                        메뉴·분위기 이야기를 한두 문장만 더 말하고 다시 뽑으면 채워져요.
                      </p>
                    )}
                    {campaign.extras?.tips && (
                      <div className="mt-2 rounded-lg bg-[#f9fafb] px-2.5 py-2">
                        <p className="text-[13px] font-semibold text-[#6b7684]">사진 배치 팁</p>
                        <p className="mt-0.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#4e5968]">
                          {campaign.extras.tips}
                        </p>
                      </div>
                    )}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <button type="button" className="btn btn-soft btn-sm" onClick={() => patch({ step: 2 })}>
                        검수 화면에서 고치기
                        <Icon name="chevron" className="h-4 w-4" />
                      </button>
                      <button type="button" className="btn btn-line btn-sm" onClick={() => copy(campaign.draft.title, '제목을 복사했어요.')}>
                        제목 복사
                      </button>
                      <button
                        type="button"
                        className="btn btn-line btn-sm"
                        onClick={() => copy(campaign.draft.hashtags, '해시태그를 복사했어요.')}
                      >
                        해시태그 복사
                      </button>
                    </div>
                    <div className="mt-2">
                      <WriteBar campaign={campaign} />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="card p-4">
          <h2 className="text-[16.5px] font-bold text-[#191f28]">글쓰기 스타일</h2>
          <div className="mt-3 space-y-2">
            {REFERENCE_STYLES.map((r) => {
              const active = referenceStyle(campaign.tone?.referenceStyle).id === r.id
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => patch((c) => ({ tone: { ...c.tone, referenceStyle: r.id } }))}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    active ? 'border-[#3182f6] bg-[#f5f9ff]' : 'border-[#e5e8eb] bg-white hover:bg-[#f9fafb]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={`flex h-4 w-4 flex-none items-center justify-center rounded-full border ${
                        active ? 'border-[#3182f6] bg-[#3182f6] text-white' : 'border-[#d1d6db] text-transparent'
                      }`}
                    >
                      <Icon name="check" className="h-2.5 w-2.5" strokeWidth={3} />
                    </span>
                    <span className="text-[15px] font-bold text-[#191f28]">{r.label}</span>
                    {r.id === 'custom-gpt' && <Badge tone="brand">기본</Badge>}
                  </span>
                  <span className="mt-1 block pl-6 text-[13.5px] leading-relaxed text-[#6b7684]">{r.desc}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1 pl-6">
                    {r.points.map((t) => (
                      <span key={t} className="chip">
                        {t}
                      </span>
                    ))}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="mt-4 grid gap-4 border-t border-[#f2f4f6] pt-3 sm:grid-cols-2">
            <div>
              <p className="label">줄바꿈</p>
              <Seg
                options={[
                  { value: 'short', label: '모바일 짧은 줄형' },
                  { value: 'sentence', label: '문장형' },
                ]}
                value={campaign.tone.lineMode}
                onChange={(v) => patch((c) => ({ tone: { ...c.tone, lineMode: v } }))}
              />
              <p className="hint mt-1.5">짧은 줄형은 한 문장을 2~3어절씩 끊어 모바일에서 읽기 좋게 씁니다.</p>
            </div>
            <div>
              <p className="label">블로그 말투 프리셋</p>
              <p className="mt-1 text-[14.5px] font-semibold text-[#333d4b]">
                {blogPreset(campaign.blog?.presetId).label}
                <span className="ml-1.5 text-[13px] font-medium text-[#8b95a1]">{blogPreset(campaign.blog?.presetId).tag}</span>
              </p>
              <p className="hint mt-1.5">위 말투 칩과 함께 적용돼요. 블로그 프리셋은 0단계에서 바꿀 수 있어요.</p>
            </div>
          </div>
          <div className="mt-4 border-t border-[#f2f4f6] pt-3">
            <Toggle
              checked={campaign.tone.soften}
              onChange={(v) => patch((c) => ({ tone: { ...c.tone, soften: v } }))}
              label="단정 표현은 추측으로 완화"
              hint="'확실히' 대신 '~인 것 같아요'. 검수에서 단정 표현도 함께 찾아 드려요."
            />
          </div>
          <div className="mt-3 border-t border-[#f2f4f6] pt-3">
            <Toggle
              checked={Boolean(campaign.faq)}
              onChange={(v) => patch({ faq: v })}
              label="질문형 소제목 + FAQ 3개 넣기"
              hint="사람들이 실제로 검색하는 질문을 소제목 1~2곳에 넣고, 글 끝에 자주 묻는 질문 3개를 붙여요."
            />
          </div>
        </section>

        <section className="card border-[#3182f6] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[16.5px] font-bold text-[#191f28]">AI·프롬프트로 더 다듬기</h2>
              <p className="hint mt-0.5">
                위에서 뽑은 글을 처음부터 다시 쓰거나, 프롬프트를 복사해 Claude·ChatGPT에서 쓸 수 있어요.
              </p>
            </div>
            <Badge tone={canGenerate ? 'ok' : 'gray'}>
              {canGenerate ? `${provider === 'anthropic' ? 'Claude' : 'OpenAI'} · ${model}` : '무료 AI로 생성'}
            </Badge>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn btn-line"
              onClick={() => generate(undefined, { goComplete: false })}
              disabled={loading}
            >
              <Icon name="spark" className="h-4 w-4" />
              {loading ? '초안 쓰는 중… (1~2분)' : 'AI로 처음부터 다시 쓰기'}
            </button>
            <button
              type="button"
              className="btn btn-line btn-sm"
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
            <button type="button" className="btn btn-line btn-sm" onClick={() => patch({ step: 2 })}>
              검수 화면으로
              <Icon name="chevron" className="h-4 w-4" />
            </button>
          </div>

          {error && (
            <p className="mt-2 rounded-lg bg-[#fbf3f2] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#b9473f]">{error}</p>
          )}

          <div className="mt-4 border-t border-[#f2f4f6] pt-3">
            <p className="label">출력 범위</p>
            <Seg
              options={[
                { value: 'blog', label: '블로그 글만' },
                { value: 'bundle', label: '원샷 풀세트 (영수증·클립·캡션)' },
              ]}
              value={campaign.outputScope || 'blog'}
              onChange={(v) => patch({ outputScope: v })}
            />
            <p className="hint mt-1.5">
              풀세트를 고르면 같은 방문 기록으로 영수증 리뷰·클립 자막·인스타·스레드 캡션까지 한 번에 받아 2단계 부가 산출물에 담아요.
            </p>
          </div>

          <details className="mt-4 rounded-xl border border-[#e5e8eb] bg-[#fbfcfd] px-3 py-2.5">
            <summary className="cursor-pointer text-[14px] font-semibold text-[#4e5968]">
              레퍼런스·내 글 넣기 (선택)
            </summary>
            <label className="mt-2 block text-[13.5px] font-semibold text-[#4e5968]">다른 블로그 상위 노출 글</label>
            <textarea
              className="input mt-1 min-h-[90px] resize-y text-[14px] leading-relaxed"
              placeholder="같은 키워드로 상위에 노출되는 다른 블로그 글의 제목·소제목·본문 일부를 붙여넣으면, 구성과 다루는 정보만 참고해요. 문장은 따라 쓰지 않아요."
              value={campaign.references || ''}
              onChange={(e) => patch({ references: e.target.value })}
            />
            <label className="mt-3 block text-[13.5px] font-semibold text-[#4e5968]">내 최근 체험단 글 2개</label>
            <textarea
              className="input mt-1 min-h-[90px] resize-y text-[14px] leading-relaxed"
              placeholder="내가 쓴 최근 체험단 글 본문을 붙여넣으면 그 말투·소제목 형식·구성을 따라 써요. 업체·메뉴·가격 같은 사실은 가져오지 않아요."
              value={campaign.myRefs || ''}
              onChange={(e) => patch({ myRefs: e.target.value })}
            />
          </details>
        </section>

        <section className="card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[16.5px] font-bold text-[#191f28]">체험단 신청 코멘트 2줄</h2>
              <p className="hint mt-1">
                신청할 때 붙여넣는 문장이에요. 위 조건의 사진 장수·글자 수가 그대로 들어갑니다.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => copy(applyComment, '신청 코멘트를 복사했어요. [링크]만 대표 포스팅 주소로 바꿔 주세요.')}
            >
              <Icon name="copy" className="h-3.5 w-3.5" />
              2줄 복사
            </button>
          </div>

          <div className="mt-3 rounded-xl border border-[#e5e8eb] bg-[#fbfcfd] px-3 py-2.5">
            <p className="text-[15.5px] leading-[1.6] text-[#333d4b]">{applyComment.split('\n')[0]}</p>
            <p className="mt-1 text-[15.5px] leading-[1.6] text-[#333d4b]">{applyComment.split('\n')[1]}</p>
          </div>

          <p className="hint mt-2">
            [링크]는 그동안 쓴 글 중 가장 잘 나온 글로 바꿔 주세요. 담당자는 링크를 5초만 보고 판단해요.
          </p>
        </section>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-[92px] lg:self-start">
        <ConditionSummary campaign={campaign} />

        <section className="card p-4">
          <p className="text-[15px] font-bold text-[#191f28]">다음은 검수</p>
          <p className="hint mt-1">
            초안을 붙여넣으면 자동 검수와 3단 썸네일(자동 채움)까지 2단계 한 화면에서 끝나요.
          </p>
          <button type="button" className="btn btn-primary mt-3 w-full" onClick={() => patch({ step: 2 })}>
            검수 화면으로
            <Icon name="chevron" className="h-4 w-4" />
          </button>
          <button type="button" className="btn btn-line btn-sm mt-2 w-full" onClick={() => setCheckOpen(true)}>
            지금 글 점검
          </button>
        </section>

        <section className="card bg-[#f9fafb] p-4">
          <p className="text-[14px] font-semibold text-[#4e5968]">안내문이 길어도 괜찮아요</p>
          <p className="hint mt-1">모집 공고·유의사항·해시태그까지 전부 붙여넣으세요. 필요한 줄만 골라 읽습니다.</p>
        </section>
      </aside>
    </div>
  )
}
