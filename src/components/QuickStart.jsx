import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../context.js'
import { useGeneration } from '../lib/generation.js'
import { Icon } from '../ui.jsx'
import { BLOG_PRESETS, blogPreset } from '../lib/blogTone.js'
import { LENGTH_PRESETS } from '../lib/length.js'
import { fetchPlaceInfo, isPlaceLink, placeToCampaign, placeSummaryLines, applyPlace } from '../lib/placeInfo.js'
import {
  fetchCampaignInfo,
  isCampaignLink,
  campaignInfoToPatch,
  campaignSummaryRows,
  markNoticeParsed,
} from '../lib/campaignInfo.js'
import { parseNotice } from '../lib/parse.js'
import { EXTENSION_ZIP_URL, EXTENSION_ZIP_NAME } from '../lib/importBridge.js'
import { noticeToPatch, noticeFoundText } from '../lib/noticeMerge.js'
import { buildQuickDraft, quickExtras } from '../lib/quickdraft.js'
import { countChars, titleInfo, countHeadings, paragraphStats } from '../lib/checks.js'
import WriteBar from './WriteBar.jsx'

// 플레이스에서 읽은 값으로 빈 칸만 채운다. 내가 적은 값은 그대로 둔다.
export { applyPlace }

/** 리뷰노트 크롬 확장 안내 — ZIP 받기 + 설치 3단계 */
function ReviewNoteHelper() {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-2 rounded-xl border border-[#e3e8ef] bg-[#fbfcfd] px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="chip bg-[#e8f3ff] text-[#1b64da]">크롬 확장</span>
        <p className="text-[14.5px] font-bold text-[#333d4b]">리뷰노트에서 한 번에 가져오기</p>
      </div>
      <p className="mt-1 text-[13.5px] leading-relaxed text-[#4e5968]">
        PC 크롬에 한 번만 붙여 두면, 리뷰노트 캠페인 화면 오른쪽 아래{' '}
        <b className="text-[#1f6b45]">‘리뷰 스튜디오로 보내기’</b> 버튼 하나로 이 화면이 열리면서 키워드·제공
        내역·사진 장수·글자 수·마감일·플레이스 링크가 채워져 있어요.
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <a
          className="btn btn-soft btn-sm"
          href={EXTENSION_ZIP_URL}
          download={EXTENSION_ZIP_NAME}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Icon name="download" className="h-3.5 w-3.5" />
          확장 프로그램 받기 (ZIP)
        </a>
        <button
          type="button"
          className="btn btn-line btn-xs"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
        >
          설치 3단계 {open ? '접기' : '보기'}
        </button>
      </div>
      {open && (
        <div className="mt-1.5 rounded-lg bg-white px-2.5 py-2">
          <ol className="list-decimal space-y-0.5 pl-4 text-[13.5px] leading-relaxed text-[#4e5968]">
            <li>내려받은 ZIP 파일의 압축을 먼저 풀어 둡니다.</li>
            <li>
              크롬 주소창에 <code className="rounded bg-[#f2f4f6] px-1">chrome://extensions</code> 를 치고,
              오른쪽 위 <b>개발자 모드</b>를 켭니다.
            </li>
            <li>
              <b>압축해제된 확장 프로그램을 로드합니다</b>를 누르고 방금 풀어 둔 폴더를 고릅니다.
            </li>
          </ol>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#6b7684]">
            리뷰노트 캠페인 화면을 새로고침하면 오른쪽 아래에 파란 버튼이 생겨요. 버튼을 누르면 이 화면이
            새 탭으로 열립니다. (PC 크롬 전용)
          </p>
        </div>
      )}
    </div>
  )
}

/** 체험단 링크에서 읽은 조건 카드 — 초록(다 읽음) / 파랑(안내문 필요) */
function CampaignSummary({ info }) {
  const rows = campaignSummaryRows(info)
  const ok = !info.needsPaste
  const [missionOpen, setMissionOpen] = useState(false)
  return (
    <div
      className={`mt-2 rounded-xl border px-3 py-2.5 ${
        ok ? 'border-[#d7e7db] bg-[#f6fbf7]' : 'border-[#d9e6f7] bg-[#f5f9ff]'
      }`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`flex items-center gap-1 text-[15px] font-bold ${
            ok ? 'text-[#1f6b45]' : 'text-[#1b64da]'
          }`}
        >
          <Icon name={ok ? 'check' : 'spark'} className="h-4 w-4" />
          {info.platformLabel || '체험단'}
          {info.businessName ? ` · ${info.businessName}` : ''}
        </span>
        <span
          className={`chip ${
            ok ? 'bg-[#eaf5ee] text-[#1f6b45]' : 'bg-[#e8f3ff] text-[#1b64da]'
          }`}
        >
          {info.recognized}/{info.total} 자동
        </span>
        {info.fromNotice && (
          <span className="chip bg-[#eaf5ee] text-[#1f6b45]">안내문에서 읽음</span>
        )}
        {info.imported && (
          <span className="chip bg-[#eaf5ee] text-[#1f6b45]">리뷰노트에서 가져옴</span>
        )}
        {info.title && info.title !== info.businessName && (
          <span className="text-[12.5px] text-[#6b7684]">{info.title}</span>
        )}
      </div>

      <dl className="mt-1 space-y-0.5">
        {rows.map((row) => (
          <div key={row.label} className="flex gap-2 text-[13.5px] leading-relaxed">
            <dt className="flex-none text-[#8b95a1]">{row.label}</dt>
            <dd
              className={`min-w-0 flex-1 break-words ${
                row.label === '필수 키워드' ? 'font-semibold text-[#1b64da]' : 'text-[#333d4b]'
              } ${row.label === '업체 링크' ? 'break-all text-[#2b6fd6]' : ''} ${
                row.label === '제공 내역' ? 'line-clamp-3' : ''
              }`}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>

      {info.keywords?.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {info.keywords.map((k) => (
            <span key={k} className="chip chip-brand">
              {k}
            </span>
          ))}
        </div>
      )}

      {(info.missionText || info.sourceUrl) && (
        <div className="mt-1">
          {info.missionText && (
            <button
              type="button"
              className="text-[13px] font-semibold text-[#2b6fd6]"
              onClick={() => setMissionOpen((v) => !v)}
              aria-expanded={missionOpen}
            >
              {missionOpen ? '미션 접기' : '리뷰노트 미션 보기'}
            </button>
          )}
          <a
            className="ml-2 text-[13px] font-semibold text-[#2b6fd6] underline"
            href={info.sourceUrl || '#'}
            target="_blank"
            rel="noopener noreferrer"
          >
            캠페인 열기
          </a>
          {missionOpen && (
            <p className="mt-1 max-h-[180px] overflow-y-auto whitespace-pre-wrap rounded-lg bg-white px-2.5 py-2 text-[13px] leading-relaxed text-[#4e5968]">
              {info.missionText}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default function QuickStart() {
  const { campaign, state, patch, showToast, copy } = useApp()
  const { canGenerate, generate, error: aiError, setError: setAiError } = useGeneration()
  const [kwText, setKwText] = useState((campaign.conditions.keywords || []).join(', '))
  const [placeBusy, setPlaceBusy] = useState(false)
  const [placeError, setPlaceError] = useState('')
  const [campaignBusy, setCampaignBusy] = useState(false)
  const [campaignError, setCampaignError] = useState('')
  const [pasteText, setPasteText] = useState('')
  const [pasteOpen, setPasteOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [resultOpen, setResultOpen] = useState(true)
  const [aiBusy, setAiBusy] = useState(false)
  const lastFetched = useRef(campaign.placeInfo?.link || '')
  const lastCampaignFetched = useRef(campaign.campaignInfo?.sourceUrl || '')
  // 같은 링크를 두 번 부르지 않는다. (붙여넣기·블러·한 번에 글쓰기가 겹칠 때)
  const campaignInflight = useRef(new Map())

  const blog = campaign.blog || {}
  const preset = blogPreset(blog.presetId)
  const draft = campaign.draft || {}
  const extras = campaign.extras || {}
  // 초안과 함께 나온 부가 산출물 (영수증·클립·인스타·스레드)
  const extraItems = [
    ['영수증 리뷰', extras.receipt],
    ['클립 자막', extras.clip],
    ['인스타 캡션', extras.caption],
    ['스레드 캡션', extras.thread],
  ].filter(([, value]) => value)
  const hasDraft = Boolean(String(draft.body || '').trim())
  const chars = countChars(draft.body).noSpace
  const stats = paragraphStats(draft.body)
  const headings = countHeadings(draft.body)
  const titleOk = titleInfo(draft.title).ok
  const target = Math.max(
    Number(campaign.conditions?.minChars) || 0,
    LENGTH_PRESETS.find((l) => l.id === (campaign.length || 'normal'))?.chars || 1500
  )
  // 통과 기준은 체험단 최소 글자 수(minChars) 하나다. target은 글을 뽑을 때의 작성 목표라
  // minChars보다 클 수 있는데, 그걸 통과 기준으로 쓰면 1,000자 통과·1,500자 미달이 동시에 나온다.
  const minChars = Number(campaign.conditions?.minChars) || 0
  const passTarget = minChars || target
  const info = campaign.campaignInfo

  useEffect(() => {
    setKwText((campaign.conditions.keywords || []).join(', '))
  }, [campaign.id])

  const commitKeywords = () => {
    const list = kwText
      .split(/[,，、\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
    patch((c) => ({ conditions: { ...c.conditions, keywords: Array.from(new Set(list)) } }))
  }

  const setBlog = (patchObj) => patch((c) => ({ blog: { ...c.blog, ...patchObj } }))

  const loadPlace = async (linkOverride) => {
    const link = String(linkOverride ?? campaign.placeLink ?? '').trim()
    if (!link) {
      showToast('업체 링크를 먼저 넣어 주세요.')
      return null
    }
    setPlaceBusy(true)
    setPlaceError('')
    try {
      const place = await fetchPlaceInfo(link)
      lastFetched.current = link
      patch((c) => {
        const next = applyPlace(c, place)
        return {
          business: next.business,
          conditions: next.conditions,
          industry: next.industry,
          placeInfo: { ...next.placeInfo, link },
          name: next.name,
          placeLink: link,
        }
      })
      setKwText((prev) => prev || (placeToCampaign(place)?.keywords || []).join(', '))
      showToast(`${place.name} 정보를 불러왔어요.`)
      return place
    } catch (err) {
      setPlaceError(err.message || '가게 정보를 읽지 못했어요.')
      return null
    } finally {
      setPlaceBusy(false)
    }
  }

  // 붙여넣으면 바로 읽어 온다.
  const onPlacePaste = (e) => {
    const el = e.currentTarget
    setTimeout(() => {
      const value = (el.value || '').trim()
      if (value && isPlaceLink(value) && value !== lastFetched.current) loadPlace(value)
    }, 40)
  }

  /* ---------------------------------------------------------------- */
  /* 체험단 링크 → 키워드·사진 장수·글자 수·마감·플레이스 링크 자동 채움      */
  /* ---------------------------------------------------------------- */
  const loadCampaign = async (linkOverride) => {
    const link = String(linkOverride ?? campaign.campaignLink ?? '').trim()
    if (!link) {
      showToast('체험단 링크를 먼저 넣어 주세요.')
      return null
    }
    // 이미 같은 링크를 읽는 중이면 그 결과를 함께 기다린다.
    const running = campaignInflight.current.get(link)
    if (running) return running
    const task = readCampaign(link)
    campaignInflight.current.set(link, task)
    try {
      return await task
    } finally {
      campaignInflight.current.delete(link)
    }
  }

  const readCampaign = async (link) => {
    setCampaignBusy(true)
    setCampaignError('')
    try {
      const data = await fetchCampaignInfo(link)
      lastCampaignFetched.current = link
      patch((c) => {
        const next = campaignInfoToPatch(c, data)
        return {
          campaignLink: link,
          campaignInfo: { ...next.campaignInfo, sourceUrl: data.sourceUrl || link },
          business: next.business,
          conditions: next.conditions,
          industry: next.industry,
          name: next.name,
          parsed: next.parsed,
          placeLink: next.placeLink,
        }
      })
      setKwText((prev) => prev || (data.campaign?.keywords || []).join(', '))
      if (data.needsPaste) {
        setPasteOpen(true)
        showToast(
          data.platform === 'reviewnote'
            ? '리뷰노트 기본 정보만 읽었어요. 안내문을 붙여넣으면 조건이 채워져요.'
            : '기본 정보만 읽었어요. 안내문을 붙여넣으면 조건이 채워져요.'
        )
      } else {
        showToast(`조건 ${data.recognized}개를 링크에서 바로 채웠어요.`)
      }
      // 업체 링크가 비어 있으면 캠페인 페이지의 플레이스 링크로 이어서 채운다.
      const placeLink = data.campaign?.placeLink || ''
      let place = null
      if (placeLink && !String(campaign.placeLink || '').trim() && placeLink !== lastFetched.current) {
        place = await loadPlace(placeLink)
      }
      return { info: data, place }
    } catch (err) {
      setCampaignError(err.message || '체험단 안내를 읽지 못했어요.')
      if (err.needsPaste) setPasteOpen(true)
      return null
    } finally {
      setCampaignBusy(false)
    }
  }

  const onCampaignPaste = (e) => {
    const el = e.currentTarget
    setTimeout(() => {
      const value = (el.value || '').trim()
      if (value && isCampaignLink(value) && value !== lastCampaignFetched.current) loadCampaign(value)
      else if (value && !isCampaignLink(value)) setPasteOpen(true)
    }, 40)
  }

  // 링크가 막혔을 때: 안내문 글을 여기에 붙여넣으면 0단계에서 바로 조건을 읽는다.
  const runNoticeParse = (textOverride) => {
    const text = typeof textOverride === 'string' ? textOverride : pasteText
    if (!String(text || '').trim()) {
      showToast('안내문 글을 먼저 붙여넣어 주세요.')
      return
    }
    const result = parseNotice(text)
    patch((c) => {
      const next = noticeToPatch(c, result, text)
      return {
        ...next,
        // 링크 카드가 '안내문을 붙여넣어 달라'고 하던 상태면 안내문 기준으로 바꾼다.
        campaignInfo: c.campaignInfo ? markNoticeParsed(c.campaignInfo, result) : c.campaignInfo,
      }
    })
    setKwText(result.conditions.keywords.join(', '))
    showToast(
      result.recognized === 0
        ? '조건을 찾지 못했어요. 키워드 칸에 직접 적어 주세요.'
        : noticeFoundText(result)
    )
  }

  const onNoticePaste = (e) => {
    const el = e.currentTarget
    setTimeout(() => {
      const value = el.value || ''
      if (value.trim().length >= 40) runNoticeParse(value)
    }, 40)
  }

  /* ---------------------------------------------------------------- */
  /* ⚡ 한 번에 글쓰기 — 링크를 읽고, 규칙에 맞춰 초안을 바로 만든다          */
  /* ---------------------------------------------------------------- */
  const runOneClick = async (arg) => {
    if (busy) return
    const useAi = arg !== false
    setBusy(true)
    setResultOpen(true)
    let working = { ...campaign }
    try {
      // 1) 업체 링크가 있고 아직 안 읽었으면 먼저 읽는다.
      const link = String(campaign.placeLink || '').trim()
      const alreadyFetched =
        campaign.placeInfo && campaign.placeInfo.link && campaign.placeInfo.link === link
      if (link && isPlaceLink(link) && !alreadyFetched && lastFetched.current !== link) {
        const place = await loadPlace(link)
        if (place) working = applyPlace(working, place)
      } else if (campaign.placeInfo && !String(campaign.business?.name || '').trim()) {
        working = { ...working, business: { ...working.business, ...placeToCampaign(campaign.placeInfo)?.business } }
      }
      // 1-2) 체험단 링크가 있고 아직 안 읽었으면 조건을 먼저 채운다.
      const cLink = String(campaign.campaignLink || '').trim()
      const cFetched = campaign.campaignInfo?.sourceUrl === cLink || lastCampaignFetched.current === cLink
      if (cLink && isCampaignLink(cLink) && !cFetched) {
        const loaded = await loadCampaign(cLink)
        if (loaded?.info) {
          working = campaignInfoToPatch(working, loaded.info)
          if (loaded.place) working = applyPlace(working, loaded.place)
        }
      }
      // 2) 키워드를 안 적었으면 플레이스에서 만든 키워드를 쓴다.
      if (!(working.conditions.keywords || []).length && working.placeInfo) {
        const mapped = placeToCampaign(working.placeInfo)
        if (mapped?.keywords?.length) {
          working = { ...working, conditions: { ...working.conditions, keywords: mapped.keywords } }
        }
      }
      // 3) 내장 생성기로 바로 초안을 만든다. (API 키 없이도 즉시)
      const q = buildQuickDraft(working)
      patch((c) => ({
        business: working.business,
        conditions: working.conditions,
        industry: working.industry,
        placeInfo: working.placeInfo,
        name: working.name,
        draft: {
          ...c.draft,
          title: q.title,
          body: q.body,
          hashtags: q.hashtags,
          titleCandidates: q.titleCandidates || [],
        },
        extras: { ...c.extras, ...quickExtras(q) },
      }))
      setKwText((working.conditions.keywords || []).join(', '))
      if (useAi) {
        // 4) 빠른 틀 초안은 먼저 보여 주고, 무료 AI(또는 내 키)가 소감을 읽고 사람 말투로 다시 쓴다.
        showToast('빠른 초안을 먼저 보여 드려요. AI가 사람 말투로 다시 쓰는 중이에요(30초~1분).')
        // 지시문은 generation 이 고른다(무료 AI면 짧은 판, 내 키가 있으면 전체 프롬프트).
        const ok = await generate(undefined, { goComplete: false })
        if (!ok) {
          showToast('AI가 지금 답하지 못해서 빠른 틀 초안을 남겨 뒀어요. 아래 이유를 확인해 주세요.', 'danger')
        }
      } else {
        showToast(
          q.short
            ? '초안을 만들었어요. 체험 포인트를 한두 문장 더 적으면 더 채워져요.'
            : '초안을 만들었어요. 아래에서 확인하고 서식 복사로 넘어가세요.'
        )
      }
    } catch (err) {
      showToast(err.message || '초안을 만들지 못했어요.', 'danger')
    } finally {
      setBusy(false)
    }
  }

  const runAiDraft = async () => {
    if (!canGenerate) {
      showToast('AI로 다듬으려면 설정에서 Claude·OpenAI 키를 넣어 주세요.')
      return
    }
    setAiBusy(true)
    try {
      await generate(undefined, { goComplete: false })
    } finally {
      setAiBusy(false)
    }
  }

  const card = 'card p-4'

  return (
    <div className="space-y-3">
      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-[16.5px] font-bold text-[#191f28]">
              <span className="flex h-5 items-center rounded-md bg-[#e8f3ff] px-1.5 text-[12.5px] font-bold text-[#1b64da]">
                0단계
              </span>
              한 번에 글쓰기
            </h2>
            <p className="hint mt-1">
              말투 고르고, 링크 두 개(업체·체험단) 넣고, 먹은 메뉴만 몇 줄 적으면 초안이 바로 나와요.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-line btn-xs"
            onClick={() => patch({ step: 1 })}
          >
            안내문으로 꼼꼼히 쓰기
            <Icon name="chevron" className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 1. 내 블로그 말투 */}
        <div className="mt-4">
          <p className="label">1. 내 블로그 말투</p>
          <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
            {BLOG_PRESETS.map((p) => {
              const active = (blog.presetId || 'perfume7942') === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setBlog({ presetId: p.id })}
                  className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    active ? 'border-[#3182f6] bg-[#f5f9ff]' : 'border-[#e5e8eb] bg-white hover:bg-[#f9fafb]'
                  }`}
                  aria-pressed={active}
                >
                  <span className="flex items-center gap-1.5">
                    <span
                      className={`flex h-4 w-4 flex-none items-center justify-center rounded-full border ${
                        active ? 'border-[#3182f6] bg-[#3182f6] text-white' : 'border-[#d1d6db] text-transparent'
                      }`}
                    >
                      <Icon name="check" className="h-2.5 w-2.5" strokeWidth={3} />
                    </span>
                    <span className="truncate text-[15px] font-bold text-[#191f28]">{p.label}</span>
                  </span>
                  <span className="mt-0.5 block pl-[22px] text-[13px] font-semibold text-[#3182f6]">
                    {p.tag}
                  </span>
                  <span className="mt-0.5 block pl-[22px] text-[13px] leading-relaxed text-[#6b7684]">
                    {p.desc}
                  </span>
                </button>
              )
            })}
          </div>

          {preset.id === 'custom' && (
            <div className="mt-2 space-y-2 rounded-xl border border-[#e5e8eb] bg-[#fbfcfd] p-3">
              <label className="block text-[13.5px] font-semibold text-[#4e5968]">
                블로그 주소
                <input
                  className="input mt-1"
                  placeholder="https://blog.naver.com/내아이디"
                  value={blog.customUrl || ''}
                  onChange={(e) => setBlog({ customUrl: e.target.value })}
                />
              </label>
              <label className="block text-[13.5px] font-semibold text-[#4e5968]">
                샘플 문체 (내 글 3~5문장)
                <textarea
                  className="input mt-1 min-h-[90px] resize-y text-[14px] leading-relaxed"
                  placeholder="내가 쓴 글을 붙여넣으면 문장 길이·말투·소제목 형식을 그대로 따라 써요."
                  value={blog.customSample || ''}
                  onChange={(e) => setBlog({ customSample: e.target.value })}
                />
              </label>
              <p className="text-[13px] leading-relaxed text-[#2b6fd6]">
                글쓰기 버튼은 {blog.customUrl ? '넣은 블로그' : '네이버 기본 블로그'} 주소로 열려요.
              </p>
            </div>
          )}

          {preset.id !== 'custom' && (
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#6b7684]">
              {preset.points.map((t) => (
                <span key={t} className="chip mr-1">
                  {t}
                </span>
              ))}
            </p>
          )}
        </div>

        {/* 2. 업체 링크 */}
        <div className="mt-4 border-t border-[#f2f4f6] pt-3">
          <p className="label">2. 업체 링크 (네이버 플레이스)</p>
          <div className="mt-1.5 flex gap-1.5">
            <input
              className="input flex-1"
              placeholder="https://naver.me/XXXX 또는 m.place.naver.com/..."
              value={campaign.placeLink || ''}
              onChange={(e) => patch({ placeLink: e.target.value })}
              onPaste={onPlacePaste}
              onBlur={() => {
                const v = String(campaign.placeLink || '').trim()
                if (v && isPlaceLink(v) && v !== lastFetched.current) loadPlace(v)
              }}
              inputMode="url"
            />
            <button
              type="button"
              className="btn btn-primary flex-none"
              onClick={() => loadPlace()}
              disabled={placeBusy}
            >
              <Icon name="link" className="h-4 w-4" />
              {placeBusy ? '읽는 중…' : '정보 불러오기'}
            </button>
          </div>

          {placeError && (
            <p className="mt-1.5 rounded-lg bg-[#fbf3f2] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#b9473f]">
              {placeError}
            </p>
          )}

          {campaign.placeInfo && (
            <div className="mt-2 rounded-xl border border-[#d7e7db] bg-[#f6fbf7] px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="flex items-center gap-1 text-[14.5px] font-bold text-[#1f6b45]">
                  <Icon name="check" className="h-4 w-4" />
                  {campaign.placeInfo.name}
                </span>
                {campaign.placeInfo.category && (
                  <span className="chip">{campaign.placeInfo.category}</span>
                )}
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
              {campaign.placeInfo.features?.length > 0 && (
                <details className="mt-1">
                  <summary className="cursor-pointer text-[13px] font-semibold text-[#2b6fd6]">
                    특징 {campaign.placeInfo.features.length}줄 보기
                  </summary>
                  <ul className="mt-1 space-y-0.5">
                    {campaign.placeInfo.features.map((line, i) => (
                      <li key={i} className="text-[13px] leading-relaxed text-[#4e5968]">
                        · {line}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
          {!campaign.placeInfo && !placeError && (
            <p className="hint mt-1.5">
              링크를 붙여넣으면 가게명·주소·전화·영업시간·주차·메뉴·특징이 자동으로 채워져요.
            </p>
          )}
        </div>

        {/* 3. 체험단 링크 또는 안내문 */}
        <div className="mt-4 border-t border-[#f2f4f6] pt-3">
          <p className="label">3. 체험단 링크 또는 안내문</p>
          <div className="mt-1.5 flex gap-1.5">
            <input
              className="input flex-1"
              placeholder="reviewnote.co.kr/campaigns/… 또는 dinnerqueen.net/taste/…"
              value={campaign.campaignLink || ''}
              onChange={(e) => patch({ campaignLink: e.target.value })}
              onPaste={onCampaignPaste}
              onBlur={() => {
                const v = String(campaign.campaignLink || '').trim()
                if (v && isCampaignLink(v) && v !== lastCampaignFetched.current) loadCampaign(v)
              }}
              inputMode="url"
            />
            <button
              type="button"
              className="btn btn-primary flex-none"
              onClick={() => loadCampaign()}
              disabled={campaignBusy}
            >
              <Icon name="spark" className="h-4 w-4" />
              {campaignBusy ? '읽는 중…' : '조건 불러오기'}
            </button>
          </div>

          {campaignError && (
            <p className="mt-1.5 rounded-lg bg-[#fbf3f2] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#b9473f]">
              {campaignError}
            </p>
          )}

          {info && <CampaignSummary info={info} />}

          {info?.needsPaste && (
            <p className="mt-1.5 rounded-lg bg-[#f5f9ff] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#2b6fd6]">
              {info.message ||
                '이 페이지는 로그인이 필요하거나 외부 접근이 막혀 있어요. 아래 칸에 안내문 글을 복사해서 붙여넣어 주세요'}
            </p>
          )}

          <button
            type="button"
            onClick={() => setPasteOpen((v) => !v)}
            className="mt-2 flex w-full items-center justify-between rounded-lg bg-[#f9fafb] px-2.5 py-2 text-left text-[13.5px] font-semibold text-[#4e5968]"
            aria-expanded={pasteOpen}
          >
            링크가 안 열리면 안내문 글을 여기에 붙여넣으세요
            <span className="text-[12.5px] font-medium text-[#8b95a1]">
              {pasteOpen ? '접기' : '펼치기'}
            </span>
          </button>

          {pasteOpen && (
            <div className="mt-1.5">
              <textarea
                className="input min-h-[120px] resize-y text-[14px] leading-relaxed"
                placeholder={
                  '리뷰노트·디너의여왕 안내문을 통째로 붙여넣으면 키워드·사진 장수·글자 수·마감·공정위 문구가 바로 채워져요.'
                }
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                onPaste={onNoticePaste}
              />
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <button type="button" className="btn btn-soft btn-sm" onClick={() => runNoticeParse()}>
                  <Icon name="clipboard" className="h-3.5 w-3.5" />
                  안내문에서 조건 읽기
                </button>
                {pasteText && (
                  <button type="button" className="btn btn-line btn-xs" onClick={() => setPasteText('')}>
                    비우기
                  </button>
                )}
                <span className="hint">붙여넣으면 바로 읽어요. 1단계 안내문 칸과 같은 조건표를 씁니다.</span>
              </div>
            </div>
          )}

          {!info && !campaignError && !pasteOpen && (
            <p className="hint mt-1.5">
              디너의여왕은 링크만으로 키워드·사진 장수·글자 수까지 채워지고, 리뷰노트는 상세가 로그인해야
              열려서 안내문을 붙여넣거나 아래 크롬 확장으로 한 번에 가져오면 채워져요.
            </p>
          )}

          <ReviewNoteHelper />
        </div>

        {/* 4. 키워드 + 먹은 메뉴 */}
        <div className="mt-4 border-t border-[#f2f4f6] pt-3">
          <p className="label">4. 키워드와 먹은 메뉴·체험 포인트</p>
          <input
            className="input mt-1.5"
            placeholder="필수 키워드 (쉼표로 구분) · 비우면 플레이스에서 만들어요"
            value={kwText}
            onChange={(e) => setKwText(e.target.value)}
            onBlur={commitKeywords}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commitKeywords()
              }
            }}
          />
          <textarea
            className="input mt-1.5 min-h-[96px] resize-y text-[15px] leading-relaxed"
            placeholder={'예)\n- 2인 코스 시킴, 볏짚타다끼 향이 좋았음\n- 자리 넓고 조용했음\n- 주차는 영일대 공영주차장'}
            value={campaign.memo}
            onChange={(e) => patch({ memo: e.target.value })}
          />
          <p className="hint mt-1">적은 내용만 사실로 쓰고, 모르는 값은 [확인 필요]로 남겨요.</p>
        </div>

        {/* 5. 글 길이 */}
        <div className="mt-4 border-t border-[#f2f4f6] pt-3">
          <p className="label">5. 글 길이</p>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            {LENGTH_PRESETS.map((l) => {
              const active = (campaign.length || 'normal') === l.id
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => patch({ length: l.id })}
                  className={`rounded-xl border px-2 py-2 text-center transition-colors ${
                    active ? 'border-[#3182f6] bg-[#f5f9ff]' : 'border-[#e5e8eb] bg-white hover:bg-[#f9fafb]'
                  }`}
                  aria-pressed={active}
                >
                  <span className={`block text-[14px] font-bold ${active ? 'text-[#1b64da]' : 'text-[#333d4b]'}`}>
                    {l.label}
                  </span>
                  <span className="mt-0.5 block text-[12.5px] text-[#8b95a1]">{l.desc}</span>
                </button>
              )
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={runOneClick}
          disabled={busy}
          className="btn btn-primary mt-4 h-[56px] w-full text-[17.5px] font-bold"
        >
          <Icon name="spark" className="h-5 w-5" />
          {busy ? '초안을 쓰는 중… (AI가 다듬는 데 1~2분)' : '⚡ 한 번에 글쓰기 (AI가 사람 말투로)'}
        </button>
        <p className="mt-1.5 text-center text-[13px] leading-relaxed text-[#2b6fd6]">
          제목 25자·■ 📍 위치처럼 번호 없는 소제목·짧은 모바일 줄·공정위 문구 맨 위까지 한 번에. 키·가입 없이 무료 AI가 쓰고, 안 되면 빠른 틀 초안이 남아요.
        </p>
        {aiError && (
          <div className="mt-2 rounded-xl border border-[#f0d7d4] bg-[#fbf3f2] px-3 py-2.5">
            <p className="text-[13.5px] font-bold text-[#b9473f]">AI가 사람 말투로 다듬지 못했어요</p>
            <p className="mt-0.5 text-[13.5px] leading-relaxed text-[#4e5968]">{aiError}</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-[#6b7684]">
              아래 빠른 틀 초안은 그대로 남아 있어요. 잠시 뒤 다시 시도하거나, 설정에서 내 Claude·OpenAI 키를 넣어 쓸 수도 있어요.
            </p>
            <button
              type="button"
              className="btn btn-line btn-xs mt-1.5"
              onClick={() => {
                setAiError('')
                runOneClick()
              }}
              disabled={busy}
            >
              다시 시도
            </button>
          </div>
        )}
        <button
          type="button"
          className="btn btn-line btn-sm mt-2 w-full"
          onClick={() => runOneClick(false)}
          disabled={busy}
        >
          AI 없이 틀로만 빨리 만들기 (5초)
        </button>
        {hasDraft && canGenerate && (
          <button
            type="button"
            className="btn btn-line btn-sm mt-2 w-full"
            onClick={runAiDraft}
            disabled={aiBusy}
          >
            {aiBusy ? 'AI가 다시 쓰는 중…' : 'AI로 한 번 더 다듬기'}
          </button>
        )}
      </section>

      {/* 결과 */}
      {hasDraft && (
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e8eb] px-4 py-3">
            <div>
              <h2 className="text-[16.5px] font-bold text-[#191f28]">만들어진 초안</h2>
              <p className="hint mt-0.5">
                공백 제외 {chars.toLocaleString()}자
                {minChars ? ` · 체험단 최소 ${minChars.toLocaleString()}자(통과 기준)` : ''}
                {target > passTarget ? ` · 작성 목표 ${target.toLocaleString()}자` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`chip ${
                  chars >= passTarget ? 'bg-[#f1f7f3] text-[#2f855a]' : 'bg-[#fdf9ef] text-[#8f6623]'
                }`}
              >
                {chars >= passTarget
                  ? '최소 글자 수 충족'
                  : `최소까지 ${(passTarget - chars).toLocaleString()}자 남음`}
              </span>
              <span className={`chip ${titleOk ? 'bg-[#f1f7f3] text-[#2f855a]' : 'bg-[#fbf3f2] text-[#b9473f]'}`}>
                제목 {draft.title.length}자
              </span>
              <span className="chip">소주제 {headings}개</span>
              <span className={`chip ${stats.long > 0 ? 'bg-[#fdf9ef] text-[#8f6623]' : ''}`}>
                긴 문단 {stats.long}개
              </span>
            </div>
          </div>

          <div className="px-3 pt-3">
            <WriteBar campaign={campaign} compact />
          </div>

          <div className="px-4 pt-3">
            <div className="flex items-start gap-2">
              <p className="flex-1 text-[18px] font-bold leading-snug text-[#191f28]">
                {draft.title || '제목 없음'}
              </p>
              <button
                type="button"
                className="btn btn-line btn-xs flex-none"
                onClick={() => copy(draft.title, '제목을 복사했어요.')}
              >
                복사
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <p className="text-[13px] font-semibold text-[#6b7684]">본문</p>
              <button
                type="button"
                className="text-[13px] font-semibold text-[#2b6fd6]"
                onClick={() => setResultOpen((v) => !v)}
              >
                {resultOpen ? '접기' : '펼치기'}
              </button>
            </div>
            {resultOpen && (
              <>
                <div className="thin-scroll mt-1 max-h-[58vh] overflow-y-auto whitespace-pre-wrap rounded-xl bg-[#fbfcfd] px-3 py-3 text-[15px] leading-[1.85] text-[#333d4b]">
                  {draft.body}
                </div>
                {draft.hashtags && (
                  <p className="mt-2 break-words text-[13.5px] leading-relaxed text-[#3182f6]">
                    {draft.hashtags}
                  </p>
                )}
                {extraItems.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    {extraItems.map(([label, value]) => (
                      <div key={label} className="rounded-lg border border-[#e5e8eb] bg-white px-2.5 py-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[13px] font-bold text-[#6b7684]">{label}</span>
                          <button
                            type="button"
                            className="btn btn-soft btn-xs"
                            onClick={() => copy(value, `${label}를 복사했어요.`)}
                          >
                            복사
                          </button>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#333d4b]">
                          {value}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
                {stats.long > 0 && (
                  <p className="mt-2 rounded-lg bg-[#fdf9ef] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#8f6623]">
                    6줄을 넘는 문단이 {stats.long}개 있어요. 검수 화면에서 둘로 나눠 주세요.
                  </p>
                )}
              </>
            )}
          </div>

          <div className="mt-3 px-3 pb-3">
            <WriteBar campaign={campaign} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button type="button" className="btn btn-soft btn-sm" onClick={() => patch({ step: 2 })}>
                검수 화면에서 다듬기
                <Icon name="chevron" className="h-4 w-4" />
              </button>
              <button type="button" className="btn btn-line btn-sm" onClick={() => patch({ step: 1 })}>
                1단계에서 조건 채우기
              </button>
              <button type="button" className="btn btn-line btn-sm" onClick={runOneClick} disabled={busy}>
                다시 쓰기
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
