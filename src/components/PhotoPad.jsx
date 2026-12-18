import React, { useRef, useState } from 'react'
import { useApp } from '../context.js'
import { Icon } from '../ui.jsx'
import { appendDictation } from '../lib/speech.js'
import { MAX_PHOTOS, movePhoto, readPhotoFiles, refreshThumb, orderPhotosForSave } from '../lib/photo.js'
import { BLOG_PHOTO, autoEdit, editLabel, emptyEdit, orderedPhotoNames, photoDataUrl, sourceOf } from '../lib/photoEdit.js'
import { downloadDataUrl } from '../lib/clipboard.js'
import PhotoEditor from './PhotoEditor.jsx'
import { NoteMicButton, useNoteDictation } from './VoiceMemo.jsx'

/**
 * 사진 먼저 + 사진별 소감 카드 — '체험단 리뷰' 1단계와 '사진 넣고 쓰기' 1단계가 함께 쓴다.
 *
 *  · 사진 여러 장을 한 번에 올린다. 올린 순서 = 글의 순서.
 *  · 사진마다: 한 줄 설명(caption) · 사진별 소감(note, 🎤 말하기 포함) · ★ 대표사진 지정.
 *  · 보정·꾸미기(스티커)·모자이크는 PhotoEditor를 그대로 쓴다.
 *  · 원본은 이 브라우저 안에서만 쓰고 서버로 보내지 않는다.
 */
function PhotoCard({
  photo,
  index,
  total,
  onUpdate,
  onRemove,
  onShift,
  onStar,
  onOpenEditor,
}) {
  const dictation = useNoteDictation({
    onFinal: (text) => onUpdate(index, (p) => ({ note: appendDictation(p.note, text) })),
  })
  const { listening, interim, notice, dismissNotice } = dictation
  const starred = Boolean(photo.starred)
  return (
    <div
      data-testid="photo-card"
      className={`min-w-0 overflow-hidden rounded-xl border bg-white ${
        starred ? 'border-[#f0c14b] ring-1 ring-[#f6d77a]' : 'border-[#e5e8eb]'
      }`}
    >
      <div className="relative aspect-square bg-[#f2f4f6]">
        {photo.thumb ? (
          <img
            src={photo.thumb}
            alt={photo.caption || photo.name || `사진 ${index + 1}`}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-[13px] text-[#8b95a1]">미리보기 없음</div>
        )}
        <span className="absolute left-1.5 top-1.5 rounded-md bg-[#191f28]/75 px-1.5 py-0.5 text-[12.5px] font-bold text-white">
          {index + 1}
        </span>
        {editLabel(photo.edit) && (
          <span className="absolute bottom-1.5 left-1.5 rounded-md bg-[#1b64da]/85 px-1.5 py-0.5 text-[11.5px] font-bold text-white">
            {editLabel(photo.edit)}
          </span>
        )}
        <button
          type="button"
          data-testid={`photo-star-${index}`}
          onClick={() => onStar(index)}
          aria-pressed={starred}
          aria-label={starred ? `${index + 1}번 사진 대표 지정 해제` : `${index + 1}번 사진을 대표사진으로 지정`}
          title="대표사진 — 썸네일 배경으로 쓰여요"
          className={`absolute bottom-1.5 right-1.5 rounded-md px-1.5 py-1 text-[12px] font-bold shadow-sm ${
            starred ? 'bg-[#ffe066] text-[#5c4300]' : 'bg-white/95 text-[#6b7684]'
          }`}
        >
          {starred ? '★ 대표' : '☆ 대표'}
        </button>
        <button
          type="button"
          onClick={() => onRemove(index)}
          aria-label={`${index + 1}번 사진 빼기`}
          className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-lg bg-white/95 text-[#b9473f] shadow-sm"
        >
          <Icon name="trash" className="h-4 w-4" />
        </button>
      </div>

      <input
        className="w-full border-0 border-t border-[#f2f4f6] px-2 py-2 text-[13.5px] leading-snug outline-none placeholder:text-[#b0b8c1]"
        placeholder="한 줄 설명 (예: 대표 메뉴)"
        value={photo.caption || ''}
        onChange={(e) => onUpdate(index, { caption: e.target.value })}
        data-testid={`photo-caption-${index}`}
      />

      <div className="border-t border-[#f2f4f6] px-2 py-1.5">
        <div className="flex items-center justify-between gap-1.5">
          <span className="whitespace-nowrap text-[12px] font-semibold text-[#6b7684]">🎤 사진 소감</span>
          <NoteMicButton dictation={dictation} label="🎤 말하기" />
        </div>
        <textarea
          rows={2}
          className="mt-1 w-full resize-y rounded-md border border-[#e5e8eb] px-2 py-1.5 text-[13px] leading-snug outline-none placeholder:text-[#b0b8c1] focus:border-[#3182f6]"
          placeholder="이 사진에서 하고 싶은 말 (1~3문장)"
          value={photo.note || ''}
          onChange={(e) => onUpdate(index, { note: e.target.value })}
          data-testid={`photo-note-${index}`}
        />
        {listening && (
          <p className="mt-1 text-[12px] leading-snug text-[#b9473f]">
            듣고 있어요{interim ? ` · ${interim}` : '…'}
          </p>
        )}
        {notice && (
          <p className="mt-1 flex items-start gap-1 text-[12px] leading-snug text-[#8f6623]">
            <span className="flex-1">{notice.text}</span>
            <button type="button" onClick={dismissNotice} className="flex-none font-semibold underline">
              닫기
            </button>
          </p>
        )}
      </div>

      <button
        type="button"
        data-testid={`photo-editor-open-${index}`}
        onClick={() => onOpenEditor(index)}
        className="flex w-full items-center justify-center gap-1 border-t border-[#f2f4f6] py-2.5 text-[13.5px] font-bold text-[#1b64da]"
      >
        <Icon name="spark" className="h-4 w-4" />
        보정·꾸미기·모자이크
      </button>
      <div className="flex border-t border-[#f2f4f6]">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => onShift(index, -1)}
          className="flex-1 py-2.5 text-[13px] font-semibold text-[#4e5968] disabled:text-[#d1d6db]"
        >
          ← 앞으로
        </button>
        <button
          type="button"
          disabled={index === total - 1}
          onClick={() => onShift(index, 1)}
          className="flex-1 border-l border-[#f2f4f6] py-2.5 text-[13px] font-semibold text-[#4e5968] disabled:text-[#d1d6db]"
        >
          뒤로 →
        </button>
      </div>
    </div>
  )
}

export default function PhotoPad({
  photos = [],
  onChange,
  showBulk = true,
  emptyText = '사진 여러 장을 한 번에 고르세요. 올린 순서가 글의 순서가 돼요.',
}) {
  const { campaign, showToast } = useApp()
  const fileRef = useRef(null)
  const photosRef = useRef(photos)
  photosRef.current = photos || []
  const [reading, setReading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [editorIndex, setEditorIndex] = useState(null)
  const [tuningAll, setTuningAll] = useState(false)
  const [savingAll, setSavingAll] = useState(false)

  const commit = (next) => {
    photosRef.current = next
    onChange?.(next)
  }

  const addPhotos = async (fileList) => {
    const files = Array.from(fileList || [])
    if (!files.length) return
    setReading(true)
    try {
      const base = photosRef.current || []
      const { photos: picked, skipped, notImage } = await readPhotoFiles(files, { existing: base.length })
      if (picked.length) {
        const hasStar = base.some((p) => p.starred)
        const next = [...base, ...picked.map((p, i) => ({ ...p, starred: !hasStar && i === 0 }))]
        commit(next)
        showToast(`사진 ${picked.length}장을 올렸어요. 올린 순서대로 글이 나가요.`)
      }
      if (skipped > 0)
        showToast(`사진은 ${MAX_PHOTOS}장까지 올릴 수 있어요. ${skipped}장은 넣지 못했어요.`, 'danger')
      else if (!picked.length && notImage)
        showToast('사진 파일(jpg·png·heic)만 올릴 수 있어요.', 'danger')
    } finally {
      setReading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const onDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    addPhotos(e.dataTransfer?.files)
  }

  // 사진 한 장 바꾸기 — 함수를 넘기면 지금 값 기준으로 계산한다 (말하기가 연달아 와도 빠지지 않게)
  const updatePhoto = (index, patchOrFn) => {
    const base = photosRef.current || []
    const next = base.map((p, i) =>
      i === index ? { ...p, ...(typeof patchOrFn === 'function' ? patchOrFn(p) : patchOrFn) } : p
    )
    commit(next)
  }

  const removePhoto = (index) => {
    const base = photosRef.current || []
    const removed = base[index]
    let next = base.filter((_, i) => i !== index)
    if (removed?.starred && next.length && !next.some((p) => p.starred)) {
      next = next.map((p, i) => (i === 0 ? { ...p, starred: true } : p))
    }
    commit(next)
  }

  const shiftPhoto = (index, delta) => commit(movePhoto(photosRef.current || [], index, delta))

  // ★ 대표사진 — 한 장만. 켜진 걸 다시 누르면 해제.
  const starPhoto = (index) => {
    const base = photosRef.current || []
    const was = Boolean(base[index]?.starred)
    commit(base.map((p, i) => ({ ...p, starred: !was && i === index })))
    showToast(
      was
        ? '대표사진을 해제했어요. 썸네일은 첫 사진으로 돌아가요.'
        : `${index + 1}번 사진을 ★대표사진으로 지정했어요. 썸네일 배경으로 쓰여요.`
    )
  }

  const savePhotoEdit = async (index, nextEdit) => {
    const base = photosRef.current || []
    const target = base[index]
    if (!target) return
    updatePhoto(index, { edit: nextEdit })
    const refreshed = await refreshThumb({ ...target, edit: nextEdit })
    if (refreshed.thumb && refreshed.thumb !== target.thumb) updatePhoto(index, { thumb: refreshed.thumb })
    const label = editLabel(nextEdit)
    showToast(label ? `${label} 저장했어요. 블로그용 크기로 나갈 때 그대로 적용돼요.` : '보정을 지웠어요.')
  }

  const tuneAll = async (makeEdit, doneText) => {
    const base = photosRef.current || []
    if (!base.length) return
    setTuningAll(true)
    try {
      for (let i = 0; i < base.length; i += 1) {
        const photo = base[i]
        const nextEdit = makeEdit(photo)
        updatePhoto(i, { edit: nextEdit })
        const refreshed = await refreshThumb({ ...photo, edit: nextEdit })
        if (refreshed.thumb && refreshed.thumb !== photo.thumb) updatePhoto(i, { thumb: refreshed.thumb })
      }
      showToast(doneText)
    } finally {
      setTuningAll(false)
    }
  }

  const enhanceAll = () =>
    tuneAll(
      (photo) => ({
        ...autoEdit(),
        mosaic: (photo.edit?.mosaic || []).map((r) => r),
        stickers: (photo.edit?.stickers || []).map((s) => s),
      }),
      `사진 ${(photosRef.current || []).length}장에 자동 보정을 걸었어요. 사진을 눌러 한 장씩 다듬을 수 있어요.`
    )

  const clearAllEdits = () =>
    tuneAll(
      (photo) => ({ ...emptyEdit(), mosaic: photo.edit?.mosaic || [], stickers: photo.edit?.stickers || [] }),
      '보정을 모두 껐어요. 모자이크·스티커는 그대로 두었어요.'
    )

  /** 사진 일괄 저장 — ★대표사진을 01번으로, 파일명은 '01_… 02_…' 순서대로. */
  const saveAllPhotos = async () => {
    const base = photosRef.current || []
    if (!base.length) return
    setSavingAll(true)
    let saved = 0
    let lowRes = 0
    try {
      const ordered = orderPhotosForSave(base)
      const store = campaign?.business?.name || ''
      const names = orderedPhotoNames(ordered, { store })
      for (let i = 0; i < ordered.length; i += 1) {
        const photo = ordered[i]
        try {
          const dataUrl = await photoDataUrl(photo, { maxWidth: BLOG_PHOTO.width, quality: BLOG_PHOTO.quality })
          if (downloadDataUrl(names[i], dataUrl)) saved += 1
          if (!sourceOf(photo.id)) lowRes += 1
        } catch (err) {
          // 이 사진은 건너뛴다
        }
        await new Promise((resolve) => setTimeout(resolve, 220))
      }
      showToast(
        `${saved}장을 블로그용(가로 ${BLOG_PHOTO.width}px)으로 저장했어요.${
          lowRes ? ` 원본이 없는 ${lowRes}장은 미리보기 크기로 저장됐어요.` : ''
        } ★대표사진이 01번이에요.`
      )
    } finally {
      setSavingAll(false)
    }
  }

  const list = photos || []
  const starredNo = list.findIndex((p) => p.starred)

  return (
    <div data-testid="photo-pad">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        data-testid="photo-pad-input"
        onChange={(e) => addPhotos(e.target.files)}
      />

      <button
        type="button"
        data-testid="photo-pad-add"
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={`flex w-full flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed px-4 py-5 transition-colors ${
          dragOver ? 'border-[#3182f6] bg-[#f2f7ff]' : 'border-[#d8dee6] bg-[#fbfcfd]'
        }`}
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#3182f6] shadow-sm">
          <Icon name="upload" className="h-5 w-5" />
        </span>
        <span className="text-[15.5px] font-bold text-[#1b64da]">
          {reading ? '사진을 준비하는 중…' : '📷 사진 고르기 (여러 장 한 번에)'}
        </span>
        <span className="text-[13px] text-[#8b95a1]">{emptyText} · 최대 {MAX_PHOTOS}장</span>
      </button>

      {list.length > 0 && (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl bg-[#fffbeb] px-2.5 py-2 text-[13px] text-[#7a5c00]">
            <span className="font-bold">★ 대표사진</span>
            <span>
              {starredNo >= 0 ? `${starredNo + 1}번 사진` : '아직 없음 (첫 사진이 썸네일로 쓰여요)'} — 사진 카드의
              ☆ 대표를 누르면 썸네일 배경이 바로 바뀌어요.
            </span>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 [&>*]:min-w-0">
            {list.map((p, i) => (
              <PhotoCard
                key={p.id || i}
                photo={p}
                index={i}
                total={list.length}
                onUpdate={updatePhoto}
                onRemove={removePhoto}
                onShift={shiftPhoto}
                onStar={starPhoto}
                onOpenEditor={setEditorIndex}
              />
            ))}
          </div>

          {showBulk && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl bg-[#f7f9fc] p-2">
              <button type="button" className="btn btn-soft btn-sm" onClick={enhanceAll} disabled={tuningAll}>
                <Icon name="spark" className="h-3.5 w-3.5" />
                {tuningAll ? '다듬는 중…' : '전체 자동 보정'}
              </button>
              <button type="button" className="btn btn-line btn-sm" onClick={clearAllEdits} disabled={tuningAll}>
                보정 끄기
              </button>
              <button
                type="button"
                className="btn btn-line btn-sm max-w-full whitespace-normal text-center leading-snug"
                onClick={saveAllPhotos}
                disabled={savingAll || !list.length}
                data-testid="photo-save-all"
              >
                {savingAll ? '저장 중…' : `사진 일괄 저장 (01_… 순서 · 가로 ${BLOG_PHOTO.width}px)`}
              </button>
              <span className="hint basis-full">
                ‘보정·꾸미기·모자이크’를 눌러 한 장씩 얼굴을 가리고 톤·스티커를 다듬은 뒤 저장하면, 블로그에 넣을
                때 PC·폰 모두 같은 크기로 보여요. ★대표사진이 01번으로 저장돼요.
              </span>
            </div>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn btn-line btn-sm text-[#b9473f]"
              onClick={() => commit([])}
            >
              사진 모두 빼기
            </button>
            <span className="hint">사진 아래 소감을 적거나 말하면 글이 훨씬 자연스러워져요. (없어도 돼요)</span>
          </div>
        </>
      )}

      <PhotoEditor
        open={editorIndex !== null}
        photo={editorIndex !== null ? list[editorIndex] : null}
        index={editorIndex ?? 0}
        onClose={() => setEditorIndex(null)}
        onSave={(nextEdit) => {
          if (editorIndex !== null) savePhotoEdit(editorIndex, nextEdit)
        }}
      />
    </div>
  )
}
