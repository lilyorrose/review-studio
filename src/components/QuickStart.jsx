import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../context.js'
import { useGeneration } from '../lib/generation.js'
import { Icon } from '../ui.jsx'
import { BLOG_PRESETS, blogPreset } from '../lib/blogTone.js'
import { LENGTH_PRESETS } from '../lib/length.js'
import { fetchPlaceInfo, isPlaceLink, placeToCampaign, placeSummaryLines } from '../lib/placeInfo.js'
import { buildQuickDraft } from '../lib/quickdraft.js'
import { countChars, titleInfo, countHeadings, paragraphStats } from '../lib/checks.js'
import WriteBar from './WriteBar.jsx'

// 플레이스에서 읽은 값으로 빈 칸만 채운다. 내가 적은 값은 그대로 둔다.
export function applyPlace(campaign, place) {
  const mapped = placeToCampaign(place)
  if (!mapped) return campaign
  const business = { ...campaign.business }
  Object.entries(mapped.business).forEach(([key, value]) => {
    if (value && !String(business[key] || '').trim()) business[key] = value
  })
  const conditions = { ...campaign.conditions }
  if (!(conditions.keywords || []).length && mapped.keywords.length) {
    conditions.keywords = mapped.keywords
  }
  return {
    ...campaign,
    business,
    conditions,
    industry: mapped.industry || campaign.industry,
    placeInfo: mapped.placeInfo,
    name: campaign.name === '새 캠페인' || !campaign.name ? mapped.name : campaign.name,
  }
}

export default function QuickStart() {
  const { campaign, patch, showToast, copy } = useApp()
  const { canGenerate, generate } = useGeneration()
  const [kwText, setKwText] = useState((campaign.conditions.keywords || []).join(', '))
  const [placeBusy, setPlaceBusy] = useState(false)
  const [placeError, setPlaceError] = useState('')
  const [busy, setBusy] = useState(false)
  const [resultOpen, setResultOpen] = useState(true)
  const [aiBusy, setAiBusy] = useState(false)
  const lastFetched = useRef(campaign.placeInfo?.link || '')

  const blog = campaign.blog || {}
  const preset = blogPreset(blog.presetId)
  const draft = campaign.draft || {}
  const hasDraft = Boolean(String(draft.body || '').trim())
  const chars = countChars(draft.body).noSpace
  const stats = paragraphStats(draft.body)
  const headings = countHeadings(draft.body)
  const titleOk = titleInfo(draft.title).ok
  const target = Math.max(
    Number(campaign.conditions?.minChars) || 0,
    LENGTH_PRESETS.find((l) => l.id === (campaign.length || 'normal'))?.chars || 1500
  )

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
  /* ⚡ 한 번에 글쓰기 — 링크를 읽고, 규칙에 맞춰 초안을 바로 만든다          */
  /* ---------------------------------------------------------------- */
  const runOneClick = async () => {
    if (busy) return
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
        extras: { ...c.extras, tips: q.tips, postCheck: q.postCheck },
      }))
      setKwText((working.conditions.keywords || []).join(', '))
      showToast(
        q.short
          ? '초안을 만들었어요. 체험 포인트를 한두 문장 더 적으면 더 채워져요.'
          : '초안을 만들었어요. 아래에서 확인하고 서식 복사로 넘어가세요.'
      )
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
              말투 고르고, 업체 링크 넣고, 먹은 메뉴만 몇 줄 적으면 초안이 바로 나와요.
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

        {/* 3. 키워드 + 먹은 메뉴 */}
        <div className="mt-4 border-t border-[#f2f4f6] pt-3">
          <p className="label">3. 키워드와 먹은 메뉴·체험 포인트</p>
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

        {/* 4. 글 길이 */}
        <div className="mt-4 border-t border-[#f2f4f6] pt-3">
          <p className="label">4. 글 길이</p>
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
          {busy ? '초안을 쓰는 중…' : '⚡ 한 번에 글쓰기'}
        </button>
        <p className="mt-1.5 text-center text-[13px] leading-relaxed text-[#2b6fd6]">
          제목 25자·소주제 4개 이상·문단 3~10줄·공정위 문구 맨 위까지 한 번에 맞춰 써요.
        </p>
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
                공백 제외 {chars.toLocaleString()}자 · 목표 {target.toLocaleString()}자
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`chip ${
                  chars >= target ? 'bg-[#f1f7f3] text-[#2f855a]' : 'bg-[#fdf9ef] text-[#8f6623]'
                }`}
              >
                {chars >= target ? '분량 충족' : `${(target - chars).toLocaleString()}자 남음`}
              </span>
              <span className={`chip ${titleOk ? 'bg-[#f1f7f3] text-[#2f855a]' : 'bg-[#fbf3f2] text-[#b9473f]'}`}>
                제목 {draft.title.length}자
              </span>
              <span className="chip">소주제 {headings}개</span>
              <span className="chip">짧은 문단 {stats.short}개</span>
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
                {stats.short > 0 && (
                  <p className="mt-2 rounded-lg bg-[#fdf9ef] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#8f6623]">
                    한 줄짜리 문단이 {stats.short}개 있어요. 완성본에서 문장을 붙여 주세요.
                  </p>
                )}
              </>
            )}
          </div>

          <div className="mt-3 px-3 pb-3">
            <WriteBar campaign={campaign} />
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button type="button" className="btn btn-soft btn-sm" onClick={() => patch({ step: 2 })}>
                완성본에서 다듬기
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
