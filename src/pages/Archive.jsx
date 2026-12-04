import React, { useRef, useState } from 'react'
import { useApp } from '../context.js'
import { downloadJson, readJsonFile } from '../lib/clipboard.js'
import { industryLabel } from '../lib/templates.js'
import { Badge, Empty, Icon, Modal } from '../ui.jsx'

const fmt = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function Archive() {
  const {
    state,
    campaign,
    saveVersion,
    restoreVersion,
    deleteVersion,
    importState,
    setActive,
    deleteCampaign,
    addCampaign,
    go,
    showToast,
  } = useApp()
  const fileRef = useRef(null)
  const [confirmId, setConfirmId] = useState(null)
  const versions = state.versions || []

  const exportAll = () => {
    const { settings, ...rest } = state
    const safe = {
      ...rest,
      settings: {
        ...settings,
        anthropicKey: '',
        openaiKey: '',
      },
      exportedAt: new Date().toISOString(),
    }
    const stamp = new Date().toISOString().slice(0, 10)
    downloadJson(`review-studio-backup-${stamp}.json`, safe)
    showToast('백업 파일을 내려받았어요. API 키는 빼고 저장했습니다.')
  }

  const onPickFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = await readJsonFile(file)
      importState(data)
    } catch (err) {
      showToast(err.message || '파일을 읽지 못했어요.', 'danger')
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2 px-1">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-[#191f28]">보관함</h1>
          <p className="hint mt-1">
            글을 저장해 두고 다시 꺼내 쓰거나, JSON으로 백업해 다른 기기로 옮길 수 있어요.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="btn btn-line btn-sm" onClick={exportAll}>
            <Icon name="download" className="h-3.5 w-3.5" />
            JSON 내보내기
          </button>
          <button type="button" className="btn btn-line btn-sm" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" className="h-3.5 w-3.5" />
            불러오기
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onPickFile} />
          <button type="button" className="btn btn-primary btn-sm" onClick={saveVersion}>
            <Icon name="save" className="h-3.5 w-3.5" />
            현재 글 저장
          </button>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_324px]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#e5e8eb] px-4 py-3">
            <div>
              <h2 className="text-[15px] font-bold text-[#191f28]">저장된 글</h2>
              <p className="hint mt-0.5">
                {campaign?.name} · 저장할 때마다 한 벌씩 남아요. 최대 100개.
              </p>
            </div>
            <Badge tone="gray">{versions.length}개</Badge>
          </div>

          {versions.length === 0 ? (
            <Empty
              title="아직 저장한 글이 없어요"
              desc="글 스튜디오 2단계에서 '보관함에 저장'을 누르면 여기에 쌓입니다."
              action={
                <button type="button" className="btn btn-soft btn-sm" onClick={() => go('studio')}>
                  글 스튜디오로
                </button>
              }
            />
          ) : (
            <ul className="divide-y divide-[#f2f4f6]">
              {versions.map((v) => (
                <li key={v.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-[#191f28]">
                        {v.title || '제목 없음'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#8b95a1]">
                        {v.campaignName} · {fmt(v.savedAt)} ·{' '}
                        {(v.body || '').replace(/\s/g, '').length.toLocaleString()}자
                      </p>
                      <p className="mt-1.5 line-clamp-2 whitespace-pre-wrap text-[11.5px] leading-relaxed text-[#6b7684]">
                        {(v.body || '').replace(/\s+/g, ' ').slice(0, 160)}
                      </p>
                    </div>
                    <div className="flex flex-none gap-1.5">
                      <button
                        type="button"
                        className="btn btn-soft btn-xs"
                        onClick={() => restoreVersion(v)}
                      >
                        불러오기
                      </button>
                      <button
                        type="button"
                        className="btn btn-line btn-xs"
                        onClick={() => deleteVersion(v.id)}
                        aria-label="삭제"
                      >
                        <Icon name="trash" className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="space-y-3">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#e5e8eb] px-4 py-3">
              <h2 className="text-[14px] font-bold text-[#191f28]">캠페인 관리</h2>
              <button type="button" className="btn btn-soft btn-xs" onClick={() => addCampaign()}>
                <Icon name="plus" className="h-3.5 w-3.5" />
                새 캠페인
              </button>
            </div>
            <ul className="divide-y divide-[#f2f4f6]">
              {state.campaigns.map((c) => (
                <li key={c.id} className="flex items-center gap-2 px-4 py-2.5">
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={() => {
                      setActive(c.id)
                      go('studio')
                    }}
                  >
                    <span className="block truncate text-[12.5px] font-medium text-[#333d4b]">
                      {c.name}
                    </span>
                    <span className="block text-[10.5px] text-[#8b95a1]">
                      {industryLabel(c.industry)} · {c.status}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-line btn-xs !px-1.5"
                    aria-label="캠페인 지우기"
                    onClick={() => setConfirmId(c.id)}
                  >
                    <Icon name="trash" className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="card bg-[#f9fafb] p-4">
            <p className="text-[12.5px] font-bold text-[#191f28]">백업은 이렇게</p>
            <ol className="mt-2 space-y-1.5">
              {[
                'JSON 내보내기로 파일을 내려받아요.',
                '다른 기기에서 이 사이트를 열고 불러오기를 눌러요.',
                'API 키는 저장되지 않아 새 기기에서 다시 넣어요.',
              ].map((t, i) => (
                <li key={t} className="flex gap-1.5 text-[11.5px] leading-relaxed text-[#6b7684]">
                  <span className="flex h-4 w-4 flex-none items-center justify-center rounded-full bg-white text-[9.5px] font-bold text-[#6b7684]">
                    {i + 1}
                  </span>
                  {t}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>

      <Modal
        open={Boolean(confirmId)}
        onClose={() => setConfirmId(null)}
        title="캠페인을 지울까요?"
        subtitle="저장된 글(보관함)은 그대로 남아요."
        footer={
          <div className="flex justify-end gap-1.5">
            <button type="button" className="btn btn-line btn-sm" onClick={() => setConfirmId(null)}>
              취소
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                deleteCampaign(confirmId)
                setConfirmId(null)
              }}
            >
              지우기
            </button>
          </div>
        }
      >
        <p className="text-[13px] leading-relaxed text-[#4e5968]">
          지운 캠페인은 되돌릴 수 없어요. 남기고 싶으면 먼저 보관함에 저장해 주세요.
        </p>
      </Modal>
    </div>
  )
}
