/**
 * 클라우드 동기화의 합치기 규칙 (앱 쪽).
 *
 * 서버(lib/review-sync.mjs)와 같은 규칙을 쓴다. 서버가 다시 합쳐 주기 때문에
 * 낡은 기기가 방금 쓴 글을 지울 수 없다.
 *
 * 규칙
 *  - 캠페인은 id로 맞춘다. 같은 id는 updatedAt(없으면 savedAt)이 더 새로운 쪽이 이긴다.
 *  - 지운 캠페인은 tombstones(지운 시각)로 남겨서 다른 기기에서 되살아나지 않게 한다.
 *  - 샘플 캠페인(sample: true)은 서버로 보내지 않고, 새 기기의 기본 상태가
 *    진짜 작업을 덮어쓰지 못하게 한다.
 *  - 개인 API 키(anthropicKey·openaiKey)는 서버로 보내지 않고, 서버 값으로 덮어쓰지도 않는다.
 */

export const MAX_VERSIONS = 60;
export const MAX_CAMPAIGNS = 120;

export const stampOf = (campaign) =>
  String((campaign && (campaign.updatedAt || campaign.savedAt || campaign.createdAt)) || '');

const timeOf = (value) => {
  const t = Date.parse(String(value || ''))
  return Number.isFinite(t) ? t : 0
}

const newerStamp = (a, b) => (timeOf(a) >= timeOf(b) ? a : b)

/** 키 순서가 달라도 같은 내용이면 같은 문자열이 되게 한다. (자동 저장이 계속 되풀이되지 않게) */
export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const keys = Object.keys(value).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`
}

export function mergeTombstones(a, b) {
  const out = { ...(a || {}) }
  for (const [id, at] of Object.entries(b || {})) out[id] = newerStamp(out[id], at)
  return out
}

export function mergeCampaigns(listA, listB, tombstones) {
  const map = new Map()
  for (const c of listA || []) {
    if (!c || !c.id) continue
    map.set(c.id, c)
  }
  for (const c of listB || []) {
    if (!c || !c.id) continue
    const prev = map.get(c.id)
    if (!prev) {
      map.set(c.id, c)
      continue
    }
    map.set(c.id, timeOf(stampOf(c)) > timeOf(stampOf(prev)) ? c : prev)
  }
  const out = []
  for (const c of map.values()) {
    const deletedAt = (tombstones || {})[c.id]
    if (deletedAt && timeOf(deletedAt) > timeOf(stampOf(c))) continue
    out.push(c)
  }
  return out
}

export function mergeVersions(listA, listB) {
  const map = new Map()
  for (const v of [...(listA || []), ...(listB || [])]) {
    if (!v || !v.id) continue
    const prev = map.get(v.id)
    if (!prev) map.set(v.id, v)
    else map.set(v.id, timeOf(v.savedAt) >= timeOf(prev.savedAt) ? v : prev)
  }
  return [...map.values()]
    .sort((x, y) => timeOf(y.savedAt) - timeOf(x.savedAt))
    .slice(0, MAX_VERSIONS)
}

const pickNewerBlock = (a, b, stampKey, blockKey) => {
  if (!a) return b?.[blockKey]
  if (!b) return a?.[blockKey]
  return timeOf(b[stampKey]) > timeOf(a[stampKey]) ? b[blockKey] : a[blockKey]
}

export function mergeDocs(base, incoming) {
  if (!base) return incoming || null
  if (!incoming) return base

  const tombstones = mergeTombstones(base.tombstones, incoming.tombstones)
  const campaigns = mergeCampaigns(base.campaigns, incoming.campaigns, tombstones)
  const ids = new Set(campaigns.map((c) => c.id))

  const activeId =
    (ids.has(incoming.activeId) && incoming.activeId) ||
    (ids.has(base.activeId) && base.activeId) ||
    campaigns[0]?.id ||
    ''

  return {
    version: Math.max(Number(base.version) || 2, Number(incoming.version) || 2),
    campaigns,
    activeId,
    lastIds: { ...(base.lastIds || {}), ...(incoming.lastIds || {}) },
    settings: pickNewerBlock(base, incoming, 'settingsUpdatedAt', 'settings'),
    settingsUpdatedAt: newerStamp(base.settingsUpdatedAt, incoming.settingsUpdatedAt),
    voice: pickNewerBlock(base, incoming, 'voiceUpdatedAt', 'voice'),
    voiceUpdatedAt: newerStamp(base.voiceUpdatedAt, incoming.voiceUpdatedAt),
    versions: mergeVersions(base.versions, incoming.versions),
    tombstones,
  }
}

/** 서버로 보내도 되는 모양. (키·샘플 제외) */
export function sanitizeDoc(input) {
  if (!input || typeof input !== 'object') return null
  if (!Array.isArray(input.campaigns)) return null

  const settings = { ...(input.settings || {}) }
  delete settings.anthropicKey
  delete settings.openaiKey
  delete settings.provider

  const campaigns = input.campaigns
    .filter((c) => c && typeof c === 'object' && c.id && !c.sample)
    .slice(0, MAX_CAMPAIGNS)
    .map((c) => ({ ...c, updatedAt: c.updatedAt || c.savedAt || c.createdAt || '' }))

  return {
    version: Number(input.version) || 2,
    campaigns,
    activeId: typeof input.activeId === 'string' ? input.activeId : '',
    lastIds: input.lastIds && typeof input.lastIds === 'object' ? input.lastIds : {},
    settings,
    settingsUpdatedAt: String(input.settingsUpdatedAt || ''),
    voice: input.voice && typeof input.voice === 'object' ? input.voice : {},
    voiceUpdatedAt: String(input.voiceUpdatedAt || ''),
    versions: (Array.isArray(input.versions) ? input.versions : []).filter((v) => v && v.id).slice(0, MAX_VERSIONS),
    tombstones: input.tombstones && typeof input.tombstones === 'object' ? input.tombstones : {},
  }
}

const sampleCampaigns = (state) => (state.campaigns || []).filter((c) => c && c.sample)

/**
 * 서버 문서를 지금 기기 상태에 얹는다.
 *  - 이 기기의 샘플 캠페인은 그대로 남긴다. (서버로는 안 보낸다)
 *  - 이 기기의 API 키·업체 선택은 서버 값에 덮이지 않는다.
 */
export function applyRemoteDoc(local, remote) {
  const merged = mergeDocs(remote, sanitizeDoc(local))
  if (!merged) return local
  const keepIds = new Set(merged.campaigns.map((c) => c.id))
  const localSamples = sampleCampaigns(local).filter((c) => !keepIds.has(c.id))
  const settings = { ...(merged.settings || {}) }
  return {
    ...local,
    ...merged,
    campaigns: [...merged.campaigns, ...localSamples],
    settings: {
      ...settings,
      provider: local.settings?.provider ?? 'none',
      anthropicKey: local.settings?.anthropicKey ?? '',
      openaiKey: local.settings?.openaiKey ?? '',
    },
  }
}

/** 서버 쪽에 이 기기보다 새로운 내용이 있는지 (다른 기기에서 쓴 글). */
export function hasNewer(serverDoc, localDoc) {
  if (!serverDoc) return false
  const local = localDoc || {}
  const localMap = new Map((local.campaigns || []).map((c) => [c.id, stampOf(c)]))
  for (const c of serverDoc.campaigns || []) {
    const prev = localMap.get(c.id)
    if (prev === undefined) return true
    if (timeOf(stampOf(c)) > timeOf(prev)) return true
  }
  for (const [id, at] of Object.entries(serverDoc.tombstones || {})) {
    if (timeOf(at) > timeOf((local.tombstones || {})[id])) return true
  }
  return false
}

/** 새 기기에서 처음 연 그대로인지 (샘플 하나뿐, 아무것도 안 씀). */
export function isPristine(state) {
  const campaigns = state?.campaigns || []
  if (campaigns.length !== 1) return false
  const only = campaigns[0]
  if (!only?.sample) return false
  if ((state.versions || []).length) return false
  if ((state.voice?.samples || '').trim()) return false
  return true
}
