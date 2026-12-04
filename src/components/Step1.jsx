import React, { useEffect, useState } from 'react'
import { useApp } from '../context.js'
import { parseNotice } from '../lib/parse.js'
import { INDUSTRIES, REFERENCE_STYLES, referenceStyle } from '../lib/templates.js'
import { isMissing } from '../lib/store.js'
import { SAMPLE_NOTICE } from '../lib/sample.js'
import { Badge, Field, Icon, Seg, Toggle } from '../ui.jsx'
import ConditionSummary from './ConditionSummary.jsx'
import { DictationStatus, MicButton, useMemoDictation } from './VoiceMemo.jsx'

function Tri({ label, value, onChange }) {
  const options = [
    { v: true, t: '필요' },
    { v: false, t: '없음' },
    { v: null, t: '모름' },
  ]
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-[#e5e8eb] px-2.5 py-[7px]">
      <span className="truncate text-[12px] font-medium text-[#4e5968]">{label}</span>
      <div className="flex flex-none gap-0.5">
        {options.map((o) => (
          <button
            key={String(o.v)}
            type="button"
            onClick={() => onChange(o.v)}
            className={`rounded-md px-1.5 py-[3px] text-[11px] font-semibold transition-colors ${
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
  const { campaign, patch, showToast, setCheckOpen } = useApp()
  const dictation = useMemoDictation()
  const cond = campaign.conditions
  const biz = campaign.business
  const [kwText, setKwText] = useState((cond.keywords || []).join(', '))

  useEffect(() => {
    setKwText((campaign.conditions.keywords || []).join(', '))
  }, [campaign.id])

  const setCond = (key, value) => patch((c) => ({ conditions: { ...c.conditions, [key]: value } }))
  const setBiz = (key, value) => patch((c) => ({ business: { ...c.business, [key]: value } }))

  const commitKeywords = () => {
    const list = kwText
      .split(/[,，、\n]/)
      .map((s) => s.trim().replace(/^["'“”]|["'“”]$/g, ''))
      .filter(Boolean)
    setCond('keywords', Array.from(new Set(list)))
  }

  const runParse = () => {
    if (!campaign.noticeText.trim()) {
      showToast('안내문을 먼저 붙여넣어 주세요.')
      return
    }
    const result = parseNotice(campaign.noticeText)
    patch((c) => {
      const merged = { ...c.conditions }
      Object.entries(result.conditions).forEach(([key, value]) => {
        const found = Array.isArray(value)
          ? value.length > 0
          : value !== null && value !== '' && value !== false && value !== undefined
        if (found) merged[key] = value
      })
      return {
        conditions: merged,
        parsed: {
          recognized: result.recognized,
          total: result.total,
          fields: result.fields,
        },
        industry: result.industry || c.industry,
        business: {
          ...c.business,
          name: c.business.name || result.businessName || '',
          address: c.business.address || result.conditions.place || '',
        },
        name:
          c.name === '새 캠페인' && result.businessName ? result.businessName : c.name,
      }
    })
    setKwText(result.conditions.keywords.join(', '))
    showToast(
      result.recognized === 0
        ? '조건을 찾지 못했어요. 아래 조건표에 직접 적어 주세요.'
        : `${result.total}개 항목 중 ${result.recognized}개를 찾았어요. 빈칸은 직접 채워 주세요.`
    )
  }

  const industryOptions = INDUSTRIES.map((i) => ({ value: i.id, label: i.label }))

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_324px]">
      <div className="space-y-3">
        <section className="card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-[#191f28]">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#e8f3ff] text-[11px] font-bold text-[#1b64da]">
                  1
                </span>
                캠페인 안내문
              </h2>
              <p className="hint mt-1">
                리뷰노트·디너의여왕 안내문을 <b className="font-semibold text-[#6b7684]">통째로</b>{' '}
                붙여넣으세요. 조건표가 자동으로 채워집니다.
              </p>
            </div>
            {!campaign.noticeText && (
              <button
                type="button"
                className="btn btn-soft btn-xs"
                onClick={() => patch({ noticeText: SAMPLE_NOTICE })}
              >
                예시 안내문 넣어 보기
              </button>
            )}
          </div>

          <textarea
            className="input mt-3 min-h-[180px] resize-y text-[13px] leading-relaxed"
            placeholder={`[리뷰노트] ○○ 맛집 체험단 모집\n\n■ 제공 내역 : ...\n■ 필수 키워드 : ...\n■ 미션 : 사진 15장, 1,000자, 지도, 동영상, 공정위 문구`}
            value={campaign.noticeText}
            onChange={(e) => patch({ noticeText: e.target.value })}
          />

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-primary" onClick={runParse}>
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
                : '업체명·키워드·글자 수·사진·마감·해시태그·AI 금지 여부를 찾아냅니다'}
            </span>
          </div>
        </section>

        <section className="card p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-[#191f28]">추출된 조건</h2>
            <Badge tone="gray">직접 고칠 수 있어요</Badge>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field
              label="필수 키워드"
              hint="쉼표로 구분해요. 본문 검수는 이 키워드로 셉니다."
              className="sm:col-span-2"
            >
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

            <Field
              label="필수 해시태그"
              hint="한 글자도 바꾸지 말아야 하는 태그예요."
              className="sm:col-span-2"
            >
              <input
                className="input"
                value={(cond.hashtags || []).join(' ')}
                placeholder="#포항맛집 #포항데이트"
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
                  onChange={(e) =>
                    setCond('minChars', e.target.value === '' ? null : Number(e.target.value))
                  }
                />
                <span className="flex-none text-[12.5px] text-[#6b7684]">자</span>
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
                  onChange={(e) =>
                    setCond('photoMin', e.target.value === '' ? null : Number(e.target.value))
                  }
                />
                <span className="flex-none text-[12.5px] text-[#6b7684]">장</span>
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
            <Tri
              label="공정위 문구 필요"
              value={cond.needFairTrade}
              onChange={(v) => setCond('needFairTrade', v)}
            />
            <Tri
              label="영수증 리뷰 필요"
              value={cond.needReceipt}
              onChange={(v) => setCond('needReceipt', v)}
            />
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
        </section>

        <section className="card p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-[#191f28]">업체 기본 정보</h2>
            <span className="hint">모르면 비워 두세요</span>
          </div>
          <p className="hint mt-1">
            확인되지 않은 값은 글에 <b className="font-semibold">[확인 필요]</b>로 나가고, 지어내지
            않아요.
          </p>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field
              label="상호"
              className="sm:col-span-2"
              right={isMissing(biz.name) ? <Badge tone="warn">확인 필요</Badge> : null}
            >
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
              <input
                className="input"
                value={biz.address}
                placeholder="주소"
                onChange={(e) => setBiz('address', e.target.value)}
              />
            </Field>
            <Field label="전화" right={isMissing(biz.phone) ? <Badge tone="warn">확인 필요</Badge> : null}>
              <input
                className="input"
                value={biz.phone}
                placeholder="전화번호"
                onChange={(e) => setBiz('phone', e.target.value)}
              />
            </Field>
            <Field label="영업시간" right={isMissing(biz.hours) ? <Badge tone="warn">확인 필요</Badge> : null}>
              <input
                className="input"
                value={biz.hours}
                placeholder="예: 매일 10:00~22:00"
                onChange={(e) => setBiz('hours', e.target.value)}
              />
            </Field>
            <Field
              label="주차"
              className="sm:col-span-2"
              right={isMissing(biz.parking) ? <Badge tone="warn">확인 필요</Badge> : null}
              hint="체험단 안내 시간과 실제 영업시간은 다를 수 있어요. 확인한 값만 적어 주세요."
            >
              <input
                className="input"
                value={biz.parking}
                placeholder="예: 건물 뒤 2시간 무료"
                onChange={(e) => setBiz('parking', e.target.value)}
              />
            </Field>
          </div>
        </section>

        <section className="card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-bold text-[#191f28]">내 방문 메모</h2>
            <div className="flex flex-wrap items-center gap-2">
              <span className="hint hidden sm:inline">말하듯 편하게</span>
              <MicButton dictation={dictation} />
            </div>
          </div>
          <p className="hint mt-1">
            실제로 겪은 일만 적어 주세요. 여기 적힌 것만 사실로 쓰고, 사진 자리도 이 내용에 맞춰
            잡아 드려요. 말로 적으면 아래 메모 끝에 차곡차곡 붙어요.
          </p>

          <div className="mt-3">
            <p className="mb-1.5 text-[12px] font-semibold text-[#6b7684]">업종 프리셋</p>
            <Seg
              options={industryOptions}
              value={campaign.industry}
              onChange={(v) => patch({ industry: v })}
            />
            <p className="hint mt-1.5">업종마다 사진 15컷 구성표가 달라져요. 프롬프트에 함께 들어갑니다.</p>
          </div>

          <textarea
            className="input mt-3 min-h-[170px] resize-y text-[13px] leading-relaxed"
            placeholder={`예)\n- 4명이서 방문, 룸 넓고 조용했음\n- 생일 데코 미리 해 주심\n- 주차는 건물 뒤 (요금은 확인 필요)`}
            value={campaign.memo}
            onChange={(e) => patch({ memo: e.target.value })}
          />
          <DictationStatus dictation={dictation} />
          <p className="hint mt-1.5">
            음성은 크롬에서 잘 돼요. 말한 내용은 앞에 쓴 메모를 지우지 않고 뒤에 이어 붙습니다.
          </p>
        </section>

        <section className="card p-4">
          <h2 className="text-[15px] font-bold text-[#191f28]">문체·줄바꿈</h2>
          <div className="mt-3">
            <p className="label">글쓰기 스타일</p>
            <Seg
              options={REFERENCE_STYLES.map((r) => ({ value: r.id, label: r.label }))}
              value={referenceStyle(campaign.tone?.referenceStyle).id}
              onChange={(v) => patch((c) => ({ tone: { ...c.tone, referenceStyle: v } }))}
            />
            <p className="hint mt-1.5">
              {referenceStyle(campaign.tone?.referenceStyle).desc}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {referenceStyle(campaign.tone?.referenceStyle).points.map((t) => (
                <span key={t} className="chip">
                  {t}
                </span>
              ))}
            </div>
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
              <p className="label">말투</p>
              <Seg
                options={[
                  { value: 'polite', label: '존댓말 구어체' },
                  { value: 'plain', label: '담백한 구어체' },
                ]}
                value={campaign.tone.speech}
                onChange={(v) => patch((c) => ({ tone: { ...c.tone, speech: v } }))}
              />
              <p className="hint mt-1.5">표준어 구어체로 씁니다. 음슴체·음성체는 쓰지 않아요.</p>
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
        </section>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-[92px] lg:self-start">
        <ConditionSummary campaign={campaign} />

        <section className="card p-4">
          <p className="text-[13px] font-bold text-[#191f28]">다음은 초안 만들기</p>
          <p className="hint mt-1">
            조건과 메모로 맞춤 프롬프트를 만들어 드려요. 복사해서 Claude에 붙여넣으면 끝.
          </p>
          <button
            type="button"
            className="btn btn-primary mt-3 w-full"
            onClick={() => patch({ step: 2 })}
          >
            프롬프트 만들기
            <Icon name="chevron" className="h-4 w-4" />
          </button>
          <button
            type="button"
            className="btn btn-line btn-sm mt-2 w-full"
            onClick={() => setCheckOpen(true)}
          >
            지금 글 점검
          </button>
        </section>

        <section className="card bg-[#f9fafb] p-4">
          <p className="text-[12.5px] font-semibold text-[#4e5968]">안내문이 길어도 괜찮아요</p>
          <p className="hint mt-1">
            모집 공고·유의사항·해시태그까지 전부 붙여넣으세요. 필요한 줄만 골라 읽습니다.
          </p>
        </section>
      </aside>
    </div>
  )
}
