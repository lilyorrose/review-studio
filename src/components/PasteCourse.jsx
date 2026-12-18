import React, { useState } from 'react'
import { useApp } from '../context.js'
import { Icon } from '../ui.jsx'
import { blogWriteUrl, isMobileDevice } from '../lib/blogTone.js'
import { copyPost } from '../lib/richcopy.js'
import { saveOrderedPhotos, pasteCourseSteps } from '../lib/pasteCourse.js'

/**
 * 📤 네이버에 붙여넣기 5분 코스 — 완성본 맨 아래에 두는 순서 카드.
 * 네이버 원격 저장이 막혀 있어, 붙여넣기 전 모든 준비를 1→5 순서로 끝낸다.
 */
export default function PasteCourse({ campaign }) {
  const { copy, showToast } = useApp()
  const [busyBody, setBusyBody] = useState(false)
  const [savingPhotos, setSavingPhotos] = useState(false)
  const draft = campaign?.draft || {}
  const steps = pasteCourseSteps(campaign)
  const mobile = isMobileDevice()
  const writeUrl = blogWriteUrl(campaign?.blog, { mobile })
  const doneCount = steps.filter((s) => s.done).length

  const copyBody = async () => {
    if (!String(draft.body || '').trim()) {
      showToast('먼저 글을 만들어 주세요.')
      return
    }
    setBusyBody(true)
    try {
      const res = await copyPost({ body: draft.body })
      if (res.ok) {
        showToast(
          res.rich
            ? '서식까지 복사했어요. 글쓰기 창에 붙여넣고 사진 자리만 확인해 주세요.'
            : '본문을 복사했어요. 서식은 브라우저가 막았어요 — 글쓰기 창에 붙여넣고 사진을 넣어 주세요.'
        )
      } else {
        showToast('복사하지 못했어요. 본문을 길게 눌러 직접 복사해 주세요.', 'danger')
      }
    } finally {
      setBusyBody(false)
    }
  }

  const savePhotos = async () => {
    if (!(campaign?.photos || []).length) {
      showToast('저장할 사진이 없어요. 1단계 사진 먼저에서 사진을 올려 주세요.', 'danger')
      return
    }
    setSavingPhotos(true)
    try {
      const saved = await saveOrderedPhotos(campaign)
      showToast(
        saved
          ? `사진 ${saved}장을 01_… 순서로 저장했어요. ★대표사진이 01번이에요.`
          : '사진을 저장하지 못했어요. 다시 시도해 주세요.',
        saved ? 'default' : 'danger'
      )
    } finally {
      setSavingPhotos(false)
    }
  }

  const goThumb = () => {
    try {
      const btn = typeof document !== 'undefined' ? document.getElementById('thumb-save-btn') : null
      const card = typeof document !== 'undefined' ? document.getElementById('thumb-card') : null
      if (card?.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' })
      if (btn && !btn.disabled) {
        btn.click()
        showToast('썸네일 JPG를 저장했어요. 네이버 글쓰기에서 대표사진으로 지정하세요.')
      } else {
        showToast('위 「해폭칼형 통일 썸네일」에서 사진을 확인하고 저장 버튼을 눌러 주세요.')
      }
    } catch (err) {
      // 무시
    }
  }

  return (
    <section className="card overflow-hidden border-[#3182f6]" data-testid="paste-course">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e8eb] px-4 py-3">
        <div>
          <h2 className="text-[16.5px] font-bold text-[#191f28]">📤 네이버에 붙여넣기 5분 코스</h2>
          <p className="hint mt-0.5">
            사진 저장 → 썸네일 → 붙여넣기 순서만 지키면 돼요. 사진이 15장을 넘으면 ‘서식 복사 + 사진 함께 붙여넣기’
            대신 아래 3번 파일 저장을 쓰세요.
          </p>
        </div>
        <span className="ui-badge inline-flex items-center rounded-md bg-[#e8f3ff] px-2 py-[3px] text-[13.5px] font-semibold text-[#1b64da]">
          {doneCount}/{steps.length} 준비됨
        </span>
      </div>

      <ol className="divide-y divide-[#f2f4f6]">
        {steps.map((s) => (
          <li key={s.key} className="flex flex-wrap items-center gap-2 px-4 py-3" data-step={s.key}>
            <span
              className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-[13.5px] font-bold ${
                s.done ? 'bg-[#f1f7f3] text-[#2f855a]' : 'bg-[#f2f4f6] text-[#6b7684]'
              }`}
            >
              {s.done ? '✓' : s.n}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-bold text-[#333d4b]">
                {s.n}. {s.label}
              </p>
              <p className="hint mt-0.5 break-words">{s.desc}</p>
            </div>

            {s.key === 'title' && (
              <button
                type="button"
                className="btn btn-soft btn-sm flex-none"
                data-testid="course-title-copy"
                onClick={() => copy(draft.title, '제목을 복사했어요. 글쓰기 창의 제목 칸에 붙여넣으세요.')}
                disabled={!String(draft.title || '').trim()}
              >
                <Icon name="copy" className="h-3.5 w-3.5" />
                제목 복사
              </button>
            )}
            {s.key === 'body' && (
              <button
                type="button"
                className="btn btn-primary btn-sm flex-none"
                data-testid="course-body-copy"
                onClick={copyBody}
                disabled={busyBody || !String(draft.body || '').trim()}
              >
                <Icon name="copy" className="h-3.5 w-3.5" />
                {busyBody ? '복사하는 중…' : '본문 서식 복사'}
              </button>
            )}
            {s.key === 'photos' && (
              <button
                type="button"
                className="btn btn-primary btn-sm flex-none"
                data-testid="course-photo-save"
                onClick={savePhotos}
                disabled={savingPhotos || !(campaign?.photos || []).length}
              >
                <Icon name="download" className="h-3.5 w-3.5" />
                {savingPhotos ? '저장 중…' : `사진 저장 (${(campaign?.photos || []).length}장)`}
              </button>
            )}
            {s.key === 'thumb' && (
              <button
                type="button"
                className="btn btn-soft btn-sm flex-none"
                data-testid="course-thumb-save"
                onClick={goThumb}
              >
                <Icon name="download" className="h-3.5 w-3.5" />
                썸네일 저장
              </button>
            )}
            {s.key === 'hashtags' && (
              <div className="flex flex-none flex-wrap gap-1.5">
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  data-testid="course-hashtag-copy"
                  onClick={() =>
                    copy(draft.hashtags, '해시태그를 복사했어요. 글쓰기 창 아래 태그 칸에 붙여넣으세요.')
                  }
                  disabled={!String(draft.hashtags || '').trim()}
                >
                  <Icon name="copy" className="h-3.5 w-3.5" />
                  해시태그 복사
                </button>
                <a
                  className="btn btn-primary btn-sm"
                  href={writeUrl}
                  target="_blank"
                  rel="noreferrer"
                  data-testid="course-open-write"
                >
                  글쓰기 창 열기
                  <Icon name="external" className="h-3.5 w-3.5" />
                </a>
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="border-t border-[#f2f4f6] bg-[#fbfcfd] px-4 py-2.5">
        <p className="hint">
          붙여넣은 뒤에는 <b className="font-semibold">임시저장</b>을 한 번 눌러 두세요. 사진을 한 번에 골라 올릴 때는
          3번에서 저장한 <b className="font-semibold">01_… 02_…</b> 파일 이름 순서대로 넣으면 돼요.
        </p>
      </div>
    </section>
  )
}
