import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  loadState,
  saveState,
  defaultState,
  newCampaign,
  uid,
  activeCampaign,
  normalizeState,
  campaignMode,
  emptyConditions,
  withCampaignPatch,
  STORAGE_BUDGET,
} from './lib/store.js'
import { applyVersion, makeVersion, versionPhotoText, withoutPhotos } from './lib/archive.js'
import { AppCtx, useApp } from './context.js'
import { buildPrompt } from './lib/prompt.js'
import { readImportToken, decodeImportToken, importPayloadToPatch, importSummaryText, readImportMessage, findSameCampaign } from './lib/importBridge.js'
import { pullWorkspace, pushWorkspace, applyRemoteDoc, hasNewer, sanitizeDoc, stableStringify, workspaceId } from './lib/sync.js'
import { fetchPlaceInfo, isPlaceLink, applyPlace } from './lib/placeInfo.js'
import { analyze, stripMarkers } from './lib/checks.js'
import { copyText } from './lib/clipboard.js'
import { industryLabel } from './lib/templates.js'
import { Icon, Badge, Modal, Bar } from './ui.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Studio from './pages/Studio.jsx'
import Voice from './pages/Voice.jsx'
import Archive from './pages/Archive.jsx'
import Settings from './pages/Settings.jsx'
import PixelIcon from './components/PixelIcon.jsx'
import { applyTheme, readTheme } from './theme.js'

const PAGES = ['dashboard', 'studio', 'voice', 'archive', 'settings']

// 도트 테마에서 사이드바·하단 탭에 쓰는 픽셀 아이콘
const PIXEL_NAV = {
  dashboard: 'grid',
  pen: 'pencil',
  voice: 'voice',
  archive: 'archive',
  gear: 'gear',
}

const NAV = [
  { id: 'dashboard', label: '대시보드', desc: '캠페인 현황', icon: 'dashboard' },
  { id: 'studio', label: '글 스튜디오', desc: '작성·검수', icon: 'pen' },
  { id: 'voice', label: '내 말투·템플릿', desc: '문체·금지어', icon: 'voice' },
  { id: 'archive', label: '보관함', desc: '저장된 글', icon: 'archive' },
  { id: 'settings', label: '설정', desc: 'API·백업', icon: 'gear' },
]

function useHashPage() {
  const read = () => {
    const h = window.location.hash.replace(/^#\/?/, '')
    return PAGES.includes(h) ? h : 'dashboard'
  }
  const [page, setPage] = useState(read)
  useEffect(() => {
    const onChange = () => setPage(read())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  const go = useCallback((p) => {
    window.location.hash = `/${p}`
    setPage(p)
    window.scrollTo({ top: 0 })
  }, [])
  return [page, go]
}

export default function App() {
  const [state, setState] = useState(() => loadState())
  const [page, go] = useHashPage()
  const [drawer, setDrawer] = useState(false)
  const [toast, setToast] = useState(null)
  const [checkOpen, setCheckOpen] = useState(false)
  // 화면 테마 — 감성 도트 / 깔끔 프로. 글 데이터와는 따로, 이 브라우저에만 남긴다.
  const [theme, setThemeState] = useState(() => {
    const early = typeof document !== 'undefined' ? document.documentElement.dataset.theme : ''
    return early === 'clean' || early === 'dot' ? early : readTheme()
  })
  const setTheme = useCallback((next) => setThemeState(applyTheme(next)), [])
  useEffect(() => {
    applyTheme(theme)
  }, [theme])
  const toastTimer = useRef(null)

  // 클라우드 동기화 상태 — loading | saving | saved | offline
  const [sync, setSync] = useState({ phase: 'loading', at: null, error: '' })
  // 이 기기(localStorage) 저장이 실패했을 때 — 화면 위에 계속 보이는 안내
  const [saveIssue, setSaveIssue] = useState(null)
  const [wsId] = useState(() => workspaceId())
  const pushedRef = useRef('')
  const readyRef = useRef(false)
  const pushingRef = useRef(false)

  const campaign = useMemo(() => activeCampaign(state), [state])
  const mode = campaignMode(campaign)

  useEffect(() => {
    if (!drawer) return
    const onKey = (e) => e.key === 'Escape' && setDrawer(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawer])

  const showToast = useCallback((text, tone = 'default') => {
    setToast({ id: Date.now(), text, tone })
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2800)
  }, [])

  // 자동 저장 — 실패(용량 부족 등)하면 조용히 넘어가지 않고 화면에 알린다.
  const storageWarnedRef = useRef(false)
  useEffect(() => {
    const t = setTimeout(() => {
      const res = saveState(state)
      setSaveIssue(res.ok ? null : res.reason === 'no-storage' ? null : res)
      if (res.ok && !storageWarnedRef.current && res.bytes > STORAGE_BUDGET * 0.9) {
        storageWarnedRef.current = true
        showToast(
          '저장 공간이 거의 찼어요(90% 넘음). 보관함의 오래된 글을 지우면 사진을 더 넣을 수 있어요.',
          'danger'
        )
      }
    }, 250)
    return () => clearTimeout(t)
  }, [state, showToast])

  useEffect(() => () => toastTimer.current && clearTimeout(toastTimer.current), [])

  const patch = useCallback((updater) => {
    setState((prev) => withCampaignPatch(prev, updater))
  }, [])

  const setActive = useCallback((id) => {
    setState((prev) => ({
      ...prev,
      activeId: id,
    }))
  }, [])

  /* ------------------------------------------------------------------ */
  /* 리뷰노트 확장 → 0단계로 바로 가져오기                                */
  /* ------------------------------------------------------------------ */
  const hashHandled = useRef(false)
  // 가져오기 판단에 쓰는 최신 상태 (setState 안에서만 보지 않도록)
  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  }, [state])

  /* ------------------------------------------------------------------ */
  /* 클라우드 자동 동기화                                                */
  /*   앱을 열면 서버의 최신 작업을 먼저 받고, 고칠 때마다 조용히 올린다.   */
  /*   샘플 하나뿐인 빈 기기로 열어도 서버의 진짜 캠페인을 지우지 않는다.   */
  /* ------------------------------------------------------------------ */
  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const remote = await pullWorkspace(wsId)
        if (!alive) return
        if (remote.empty || !remote.doc) {
          setSync({ phase: 'saved', at: null, error: '' })
          return
        }
        // 받은 서버 내용을 지금 화면 상태에 얹는다. (이 기기의 API 키·샘플은 그대로)
        setState((prev) => ({
          ...applyRemoteDoc(prev, remote.doc),
          cloud: { rev: remote.rev, at: remote.updatedAt },
        }))
        pushedRef.current = stableStringify(sanitizeDoc(remote.doc))
        setSync({ phase: 'saved', at: remote.updatedAt, error: '' })
      } catch (err) {
        if (!alive) return
        setSync({ phase: 'offline', at: null, error: err.message })
      } finally {
        if (alive) readyRef.current = true
      }
    })()
    return () => {
      alive = false
    }
  }, [wsId])

  // 자동 저장 — 고칠 때마다 0.9초 쉬었다가 서버에 올린다. (연타해도 요청은 한 번)
  useEffect(() => {
    if (!readyRef.current || pushingRef.current) return
    const sent = sanitizeDoc(stateRef.current)
    if (!sent) return
    const sentKey = stableStringify(sent)
    if (sentKey === pushedRef.current) return
    const timer = setTimeout(async () => {
      if (pushingRef.current) return
      pushingRef.current = true
      setSync((s) => ({ ...s, phase: 'saving', error: '' }))
      try {
        const res = await pushWorkspace(stateRef.current, wsId)
        const current = sanitizeDoc(stateRef.current)
        if (hasNewer(res.doc, current)) {
          // 다른 기기에서 더 새로 쓴 게 있다 → 그쪽을 화면에 반영
          const next = applyRemoteDoc(stateRef.current, res.doc)
          pushedRef.current = stableStringify(sanitizeDoc(next))
          setState({ ...next, cloud: { rev: res.rev, at: res.updatedAt } })
        } else {
          pushedRef.current = sentKey
        }
        setSync({ phase: 'saved', at: res.updatedAt, error: '' })
      } catch (err) {
        setSync({ phase: 'offline', at: null, error: err.message })
      } finally {
        pushingRef.current = false
      }
    }, 900)
    return () => clearTimeout(timer)
  }, [state, wsId])

  const syncNow = useCallback(async () => {
    setSync({ phase: 'loading', at: null, error: '' })
    try {
      const res = await pushWorkspace(stateRef.current, wsId)
      const current = sanitizeDoc(stateRef.current)
      if (hasNewer(res.doc, current)) {
        const next = applyRemoteDoc(stateRef.current, res.doc)
        pushedRef.current = stableStringify(sanitizeDoc(next))
        setState({ ...next, cloud: { rev: res.rev, at: res.updatedAt } })
      } else {
        pushedRef.current = stableStringify(current)
      }
      setSync({ phase: 'saved', at: res.updatedAt, error: '' })
      showToast('동기화했어요.')
    } catch (err) {
      setSync({ phase: 'offline', at: null, error: err.message })
      showToast(err.message, 'danger')
    }
  }, [wsId, showToast])

  // 확장이 알려 준 플레이스 링크로 가게 정보까지 채운다. (실패해도 조건은 그대로)
  const fillPlaceFor = useCallback(
    async (campaignId, link) => {
      try {
        const place = await fetchPlaceInfo(link)
        setState((prev) => ({
          ...prev,
          campaigns: prev.campaigns.map((c) => {
            if (c.id !== campaignId) return c
            const next = applyPlace(c, place)
            return {
              ...c,
              business: next.business,
              conditions: next.conditions,
              industry: next.industry,
              placeInfo: { ...next.placeInfo, link },
              name: next.name,
              placeLink: link,
              savedAt: new Date().toISOString(),
            }
          }),
        }))
        showToast(`${place.name} 정보까지 채웠어요.`)
      } catch (err) {
        // 플레이스가 막혀도 나머지 조건은 그대로 쓴다. (조용히 넘어간다)
      }
    },
    [showToast]
  )

  const runImport = useCallback(
    (rawPayload) => {
      const fresh = newCampaign({ mode: 'review' })
      const patchObj = importPayloadToPatch(fresh, rawPayload)
      if (!patchObj) {
        showToast('가져온 내용을 읽지 못했어요. 리뷰노트에서 다시 눌러 주세요.', 'danger')
        return
      }
      const created = {
        ...fresh,
        ...patchObj,
        id: uid(),
        mode: 'review',
        createdAt: new Date().toISOString(),
        savedAt: new Date().toISOString(),
      }
      // 같은 캠페인을 다시 보냈으면 새로 만들지 않고 그 카드만 갱신한다.
      const same = findSameCampaign(stateRef.current.campaigns, patchObj.campaignInfo?.sourceUrl)
      const targetId = same ? same.id : created.id
      setState((prev) => {
        if (same && prev.campaigns.some((c) => c.id === same.id)) {
          return {
            ...prev,
            activeId: same.id,
            campaigns: prev.campaigns.map((c) =>
              c.id === same.id
                ? { ...c, ...patchObj, id: c.id, createdAt: c.createdAt, savedAt: new Date().toISOString() }
                : c
            ),
          }
        }
        return { ...prev, campaigns: [created, ...prev.campaigns], activeId: created.id }
      })
      go('studio')
      window.scrollTo({ top: 0 })
      showToast(same ? `같은 캠페인을 다시 불러왔어요. ${importSummaryText(patchObj)}` : importSummaryText(patchObj))
      // 주소에 남은 가져오기 토큰을 지운다. (새로고침해도 또 만들지 않게)
      try {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/studio`)
      } catch (err) {
        /* 주소를 못 바꿔도 가져오기는 끝났다 */
      }
      const link = String(patchObj.placeLink || '').trim()
      if (link && isPlaceLink(link)) fillPlaceFor(targetId, link)
    },
    [fillPlaceFor, go, showToast]
  )

  useEffect(() => {
    const importFromHash = () => {
      const token = readImportToken(window.location.hash)
      if (!token) return false
      const payload = decodeImportToken(token)
      if (payload) runImport(payload)
      else showToast('가져온 주소가 깨졌어요. 리뷰노트에서 다시 눌러 주세요.', 'danger')
      return true
    }
    if (!hashHandled.current) {
      hashHandled.current = true
      importFromHash()
    }
    // 이미 작업실 탭이 열려 있을 때 주소만 바뀌어도 가져온다.
    const onHashChange = () => {
      importFromHash()
    }
    const onMessage = (event) => {
      const payload = readImportMessage(event)
      if (payload) runImport(payload)
    }
    window.addEventListener('hashchange', onHashChange)
    window.addEventListener('message', onMessage)
    return () => {
      window.removeEventListener('hashchange', onHashChange)
      window.removeEventListener('message', onMessage)
    }
  }, [runImport, showToast])

  const addCampaign = useCallback(
    (patchObj = {}) => {
      const nextMode = campaignMode(campaign)
      const c = newCampaign({
        mode: nextMode,
        industry: campaign?.industry || 'food',
        name: '새 캠페인',
        // 홍보 글은 글자 수·사진 자리 기본값을 채워 두면 바로 검수를 통과할 수 있다.
        ...(nextMode === 'promo'
          ? { conditions: { ...emptyConditions(), minChars: 1200, photoMin: 5 }, step: 1 }
          : {}),
        // 사진 넣고 쓰기는 공백 제외 2,000자이 목표다.
        ...(nextMode === 'photo'
          ? { conditions: { ...emptyConditions(), minChars: 2000 }, length: 'long', step: 1 }
          : {}),
        ...patchObj,
      })
      setState((prev) => ({
        ...prev,
        campaigns: [c, ...prev.campaigns],
        activeId: c.id,
      }))
      go('studio')
      showToast(
        campaignMode(c) === 'promo'
          ? '새 홍보 글을 열었어요. 상호와 오늘 이야기부터 넣어 보세요.'
          : campaignMode(c) === 'photo'
          ? '새 사진 글을 열었어요. 방문 사진부터 올려 보세요.'
          : '새 캠페인을 만들었어요. 안내문부터 붙여넣어 보세요.'
      )
      return c
    },
    [campaign, go, showToast]
  )

  // 상단 모드 스위치 — 체험단 리뷰 ↔ 가게·학원 홍보
  // 모드를 바꿔도 각 모드의 작업물은 그대로 남고, 마지막에 보던 글로 돌아온다.
  const switchMode = useCallback(
    (nextMode) => {
      const target =
        nextMode === 'promo' ? 'promo' : nextMode === 'photo' ? 'photo' : 'review'
      go('studio')
      if (campaignMode(campaign) === target) return
      setState((prev) => {
        const current = activeCampaign(prev)
        const lastId = prev.lastIds?.[target]
        const sameMode = prev.campaigns.filter((c) => campaignMode(c) === target)
        const found =
          prev.campaigns.find((c) => c.id === lastId && campaignMode(c) === target) ||
          sameMode
            .slice()
            .sort((a, b) => String(b.savedAt || '').localeCompare(String(a.savedAt || '')))[0]
        const lastIds = { ...(prev.lastIds || {}), [campaignMode(current)]: current?.id }
        if (found) return { ...prev, activeId: found.id, lastIds }
        const fresh = newCampaign({
          mode: target,
          name:
            target === 'promo' ? '가게·학원 홍보 글' : target === 'photo' ? '사진 넣고 쓰기' : '새 캠페인',
          industry: target === 'promo' ? 'shop' : 'food',
          ...(target === 'promo'
            ? { conditions: { ...emptyConditions(), minChars: 1200, photoMin: 5 }, step: 1 }
            : {}),
          ...(target === 'photo'
            ? { conditions: { ...emptyConditions(), minChars: 2000 }, length: 'long', step: 1 }
            : {}),
        })
        return { ...prev, campaigns: [fresh, ...prev.campaigns], activeId: fresh.id, lastIds }
      })
      showToast(
        target === 'promo'
          ? '가게·학원 홍보 모드예요. 상호와 오늘 이야기만 넣으면 바로 글이 나와요.'
          : target === 'photo'
          ? '사진 넣고 쓰기 모드예요. 사진을 올리고 말로 소감을 하면 글이 나와요.'
          : '체험단 리뷰 모드로 돌아왔어요.'
      )
    },
    [campaign, go, showToast]
  )

  const deleteCampaign = useCallback(
    (id) => {
      setState((prev) => {
        const now = new Date().toISOString()
        // 지운 사실을 남겨 둔다. 다른 기기(서버)에서 이 캠페인이 되실아나지 않게.
        const tombstones = { ...(prev.tombstones || {}), [id]: now }
        const campaigns = prev.campaigns.filter((c) => c.id !== id)
        if (campaigns.length === 0) {
          const fresh = newCampaign()
          return { ...prev, campaigns: [fresh], activeId: fresh.id, tombstones }
        }
        return {
          ...prev,
          campaigns,
          tombstones,
          activeId: prev.activeId === id ? campaigns[0].id : prev.activeId,
        }
      })
      showToast('캠페인을 지웠어요.')
    },
    [showToast]
  )

  const setSetting = useCallback((key, value) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, [key]: value },
      // 동기화는 이 시각을 보고 기기 간 설정 중 더 새로운 쪽을 고른다.
      settingsUpdatedAt: new Date().toISOString(),
    }))
  }, [])

  const setVoice = useCallback((key, value) => {
    setState((prev) => ({
      ...prev,
      voice: { ...prev.voice, [key]: value },
      voiceUpdatedAt: new Date().toISOString(),
    }))
  }, [])

  // 이 기기 저장 실패를 화면 전체에 알리는 함수 (사진을 붙이는 쪽에서도 부른다)
  const reportSaveIssue = useCallback((issue) => setSaveIssue(issue || null), [])

  /**
   * 보관함에 저장 — 사진 미리보기까지 함께 담는다.
   * 저장 공간이 모자라면 사진을 뺀 저장본으로 한 번 더 시도해 글은 살리고,
   * 그 사실을 분명히 알린다. (저장된 척하지 않는다)
   */
  const saveVersion = useCallback(() => {
    const prev = stateRef.current
    const c = activeCampaign(prev)
    if (!c) return { ok: false, reason: 'no-campaign' }
    const savedAt = new Date().toISOString()
    const version = makeVersion(c, { id: uid(), savedAt })
    const withPhotosState = {
      ...prev,
      versions: [version, ...(prev.versions || [])].slice(0, 100),
    }
    const res = saveState(withPhotosState)
    if (res.ok) {
      setState(withPhotosState)
      setSaveIssue(null)
      showToast(
        version.photoCount
          ? `보관함에 저장했어요. 사진 ${version.photoCount}장도 함께 담았어요.`
          : '보관함에 저장했어요.'
      )
      return { ok: true, withPhotos: true, bytes: res.bytes }
    }
    if (res.reason === 'no-storage') {
      // 브라우저 밖(시험) — 저장할 곳이 없을 뿐이라 화면에는 그대로 반영한다.
      setState(withPhotosState)
      showToast('보관함에 저장했어요.')
      return { ok: true, withPhotos: true }
    }
    // 용량이 모자라면 사진을 뺀 저장본으로 다시 — 글은 잃지 않게
    const lean = {
      ...prev,
      versions: [withoutPhotos(version), ...(prev.versions || [])].slice(0, 100),
    }
    const retry = saveState(lean)
    if (retry.ok) {
      setState(lean)
      setSaveIssue(null)
      showToast(
        '저장 공간이 부족해 사진을 뺀 저장본으로 보관함에 저장했어요. 글은 그대로 남았어요. 사진은 지금 화면에서 계속 볼 수 있어요.',
        'danger'
      )
      return { ok: true, withPhotos: false, bytes: retry.bytes }
    }
    setSaveIssue(retry)
    showToast(
      '저장 공간이 부족해 보관함에 저장하지 못했어요. 보관함의 오래된 글을 지우거나 사진 수를 줄인 뒤 다시 시도해 주세요.',
      'danger'
    )
    return { ok: false, reason: retry.reason }
  }, [showToast])

  const restoreVersion = useCallback(
    (version) => {
      setState((prev) => {
        const exists = prev.campaigns.some((c) => c.id === version.campaignId)
        const targetId = exists ? version.campaignId : uid()
        const campaigns = exists
          ? prev.campaigns.map((c) => (c.id === version.campaignId ? applyVersion(c, version) : c))
          : [
              newCampaign({
                id: targetId,
                name: version.campaignName || '복원한 캠페인',
                mode: version.mode === 'promo' ? 'promo' : version.mode === 'photo' ? 'photo' : 'review',
                draft: {
                  title: version.title,
                  body: version.body,
                  hashtags: version.hashtags,
                  titleCandidates: [],
                },
                extras: version.extras,
                checklist: version.checklist,
                // 저장본에 사진을 담아 두었으면 그것까지 되살린다. (예전 저장본은 빈 목록)
                media: Array.isArray(version.media)
                  ? version.media.map((m) => ({ ...m }))
                  : [],
                photos: Array.isArray(version.photos)
                  ? version.photos.map((p) => ({ ...p }))
                  : [],
              }),
              ...prev.campaigns,
            ]
        return { ...prev, campaigns, activeId: targetId }
      })
      go('studio')
      const count = Number(version?.photoCount) || 0
      showToast(
        count
          ? `보관함에서 글과 사진 ${count}장을 함께 불러왔어요.`
          : '보관함에서 불러왔어요.'
      )
    },
    [go, showToast]
  )

  const deleteVersion = useCallback((id) => {
    setState((prev) => ({ ...prev, versions: (prev.versions || []).filter((v) => v.id !== id) }))
    showToast('보관함에서 지웠어요.')
  }, [showToast])

  const analysis = useMemo(
    () =>
      analyze({
        draft: campaign?.draft,
        conditions: campaign?.conditions,
        checklist: campaign?.checklist,
        settings: state.settings,
        tone: campaign?.tone,
        business: campaign?.business,
        mode: campaignMode(campaign),
        memo: campaign?.memo,
        industry: campaign?.industry,
        thumb: campaign?.thumb,
        photos: campaign?.photos,
        media: campaign?.media,
        summaryCard: campaign?.summaryCard,
      }),
    [campaign, state.settings]
  )

  const promptText = useMemo(
    () => buildPrompt({ campaign, settings: state.settings, voice: state.voice }),
    [campaign, state.settings, state.voice]
  )

  const copy = useCallback(
    async (text, message) => {
      const ok = await copyText(text)
      showToast(ok ? message || '복사했어요.' : '복사하지 못했어요. 글을 길게 눌러 직접 복사해 주세요.', ok ? 'default' : 'danger')
      return ok
    },
    [showToast]
  )

  const copyPrompt = useCallback(() => copy(promptText, '프롬프트를 복사했어요. Claude에 붙여넣으면 돼요.'), [copy, promptText])

  const fullText = useCallback(() => {
    if (!campaign) return ''
    const body = stripMarkers(campaign.draft.body || '')
    return [campaign.draft.title, body, campaign.draft.hashtags].filter(Boolean).join('\n\n')
  }, [campaign])

  const copyAll = useCallback(
    () => copy(fullText(), '제목·본문·해시태그를 한 번에 복사했어요.'),
    [copy, fullText]
  )

  const openClaude = useCallback(async () => {
    await copy(promptText, '프롬프트를 복사했어요. Claude에 붙여넣어 주세요.')
    window.open('https://claude.ai/new', '_blank', 'noopener')
  }, [copy, promptText])

  const openChatGPT = useCallback(async () => {
    await copy(promptText, '프롬프트를 복사했어요. ChatGPT에 붙여넣어 주세요.')
    window.open('https://chatgpt.com/', '_blank', 'noopener')
  }, [copy, promptText])

  const resetAll = useCallback(() => {
    setState((prev) => {
      const now = new Date().toISOString()
      const tombstones = { ...(prev.tombstones || {}) }
      for (const c of prev.campaigns || []) tombstones[c.id] = now
      const fresh = defaultState()
      return { ...fresh, tombstones, voiceUpdatedAt: now, settingsUpdatedAt: now }
    })
    showToast('처음 상태로 되돌렸어요.')
    go('dashboard')
  }, [go, showToast])

  const importState = useCallback(
    (data) => {
      const next = normalizeState(data)
      if (!next) {
        showToast('백업 파일을 읽지 못했어요. 이 앱에서 내보낸 JSON인지 확인해 주세요.', 'danger')
        return false
      }
      setState((prev) => ({
        ...next,
        settings: {
          ...next.settings,
          anthropicKey: prev.settings.anthropicKey,
          openaiKey: prev.settings.openaiKey,
          provider: prev.settings.provider,
        },
      }))
      showToast(`캠페인 ${next.campaigns.length}개를 불러왔어요.`)
      go('dashboard')
      return true
    },
    [go, showToast]
  )

  const value = {
    state,
    campaign,
    mode,
    theme,
    setTheme,
    switchMode,
    analysis,
    promptText,
    page,
    go,
    patch,
    setActive,
    addCampaign,
    deleteCampaign,
    setSetting,
    setVoice,
    showToast,
    copy,
    copyPrompt,
    copyAll,
    fullText,
    openClaude,
    openChatGPT,
    saveVersion,
    restoreVersion,
    deleteVersion,
    reportSaveIssue,
    saveIssue,
    resetAll,
    importState,
    setCheckOpen,
    sync,
    syncNow,
  }

  return (
    <AppCtx.Provider value={value}>
      <div className="app-shell min-h-full bg-[#f7f8fa]">
        <Sidebar page={page} go={go} open={drawer} onClose={() => setDrawer(false)} />
        <div className="lg:pl-[232px]">
          <TopBar onMenu={() => setDrawer(true)} />
          <main className="mx-auto w-full max-w-[1400px] px-3 pb-28 pt-3 sm:px-4 lg:px-6 lg:pb-10">
            <SaveIssueBanner />
            {page === 'dashboard' && <Dashboard />}
            {page === 'studio' && <Studio />}
            {page === 'voice' && <Voice />}
            {page === 'archive' && <Archive />}
            {page === 'settings' && <Settings />}
          </main>
        </div>
        <MobileNav page={page} go={go} onMenu={() => setDrawer(true)} />
        <CheckSheet open={checkOpen} onClose={() => setCheckOpen(false)} />
        {toast && (
          <div
            role="status"
            className="dot-toast toast-in fixed bottom-24 left-1/2 z-[60] w-[calc(100%-32px)] max-w-[420px] -translate-x-1/2 rounded-[14px] bg-[#191f28] px-4 py-3 text-[15px] font-medium text-white shadow-lg lg:bottom-8"
          >
            <div className="flex items-start gap-2">
              <Icon
                name={toast.tone === 'danger' ? 'alert' : 'check'}
                className="mt-[1px] h-4 w-4 flex-none text-white/80"
              />
              <span className="leading-relaxed">{toast.text}</span>
            </div>
          </div>
        )}
      </div>
    </AppCtx.Provider>
  )
}

function Sidebar({ page, go, open, onClose }) {
  const { campaign, addCampaign, state, analysis, theme } = useApp()
  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-[#191f28]/40 transition-opacity lg:hidden ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`dot-side fixed inset-y-0 left-0 z-50 w-[248px] p-3 transition-transform duration-200 lg:z-30 lg:w-[232px] lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="card flex h-full flex-col p-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => go('dashboard')}
              className="flex items-center gap-2.5 rounded-lg px-1 py-1 text-left"
            >
              <span className="brand-mark flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#3182f6] text-[16.5px] font-bold text-white">
                R
              </span>
              <span>
                <span className="dot-brand block text-[16px] font-bold leading-tight text-[#191f28]">
                  리뷰 스튜디오
                </span>
                <span className="block text-[13px] leading-tight text-[#8b95a1]">
                  체험단·홍보 글 작업실
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-soft btn-xs !h-7 !w-7 !px-0 lg:hidden"
              aria-label="메뉴 닫기"
            >
              <Icon name="x" className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary mt-4 w-full"
            onClick={() => {
              addCampaign()
              onClose()
            }}
          >
            <Icon name="plus" className="h-4 w-4" />
            새 캠페인
          </button>

          <nav className="mt-4 space-y-0.5">
            {NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${page === item.id ? 'active' : ''}`}
                onClick={() => {
                  go(item.id)
                  onClose()
                }}
              >
                {theme === 'dot' ? (
                  <PixelIcon name={PIXEL_NAV[item.icon] || 'spark'} className="h-[17px] w-[17px]" />
                ) : (
                  <Icon name={item.icon} className="h-[17px] w-[17px]" />
                )}
                <span className="flex-1">{item.label}</span>
                {item.id === 'studio' && campaign && (
                  <span className="text-[13px] font-semibold text-[#8b95a1]">
                    {analysis.done}/{analysis.total}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <div className="dot-panel mt-4 rounded-xl border border-[#e5e8eb] bg-[#f9fafb] px-3 py-2.5">
            <div className="flex items-center justify-between gap-1.5">
              <p className="text-[13.5px] font-semibold text-[#4e5968]">어느 기기에서든 이어서</p>
              <SyncBadge />
            </div>
            <p className="hint mt-1">
              폰·PC·원격 브라우저가 온라인일 때 자동으로 맞춰져요. 오프라인이면 이 기기에만
              저장돼요. API 키는 이 기기에만 남습니다.
            </p>
          </div>

          <div className="mt-auto pt-4">
            <div className="flex items-center gap-2.5 rounded-xl px-1 py-1">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e8f3ff] text-[13.5px] font-bold text-[#1b64da]">
                {(state.settings.workspaceName || '내')[0]}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold text-[#333d4b]">
                  {state.settings.workspaceName || '내 작업공간'}
                </p>
                <p className="hint">무료 · 클라우드 자동 저장</p>
              </div>
            </div>
            <p className="mt-2 px-1 pb-1 text-[12.5px] leading-relaxed text-[#b0b8c1]">
              v1.0 · 글은 '초안'으로만 씁니다
            </p>
          </div>
        </div>
      </aside>
    </>
  )
}

function TopBar({ onMenu }) {
  const { state, campaign, analysis, setActive, copyAll, copyPrompt, setCheckOpen, go, mode, syncNow, theme, setTheme } = useApp()
  const promo = mode === 'promo'
  const subtitle = promo
    ? `홍보 · ${campaign?.business?.name || campaign?.conditions?.keywords?.[0] || '상호를 넣어 주세요'}`
    : mode === 'photo'
    ? `사진 ${(campaign?.photos || []).length}장 · ${campaign?.business?.name || campaign?.conditions?.keywords?.[0] || '업체를 넣어 주세요'}`
    : `${industryLabel(campaign?.industry)} · 마감 ${campaign?.conditions?.deadline || '확인 필요'}`
  return (
    <header className="dot-topbar sticky top-0 z-30 px-3 pt-3 sm:px-4 lg:px-6 lg:pt-4">
      <div className="card flex items-center gap-2 bg-white px-2.5 py-2 sm:px-3">
        <button
          type="button"
          className="btn btn-soft !h-9 !w-9 !px-0 lg:hidden"
          onClick={onMenu}
          aria-label="메뉴 열기"
        >
          <Icon name="menu" className="h-[18px] w-[18px]" />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <select
              aria-label="작업 중인 캠페인"
              className="w-full max-w-[calc(100vw-214px)] cursor-pointer truncate bg-transparent text-[16.5px] font-bold text-[#191f28] outline-none sm:max-w-[280px]"
              value={campaign?.id || ''}
              onChange={(e) => setActive(e.target.value)}
            >
              {state.campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <span className="hidden sm:inline-flex">
              <Badge tone={analysis.pct === 100 ? 'ok' : 'brand'}>
                검수 {analysis.done}/{analysis.total}
              </Badge>
            </span>
          </div>
          <p className="hint mt-0.5 hidden truncate sm:block">{subtitle}</p>
        </div>

        <div className="flex flex-none items-center gap-1.5">
          <button
            type="button"
            className="btn btn-line btn-sm !h-9 !w-9 !px-0 sm:!h-[37px] sm:!w-auto sm:!px-2.5"
            onClick={() => setTheme(theme === 'dot' ? 'clean' : 'dot')}
            title={theme === 'dot' ? '깔끔 프로 화면으로 바꾸기' : '감성 도트 화면으로 바꾸기'}
            aria-label={theme === 'dot' ? '깔끔 프로 화면으로 바꾸기' : '감성 도트 화면으로 바꾸기'}
            aria-pressed={theme === 'dot'}
          >
            <span className="text-[15px] leading-none" aria-hidden="true">
              {theme === 'dot' ? '💎' : '🎮'}
            </span>
            <span className="hidden text-[13.5px] font-semibold sm:inline">
              {theme === 'dot' ? '깔끔 프로' : '감성 도트'}
            </span>
          </button>
          <button
            type="button"
            className="btn btn-soft btn-sm !px-2 sm:hidden"
            onClick={syncNow}
            aria-label="지금 동기화"
          >
            <SyncDot />
          </button>
          <span className="hidden sm:inline-flex">
            <SyncBadge onClick={syncNow} />
          </span>
          <button
            type="button"
            className="btn btn-line btn-sm hidden sm:inline-flex"
            onClick={copyPrompt}
          >
            <Icon name="copy" className="h-3.5 w-3.5" />
            프롬프트 복사
          </button>
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => setCheckOpen(true)}
            aria-label="글 점검"
          >
            <Icon name="clipboard" className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">글 점검</span>
          </button>
          <button type="button" className="btn btn-primary btn-sm !px-2 sm:!px-3" onClick={copyAll} aria-label="전체 복사">
            <Icon name="copy" className="h-3.5 w-3.5" />
            <span className={theme === 'dot' ? 'hidden sm:inline' : ''}>전체 복사</span>
          </button>
        </div>
      </div>
    </header>
  )
}

function syncLabel(sync) {
  if (sync?.phase === 'loading') return '불러오는 중'
  if (sync?.phase === 'saving') return '저장 중'
  if (sync?.phase === 'offline') return '오프라인 저장'
  return '동기화됨'
}

/*
 * 이 기기 저장이 실패했을 때 화면 위에 남는 안내.
 * 저장된 것처럼 보이면 안 되므로 사라지지 않고, 무엇을 하면 풀리는지까지 적는다.
 */
function SaveIssueBanner() {
  const { saveIssue } = useApp()
  if (!saveIssue) return null
  const quota = saveIssue.reason === 'quota'
  return (
    <div
      role="alert"
      data-testid="save-issue-banner"
      className="mb-3 flex flex-wrap items-start gap-2 rounded-2xl border border-[#f0c9c4] bg-[#fdf1ef] px-4 py-3"
    >
      <Icon name="alert" className="mt-[2px] h-4 w-4 flex-none text-[#b9473f]" />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold text-[#b9473f]">
          {quota ? '저장 공간이 부족해 이 기기에 저장하지 못했어요' : '이 기기에 저장하지 못했어요'}
        </p>
        <p className="mt-0.5 text-[13.5px] leading-relaxed text-[#8a3c34]">
          {quota
            ? '방금 한 작업은 아직 저장되지 않았어요. 보관함에서 오래된 글을 지우거나 사진 수를 줄인 뒤 다시 저장해 주세요. 클라우드 동기화가 켜져 있으면 다른 기기에는 남아 있을 수 있어요.'
            : '브라우저 저장을 막은 설정(시크릿 모드·용량 제한)일 수 있어요. 창을 그대로 두고 다시 시도해 주세요.'}
        </p>
      </div>
    </div>
  )
}

/* 상단·사이드바 공통 동기화 표시. 누르면 지금 한 번 맞춘다. */
function SyncBadge({ onClick }) {
  const { sync, syncNow, saveIssue } = useApp()
  if (saveIssue) {
    return (
      <button type="button" onClick={onClick || syncNow} title="이 기기에 저장하지 못했어요. 눌러서 안내를 확인하세요." className="flex-none">
        <Badge tone="warn" dot>
          저장 실패
        </Badge>
      </button>
    )
  }
  const label = syncLabel(sync)
  const tone = sync?.phase === 'offline' ? 'warn' : sync?.phase === 'saved' ? 'ok' : 'brand'
  return (
    <button
      type="button"
      onClick={onClick || syncNow}
      title={sync?.error || `${label} · 눌러서 지금 맞추기`}
      className="flex-none"
    >
      <Badge tone={tone} dot>
        {label}
      </Badge>
    </button>
  )
}

function SyncDot() {
  const { sync, saveIssue } = useApp()
  const tone = saveIssue
    ? 'bg-[#b9473f]'
    : sync?.phase === 'offline'
    ? 'bg-[#c08a2e]'
    : sync?.phase === 'saved'
    ? 'bg-[#2f855a]'
    : 'bg-[#3182f6]'
  return <span className={`h-[8px] w-[8px] rounded-full ${tone}`} aria-hidden="true" />
}

function MobileNav({ page, go }) {
  const { theme } = useApp()
  return (
    <nav className="dot-nav fixed inset-x-0 bottom-0 z-30 border-t border-[#e5e8eb] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
      <div className="mx-auto flex max-w-[560px] items-stretch justify-between px-2">
        {NAV.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => go(item.id)}
            className={`dot-nav-item flex flex-1 flex-col items-center gap-1 py-2.5 text-[12.5px] font-medium ${
              page === item.id ? 'dot-nav-item-active text-[#1b64da]' : 'text-[#8b95a1]'
            }`}
          >
            {theme === 'dot' ? (
              <PixelIcon name={PIXEL_NAV[item.icon] || 'spark'} className="h-[19px] w-[19px]" />
            ) : (
              <Icon name={item.icon} className="h-[19px] w-[19px]" />
            )}
            {item.label.replace('내 말투·템플릿', '말투')}
          </button>
        ))}
      </div>
    </nav>
  )
}

function CheckSheet({ open, onClose }) {
  const { campaign, analysis, setCheckOpen, go, patch } = useApp()
  if (!campaign) return null
  const cond = campaign.conditions
  const zeroKeywords = analysis.keywordHits.filter((k) => k.count === 0)
  const leftChecks = analysis.checklist.filter((c) => !c.checked)
  const problems =
    (analysis.charPct !== null && analysis.charPct < 100 ? 1 : 0) +
    zeroKeywords.length +
    analysis.aiHits.length +
    analysis.forbiddenHits.length +
    analysis.certaintyHits.length +
    (analysis.timeIssues?.length || 0) +
    (analysis.bannerIssues?.length || 0) +
    leftChecks.length

  const clean = problems === 0

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="글 점검"
      subtitle={`${campaign.name} · ${analysis.done}/${analysis.total} 통과`}
      wide
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className="hint">
            {clean ? '게시해도 좋은 상태예요.' : `${problems}가지가 남았어요.`}
          </span>
          <div className="flex gap-1.5">
            <button type="button" className="btn btn-line btn-sm" onClick={onClose}>
              닫기
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                onClose()
                go('studio')
              }}
            >
              글 스튜디오로
            </button>
          </div>
        </div>
      }
    >
      {clean ? (
        <div className="py-6 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#f1f7f3] text-[#2f855a]">
            <Icon name="check" className="h-5 w-5" />
          </div>
          <p className="text-[16px] font-semibold text-[#191f28]">걸리는 것이 없어요.</p>
          <p className="hint mx-auto mt-1 max-w-[320px]">
            필수 키워드·글자 수·금지어·체크리스트를 모두 통과했어요. 올리기 전에 직접 찍은 사진만
            확인해 주세요.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {analysis.timeIssues?.length > 0 && (
            <CheckRow
              tone="danger"
              title="⚠️ 체험단 방문시간과 실제 영업시간 혼동 주의"
              desc={analysis.timeIssues.map((i) => i.reason).join('  ·  ')}
            >
              <p className="hint">
                ⏰ 영업시간에는 고객용 실제 영업시간만 넣어 주세요. 체험단 방문 가능 시간은
                안내문에만 두고, 확인되지 않은 영업시간은 [확인 필요]로 남깁니다.
              </p>
            </CheckRow>
          )}

          {(analysis.bannerIssues || []).length > 0 && (
            <CheckRow
              tone="danger"
              title="⚠️ 디너의여왕 배너 등록 방법을 확인하세요"
              desc={analysis.bannerIssues.map((i) => i.reason).join('  ·  ')}
            >
              <p className="hint">
                배너는 사진 업로드·글자 링크가 아니라, 폰 네이버 블로그 앱에서 ‘코드복사’ 주소를 ‘링크’
                기능으로 붙여넣어야 자동 검수를 통과해요. 발행 후 24시간 안에 본문을 크게 고치지 마세요.
              </p>
            </CheckRow>
          )}

          {analysis.charPct !== null && analysis.charPct < 100 && (
            <CheckRow
              tone="warn"
              title={`글자 수 ${analysis.chars.noSpace.toLocaleString()}자`}
              desc={`목표 ${cond.minChars.toLocaleString()}자까지 ${(
                cond.minChars - analysis.chars.noSpace
              ).toLocaleString()}자 남았어요.`}
            >
              <Bar value={analysis.charPct} tone="warn" />
            </CheckRow>
          )}

          {zeroKeywords.length > 0 && (
            <CheckRow
              tone="danger"
              title={`필수 키워드 ${zeroKeywords.length}개가 본문에 없어요`}
              desc={zeroKeywords.map((k) => k.kw).join('  ·  ')}
            >
              <p className="hint">소제목이나 첫 문단에 자연스럽게 한 번씩 넣어 주세요.</p>
            </CheckRow>
          )}

          {(analysis.aiHits.length > 0 || analysis.forbiddenHits.length > 0) && (
            <CheckRow
              tone="danger"
              title={`AI 티 나는 표현 ${analysis.aiHits.length + analysis.forbiddenHits.length}종`}
              desc={[...analysis.aiHits, ...analysis.forbiddenHits]
                .map((h) => `"${h.find}" ${h.count}회`)
                .join('  ·  ')}
            >
              <p className="hint">우측 검수 레일에서 한 번에 바꿀 수 있어요.</p>
            </CheckRow>
          )}

          {leftChecks.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[15px] font-semibold text-[#333d4b]">
                  남은 체크 {leftChecks.length}개
                </p>
                <Badge tone="warn">{analysis.pct}%</Badge>
              </div>
              <ul className="space-y-1.5">
                {leftChecks.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 rounded-xl border border-[#e5e8eb] px-3 py-2 text-left hover:bg-[#f9fafb]"
                      onClick={() =>
                        patch((c) => ({ checklist: { ...c.checklist, [item.id]: true } }))
                      }
                    >
                      <span className="checkbox" />
                      <span className="flex-1 text-[14px] text-[#4e5968]">{item.label}</span>
                      <span className="text-[13px] text-[#b0b8c1]">눌러서 체크</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {analysis.certaintyHits.length > 0 && (
            <CheckRow
              tone="warn"
              title={`단정 표현 ${analysis.certaintyHits.length}종`}
              desc={analysis.certaintyHits.map((h) => `"${h.find}"`).join('  ·  ')}
            />
          )}

          <p className="hint border-t border-[#e5e8eb] pt-3">
            금지어는 설정에서 직접 추가할 수 있어요. 이 점검은 글자 기준이라 사진·지도·공개 범위는
            올리기 전에 직접 확인해 주세요.
          </p>
        </div>
      )}
    </Modal>
  )
}

function CheckRow({ tone, title, desc, children }) {
  const colors = {
    warn: 'border-[#f3ead5] bg-[#fdf9ef]',
    danger: 'border-[#f6e3e1] bg-[#fdf6f5]',
  }
  return (
    <div className={`rounded-xl border px-3.5 py-3 ${colors[tone]}`}>
      <div className="flex items-start gap-2">
        <Icon
          name="alert"
          className={`mt-[1px] h-4 w-4 flex-none ${
            tone === 'danger' ? 'text-[#b9473f]' : 'text-[#8f6623]'
          }`}
        />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-[#333d4b]">{title}</p>
          <p className="mt-0.5 text-[13.5px] leading-relaxed text-[#6b7684]">{desc}</p>
          {children && <div className="mt-2">{children}</div>}
        </div>
      </div>
    </div>
  )
}
