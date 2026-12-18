import React from 'react'
import { useApp } from '../context.js'
import { Badge, Bar, Icon } from '../ui.jsx'
import BannerWarning from './BannerWarning.jsx'
import { cutTitle } from '../lib/titleGen.js'

// 홍보 모드에서는 글자 수 눈금 이름을 홍보 글로 바꾼다.
const PROMO_TIER_LABEL = { 1000: '짧은 글', 1300: '안정권', 1800: '충실한 글' }

function RailCard({ title, right, children, className = '' }) {
  return (
    <section className={`card overflow-hidden ${className}`}>
      <div className="flex items-center justify-between gap-2 border-b border-[#e5e8eb] px-3.5 py-2.5">
        <h3 className="text-[15px] font-bold text-[#191f28]">{title}</h3>
        {right}
      </div>
      <div className="px-3.5 py-3">{children}</div>
    </section>
  )
}

export default function ReviewRail({ campaign, analysis }) {
  const { patch, showToast, copy } = useApp()
  const promo = campaign.mode === 'promo'
  const cond = campaign.conditions || {}
  const biz = campaign.business || {}
  const chars = analysis.chars
  const timeIssues = analysis.timeIssues || []
  const titleInfo = analysis.titleInfo || { length: 0, noSpace: 0, max: 25, over: 0, specials: [], empty: true, ok: false }
  const paras = analysis.paragraphs || { count: 0, short: 0, long: 0 }
  const rhythm = analysis.photoRhythm || { slots: 0, oneLine: 0, isPattern: false }
  const structureRows = [analysis.longTail?.ok, analysis.summary?.ok, analysis.prosCons?.ok, analysis.tagLayers?.ok]
  const structureDone = structureRows.filter(Boolean).length
  const structureOk = structureDone === structureRows.length

  const replacePhrase = (find, suggest) => {
    if (!find) return
    patch((c) => {
      const swap = (s) => String(s || '').split(find).join(suggest || '')
      return {
        draft: {
          ...c.draft,
          title: swap(c.draft.title),
          body: swap(c.draft.body),
          hashtags: swap(c.draft.hashtags),
        },
      }
    })
    showToast(suggest ? `"${find}" → "${suggest}"로 바꿨어요.` : `"${find}"를 지웠어요.`)
  }

  const toggleItem = (item) => {
    patch((c) => ({ checklist: { ...c.checklist, [item.id]: !item.checked } }))
  }

  return (
    <div className="space-y-3">
      {!promo && <BannerWarning campaign={campaign} issues={analysis.bannerIssues || []} compact />}

      {!promo && analysis.checklist?.find((i) => i.id === 'disclosure_banner')?.auto === false && (
        <section className="card overflow-hidden border-[#f0c9c4]" data-testid="disclosure-top-warning">
          <div className="flex items-center justify-between gap-2 border-b border-[#f7e2df] bg-[#fdf1ef] px-3.5 py-2.5">
            <h3 className="text-[14px] font-bold text-[#b9473f]">⚠️ 공정위 문구·배너가 맨 위에 없어요</h3>
            <Badge tone="danger">누락</Badge>
          </div>
          <div className="px-3.5 py-3 text-[13px] leading-relaxed text-[#8a3c34]">
            체험단 글은 본문 맨 위에 공정위 문구(또는 [배너] 자리)가 있어야 해요. 백밀칼국수 글처럼 배너가 빠지면
            검수·신뢰도에 불리해요.
          </div>
        </section>
      )}

      {timeIssues.length > 0 && (
        <section className="card overflow-hidden border-[#f0c9c4]">
          <div className="flex items-center justify-between gap-2 border-b border-[#f7e2df] bg-[#fdf1ef] px-3.5 py-2.5">
            <h3 className="text-[14px] font-bold text-[#b9473f]">⚠️ 체험단 방문시간·영업시간 혼동주의</h3>
            <Badge tone="danger">{timeIssues.length}</Badge>
          </div>
          <div className="px-3.5 py-3">
            <ul className="space-y-2">
              {timeIssues.map((issue, i) => (
                <li key={`${issue.type}-${i}`} className="rounded-lg bg-[#fdf6f5] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#8a3c34]">
                  <b className="font-semibold">{issue.reason}</b>
                  {issue.line ? <span className="mt-0.5 block break-words text-[13px] opacity-80">“{issue.line}”</span> : null}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[13px] leading-relaxed text-[#8a3c34]/80">
              ⏰ 영업시간에는 고객용 실제 영업시간만 넣고, 확인 안 된 값은 [확인 필요]로 두세요.
              체험단 방문 가능 시간은 1단계에만 남깁니다.
            </p>
          </div>
        </section>
      )}

      {(() => {
        const reg = analysis.regulated || { categories: [], issues: [], firstPerson: [] }
        const firstPerson = reg.firstPerson || []
        const count = (reg.issues || []).length + firstPerson.length
        if (!reg.categories.length && !count) return null
        return (
          <section className={`card overflow-hidden ${count ? 'border-[#f0c9c4]' : ''}`}>
            <div
              className={`flex items-center justify-between gap-2 border-b px-3.5 py-2.5 ${
                count ? 'border-[#f7e2df] bg-[#fdf1ef]' : 'border-[#e5e8eb]'
              }`}
            >
              <h3 className={`text-[14px] font-bold ${count ? 'text-[#b9473f]' : 'text-[#191f28]'}`}>
                ⚖️ 규제 업종 금지 표현
              </h3>
              <Badge tone={count ? 'danger' : 'ok'}>{count ? `${count}문장` : '없음'}</Badge>
            </div>
            <div className="px-3.5 py-3">
              <div className="flex flex-wrap gap-1">
                {reg.categories.map((c) => (
                  <span key={c} className="rounded bg-[#f2f4f6] px-1.5 py-0.5 text-[12px] font-semibold text-[#4e5968]">
                    {c}
                  </span>
                ))}
              </div>
              {count === 0 ? (
                <p className="mt-2 text-[13.5px] leading-relaxed text-[#2f855a]">
                  이 업종에서 걸리는 표현이 없어요.
                  <span className="mt-0.5 block text-[13px] text-[#8b95a1]">
                    치료·완치·재생·발모·개선됐어요·부작용 없음 같은 효능 단정을 찾지 못했어요.
                  </span>
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {(reg.issues || []).map((issue, i) => (
                    <li key={`reg-${i}`} className="rounded-lg bg-[#fdf6f5] px-2.5 py-2 text-[13px] leading-relaxed text-[#8a3c34]">
                      <b className="font-semibold">
                        {issue.category} · {issue.label}
                      </b>
                      <span className="mt-0.5 block break-words opacity-90">“{issue.quote}”</span>
                      <span className="mt-1 block text-[12.5px] opacity-80">{issue.why}</span>
                    </li>
                  ))}
                  {firstPerson.map((f, i) => (
                    <li key={`fp-${i}`} className="rounded-lg bg-[#fdf9ef] px-2.5 py-2 text-[13px] leading-relaxed text-[#8f6623]">
                      <b className="font-semibold">메모에 없는 체험담</b>
                      <span className="mt-0.5 block break-words opacity-90">“{f.quote}”</span>
                      <span className="mt-1 block text-[12.5px] opacity-80">{f.why}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-[12.5px] leading-relaxed text-[#8b95a1]">
                법률 판정이 아니라 발행 전 1차 필터예요. 효능은 업체가 안내한 식약처 문구(“~에 도움을 줄 수 있음”)만 쓰고,
                최종 확인은 직접 해 주세요.
              </p>
            </div>
          </section>
        )
      })()}

      {(analysis.metaTalk || []).length > 0 && (
        <section className="card overflow-hidden border-[#f2e2c6]">
          <div className="flex items-center justify-between gap-2 border-b border-[#f4e8d4] bg-[#fdf9ef] px-3.5 py-2.5">
            <h3 className="text-[14px] font-bold text-[#8f6623]">✍️ AI 티 · 작성 과정 문장</h3>
            <Badge tone="warn">{(analysis.metaTalk || []).length}문장</Badge>
          </div>
          <div className="px-3.5 py-3">
            <ul className="space-y-2">
              {(analysis.metaTalk || []).map((m, i) => (
                <li key={`meta-${i}`} className="rounded-lg bg-[#fdf9ef] px-2.5 py-2 text-[13px] leading-relaxed text-[#8f6623]">
                  <span className="block break-words">“{m.quote}”</span>
                  <span className="mt-0.5 block text-[12.5px] opacity-80">
                    {m.why}
                    {m.where === 'title' ? ' · 제목' : m.where === 'hashtags' ? ' · 해시태그' : ''}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[12.5px] leading-relaxed text-[#8b95a1]">
              독자에게는 작업 과정을 설명할 필요가 없어요. 이 문장은 지우고, 모르는 값만 [확인 필요]로 남겨 주세요.
            </p>
          </div>
        </section>
      )}

      {!promo && (
        <RailCard title="시간 정보 확인">
          <div className="space-y-2">
            <div className="rounded-lg bg-[#f9fafb] px-2.5 py-2">
              <p className="text-[12.5px] font-semibold text-[#8b95a1]">고객용 실제 영업시간 (⏰에 쓰는 값)</p>
              <p className={`mt-0.5 text-[13.5px] font-medium ${biz.hours ? 'text-[#333d4b]' : 'text-[#b0b8c1]'}`}>
                {biz.hours || '확인 필요'}
              </p>
            </div>
            <div className="rounded-lg bg-[#fdf9ef] px-2.5 py-2">
              <p className="text-[12.5px] font-semibold text-[#8f6623]">체험단 방문 가능 시간 (원고에 쓰지 않음)</p>
              <p className={`mt-0.5 text-[13.5px] font-medium ${cond.visitTime ? 'text-[#333d4b]' : 'text-[#b0b8c1]'}`}>
                {cond.visitTime || '안내문에 없음'}
              </p>
            </div>
          </div>
          <p className="hint mt-2">두 값이 같으면 1단계 업체 정보에서 영업시간을 다시 확인해 주세요.</p>
        </RailCard>
      )}

      <RailCard
        title="제목 점검"
        right={
          <Badge tone={titleInfo.empty ? 'gray' : titleInfo.ok ? 'ok' : 'warn'}>
            {titleInfo.empty ? '없음' : `${titleInfo.length}/${titleInfo.max}자`}
          </Badge>
        }
      >
        {titleInfo.empty ? (
          <p className="hint">제목을 넣으면 25자와 특수문자를 함께 확인해요.</p>
        ) : (
          <div className="space-y-2">
            <p className="text-[13.5px] text-[#4e5968]">
              공백 포함 <b className="text-[#191f28]">{titleInfo.length}자</b> · 공백 제외{' '}
              {titleInfo.noSpace}자
            </p>
            <Bar
              value={Math.min(100, Math.round((titleInfo.length / titleInfo.max) * 100))}
              tone={titleInfo.length > titleInfo.max ? 'warn' : 'ok'}
            />
            {titleInfo.over > 0 && (
              <div className="rounded-lg bg-[#fdf9ef] px-2.5 py-2 text-[13px] leading-[1.55] text-[#8f6623]">
                <b className="font-semibold">25자보다 {titleInfo.over}자 길어요</b>
                <span className="mt-0.5 block">뒤의 후킹 꼬리부터 줄이고, 지역·업종·상호는 남겨 주세요.</span>
                <button
                  type="button"
                  data-testid="title-autocut"
                  className="btn btn-soft btn-xs mt-1.5"
                  onClick={() => {
                    patch((c) => ({ draft: { ...c.draft, title: cutTitle(c.draft.title) } }))
                    showToast('뒤쪽 꼬리부터 덜어 25자에 맞췄어요.')
                  }}
                >
                  25자로 자르기
                </button>
              </div>
            )}
            {titleInfo.specials.length > 0 && (
              <div className="rounded-lg bg-[#fbf3f2] px-2.5 py-2 text-[13px] leading-[1.55] text-[#b9473f]">
                <b className="font-semibold">특수문자 {titleInfo.specials.join(' ')}</b>
                <span className="mt-0.5 block">느낌표·물음표·따옴표·쉼표·이모지는 빼는 편이 좋아요. 상호의 & · - 는 그대로 둡니다.</span>
              </div>
            )}
            <p className="hint">메인 키워드를 제목 앞쪽에 두면 검색에 유리해요.</p>
          </div>
        )}
      </RailCard>

      <RailCard
        title="글자 수"
        right={cond.minChars ? <Badge tone={analysis.charPct >= 100 ? 'ok' : 'warn'}>{analysis.charPct}%</Badge> : null}
      >
        <div className="flex items-end gap-1.5">
          <span className="text-[28px] font-bold leading-none tabular-nums text-[#191f28]">
            {chars.noSpace.toLocaleString()}
          </span>
          <span className="pb-[2px] text-[13.5px] font-medium text-[#6b7684]">자 (공백 제외)</span>
        </div>
        <p className="hint mt-1">공백 포함 {chars.withSpace.toLocaleString()}자</p>
        {cond.minChars ? (
          <>
            <Bar
              value={analysis.charPct}
              tone={analysis.charPct >= 100 ? 'ok' : analysis.charPct >= 60 ? 'brand' : 'warn'}
              className="mt-2.5"
            />
            <p className="hint mt-1.5">
              체험단 최소 {cond.minChars.toLocaleString()}자(통과 기준) ·{' '}
              {analysis.charPct >= 100
                ? '채웠어요'
                : `${(cond.minChars - chars.noSpace).toLocaleString()}자 남았어요`}
            </p>
          </>
        ) : (
          <p className="hint mt-2">1단계에서 최소 글자 수를 넣으면 진행률을 보여 드려요.</p>
        )}

        <div className="mt-3 space-y-1.5 border-t border-[#f2f4f6] pt-2.5">
          <p className="text-[13px] font-semibold text-[#6b7684]">3단 눈금 (참고 — 통과 기준은 위 체험단 최소 글자 수예요)</p>
          {(analysis.tiers || []).map((t) => {
            const reached = chars.noSpace >= t.chars
            return (
              <div key={t.chars} className="flex items-center gap-2">
                <span
                  className={`flex h-4 w-4 flex-none items-center justify-center rounded-full ${
                    reached ? 'bg-[#f1f7f3] text-[#2f855a]' : 'bg-[#f2f4f6] text-[#b0b8c1]'
                  }`}
                >
                  <Icon
                    name={reached ? 'check' : 'clock'}
                    className="h-2.5 w-2.5"
                    strokeWidth={2.6}
                  />
                </span>
                <span
                  className={`text-[13.5px] font-semibold tabular-nums ${
                    reached ? 'text-[#2f855a]' : 'text-[#4e5968]'
                  }`}
                >
                  {t.chars.toLocaleString()}자
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-[#8b95a1]">
                  {promo ? PROMO_TIER_LABEL[t.chars] || t.label : t.label}
                </span>
                <span className="flex-none whitespace-nowrap text-[13px] tabular-nums text-[#8b95a1]">
                  {reached ? '통과' : `${(t.chars - chars.noSpace).toLocaleString()}자 남음`}
                </span>
              </div>
            )
          })}
        </div>
      </RailCard>

      <RailCard
        title={promo ? '메인 키워드' : '필수 키워드'}
        right={<Badge tone="gray">{analysis.keywordHits.length}개</Badge>}
      >
        {analysis.keywordHits.length === 0 ? (
          <p className="hint">1단계에서 {promo ? '지역·메인 키워드' : '필수 키워드'}를 넣어 주세요.</p>
        ) : (
          <ul className="space-y-1.5">
            {analysis.keywordHits.map((k) => (
              <li key={k.kw} className="flex items-center gap-2">
                <span
                  className={`flex h-4 w-4 flex-none items-center justify-center rounded-full ${
                    k.count > 0 ? 'bg-[#f1f7f3] text-[#2f855a]' : 'bg-[#fbf3f2] text-[#b9473f]'
                  }`}
                >
                  <Icon name={k.count > 0 ? 'check' : 'x'} className="h-2.5 w-2.5" strokeWidth={2.6} />
                </span>
                <span className="min-w-0 flex-1 truncate text-[13.5px] text-[#333d4b]">{k.kw}</span>
                <span
                  className={`text-[13.5px] font-semibold tabular-nums ${
                    k.count > 0 ? 'text-[#2f855a]' : 'text-[#b9473f]'
                  }`}
                >
                  {k.count}회
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="hint mt-2">제목 1회 + 본문 2~3회가 자연스러워요. 0회면 빨갛게 표시돼요.</p>
        {(analysis.keywordWeak || []).length > 0 && (
          <div className="mt-2 rounded-lg bg-[#fdf9ef] px-2.5 py-2 text-[13px] leading-[1.55] text-[#8f6623]">
            <b className="font-semibold">
              {(analysis.keywordWeak || []).map((k) => `“${k.kw}”`).join(', ')}는 1회만 나와요
            </b>
            <span className="mt-0.5 block">한 번 더 자연스럽게 넣으면 검색에 유리해요.</span>
          </div>
        )}
        {(analysis.keywordSpread || []).some((k) => k.clustered || (k.total > 0 && !k.intro)) && (
          <div className="mt-2 rounded-lg bg-[#fdf9ef] px-2.5 py-2 text-[13px] leading-[1.55] text-[#8f6623]">
            <b className="font-semibold">키워드 분산</b>
            {(analysis.keywordSpread || [])
              .filter((k) => k.clustered || (k.total > 0 && !k.intro))
              .map((k) => (
                <span key={k.kw} className="mt-0.5 block">
                  “{k.kw}” {k.clustered ? '한 구간에 몰려 있어요' : '도입부에 없어요'} · 도입 {k.intro ? 'O' : 'X'} / 중간{' '}
                  {k.middle ? 'O' : 'X'} / 마무리 {k.end ? 'O' : 'X'}
                </span>
              ))}
            <span className="mt-0.5 block">도입·소제목·마무리에 한 번씩 나눠 넣으면 자연스러워요.</span>
          </div>
        )}
        {analysis.keywordOveruse && (
          <div className="mt-2 rounded-lg bg-[#fdf9ef] px-2.5 py-2 text-[13px] leading-[1.55] text-[#8f6623]">
            <b className="font-semibold">
              “{analysis.keywordOveruse.top.kw}” {analysis.keywordOveruse.top.count}회
            </b>
            <span className="mt-0.5 block">
              5회를 넘으면 과최적화로 보일 수 있어요. 제목 1회 + 본문 2~3회가 자연스러워요.
            </span>
          </div>
        )}
      </RailCard>

      {!promo && (
        <RailCard title="미션 자리표시">
          <ul className="space-y-1.5">
            {[
              {
                label: '사진 자리',
                ok: cond.photoMin ? analysis.counts.photos >= cond.photoMin : analysis.counts.photos > 0,
                value: cond.photoMin ? `${analysis.counts.photos} / ${cond.photoMin}장` : `${analysis.counts.photos}곳`,
              },
              cond.needMap !== false && { label: '[지도] 자리', ok: analysis.checklist.find((i) => i.id === 'map')?.auto === true, value: '' },
              cond.needVideo !== false && { label: '[동영상] 자리', ok: Boolean(analysis.hasVideo), value: '' },
              cond.needFairTrade !== false && {
                label: '공정위 문구',
                ok: analysis.checklist.find((i) => i.id === 'fair_trade')?.auto === true,
                value: '',
              },
            ]
              .filter(Boolean)
              .map((row) => (
                <li key={row.label} className="flex items-center gap-2">
                  <span
                    className={`flex h-4 w-4 flex-none items-center justify-center rounded-full ${
                      row.ok ? 'bg-[#f1f7f3] text-[#2f855a]' : 'bg-[#fbf3f2] text-[#b9473f]'
                    }`}
                  >
                    <Icon name={row.ok ? 'check' : 'x'} className="h-2.5 w-2.5" strokeWidth={2.6} />
                  </span>
                  <span className="flex-1 text-[13.5px] text-[#333d4b]">{row.label}</span>
                  <span className={`text-[13.5px] font-semibold tabular-nums ${row.ok ? 'text-[#2f855a]' : 'text-[#b9473f]'}`}>
                    {row.value || (row.ok ? '있음' : '없음')}
                  </span>
                </li>
              ))}
          </ul>
          <p className="hint mt-2">조건이 '필요 없음'으로 정해진 항목은 빼고 보여 드려요.</p>
        </RailCard>
      )}

      {!promo && analysis.disclosure?.needed && (
        <RailCard
          title="공정위 표기 (4종)"
          right={
            <Badge tone={analysis.disclosure.found.length ? 'ok' : 'warn'}>
              {analysis.disclosure.found.length
                ? analysis.disclosure.found
                    .map((k) => analysis.disclosure.types.find((t) => t.key === k)?.label || k)
                    .join(' · ')
                : '없음'}
            </Badge>
          }
        >
          <p className="text-[13px] leading-relaxed text-[#4e5968]">
            받은 것에 맞는 문구를 제목 아래에 한 줄 넣어요. 제공·원고료는 따로, 제휴 링크는 수수료 문구로 씁니다.
          </p>
          <ul className="mt-2 space-y-1.5">
            {(analysis.disclosure.types || []).map((t) => {
              const found = analysis.disclosure.found.includes(t.key)
              return (
                <li
                  key={t.key}
                  className={`rounded-lg px-2.5 py-2 text-[13px] leading-relaxed ${
                    found ? 'bg-[#f1f7f3] text-[#2f6b47]' : 'bg-[#f9fafb] text-[#4e5968]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      {found ? '✓ ' : ''}
                      {t.label} <span className="font-normal text-[12.5px] opacity-80">· {t.hint}</span>
                    </span>
                    <button
                      type="button"
                      className="btn btn-soft btn-xs flex-none"
                      onClick={() => copy(t.text, `${t.label} 표기 문구를 복사했어요.`)}
                    >
                      복사
                    </button>
                  </div>
                  <span className="mt-1 block break-words text-[12.5px] opacity-90">{t.text}</span>
                </li>
              )
            })}
          </ul>
        </RailCard>
      )}

      {!promo && (analysis.ownerRequestHits || []).length > 0 && (
        <RailCard
          title="사장님 요청 반영"
          right={
            <Badge tone={analysis.ownerRequestHits.every((h) => h.ok) ? 'ok' : 'warn'}>
              {analysis.ownerRequestHits.filter((h) => h.ok).length}/{analysis.ownerRequestHits.length}
            </Badge>
          }
        >
          <ul className="space-y-1.5">
            {analysis.ownerRequestHits.map((h) => (
              <li key={h.text} className={`rounded-lg px-2.5 py-2 text-[13.5px] leading-relaxed ${h.ok ? 'bg-[#f1f7f3] text-[#2f6b47]' : 'bg-[#fdf9ef] text-[#8f6623]'}`}>
                <b className="font-semibold">{h.ok ? '반영됨' : '아직 안 보여요'}</b> · {h.text}
                {!h.ok && h.missing.length > 0 && (
                  <span className="mt-0.5 block text-[13px] opacity-80">본문에 없는 말: {h.missing.join(', ')}</span>
                )}
              </li>
            ))}
          </ul>
          <p className="hint mt-2">따로 나열하기보다 본문 흐름 속에 자연스럽게 녹이는 게 좋아요.</p>
        </RailCard>
      )}

      {!promo && (analysis.experienceFlags || []).length > 0 && (
        <RailCard title="허위 경험 가능성" right={<Badge tone="warn">{analysis.experienceFlags.length}문장</Badge>}>
          <ul className="space-y-1.5">
            {analysis.experienceFlags.map((f, i) => (
              <li key={`${f.line}-${i}`} className="rounded-lg bg-[#fdf9ef] px-2.5 py-2 text-[13px] leading-relaxed text-[#8f6623]">
                <span className="block break-words">“{f.line}”</span>
                <span className="mt-0.5 block opacity-80">메모에 없는 표현: {f.terms.join(', ')}</span>
              </li>
            ))}
          </ul>
          <p className="hint mt-2">
            맛·향·식감·직원 응대·대기·만족도는 방문 메모에 있을 때만 써요. 실제로 겪은 일이면 메모에 한 줄 더하고, 아니면 지우거나 확인된 정보로 바꿔 주세요.
          </p>
        </RailCard>
      )}

      {(analysis.volatileInfo || []).length > 0 && (
        <RailCard title="발행 직전 다시 볼 정보" right={<Badge tone="gray">{analysis.volatileInfo.length}줄</Badge>}>
          <ul className="space-y-1">
            {analysis.volatileInfo.map((v, i) => (
              <li key={`${v.line}-${i}`} className="text-[13px] leading-relaxed text-[#4e5968]">
                <span className="mr-1.5 rounded bg-[#f2f4f6] px-1.5 py-0.5 text-[12px] font-semibold text-[#6b7684]">{v.kind}</span>
                {v.line}
              </li>
            ))}
          </ul>
          <p className="hint mt-2">영업시간·휴무·가격은 시간이 지나면 바뀔 수 있어요. 플레이스에서 한 번 더 확인하고 발행하세요.</p>
        </RailCard>
      )}

      <RailCard
        title="금지어 · AI 표현"
        right={
          analysis.aiHits.length + analysis.forbiddenHits.length + analysis.certaintyHits.length > 0 ? (
            <Badge tone="danger">
              {analysis.aiHits.length + analysis.forbiddenHits.length + analysis.certaintyHits.length}종
            </Badge>
          ) : (
            <Badge tone="ok">깨끗함</Badge>
          )
        }
      >
        {analysis.aiHits.length + analysis.forbiddenHits.length + analysis.certaintyHits.length ===
        0 ? (
          <p className="text-[13.5px] leading-relaxed text-[#2f855a]">
            걸리는 것이 없어요.
            <span className="mt-1 block text-[13px] text-[#8b95a1]">
              AI 상투구·금지어·단정 표현을 찾지 못했어요.
            </span>
          </p>
        ) : (
          <ul className="space-y-2">
            {[...analysis.aiHits, ...analysis.certaintyHits].map((hit) => (
              <li key={`ai-${hit.find}`} className="rounded-lg bg-[#fbf3f2] px-2.5 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-[13.5px] font-semibold text-[#b9473f]">
                    “{hit.find}” <span className="font-normal">{hit.total}회</span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-line btn-xs flex-none"
                    onClick={() => replacePhrase(hit.find, hit.suggest)}
                  >
                    {hit.suggest ? `→ ${hit.suggest}` : '지우기'}
                  </button>
                </div>
              </li>
            ))}
            {analysis.forbiddenHits.map((hit) => (
              <li key={`fb-${hit.find}`} className="rounded-lg bg-[#fdf6f5] px-2.5 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-[13.5px] font-semibold text-[#b9473f]">
                    금지어 “{hit.find}” <span className="font-normal">{hit.total}회</span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-line btn-xs flex-none"
                    onClick={() => replacePhrase(hit.find, '')}
                  >
                    지우기
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {campaign.tone?.soften && (
          <p className="hint mt-2">단정 표현 완화가 켜져 있어 '확실히·반드시' 같은 말도 함께 찾아요.</p>
        )}
      </RailCard>

      <RailCard
        title="게시 전 체크리스트"
        right={
          <Badge tone={analysis.pct === 100 ? 'ok' : 'brand'}>
            {analysis.done}/{analysis.total} · {analysis.pct}%
          </Badge>
        }
      >
        <Bar value={analysis.pct} tone={analysis.pct === 100 ? 'ok' : 'brand'} />
        <ul className="thin-scroll mt-2.5 max-h-[290px] space-y-0.5 overflow-y-auto pr-0.5">
          {analysis.checklist.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => toggleItem(item)}
                className="flex w-full items-start gap-2 rounded-lg px-1 py-1.5 text-left hover:bg-[#f9fafb]"
              >
                <span className={`checkbox mt-[1px] ${item.checked ? 'on' : ''}`}>
                  {item.checked && <Icon name="check" className="h-2.5 w-2.5" strokeWidth={3} />}
                </span>
                <span
                  className={`flex-1 text-[13.5px] leading-[1.55] ${
                    item.checked ? 'text-[#8b95a1]' : 'text-[#333d4b]'
                  }`}
                >
                  {item.label}
                </span>
                {item.auto !== null && !item.manual && (
                  <span className="mt-[1px] flex-none rounded bg-[#f2f4f6] px-1 py-[1px] text-[11.5px] font-semibold text-[#8b95a1]">
                    자동
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
        <p className="hint mt-2">
          자동 표시는 글에서 바로 판정한 항목이에요. 눌러서 직접 체크할 수도 있어요.
        </p>
      </RailCard>

      <RailCard title="구성 요소">
        <div className="grid grid-cols-2 gap-2">
          {[
            { label: '소제목', value: analysis.counts.headings },
            { label: '문단', value: analysis.counts.paragraphs },
            { label: '사진 자리', value: analysis.counts.photos },
            { label: '해시태그', value: analysis.counts.hashtags },
          ].map((item) => (
            <div key={item.label} className="rounded-lg bg-[#f9fafb] px-2.5 py-2">
              <p className="text-[12.5px] text-[#8b95a1]">{item.label}</p>
              <p className="mt-0.5 text-[17px] font-bold tabular-nums text-[#191f28]">{item.value}</p>
            </div>
          ))}
        </div>
        {cond.photoMin ? (
          <p className={`hint mt-2 ${analysis.counts.photos < cond.photoMin ? 'text-[#b9473f]' : ''}`}>
            사진 자리 {cond.photoMin}장 조건 · {analysis.counts.photos >= cond.photoMin ? '충족' : `${cond.photoMin - analysis.counts.photos}장 부족`}
            <span className="block">실제 사진 파일이 아니라 본문의 [사진] 자리 개수예요. 사진은 직접 찍어 올린 파일로 채워 주세요.</span>
          </p>
        ) : null}
        <div className="mt-2 space-y-1 border-t border-[#f2f4f6] pt-2">
          <p className={`text-[13px] leading-[1.55] ${paras.long > 0 ? 'text-[#8f6623]' : 'text-[#6b7684]'}`}>
            문단 {paras.count}개 · 1줄 {paras.short}개 · 6줄 초과 {paras.long}개
          </p>
          {paras.long > 0 && (
            <p className="hint">6줄을 넘는 문단은 둘로 나누면 폰에서 읽기 좋아요.</p>
          )}
          <p className="hint">1~2줄 짧은 문단은 그대로 두세요. 2026 상위 맛집 블로그의 기본 리듬이에요.</p>
          {rhythm.isPattern && (
            <p className="hint text-[#8f6623]">
              사진-한 줄-사진이 반복돼요. 사진 1~3장 뒤에 설명 2~3줄을 붙여 주세요.
            </p>
          )}
        </div>
      </RailCard>

      <RailCard title="2026 글 구조 장치" right={<Badge tone={structureOk ? 'ok' : 'warn'}>{structureDone}/4</Badge>}>
        <ul className="space-y-1.5">
          {[
            { key: 'longtail', label: '본문 첫 줄 롱테일 문장', ok: analysis.longTail?.ok, hint: analysis.longTail?.line },
            { key: 'summary3', label: '3줄 요약 + ✔ 매장 정보', ok: analysis.summary?.ok },
            { key: 'pros_cons', label: '좋은 점 1·2·3 / 아쉬운 점 1', ok: analysis.prosCons?.ok },
            { key: 'tag_layers', label: '해시태그 3층 (지역·업종 / 지역·메뉴 / 상황)', ok: analysis.tagLayers?.ok },
          ].map((row) => (
            <li key={row.key} className="flex items-start gap-2 text-[13.5px] leading-[1.5]">
              <span className={`mt-[2px] flex h-4 w-4 flex-none items-center justify-center rounded-full text-[11px] font-bold ${row.ok ? 'bg-[#e8f6ee] text-[#2f855a]' : 'bg-[#f2f4f6] text-[#8b95a1]'}`}>
                {row.ok ? '✓' : '·'}
              </span>
              <span className="flex-1 text-[#333d4b]">
                {row.label}
                {!row.ok && row.hint ? (
                  <span className="mt-0.5 block break-words text-[12.5px] text-[#8b95a1]">{row.hint}</span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
        <p className="hint mt-2">
          네이버 2026 올해의 블로그 맛집·카페 상위 글 5인에서 확인한 구조예요. 글을 다시 뽑으면 모두 채워집니다.
        </p>
      </RailCard>
    </div>
  )
}
