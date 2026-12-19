import React, { useRef, useState } from 'react'
import { useApp } from '../context.js'
import { parsePlacePaste } from '../lib/parse.js'
import { useGeneration } from '../lib/generation.js'
import { INDUSTRIES, PROMO_KINDS, industryLabel } from '../lib/templates.js'
import { buildQuickDraft, quickExtras } from '../lib/quickdraft.js'
import { suggestOwner, suggestPromoKeyword, isEduCampaign } from '../lib/promo.js'
import { countChars, titleInfo } from '../lib/checks.js'
import { isMissing } from '../lib/store.js'
import { SAMPLE_PLACE } from '../lib/sample.js'
import { Badge, Field, Icon } from '../ui.jsx'
import { DictationStatus, MicButton, useMemoDictation } from './VoiceMemo.jsx'
import PainCard from './PainCard.jsx'
import StyleChips from './StyleChips.jsx'
import ImagePromptPanel from './ImagePromptPanel.jsx'

const BIZ_FIELDS = [
  ['name', '상호'],
  ['address', '주소'],
  ['phone', '전화'],
  ['hours', '이용 시간'],
  ['holiday', '휴무'],
  ['parking', '주차'],
  ['menus', '메뉴·수업'],
]

const PROMO_INDUSTRIES = ['edu', 'shop', 'food', 'beauty', 'party', 'product']

export default function PromoStep1() {
  const { campaign, patch, showToast, promptText, copy, copyAll, openClaude, openChatGPT } = useApp()
  const { loading, error, canGenerate, provider, model, generate } = useGeneration()
  const quickRef = useRef(null)
  const dictation = useMemoDictation({
    onStop: () => {
      // 말하기를 직접 멈추면 바로 아래에 홍보 글을 뽑아 준다.
      setTimeout(() => quickRef.current?.(true), 120)
    },
  })
  const cond = campaign.conditions || {}
  const biz = campaign.business || {}
  const promo = campaign.promo || {}
  const owner = suggestOwner(campaign)
  const edu = isEduCampaign(campaign)
  const [placeText, setPlaceText] = useState('')
  const [placeResult, setPlaceResult] = useState(null)
  const [quickBusy, setQuickBusy] = useState(false)
  const [quickOpen, setQuickOpen] = useState(true)

  const setCond = (key, value) => patch((c) => ({ conditions: { ...c.conditions, [key]: value } }))
  const setBiz = (key, value) => patch((c) => ({ business: { ...c.business, [key]: value } }))
  const setPromo = (key, value) => patch((c) => ({ promo: { ...(c.promo || {}), [key]: value } }))

  // 상호가 교습소·학원이면 업종도 학원으로 맞춰 준다 (가게·매장이면 바꾸지 않는다).
  const setBizName = (value) =>
    patch((c) => {
      const nextBiz = { ...c.business, name: value }
      const school = isEduCampaign({ ...c, business: nextBiz })
      return {
        business: nextBiz,
        industry: school && c.industry === 'shop' ? 'edu' : c.industry,
      }
    })

  const mainKeyword = (cond.keywords || [])[0] || ''

  const fillKeyword = () => {
    const suggestion = suggestPromoKeyword(campaign)
    if (!suggestion) {
      showToast('상호나 주소를 먼저 넣어 주세요.')
      return
    }
    setCond('keywords', [suggestion])
    showToast(`"${suggestion}"로 넣었어요. 필요하면 고쳐 주세요.`)
  }

  // 네이버 플레이스 복붙 → 빈 칸만 채움 (체험단 모드와 같은 파서)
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
      const nextCond = { ...c.conditions }
      // 키워드가 비어 있으면 상호·주소로 지역 키워드를 만들어 둔다.
      if (!(nextCond.keywords || []).filter(Boolean).length) {
        const suggestion = suggestPromoKeyword({ ...c, business: nextBiz })
        if (suggestion) nextCond.keywords = [suggestion]
      }
      return {
        business: nextBiz,
        conditions: nextCond,
        name: c.name === '새 캠페인' || c.name === '가게·학원 홍보 글' ? nextBiz.name || c.name : c.name,
      }
    })
    setPlaceResult({ count: result.count, fields: result.found, filled: fillable })
    showToast(
      `${fillable.length}칸을 플레이스 정보로 채웠어요. (${fillable
        .map((k) => BIZ_FIELDS.find(([x]) => x === k)[1])
        .join(' · ')})`
    )
  }

  const bizCount = BIZ_FIELDS.filter(([k]) => String(biz[k] || '').trim()).length
  const searchQuery = (biz.name || campaign.name || '').replace(/새 캠페인|가게·학원 홍보 글/, '').trim()
  const placeSearchUrl = `https://map.naver.com/p/search/${encodeURIComponent(
    searchQuery || mainKeyword || '포항'
  )}`

  /* ---------------------------------------------------------------- */
  /* 음성 메모 → 바로 아래에 완성 글                                    */
  /* ---------------------------------------------------------------- */
  const applyQuick = (q) => {
    patch((c) => ({
      draft: {
        ...c.draft,
        title: q.title,
        body: q.body,
        hashtags: q.hashtags,
        titleCandidates: q.titleCandidates || [],
      },
      extras: { ...c.extras, ...quickExtras(q) },
    }))
    setQuickOpen(true)
    showToast(
      q.short
        ? '말한 내용이 적어 초안이 짧아요. 오늘 있었던 일을 한두 문장만 더 말해 보세요.'
        : '바로 아래에 홍보 글을 만들었어요. 마음에 안 드는 부분은 고쳐 주세요.'
    )
  }

  const runQuick = async (auto = false) => {
    const memo = String(campaign.memo || '').trim()
    if (memo.length < 12) {
      if (!auto) showToast('먼저 오늘 있었던 일을 🎤 음성으로 말해 주세요.', 'danger')
      return
    }
    setQuickOpen(true)
    setQuickBusy(true)
    try {
      if (canGenerate) {
        const ok = await generate(undefined, { goComplete: false })
        if (ok) setQuickOpen(true)
        else applyQuick(buildQuickDraft(campaign))
      } else {
        applyQuick(buildQuickDraft(campaign))
      }
    } finally {
      setQuickBusy(false)
    }
  }
  quickRef.current = runQuick

  const draftChars = countChars(campaign.draft?.body).noSpace
  const draftCharsWithSpace = countChars(campaign.draft?.body).withSpace
  const draftTitleOk = titleInfo(campaign.draft?.title).ok

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_324px]">
      <div className="space-y-3">
        {/* 1. 기본 설정 */}
        <section className="card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[16.5px] font-bold text-[#191f28]">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#e8f3ff] text-[13px] font-bold text-[#1b64da]">
                  1
                </span>
                가게·학원 기본 설정
              </h2>
              <p className="hint mt-1">
                한 번만 넣어 두면 다음 글부터 그대로 써요. 상호와 지역 키워드만 있으면 글이 나갑니다.
              </p>
            </div>
            <Badge tone="brand">공정위·배너 문구 없음</Badge>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field
              label={edu ? '학원·교습소 이름' : '상호'}
              className="sm:col-span-2"
              right={isMissing(biz.name) ? <Badge tone="warn">확인 필요</Badge> : null}
            >
              <input
                className="input text-[16.5px] font-semibold"
                value={biz.name}
                placeholder="예: 양덕 국어교습소"
                onChange={(e) => setBizName(e.target.value)}
              />
            </Field>

            <Field
              label="지역 + 메인 키워드"
              className="sm:col-span-2"
              right={
                <button type="button" className="btn btn-soft btn-xs" onClick={fillKeyword}>
                  <Icon name="spark" className="h-3.5 w-3.5" />
                  자동으로 만들기
                </button>
              }
              hint="사람들이 검색할 말 그대로 한 줄로 적어 주세요. 제목과 첫 소제목에 그대로 들어가요."
            >
              <input
                className="input"
                value={mainKeyword}
                placeholder={edu ? '예: 포항 양덕 국어 교습소' : '예: 포항 양덕 미용실'}
                onChange={(e) => setCond('keywords', e.target.value.trim() ? [e.target.value] : [])}
              />
            </Field>

            <Field
              label="글 명의 (인사말에 나갈 이름)"
              className="sm:col-span-2"
              hint="'솔직컨슈머'가 아니라 사장님·원장님 이름으로 나가요. 비워 두면 상호로 대신해요."
            >
              <input
                className="input"
                value={promo.owner || ''}
                placeholder={owner || '예: 양덕 국어교습소 원장'}
                onChange={(e) => setPromo('owner', e.target.value)}
              />
            </Field>

            <div className="sm:col-span-2">
              <p className="mb-1.5 text-[13.5px] font-semibold text-[#6b7684]">업종</p>
              <div className="grid grid-cols-3 gap-1.5">
                {PROMO_INDUSTRIES.map((id) => {
                  const active = campaign.industry === id
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => patch({ industry: id })}
                      className={`rounded-xl border px-2 py-2 text-[13.5px] font-semibold transition-colors ${
                        active
                          ? 'border-[#3182f6] bg-[#f2f7ff] text-[#1b64da]'
                          : 'border-[#e5e8eb] bg-white text-[#4e5968] hover:bg-[#f9fafb]'
                      }`}
                    >
                      {industryLabel(id)}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-[#e5e8eb] bg-[#fbfcfd] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[14px] font-semibold text-[#333d4b]">네이버 플레이스 복붙으로 채우기</p>
              <a
                className="btn btn-line btn-xs"
                href={placeSearchUrl}
                target="_blank"
                rel="noreferrer"
              >
                <Icon name="external" className="h-3.5 w-3.5" />
                플레이스 검색 열기
              </a>
            </div>
            <p className="hint mt-1">
              플레이스에서 매장 정보를 전체 선택해 복사한 뒤 그대로 붙여넣으면 주소·전화·시간·휴무·주차를
              읽어 <b className="font-semibold text-[#6b7684]">빈 칸만</b> 채워요.
            </p>
            <textarea
              className="input mt-2 min-h-[92px] resize-y text-[14px] leading-relaxed"
              placeholder={'예)\n양덕 국어교습소\n포항시 북구 양덕동 1234 2층\n영업시간\n평일 15:00 - 21:00\n휴무일\n매주 일요일\n전화번호\n054-000-0000'}
              value={placeText}
              onChange={(e) => setPlaceText(e.target.value)}
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-soft btn-sm" onClick={runPlaceParse}>
                <Icon name="clipboard" className="h-4 w-4" />
                빈 칸만 채우기
              </button>
              <button
                type="button"
                className="btn btn-line btn-xs"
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
                  className="btn btn-line btn-xs"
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
                    ? `${placeResult.filled.length}칸 채움`
                    : '읽을 수 있는 칸이 없었어요'
                  : '붙여넣고 한 번만 누르면 돼요'}
              </span>
            </div>
          </div>
        </section>

        {/* 2. 오늘 이야기 */}
        <section className="card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[16.5px] font-bold text-[#191f28]">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#e8f3ff] text-[13px] font-bold text-[#1b64da]">
                  2
                </span>
                오늘 홍보할 내용
              </h2>
              <p className="hint mt-1">
                오늘 {edu ? '수업' : '가게'}에서 있었던 일을 말하듯 편하게 적어 주세요. 말한 것만 사실로 써요.
              </p>
            </div>
            <MicButton dictation={dictation} />
          </div>

          <div className="mt-3">
            <p className="mb-1.5 text-[13.5px] font-semibold text-[#6b7684]">글 성격</p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {PROMO_KINDS.map((k) => {
                const active = (promo.kind || 'story') === k.id
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setPromo('kind', k.id)}
                    className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-[#3182f6] bg-[#f2f7ff]'
                        : 'border-[#e5e8eb] bg-white hover:bg-[#f9fafb]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <span
                        className={`flex h-4 w-4 flex-none items-center justify-center rounded-full border ${
                          active ? 'border-[#3182f6] bg-[#3182f6] text-white' : 'border-[#d1d6db] text-transparent'
                        }`}
                      >
                        <Icon name="check" className="h-2.5 w-2.5" strokeWidth={3} />
                      </span>
                      <span
                        className={`text-[14.5px] font-bold ${active ? 'text-[#1b64da]' : 'text-[#333d4b]'}`}
                      >
                        {k.label}
                      </span>
                    </span>
                    <span className="mt-0.5 block pl-[22px] text-[12.5px] leading-relaxed text-[#8b95a1]">
                      {k.desc}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <textarea
            className="input mt-3 min-h-[150px] resize-y text-[16px] leading-relaxed"
            placeholder={
              edu
                ? '예)\n- 오늘 중2 반에서 아이들이 먼저 질문을 했어\n- 지난 시험에서 20점 올라서 엄마들이 좋아하셨어\n- 새로 개설한 저녁반은 4명만 받아'
                : '예)\n- 오늘 오전에 새 메뉴 시험 삼아 만들어 봤어\n- 단골 손님이 커피 두 잔 시키고 사진을 찍어 갔어\n- 이번 주는 토요일에도 문을 열어'
            }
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
                ? `${provider === 'anthropic' ? 'Claude' : 'GPT'}가 말한 메모로 매번 새롭게 써 줘요. 마이크를 끄면 자동으로 쓰기 시작해요.`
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
                  <div className="flex flex-none flex-wrap items-center justify-end gap-1">
                    <span
                      className={`chip !h-7 text-[12.5px] ${draftTitleOk ? 'bg-[#f1f7f3] text-[#2f855a]' : 'bg-[#fbf3f2] text-[#b9473f]'}`}
                      data-testid="promo-title-len"
                    >
                      제목 {String(campaign.draft?.title || '').length}/25자 {draftTitleOk ? '✓ 25자 이내' : '25자 초과'}
                    </span>
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      data-testid="promo-copy-all"
                      onClick={copyAll}
                    >
                      제목+본문+해시태그 한 번에 복사
                    </button>
                    <button
                      type="button"
                      className="btn btn-soft btn-xs"
                      onClick={() => copy(campaign.draft.body, '본문을 복사했어요.')}
                    >
                      본문 복사
                    </button>
                    <button type="button" className="btn btn-line btn-xs" onClick={() => setQuickOpen((v) => !v)}>
                      {quickOpen ? '접기' : '펼치기'}
                    </button>
                  </div>
                </div>
                {quickOpen && (
                  <div className="px-3 py-3">
                    <p className="text-[17px] font-bold leading-snug text-[#191f28]">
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
                        목표 {cond.minChars.toLocaleString()}자보다 {(cond.minChars - draftChars).toLocaleString()}자
                        적어요. 오늘 있었던 일을 한두 문장만 더 말하고 다시 뽑으면 채워져요.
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
                      <button
                        type="button"
                        className="btn btn-line btn-sm"
                        onClick={() => copy(campaign.draft.title, '제목을 복사했어요.')}
                      >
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
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* [선택] 소제목별 AI 그림 프롬프트 뽑기 — 홍보 모드 전용 (접이식) */}
        <ImagePromptPanel />

        {/* 3. 가게·학원 정보 */}
        <section className="card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16.5px] font-bold text-[#191f28]">
                {edu ? '학원 정보' : '가게 정보'}
              </h2>
              <p className="hint mt-1">
                플레이스에서 채운 값이 그대로 들어와요. 확인되지 않은 값은 글에{' '}
                <b className="font-semibold">[확인 필요]</b>로 나가고, 지어내지 않아요.
              </p>
            </div>
            <Badge tone={bizCount >= 5 ? 'ok' : bizCount >= 3 ? 'brand' : 'warn'}>{bizCount}/7 채움</Badge>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="주소" className="sm:col-span-2">
              <input
                className="input"
                value={biz.address}
                placeholder="예: 경북 포항시 북구 양덕동 1234 2층"
                onChange={(e) => setBiz('address', e.target.value)}
              />
            </Field>
            <Field label="전화·문의">
              <input
                className="input"
                value={biz.phone}
                placeholder="054-000-0000"
                onChange={(e) => setBiz('phone', e.target.value)}
              />
            </Field>
            <Field label={edu ? '수업·운영 시간' : '영업시간'}>
              <input
                className="input"
                value={biz.hours}
                placeholder={edu ? '예: 평일 15:00~21:00' : '예: 매일 11:00~21:00'}
                onChange={(e) => setBiz('hours', e.target.value)}
              />
            </Field>
            <Field label={edu ? '휴강·휴무' : '정기휴무'}>
              <input
                className="input"
                value={biz.holiday}
                placeholder={edu ? '예: 일요일·공휴일' : '예: 매주 월요일'}
                onChange={(e) => setBiz('holiday', e.target.value)}
              />
            </Field>
            <Field label="주차">
              <input
                className="input"
                value={biz.parking}
                placeholder="예: 건물 뒤 1시간 무료"
                onChange={(e) => setBiz('parking', e.target.value)}
              />
            </Field>
            <Field
              label={edu ? '수업·교재·수강료' : '메뉴·가격'}
              className="sm:col-span-2"
              hint="확인된 것만 적어 주세요. 비워 두면 글에 [확인 필요]로 나갑니다."
            >
              <input
                className="input"
                value={biz.menus}
                placeholder={edu ? '예: 중등 국어 주 2회 12만 원' : '예: 아메리카노 4,000원'}
                onChange={(e) => setBiz('menus', e.target.value)}
              />
            </Field>
          </div>
        </section>

        {/* 4. 글 옵션 */}
        <PainCard />

        <section className="card p-4">
          <h2 className="text-[16.5px] font-bold text-[#191f28]">글 옵션</h2>
          <div className="mt-3">
            <StyleChips rows={['voice', 'length', 'headings']} lengthMode="promo" />
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="목표 글자 수 직접 넣기 (공백 제외)" hint="위 글 길이 칩을 누르면 자동으로 채워져요.">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  className="input"
                  value={cond.minChars ?? ''}
                  placeholder="1200"
                  onChange={(e) => setCond('minChars', e.target.value === '' ? null : Number(e.target.value))}
                />
                <span className="flex-none text-[14px] text-[#6b7684]">자</span>
              </div>
            </Field>
            <Field label="사진 장수" hint="글에 [사진] 자리를 이만큼 잡아요.">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  className="input"
                  value={cond.photoMin ?? ''}
                  placeholder="5"
                  onChange={(e) => setCond('photoMin', e.target.value === '' ? null : Number(e.target.value))}
                />
                <span className="flex-none text-[14px] text-[#6b7684]">장</span>
              </div>
            </Field>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <p className="label">줄바꿈</p>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { value: 'short', label: '짧은 줄형' },
                  { value: 'sentence', label: '문장형' },
                ].map((o) => {
                  const active = (campaign.tone?.lineMode || 'short') === o.value
                  return (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() => patch((c) => ({ tone: { ...c.tone, lineMode: o.value } }))}
                      className={`rounded-lg border px-2 py-2 text-[14px] font-semibold ${
                        active ? 'border-[#3182f6] bg-[#f2f7ff] text-[#1b64da]' : 'border-[#e5e8eb] text-[#4e5968]'
                      }`}
                    >
                      {o.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
          <div className="mt-3 border-t border-[#f2f4f6] pt-3">
            <button
              type="button"
              onClick={() => patch({ faq: !campaign.faq })}
              className="flex w-full items-center gap-2 rounded-xl border border-[#e5e8eb] px-3 py-2.5 text-left hover:bg-[#f9fafb]"
            >
              <span className={`checkbox ${campaign.faq ? 'on' : ''}`}>
                {campaign.faq && <Icon name="check" className="h-2.5 w-2.5" strokeWidth={3} />}
              </span>
              <span className="flex-1 text-[14px] text-[#4e5968]">
                자주 묻는 질문(FAQ) 3개 넣기 — ‘수업은 몇 명이서 하나요?’ 같은 실제 질문
              </span>
            </button>
          </div>
        </section>

        {/* 5. AI·프롬프트 */}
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
          <details className="mt-3 rounded-xl border border-[#e5e8eb] bg-[#fbfcfd] px-3 py-2.5">
            <summary className="cursor-pointer text-[14px] font-semibold text-[#4e5968]">
              레퍼런스·내 글 넣기 (선택)
            </summary>
            <label className="mt-2 block text-[13.5px] font-semibold text-[#4e5968]">
              같은 키워드로 상위 노출되는 다른 블로그 글
            </label>
            <textarea
              className="input mt-1 min-h-[88px] resize-y text-[14px] leading-relaxed"
              placeholder="제목·소제목·본문 일부를 붙여넣으면 구성과 다루는 정보만 참고해요. 문장은 따라 쓰지 않아요."
              value={campaign.references || ''}
              onChange={(e) => patch({ references: e.target.value })}
            />
            <label className="mt-3 block text-[13.5px] font-semibold text-[#4e5968]">내가 쓴 최근 홍보 글</label>
            <textarea
              className="input mt-1 min-h-[88px] resize-y text-[14px] leading-relaxed"
              placeholder="그동안 쓴 가게·학원 글을 붙여넣으면 말투와 구성을 따라 써요."
              value={campaign.myRefs || ''}
              onChange={(e) => patch({ myRefs: e.target.value })}
            />
          </details>
        </section>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-[92px] lg:self-start">
        <section className="card p-4">
          <p className="text-[15px] font-bold text-[#191f28]">이 글로 나가요</p>
          <div className="mt-2.5 space-y-2">
            <div className="rounded-lg bg-[#f9fafb] px-2.5 py-2">
              <p className="text-[12.5px] font-semibold text-[#8b95a1]">상호</p>
              <p className={`mt-0.5 text-[14px] font-semibold ${biz.name ? 'text-[#333d4b]' : 'text-[#b0b8c1]'}`}>
                {biz.name || '아직 없어요'}
              </p>
            </div>
            <div className="rounded-lg bg-[#f9fafb] px-2.5 py-2">
              <p className="text-[12.5px] font-semibold text-[#8b95a1]">지역·메인 키워드</p>
              <p className={`mt-0.5 text-[14px] font-semibold ${mainKeyword ? 'text-[#333d4b]' : 'text-[#b0b8c1]'}`}>
                {mainKeyword || '아직 없어요'}
              </p>
            </div>
            <div className="rounded-lg bg-[#f9fafb] px-2.5 py-2">
              <p className="text-[12.5px] font-semibold text-[#8b95a1]">명의</p>
              <p className={`mt-0.5 text-[14px] font-semibold ${owner ? 'text-[#333d4b]' : 'text-[#b0b8c1]'}`}>
                {owner || '상호를 먼저 넣어 주세요'}
              </p>
            </div>
          </div>
          <p className="hint mt-2">
            공정위 협찬 문구·디너의여왕 배너는 이 모드에서 나오지 않아요.
          </p>
        </section>

        <section className="card p-4">
          <p className="text-[15px] font-bold text-[#191f28]">다음은 검수</p>
          <p className="hint mt-1">
            검수와 3단 썸네일(상호·키워드 자동 채움)까지 2단계 한 화면에서 끝나요.
          </p>
          <button type="button" className="btn btn-primary mt-3 w-full" onClick={() => patch({ step: 2 })}>
            검수 화면으로
            <Icon name="chevron" className="h-4 w-4" />
          </button>
        </section>

        <section className="card bg-[#f9fafb] p-4">
          <p className="text-[14px] font-semibold text-[#4e5968]">한 번만 넣어 두면 돼요</p>
          <p className="hint mt-1">
            상호·키워드·명의는 다음 글에도 그대로 남아요. 새 글은 왼쪽 위 <b className="font-semibold">새 캠페인</b>으로
            열면 이 모드로 만들어져요.
          </p>
        </section>
      </aside>
    </div>
  )
}
