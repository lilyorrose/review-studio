import React, { useMemo } from 'react'
import { useApp } from '../context.js'
import { analyze } from '../lib/checks.js'
import { industryLabel } from '../lib/templates.js'
import { campaignMode } from '../lib/store.js'
import ModeSwitch from '../components/ModeSwitch.jsx'
import DotHero from '../components/DotHero.jsx'
import { Badge, Bar, Icon, Stat, Empty } from '../ui.jsx'

const daysLeft = (iso) => {
  if (!iso) return null
  const target = new Date(`${iso}T23:59:59`)
  if (Number.isNaN(target.getTime())) return null
  return Math.ceil((target.getTime() - Date.now()) / 86400000)
}

const deadlineLabel = (iso) => {
  const d = daysLeft(iso)
  if (d === null) return '확인 필요'
  if (d < 0) return `${Math.abs(d)}일 지남`
  if (d === 0) return '오늘 마감'
  return `D-${d}`
}

export default function Dashboard() {
  const { state, go, setActive, addCampaign } = useApp()

  const rows = useMemo(
    () =>
      state.campaigns.map((c) => ({
        campaign: c,
        a: analyze({
          draft: c.draft,
          conditions: c.conditions,
          checklist: c.checklist,
          settings: state.settings,
          tone: c.tone,
          business: c.business,
          mode: campaignMode(c),
          memo: c.memo,
          industry: c.industry,
        }),
      })),
    [state]
  )

  const total = rows.length
  const passed = rows.filter((r) => r.a.pct === 100).length
  const dueSoon = rows.filter((r) => {
    const d = daysLeft(r.campaign.conditions?.deadline)
    return d !== null && d <= 7
  }).length
  const needsWork = rows.filter((r) => r.a.pct < 100 && (r.campaign.draft?.body || '').trim()).length

  const funnel = [
    { label: '조건 정리', count: rows.filter((r) => (r.campaign.conditions?.keywords || []).length > 0).length },
    { label: '초안 작성', count: rows.filter((r) => (r.campaign.draft?.body || '').trim().length > 0).length },
    { label: '검수 통과', count: passed },
    { label: '게시 완료', count: rows.filter((r) => r.campaign.status === '게시 완료').length },
  ]

  const todos = useMemo(() => {
    const list = []
    rows.forEach(({ campaign: c, a }) => {
      const d = daysLeft(c.conditions?.deadline)
      if (d !== null && d <= 7) {
        list.push({
          id: `${c.id}-due`,
          tone: d < 0 ? 'danger' : 'warn',
          title: `${c.name} · ${deadlineLabel(c.conditions.deadline)}`,
          desc: d < 0 ? '마감이 지났어요. 게시 여부를 확인해 주세요.' : '마감 전에 올릴 준비를 해 주세요.',
          go: () => {
            setActive(c.id)
            go('studio')
          },
        })
      }
      const zero = a.keywordHits.filter((k) => k.count === 0)
      if (zero.length) {
        list.push({
          id: `${c.id}-kw`,
          tone: 'danger',
          title: `${c.name} · 키워드 ${zero.length}개 빠짐`,
          desc: zero.map((k) => k.kw).join(' · '),
          go: () => {
            setActive(c.id)
            go('studio')
          },
        })
      }
      if (c.conditions?.photoMin && a.counts.photos < c.conditions.photoMin) {
        list.push({
          id: `${c.id}-photo`,
          tone: 'warn',
          title: `${c.name} · 사진 ${a.counts.photos}/${c.conditions.photoMin}장`,
          desc: '본문의 [사진] 자리를 채우면 자동으로 세어 드려요.',
          go: () => {
            setActive(c.id)
            go('studio')
          },
        })
      }
    })
    return list.slice(0, 6)
  }, [rows, go, setActive])

  const openCampaign = (id) => {
    setActive(id)
    go('studio')
  }

  return (
    <div className="space-y-4">
      <DotHero />
      <ModeSwitch />
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <h1 className="text-[21px] font-bold tracking-tight text-[#191f28]">대시보드</h1>
          <p className="hint mt-1">
            맨 위에서 [🍽️ 체험단 리뷰] / [📸 사진 넣고 쓰기] / [🏪 가게·학원 홍보]를 골라 써요. 오늘 손댈 글과 마감을 한눈에 봐요.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => addCampaign()}>
          <Icon name="plus" className="h-4 w-4" />새 캠페인
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
        <Stat label="진행 중 캠페인" value={total} caption="내 작업공간 기준" />
        <Stat
          label="검수 통과"
          value={passed}
          caption={total ? `전체의 ${Math.round((passed / total) * 100)}%` : '아직 없어요'}
          tone="ok"
        />
        <Stat
          label="마감 임박 (7일)"
          value={dueSoon}
          caption="마감일이 지난 것도 포함"
          tone={dueSoon ? 'danger' : 'ink'}
        />
        <Stat label="손볼 글" value={needsWork} caption="초안은 있는데 검수가 덜 된 글" />
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_324px]">
        <div className="space-y-3">
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e8eb] px-4 py-3">
              <div>
                <h2 className="text-[16.5px] font-bold text-[#191f28]">캠페인 진행 현황</h2>
                <p className="hint mt-0.5">총 {total}개 · 단계를 누르면 그 캠페인의 글 스튜디오로 이동해요.</p>
              </div>
              <button type="button" className="btn btn-line btn-sm" onClick={() => go('studio')}>
                글 스튜디오
                <Icon name="chevron" className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 border-b border-[#e5e8eb] p-3 sm:grid-cols-4">
              {funnel.map((step, i) => (
                <div key={step.label} className="rounded-xl border border-[#e5e8eb] px-3 py-2.5">
                  <p className="text-[13px] font-medium text-[#8b95a1]">
                    {i + 1}. {step.label}
                  </p>
                  <p className="mt-1 text-[18px] font-bold text-[#191f28]">
                    {step.count}
                    <span className="ml-0.5 text-[13px] font-medium text-[#8b95a1]">곳</span>
                  </p>
                </div>
              ))}
            </div>

            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="text-[13.5px] font-semibold text-[#6b7684]">
                    <th className="px-4 py-2 font-semibold">캠페인</th>
                    <th className="px-2 py-2 font-semibold">진행</th>
                    <th className="px-2 py-2 font-semibold">상태</th>
                    <th className="px-2 py-2 font-semibold">마감</th>
                    <th className="px-2 py-2 font-semibold">글자</th>
                    <th className="px-2 py-2 font-semibold">사진</th>
                    <th className="px-3 py-2 font-semibold">수정</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ campaign: c, a }) => (
                    <tr
                      key={c.id}
                      className="cursor-pointer border-t border-[#f2f4f6] text-[14px] text-[#4e5968] hover:bg-[#fbfcfd]"
                      onClick={() => openCampaign(c.id)}
                    >
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-[#191f28]">{c.name}</p>
                        <p className="mt-0.5 text-[13px] text-[#8b95a1]">
                          {industryLabel(c.industry)}
                          {campaignMode(c) === 'promo' ? ' · 홍보' : campaignMode(c) === 'photo' ? ' · 사진' : ''}
                          {c.sample ? ' · 예시' : ''}
                        </p>
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex items-center gap-2">
                          <Bar
                            value={a.pct}
                            tone={a.pct === 100 ? 'ok' : a.pct >= 60 ? 'brand' : 'warn'}
                            className="!w-14"
                          />
                          <span className="tabular-nums text-[13.5px]">
                            {a.done}/{a.total}
                          </span>
                        </div>
                      </td>
                      <td className="px-2 py-2.5">
                        <StatusBadge campaign={c} pct={a.pct} />
                      </td>
                      <td className="px-2 py-2.5">
                        {campaignMode(c) !== 'review' ? (
                          <span className="text-[#b0b8c1]">—</span>
                        ) : (
                          <span
                            className={
                              (daysLeft(c.conditions?.deadline) ?? 99) <= 7
                                ? 'font-semibold text-[#b9473f]'
                                : ''
                            }
                          >
                            {deadlineLabel(c.conditions?.deadline)}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 tabular-nums">
                        {a.chars.noSpace.toLocaleString()}
                        {c.conditions?.minChars ? (
                          <span className="text-[13px] text-[#b0b8c1]">
                            /{c.conditions.minChars.toLocaleString()}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-2 py-2.5 tabular-nums">
                        {a.counts.photos}
                        {c.conditions?.photoMin ? (
                          <span className="text-[13px] text-[#b0b8c1]">/{c.conditions.photoMin}</span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 text-[13.5px] text-[#8b95a1]">
                        {timeAgo(c.savedAt)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Icon name="chevron" className="ml-auto h-4 w-4 text-[#b0b8c1]" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-[#f2f4f6] md:hidden">
              {rows.map(({ campaign: c, a }) => (
                <button
                  key={c.id}
                  type="button"
                  className="flex w-full items-center gap-3 px-4 py-3 text-left"
                  onClick={() => openCampaign(c.id)}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-[#191f28]">{c.name}</p>
                    <p className="mt-0.5 text-[13px] text-[#8b95a1]">
                      {industryLabel(c.industry)} ·{' '}
                      {campaignMode(c) === 'promo'
                        ? c.conditions?.keywords?.[0] || '키워드를 넣어 주세요'
                        : campaignMode(c) === 'photo'
                        ? `사진 ${(c.photos || []).length}장`
                        : deadlineLabel(c.conditions?.deadline)}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <Bar value={a.pct} tone={a.pct === 100 ? 'ok' : 'brand'} className="!w-24" />
                      <span className="text-[13px] tabular-nums text-[#6b7684]">
                        {a.done}/{a.total}
                      </span>
                    </div>
                  </div>
                  <StatusBadge campaign={c} pct={a.pct} />
                </button>
              ))}
            </div>
          </section>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="dot-card-soft card flex flex-col justify-between gap-3 bg-gradient-to-br from-[#eef5ff] to-white p-4">
              <div>
                <p className="text-[15px] font-bold text-[#191f28]">0원으로 바로 쓰는 방법</p>
                <p className="hint mt-1">
                  안내문을 붙이고 소감을 말하면 내장 생성기가 바로 글을 써 줘요. 프롬프트를 복사해
                  Claude·ChatGPT에 붙여넣어 다듬을 수도 있습니다.
                </p>
              </div>
              <button type="button" className="btn btn-line btn-sm self-start" onClick={() => go('studio')}>
                프롬프트 만들기
                <Icon name="chevron" className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="card flex flex-col justify-between gap-3 p-4">
              <div>
                <p className="text-[15px] font-bold text-[#191f28]">API를 연결하면 매번 새로 써 줘요</p>
                <p className="hint mt-1">
                  키 없이도 내장 생성기로 바로 써 드려요. Claude나 OpenAI 키를 한 번 넣어 두면 말한
                  메모로 매번 새롭게 써 줍니다. 키는 이 브라우저에만 저장됩니다.
                </p>
              </div>
              <button type="button" className="btn btn-line btn-sm self-start" onClick={() => go('settings')}>
                API 설정
                <Icon name="chevron" className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <section className="card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-bold text-[#191f28]">이렇게 써요</h2>
              <span className="hint">한 편에 30분이면 끝나요</span>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {[
                {
                  n: 1,
                  title: '안내문 붙여넣기 → 🎤 소감 말하기',
                  desc:
                    '조건 자동 추출과 플레이스 복붙으로 업체·키워드·미션·영업시간까지 채우고, 오늘 소감을 마이크로 말해요.',
                },
                {
                  n: 2,
                  title: '바로 아래 완성 글 → 검수·썸네일',
                  desc:
                    '마이크를 끄면 말한 메모로 바로 글이 나와요. 오른쪽 검수 레일(키워드·글자 수·금지어·게시 전 체크리스트·시간 혼동·배너 경고)을 보며 고치고, 3단 썸네일은 자동으로 채워진 값으로 저장해요.',
                },
              ].map((s) => (
                <div key={s.n} className="rounded-xl border border-[#e5e8eb] px-3 py-2.5">
                  <p className="flex items-center gap-1.5 text-[14px] font-semibold text-[#333d4b]">
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#e8f3ff] text-[12px] font-bold text-[#1b64da]">
                      {s.n}
                    </span>
                    {s.title}
                  </p>
                  <p className="hint mt-1">{s.desc}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-3">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#e5e8eb] px-4 py-3">
              <h2 className="text-[16px] font-bold text-[#191f28]">확인할 일</h2>
              <Badge tone={todos.length ? 'warn' : 'gray'}>{todos.length}</Badge>
            </div>
            {todos.length === 0 ? (
              <Empty
                title="확인할 일이 없어요"
                desc="마감이 가까워지거나 키워드·사진이 모자라면 여기에 모아 드려요."
              />
            ) : (
              <ul className="divide-y divide-[#f2f4f6]">
                {todos.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={t.go}
                      className="flex w-full items-start gap-2.5 px-4 py-3 text-left hover:bg-[#fbfcfd]"
                    >
                      <span
                        className={`mt-[5px] h-1.5 w-1.5 flex-none rounded-full ${
                          t.tone === 'danger' ? 'bg-[#b9473f]' : 'bg-[#c08a2e]'
                        }`}
                      />
                      <span className="min-w-0">
                        <span className="block text-[14px] font-semibold text-[#333d4b]">
                          {t.title}
                        </span>
                        <span className="mt-0.5 block text-[13.5px] leading-relaxed text-[#8b95a1]">
                          {t.desc}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card p-4">
            <p className="text-[15px] font-bold text-[#191f28]">이번 주 체크</p>
            <div className="mt-3 space-y-2.5">
              {[
                { label: '조건 자동 추출', value: rows.filter((r) => r.campaign.parsed).length },
                { label: '프롬프트 만들기', value: rows.filter((r) => r.campaign.noticeText).length },
                { label: '검수 통과', value: passed },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between text-[14px]">
                  <span className="text-[#4e5968]">{item.label}</span>
                  <span className="font-semibold tabular-nums text-[#191f28]">{item.value}</span>
                </div>
              ))}
            </div>
            <p className="hint mt-3 border-t border-[#f2f4f6] pt-3">
              캠페인 하나를 끝내는 데 걸리는 시간을 줄이는 게 목표예요. 글은 초안으로만 쓰고, 사진과
              말투는 직접 다듬어 주세요.
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}

function StatusBadge({ campaign, pct }) {
  if (campaign.status === '게시 완료') return <Badge tone="ok">게시 완료</Badge>
  if (pct === 100) return <Badge tone="brand">검수 통과</Badge>
  if ((campaign.draft?.body || '').trim()) return <Badge tone="warn">검수 중</Badge>
  return <Badge tone="gray">작성 중</Badge>
}

function timeAgo(iso) {
  if (!iso) return '—'
  const diff = Date.now() - new Date(iso).getTime()
  if (Number.isNaN(diff)) return '—'
  const min = Math.floor(diff / 60000)
  if (min < 1) return '방금'
  if (min < 60) return `${min}분 전`
  const hour = Math.floor(min / 60)
  if (hour < 24) return `${hour}시간 전`
  const day = Math.floor(hour / 24)
  if (day < 30) return `${day}일 전`
  return new Date(iso).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })
}
