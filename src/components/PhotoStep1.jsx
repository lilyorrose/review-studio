import React, { useRef, useState } from 'react'
import { useApp } from '../context.js'
import { useGeneration } from '../lib/generation.js'
import { Badge, Icon } from '../ui.jsx'
import { BLOG_PRESETS, blogPreset } from '../lib/blogTone.js'
import { LENGTH_PRESETS } from '../lib/length.js'
import { fetchPlaceInfo, isPlaceLink, placeSummaryLines, applyPlace } from '../lib/placeInfo.js'
import {
  fetchCampaignInfo,
  isCampaignLink,
  campaignInfoToPatch,
} from '../lib/campaignInfo.js'
import { parseNotice } from '../lib/parse.js'
import { noticeToPatch, noticeFoundText } from '../lib/noticeMerge.js'
import { MAX_PHOTOS, THUMB, captionOf, movePhoto, readPhotoFiles, refreshThumb, exportPhoto } from '../lib/photo.js'
import { BLOG_PHOTO, autoEdit, editLabel, emptyEdit, sourceOf } from '../lib/photoEdit.js'
import { downloadDataUrl } from '../lib/clipboard.js'
import PhotoEditor from './PhotoEditor.jsx'
import { buildPhotoDraft, photoExtras } from '../lib/photoDraft.js'
import { DictationStatus, MicButton, useMemoDictation } from './VoiceMemo.jsx'

/**
 * '사진 넣고 쓰기' 모드의 1단계.
 * 클로드 '체험단블로그' 프로젝트처럼 — 사진 여러 장을 올리고 말로 소감을 하면
 * 블로그·영수증·클립·인스타·스레드·확인 필요까지 원샷 풀세트가 바로 나온다.
 */
export default function PhotoStep1() {
  const { campaign, patch, showToast, promptText, copy, openClaude, openChatGPT } = useApp()
  const { canGenerate, loading, provider, generate } = useGeneration()
  const fileRef = useRef(null)
  const [reading, setReading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [placeBusy, setPlaceBusy] = useState(false)
  const [campaignBusy, setCampaignBusy] = useState(false)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [editorIndex, setEditorIndex] = useState(null)
  const [tuningAll, setTuningAll] = useState(false)
  const [savingAll, setSavingAll] = useState(false)

  const photos = campaign.photos || []
  const cond = campaign.conditions || {}
  const biz = campaign.business || {}

  const dictation = useMemoDictation({
    onStop: () => {
      // 말하기를 직접 멈추면 사진이 있을 때 바로 글을 뽑는다. (0단계와 같은 3박자)
      setTimeout(() => {
        if ((campaign.photos || []).length) runGenerate(true)
      }, 150)
    },
  })

  const setCond = (key, value) => patch((c) => ({ conditions: { ...c.conditions, [key]: value } }))

  // '사진 넣고 쓰기'처럼 임시 이름이면 읽어 온 업체명으로 바꿔 준다. (내가 정한 이름은 그대로)
  const KEEP_NAME = ['사진 넣고 쓰기', '새 캠페인']
  const nameAfter = (c, next) =>
    KEEP_NAME.includes(String(c.name || '').trim()) ? next.business?.name || next.name || c.name : c.name

  /* ------------------------------------------------------------------ */
  /* 사진 올리기                                                          */
  /* ------------------------------------------------------------------ */
  const addPhotos = async (fileList) => {
    const files = Array.from(fileList || [])
    if (!files.length) return
    setReading(true)
    try {
      const { photos: picked, skipped, notImage } = await readPhotoFiles(files, { existing: photos.length })
      if (picked.length) {
        patch((c) => ({ photos: [...(c.photos || []), ...picked] }))
        showToast(`사진 ${picked.length}장을 올렸어요. 올린 순서대로 글이 나가요.`)
      }
      if (skipped > 0) showToast(`사진은 ${MAX_PHOTOS}장까지 올릴 수 있어요. ${skipped}장은 넣지 못했어요.`, 'danger')
      else if (!picked.length && notImage) showToast('사진 파일(jpg·png·heic)만 올릴 수 있어요.', 'danger')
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

  const updatePhoto = (index, patchObj) =>
    patch((c) => ({
      photos: (c.photos || []).map((p, i) => (i === index ? { ...p, ...patchObj } : p)),
    }))

  const removePhoto = (index) =>
    patch((c) => ({ photos: (c.photos || []).filter((_, i) => i !== index) }))

  const shiftPhoto = (index, delta) =>
    patch((c) => ({ photos: movePhoto(c.photos || [], index, delta) }))

  /* ------------------------------------------------------------------ */
  /* 사진 보정·모자이크·내보내기                                            */
  /* ------------------------------------------------------------------ */
  const savePhotoEdit = async (index, nextEdit) => {
    const target = (photos || [])[index]
    if (!target) return
    const next = { ...target, edit: nextEdit }
    updatePhoto(index, { edit: nextEdit })
    const refreshed = await refreshThumb(next)
    if (refreshed.thumb && refreshed.thumb !== target.thumb) updatePhoto(index, { thumb: refreshed.thumb })
    showToast(nextEdit.on || nextEdit.mosaic.length ? '보정을 저장했어요. 블로그용 크기로 나갈 때 그대로 적용돼요.' : '보정을 지웠어요.')
  }

  const tuneAll = async (makeEdit, doneText) => {
    if (!photos.length) return
    setTuningAll(true)
    try {
      for (let i = 0; i < photos.length; i += 1) {
        const photo = photos[i]
        const next = { ...photo, edit: makeEdit(photo) }
        updatePhoto(i, { edit: next.edit })
        const refreshed = await refreshThumb(next)
        if (refreshed.thumb && refreshed.thumb !== photo.thumb) updatePhoto(i, { thumb: refreshed.thumb })
      }
      showToast(doneText)
    } finally {
      setTuningAll(false)
    }
  }

  const enhanceAll = () =>
    tuneAll(
      (photo) => ({ ...autoEdit(), mosaic: (photo.edit?.mosaic || []).map((r) => r) }),
      `사진 ${photos.length}장에 자동 보정을 걸었어요. 사진을 눌러 한 장씩 다듬을 수 있어요.`
    )

  const clearAllEdits = () =>
    tuneAll(
      (photo) => ({ ...emptyEdit(), mosaic: photo.edit?.mosaic || [] }),
      '보정을 모두 껐어요. 모자이크는 그대로 두었어요.'
    )

  const saveAllPhotos = async () => {
    if (!photos.length) return
    setSavingAll(true)
    let saved = 0
    let lowRes = 0
    try {
      for (let i = 0; i < photos.length; i += 1) {
        const photo = photos[i]
        try {
          const { name, dataUrl } = await exportPhoto(photo, i)
          if (downloadDataUrl(name, dataUrl)) saved += 1
          if (!sourceOf(photo.id)) lowRes += 1
        } catch (err) {
          // 이 사진은 건너뛴다
        }
        await new Promise((resolve) => setTimeout(resolve, 220))
      }
      showToast(
        `${saved}장을 블로그용(가로 ${BLOG_PHOTO.width}px)으로 저장했어요.${
          lowRes ? ` 원본이 없는 ${lowRes}장은 미리보기 크기로 저장됐어요.` : ''
        }`
      )
    } finally {
      setSavingAll(false)
    }
  }

  /* ------------------------------------------------------------------ */
  /* 업체·체험단 링크                                                     */
  /* ------------------------------------------------------------------ */
  const loadPlace = async () => {
    const link = String(campaign.placeLink || '').trim()
    if (!link) {
      showToast('업체 링크를 먼저 넣어 주세요.')
      return
    }
    setPlaceBusy(true)
    try {
      const place = await fetchPlaceInfo(link)
      patch((c) => {
        const next = applyPlace(c, place)
        return {
          business: next.business,
          conditions: next.conditions,
          industry: next.industry,
          placeInfo: { ...next.placeInfo, link },
          name: nameAfter(c, next),
          placeLink: link,
        }
      })
      showToast(`${place.name} 정보를 불러왔어요.`)
    } catch (err) {
      showToast(err.message || '가게 정보를 읽지 못했어요.', 'danger')
    } finally {
      setPlaceBusy(false)
    }
  }

  const loadCampaign = async () => {
    const link = String(campaign.campaignLink || '').trim()
    if (!link) {
      showToast('체험단 링크를 먼저 넣어 주세요.')
      return
    }
    setCampaignBusy(true)
    try {
      const data = await fetchCampaignInfo(link)
      patch((c) => {
        const next = campaignInfoToPatch(c, data)
        return {
          campaignLink: link,
          campaignInfo: { ...next.campaignInfo, sourceUrl: data.sourceUrl || link },
          business: next.business,
          conditions: next.conditions,
          industry: next.industry,
          name: nameAfter(c, next),
          parsed: next.parsed,
          placeLink: next.placeLink || c.placeLink,
        }
      })
      showToast(
        data.needsPaste
          ? '기본 정보만 읽었어요. 안내문을 붙여넣으면 조건이 채워져요.'
          : `조건 ${data.recognized}개를 링크에서 채웠어요.`
      )
      if (data.needsPaste) setPasteOpen(true)
    } catch (err) {
      showToast(err.message || '체험단 안내를 읽지 못했어요.', 'danger')
      setPasteOpen(true)
    } finally {
      setCampaignBusy(false)
    }
  }

  const runNoticeParse = () => {
    if (!pasteText.trim()) {
      showToast('안내문을 먼저 붙여넣어 주세요.')
      return
    }
    const result = parseNotice(pasteText)
    patch((c) => {
      const next = noticeToPatch(c, result, pasteText)
      return { ...next, name: nameAfter(c, next) }
    })
    showToast(
      result.recognized === 0
        ? '조건을 찾지 못했어요. 키워드 칸에 직접 적어 주세요.'
        : noticeFoundText(result)
    )
  }

  /* ------------------------------------------------------------------ */
  /* 원샷 풀세트 뽑기                                                     */
  /* ------------------------------------------------------------------ */
  const runGenerate = (auto = false) => {
    if (!(campaign.photos || []).length) {
      if (!auto) showToast('사진을 먼저 올려 주세요.', 'danger')
      return
    }
    const q = buildPhotoDraft(campaign)
    patch((c) => ({
      draft: {
        ...c.draft,
        title: q.title,
        body: q.body,
        hashtags: q.hashtags,
        titleCandidates: q.titleCandidates || [],
      },
      extras: { ...c.extras, ...photoExtras(q) },
      thumb: {
        ...c.thumb,
        store: c.thumb?.store || biz.name || '',
      },
      step: 2,
    }))
    showToast(
      `사진 ${campaign.photos.length}장으로 글·영수증·클립·캡션까지 만들었어요. 아래 검수 화면에서 고치세요.`
    )
    window.scrollTo({ top: 0 })
  }

  const runAi = async () => {
    if (!canGenerate) {
      showToast('AI로 다듬으려면 설정에서 Claude·OpenAI 키를 넣어 주세요.')
      return
    }
    await generate(undefined, { goComplete: true })
  }

  const target = Math.max(2000, Number(cond.minChars) || 0)

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_324px]">
      <div className="space-y-3">
        {/* 1. 사진 올리기 */}
        <section className="card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[17px] font-bold text-[#191f28]">
                <span className="flex h-6 items-center rounded-md bg-[#e8f3ff] px-2 text-[13px] font-bold text-[#1b64da]">
                  1
                </span>
                방문 사진 올리기
              </h2>
              <p className="hint mt-1">
                사진 여러 장을 한 번에 고르세요. <b className="font-semibold text-[#6b7684]">올린 순서가 글의 순서</b>가
                돼요. 사진은 이 브라우저 안에서만 쓰고 서버로 보내지 않아요.
              </p>
            </div>
            <Badge tone={photos.length ? 'ok' : 'gray'}>사진 {photos.length}장</Badge>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => addPhotos(e.target.files)}
          />

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={`mt-3 flex w-full flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed px-4 py-6 transition-colors ${
              dragOver ? 'border-[#3182f6] bg-[#f2f7ff]' : 'border-[#d8dee6] bg-[#fbfcfd]'
            }`}
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#3182f6] shadow-sm">
              <Icon name="upload" className="h-5 w-5" />
            </span>
            <span className="text-[16.5px] font-bold text-[#1b64da]">
              {reading ? '사진을 준비하는 중…' : '📷 사진 고르기 (여러 장 한 번에)'}
            </span>
            <span className="text-[13.5px] text-[#8b95a1]">
              폰에서는 사진첩에서, PC에서는 끌어다 놓아도 돼요 · 최대 {MAX_PHOTOS}장
            </span>
          </button>

          {photos.length > 0 && (
            <>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {photos.map((p, i) => (
                  <div key={p.id || i} className="overflow-hidden rounded-xl border border-[#e5e8eb] bg-white">
                    <div className="relative aspect-square bg-[#f2f4f6]">
                      {p.thumb ? (
                        <img
                          src={p.thumb}
                          alt={captionOf(p) || p.name || `사진 ${i + 1}`}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[13px] text-[#8b95a1]">
                          미리보기 없음
                        </div>
                      )}
                      <span className="absolute left-1.5 top-1.5 rounded-md bg-[#191f28]/75 px-1.5 py-0.5 text-[12.5px] font-bold text-white">
                        {i + 1}
                      </span>
                      {editLabel(p.edit) && (
                        <span className="absolute bottom-1.5 left-1.5 rounded-md bg-[#1b64da]/85 px-1.5 py-0.5 text-[11.5px] font-bold text-white">
                          {editLabel(p.edit)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => removePhoto(i)}
                        aria-label={`${i + 1}번 사진 빼기`}
                        className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-lg bg-white/95 text-[#b9473f] shadow-sm"
                      >
                        <Icon name="trash" className="h-4 w-4" />
                      </button>
                    </div>
                    <input
                      className="w-full border-0 border-t border-[#f2f4f6] px-2 py-2 text-[13.5px] leading-snug outline-none placeholder:text-[#b0b8c1]"
                      placeholder="한 줄 설명 (예: 대표 메뉴)"
                      value={p.caption || ''}
                      onChange={(e) => updatePhoto(i, { caption: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => setEditorIndex(i)}
                      className="flex w-full items-center justify-center gap-1 border-t border-[#f2f4f6] py-2.5 text-[13.5px] font-bold text-[#1b64da]"
                    >
                      <Icon name="spark" className="h-4 w-4" />
                      보정·모자이크
                    </button>
                    <div className="flex border-t border-[#f2f4f6]">
                      <button
                        type="button"
                        disabled={i === 0}
                        onClick={() => shiftPhoto(i, -1)}
                        className="flex-1 py-2.5 text-[13px] font-semibold text-[#4e5968] disabled:text-[#d1d6db]"
                      >
                        ← 앞으로
                      </button>
                      <button
                        type="button"
                        disabled={i === photos.length - 1}
                        onClick={() => shiftPhoto(i, 1)}
                        className="flex-1 border-l border-[#f2f4f6] py-2.5 text-[13px] font-semibold text-[#4e5968] disabled:text-[#d1d6db]"
                      >
                        뒤로 →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl bg-[#f7f9fc] p-2">
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={enhanceAll}
                  disabled={tuningAll}
                >
                  <Icon name="spark" className="h-3.5 w-3.5" />
                  {tuningAll ? '다듬는 중…' : '전체 자동 보정'}
                </button>
                <button
                  type="button"
                  className="btn btn-line btn-sm"
                  onClick={clearAllEdits}
                  disabled={tuningAll}
                >
                  보정 끄기
                </button>
                <button
                  type="button"
                  className="btn btn-line btn-sm max-w-full whitespace-normal text-center leading-snug"
                  onClick={saveAllPhotos}
                  disabled={savingAll || !photos.length}
                >
                  {savingAll ? '저장 중…' : `사진 일괄 저장 (가로 ${BLOG_PHOTO.width}px)`}
                </button>
                <span className="hint basis-full">
                  ‘보정·모자이크’를 눌러 한 장씩 얼굴을 가리고 톤을 맞춘 뒤 저장하면, 블로그에 넣을 때
                  PC·폰 모두 같은 크기로 보여요.
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="btn btn-line btn-sm text-[#b9473f]"
                  onClick={() => patch({ photos: [] })}
                >
                  사진 모두 빼기
                </button>
                <span className="hint">
                  사진 아래 설명을 적으면 글이 훨씬 자연스러워져요. (없어도 돼요)
                </span>
              </div>
            </>
          )}
        </section>

        {/* 2. 업체·체험단 정보 */}
        <section className="card p-4">
          <h2 className="flex items-center gap-2 text-[17px] font-bold text-[#191f28]">
            <span className="flex h-6 items-center rounded-md bg-[#e8f3ff] px-2 text-[13px] font-bold text-[#1b64da]">
              2
            </span>
            업체·체험단 정보 (링크만 넣어도 채워져요)
          </h2>

          <div className="mt-3 space-y-2.5">
            <div>
              <p className="label">업체 링크 (네이버 플레이스)</p>
              <div className="mt-1 flex gap-1.5">
                <input
                  className="input flex-1"
                  placeholder="https://naver.me/XXXX 또는 m.place.naver.com/..."
                  value={campaign.placeLink || ''}
                  onChange={(e) => patch({ placeLink: e.target.value })}
                  onBlur={() => {
                    const v = String(campaign.placeLink || '').trim()
                    if (v && isPlaceLink(v) && campaign.placeInfo?.link !== v) loadPlace()
                  }}
                  onPaste={(e) => {
                    const el = e.currentTarget
                    setTimeout(() => {
                      const v = (el.value || '').trim()
                      if (v && isPlaceLink(v)) loadPlace()
                    }, 40)
                  }}
                  inputMode="url"
                />
                <button type="button" className="btn btn-primary flex-none" onClick={loadPlace} disabled={placeBusy}>
                  {placeBusy ? '읽는 중…' : '불러오기'}
                </button>
              </div>
              {campaign.placeInfo && (
                <div className="mt-1.5 rounded-xl border border-[#d7e7db] bg-[#f6fbf7] px-3 py-2">
                  <p className="text-[14.5px] font-bold text-[#1f6b45]">
                    {campaign.placeInfo.name}
                    {campaign.placeInfo.category ? ` · ${campaign.placeInfo.category}` : ''}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] leading-relaxed text-[#4e5968]">
                    {placeSummaryLines(campaign.placeInfo).map((l) => (
                      <span key={l}>· {l}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <p className="label">체험단 링크</p>
              <div className="mt-1 flex gap-1.5">
                <input
                  className="input flex-1"
                  placeholder="reviewnote.co.kr/campaigns/… 또는 dinnerqueen.net/…"
                  value={campaign.campaignLink || ''}
                  onChange={(e) => patch({ campaignLink: e.target.value })}
                  onBlur={() => {
                    const v = String(campaign.campaignLink || '').trim()
                    if (v && isCampaignLink(v) && campaign.campaignInfo?.sourceUrl !== v) loadCampaign()
                  }}
                  inputMode="url"
                />
                <button
                  type="button"
                  className="btn btn-primary flex-none"
                  onClick={loadCampaign}
                  disabled={campaignBusy}
                >
                  {campaignBusy ? '읽는 중…' : '조건 불러오기'}
                </button>
              </div>
              {campaign.campaignInfo?.needsPaste && (
                <p className="mt-1.5 rounded-lg bg-[#f5f9ff] px-2.5 py-2 text-[13.5px] leading-relaxed text-[#2b6fd6]">
                  로그인이 필요한 페이지예요. 아래 안내문을 붙여넣으면 조건이 채워져요.
                </p>
              )}
            </div>

            <div>
              <p className="label">필수 키워드</p>
              <input
                className="input mt-1"
                placeholder="쉼표로 구분 (예: 포항 맛집, 영일대 맛집) · 비우면 플레이스에서 만들어요"
                value={(cond.keywords || []).join(', ')}
                onChange={(e) =>
                  setCond(
                    'keywords',
                    e.target.value
                      .split(/[,，、]/)
                      .map((s) => s.trim())
                      .filter(Boolean)
                  )
                }
              />
            </div>

            <button
              type="button"
              onClick={() => setPasteOpen((v) => !v)}
              className="flex w-full items-center justify-between rounded-lg bg-[#f9fafb] px-2.5 py-2 text-left text-[13.5px] font-semibold text-[#4e5968]"
              aria-expanded={pasteOpen}
            >
              링크가 안 열리면 안내문 글을 붙여넣으세요
              <span className="text-[12.5px] font-medium text-[#8b95a1]">{pasteOpen ? '접기' : '펼치기'}</span>
            </button>
            {pasteOpen && (
              <div>
                <textarea
                  className="input min-h-[120px] resize-y text-[14px] leading-relaxed"
                  placeholder="리뷰노트·디너의여왕 안내문을 통째로 붙여넣으면 키워드·사진 장수·글자 수·제공 내역이 채워져요."
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                />
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <button type="button" className="btn btn-soft btn-sm" onClick={runNoticeParse}>
                    <Icon name="clipboard" className="h-3.5 w-3.5" />
                    안내문에서 조건 읽기
                  </button>
                  {pasteText && (
                    <button type="button" className="btn btn-line btn-xs" onClick={() => setPasteText('')}>
                      비우기
                    </button>
                  )}
                  <span className="hint">상호·주소·영업시간·주차도 함께 채워요</span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 3. 음성 소감 */}
        <section className="card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[17px] font-bold text-[#191f28]">
                <span className="flex h-6 items-center rounded-md bg-[#e8f3ff] px-2 text-[13px] font-bold text-[#1b64da]">
                  3
                </span>
                음성 소감 · 방문 메모
              </h2>
              <p className="hint mt-1">
                사진을 보면서 편하게 말해 주세요. 짧아도 괜찮아요. 여기 적힌 것만 사실로 씁니다.
              </p>
            </div>
            <MicButton dictation={dictation} />
          </div>

          <textarea
            className="input mt-3 min-h-[150px] resize-y text-[15px] leading-relaxed"
            placeholder={`예)\n- 2인 코스 시킴, 볏짚타다끼 향이 좋았어요\n- 자리 넓고 조용했어요\n- 주차는 건물 뒤, 요금은 확인 필요`}
            value={campaign.memo}
            onChange={(e) => patch({ memo: e.target.value })}
          />
          <DictationStatus dictation={dictation} />
          <p className="hint mt-1.5">음성은 크롬에서 잘 돼요. 말한 내용은 앞의 메모 뒤에 이어 붙어요.</p>

          <div className="mt-3 grid gap-3 border-t border-[#f2f4f6] pt-3 sm:grid-cols-2">
            <div>
              <p className="label">내 블로그 말투</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {BLOG_PRESETS.filter((p) => p.id !== 'custom').map((p) => {
                  const active = (campaign.blog?.presetId || 'perfume7942') === p.id
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => patch((c) => ({ blog: { ...c.blog, presetId: p.id } }))}
                      className={`rounded-lg border px-2.5 py-2 text-[13.5px] font-semibold ${
                        active
                          ? 'border-[#3182f6] bg-[#f5f9ff] text-[#1b64da]'
                          : 'border-[#e5e8eb] text-[#4e5968]'
                      }`}
                      aria-pressed={active}
                    >
                      {p.label}
                    </button>
                  )
                })}
              </div>
              <p className="hint mt-1">{blogPreset(campaign.blog?.presetId).desc}</p>
            </div>
            <div>
              <p className="label">글 길이</p>
              <div className="mt-1 grid grid-cols-3 gap-1.5">
                {LENGTH_PRESETS.map((l) => {
                  const active = (campaign.length || 'normal') === l.id
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => patch({ length: l.id })}
                      className={`rounded-lg border px-1 py-2 text-center text-[13.5px] font-bold ${
                        active
                          ? 'border-[#3182f6] bg-[#f5f9ff] text-[#1b64da]'
                          : 'border-[#e5e8eb] text-[#4e5968]'
                      }`}
                      aria-pressed={active}
                    >
                      {l.label}
                    </button>
                  )
                })}
              </div>
              <p className="hint mt-1">사진 모드는 공백 제외 {target.toLocaleString()}자를 목표로 해요.</p>
            </div>
          </div>
        </section>

        {/* 4. 원샷 풀세트 뽑기 */}
        <section className="card border-[#3182f6] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[17px] font-bold text-[#191f28]">원샷 풀세트로 뽑기</h2>
              <p className="hint mt-1">
                블로그 글(2,000자 목표) + 영수증 리뷰 + 클립 자막 + 인스타 캡션 + 스레드 캡션 + 확인 필요까지
                한 번에 나와요.
              </p>
            </div>
            <Badge tone="brand">API 키 없이 바로</Badge>
          </div>

          <button
            type="button"
            onClick={() => runGenerate()}
            className="btn btn-primary mt-3 h-[56px] w-full text-[17.5px] font-bold"
          >
            <Icon name="spark" className="h-5 w-5" />
            ✨ 사진 넣고 바로 글 뽑기
          </button>
          <p className="mt-1.5 text-center text-[13px] leading-relaxed text-[#2b6fd6]">
            사진 {photos.length}장 · 7단 흐름 · 사진 순서대로 [사진] 자리 · 모바일 짧은 줄까지 자동
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#f2f4f6] pt-3">
            <button
              type="button"
              className="btn btn-line btn-sm"
              onClick={() => copy(promptText, '사진 분석 지침까지 담은 프롬프트를 복사했어요.')}
            >
              <Icon name="copy" className="h-3.5 w-3.5" />
              클로드/GPT 프롬프트 복사
            </button>
            <button type="button" className="btn btn-line btn-sm" onClick={openClaude}>
              Claude 열기
              <Icon name="external" className="h-3.5 w-3.5" />
            </button>
            <button type="button" className="btn btn-line btn-sm" onClick={openChatGPT}>
              ChatGPT
              <Icon name="external" className="h-3.5 w-3.5" />
            </button>
            {canGenerate && (
              <button type="button" className="btn btn-soft btn-sm" onClick={runAi} disabled={loading}>
                {loading ? 'AI가 쓰는 중…' : `AI(${provider === 'anthropic' ? 'Claude' : 'GPT'})로 다듬기`}
              </button>
            )}
          </div>
          <p className="hint mt-1.5">
            프롬프트에는 올린 사진의 순서·설명과 사진 분석 지침이 들어 있어요. 클로드에서 사진을 함께 첨부하면
            더 정확해요.
          </p>
        </section>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-[92px] lg:self-start">
        <section className="card p-4">
          <p className="text-[15px] font-bold text-[#191f28]">이 모드가 하는 일</p>
          <ul className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed text-[#4e5968]">
            <li>· 사진 순서대로 [사진 1]·[사진 2] 자리를 잡아요.</li>
            <li>· 캡션·소감·업체 정보만 사실로 씁니다.</li>
            <li>· 사진에 없는 맛·향·응대는 지어내지 않아요.</li>
            <li>· 확인 안 된 값은 [확인 필요]로 모아 둬요.</li>
            <li>· 사람 얼굴은 모자이크 대상으로 알려 드려요.</li>
          </ul>
        </section>

        <section className="card bg-[#f9fafb] p-4">
          <p className="text-[14px] font-semibold text-[#4e5968]">사진은 어디에 저장되나요?</p>
          <p className="hint mt-1">
            기기에 작은 미리보기로 저장되고, 다른 기기에서 이어 쓰도록 그 미리보기만 클라우드에 함께 올라가요.
            원본 파일은 올라가지 않고, 기기 저장 공간을 아끼려고 긴 쪽 {THUMB.max}px로 줄여 둡니다.
            내보낼 때는 원본에서 블로그용 가로 {BLOG_PHOTO.width}px로 다시 그려요.
          </p>
        </section>

        <section className="card p-4">
          <p className="text-[15px] font-bold text-[#191f28]">사진이 적을 때</p>
          <p className="hint mt-1">
            체험단 조건보다 사진이 모자라면 [확인 필요]에 “부족 N장 + 더 찍을 컷”으로 적어 드려요. 외관·간판,
            내부 전경, 메뉴판, 대표 메뉴 근접 컷부터 채우면 좋아요.
          </p>
        </section>
      </aside>

      <PhotoEditor
        open={editorIndex !== null}
        photo={editorIndex !== null ? photos[editorIndex] : null}
        index={editorIndex ?? 0}
        onClose={() => setEditorIndex(null)}
        onSave={(nextEdit) => {
          if (editorIndex !== null) savePhotoEdit(editorIndex, nextEdit)
        }}
      />
    </div>
  )
}
