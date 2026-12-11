import React from 'react'
import { Badge } from '../ui.jsx'

const DASH = '—'

export function ConditionRow({ label, value, missing }) {
  return (
    <div className="flex items-start justify-between gap-3 py-[7px]">
      <span className="flex-none text-[13.5px] text-[#8b95a1]">{label}</span>
      <span
        className={`min-w-0 break-words text-right text-[13.5px] font-medium leading-[1.55] ${
          missing ? 'text-[#b0b8c1]' : 'text-[#333d4b]'
        }`}
      >
        {value || (missing ? '확인 필요' : DASH)}
      </span>
    </div>
  )
}

export default function ConditionSummary({ campaign, compact = false }) {
  const c = campaign?.conditions || {}
  const yn = (v) => (v === true ? '필요' : v === false ? '없음' : '')

  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#e5e8eb] px-4 py-3">
        <h2 className="text-[16px] font-bold text-[#191f28]">조건 요약</h2>
        {campaign.parsed ? (
          <Badge tone={campaign.parsed.recognized >= 10 ? 'brand' : 'warn'}>
            자동 {campaign.parsed.recognized}/{campaign.parsed.total}
          </Badge>
        ) : (
          <Badge tone="gray">직접 입력</Badge>
        )}
      </div>

      <div className="space-y-3 px-4 py-3">
        <div>
          <p className="text-[13.5px] font-semibold text-[#6b7684]">필수 키워드</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {c.keywords?.length ? (
              c.keywords.map((k) => (
                <span key={k} className="chip chip-brand">
                  {k}
                </span>
              ))
            ) : (
              <span className="hint">안내문을 붙여넣고 자동 추출해 보세요.</span>
            )}
          </div>
        </div>

        <div>
          <p className="text-[13.5px] font-semibold text-[#6b7684]">필수 해시태그</p>
          <p className="mt-1 break-words text-[13.5px] leading-relaxed text-[#4e5968]">
            {c.hashtags?.length ? c.hashtags.join(' ') : <span className="hint">확인 필요</span>}
          </p>
        </div>

        <div className="divide-y divide-[#f2f4f6] border-t border-[#f2f4f6] pt-1">
          <ConditionRow label="최소 글자 수" value={c.minChars ? `${c.minChars.toLocaleString()}자 이상` : ''} missing={!c.minChars} />
          {!compact && (
            <ConditionRow label="사진" value={c.photoMin ? `${c.photoMin}장 이상` : ''} missing={!c.photoMin} />
          )}
          <ConditionRow label="마감일" value={c.deadline} missing={!c.deadline} />
          {!compact && <ConditionRow label="제공 내역" value={c.provide} missing={!c.provide} />}
          <ConditionRow label="동영상·GIF" value={yn(c.needVideo)} missing={c.needVideo === null || c.needVideo === undefined} />
          <ConditionRow label="네이버 지도" value={yn(c.needMap)} missing={c.needMap === null || c.needMap === undefined} />
          <ConditionRow label="공정위 문구" value={yn(c.needFairTrade)} missing={c.needFairTrade === null} />
          <ConditionRow label="영수증 리뷰" value={yn(c.needReceipt)} missing={c.needReceipt === null} />
          <ConditionRow label="배너 삽입" value={yn(c.needBanner)} missing={c.needBanner === null || c.needBanner === undefined} />
          {!compact && c.visitTime ? <ConditionRow label="방문 가능 요일·시간" value={c.visitTime} /> : null}
        </div>

        {c.ownerRequests ? (
          <div className="rounded-lg bg-[#fff8e6] px-3 py-2">
            <p className="text-[13.5px] font-semibold text-[#8a5a00]">사장님 요청 (본문에 녹이기)</p>
            <p className="mt-0.5 break-words text-[13.5px] leading-relaxed text-[#4e5968]">{c.ownerRequests}</p>
          </div>
        ) : null}

        {(c.needVideo || c.needMap || c.aiBanned || c.needBanner) && (
          <div className="flex flex-wrap gap-1.5">
            {c.needVideo ? <Badge tone="gray">동영상 필요</Badge> : null}
            {c.needMap ? <Badge tone="gray">지도 필요</Badge> : null}
            {c.needBanner ? <Badge tone="warn">배너 삽입</Badge> : null}
            {c.aiBanned ? <Badge tone="danger">AI 리뷰 금지</Badge> : null}
          </div>
        )}
      </div>

      {campaign.parsed?.fields && (
        <div className="border-t border-[#f2f4f6] px-4 py-3">
          <p className="text-[13px] font-semibold text-[#8b95a1]">자동 인식 결과</p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {campaign.parsed.fields.map((f) => (
              <span
                key={f.key}
                className={`rounded-md px-1.5 py-[2px] text-[12.5px] ${
                  f.ok ? 'bg-[#f1f7f3] text-[#2f855a]' : 'bg-[#f2f4f6] text-[#b0b8c1]'
                }`}
              >
                {f.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
