/**
 * 클라우드 동기화 규칙 시험 — 서버 없이 앱 쪽 함수만 부른다.
 *   node scripts/test-sync.mjs
 */
import { defaultState, newCampaign } from '../src/lib/store.js'
import {
  applyRemoteDoc,
  hasNewer,
  isPristine,
  mergeDocs,
  sanitizeDoc,
  stableStringify,
} from '../src/lib/syncMerge.js'

let pass = 0
const fails = []
const check = (name, ok, detail) => {
  if (ok) pass += 1
  else fails.push(`${name}${detail ? ` — ${detail}` : ''}`)
}

const laser = (body = '레이저아레나 본문') =>
  newCampaign({
    id: 'mxhq1j82emj6r',
    name: '레이저아레나 포항점',
    savedAt: '2026-12-10T15:41:32.805Z',
    createdAt: '2026-12-10T15:38:13.778Z',
    draft: { title: '포항놀거리 레이저아레나 포항점 후기', body, hashtags: '#포항놀거리' },
    step: 2,
  })

const serverDoc = (campaigns, patch = {}) => ({
  version: 2,
  campaigns,
  activeId: campaigns[0]?.id || '',
  lastIds: {},
  settings: { workspaceName: '내 작업공간', forbidden: ['대박'] },
  settingsUpdatedAt: '2026-12-10T00:00:00.000Z',
  voice: { samples: '예전 글', note: '' },
  voiceUpdatedAt: '2026-12-10T00:00:00.000Z',
  versions: [],
  tombstones: {},
  ...patch,
})

/* 1. 새 기기의 기본 상태 = 샘플 하나뿐 */
const fresh = defaultState()
fresh.campaigns = fresh.campaigns.map((c) => ({ ...c, sample: true }))
check('빈 기본 상태 인식', isPristine(fresh))

const worked = defaultState()
worked.campaigns = [...worked.campaigns.map((c) => ({ ...c, sample: true })), laser()]
check('작업이 있으면 빈 상태 아님', !isPristine(worked))

/* 2. 새 기기에서 열어도 서버의 진짜 캠페인이 보인다 (핵심) */
const remote = serverDoc([laser()])
const opened = applyRemoteDoc(fresh, remote)
check(
  '새 기기에서 레이저아레나 보임',
  opened.campaigns.some((c) => c.id === 'mxhq1j82emj6r' && c.draft.body.includes('레이저'))
)
check('새 기기의 샘플은 그대로 남음', opened.campaigns.some((c) => c.sample))
check('열자마자 레이저아레나가 작업 중', opened.activeId === 'mxhq1j82emj6r')

/* 3. 새 기기가 서버로 보내는 내용에는 샘플이 없다 → 진짜 작업을 덮어쓸 수 없다 */
const upload = sanitizeDoc(opened)
check('샘플은 서버로 안 감', upload.campaigns.every((c) => !c.sample))
check('서버에는 레이저아레나 하나', upload.campaigns.length === 1)
const serverAfter = mergeDocs(remote, upload)
check('서버에 레이저아레나 유지', serverAfter.campaigns.length === 1)

/* 4. API 키는 서버로 안 감 */
const withKey = {
  ...worked,
  settings: { ...worked.settings, anthropicKey: 'sk-ant-123', openaiKey: 'sk-456', provider: 'anthropic' },
}
const keyFree = sanitizeDoc(withKey)
check('키 제거', !('anthropicKey' in keyFree.settings) && !('openaiKey' in keyFree.settings))
check('업체 선택 제거', !('provider' in keyFree.settings))
const back = applyRemoteDoc(withKey, remote)
check('서버 내용으로 키를 덮지 않음', back.settings.anthropicKey === 'sk-ant-123' && back.settings.provider === 'anthropic')

/* 5. 더 새 수정이 이긴다 */
const olderLocal = { ...laser('옛 글'), updatedAt: '2026-12-10T15:00:00.000Z' }
const newerRemote = { ...laser('새 글'), updatedAt: '2026-12-10T16:00:00.000Z' }
const mergedNewer = mergeDocs(serverDoc([newerRemote]), serverDoc([olderLocal]))
check('서버가 더 새로우면 서버 글', mergedNewer.campaigns[0].draft.body === '새 글')
check('hasNewer 로 감지', hasNewer(serverDoc([newerRemote]), { campaigns: [olderLocal], tombstones: {} }))

/* 6. 지운 글은 다시 살아나지 않는다 */
const deleted = serverDoc([], { tombstones: { mxhq1j82emj6r: '2026-12-10T17:00:00.000Z' } })
const deletedMerge = mergeDocs(deleted, serverDoc([laser()]))
check('지운 캠페인 유지', deletedMerge.campaigns.length === 0)

/* 7. 같은 내용은 같은 지문 (자동 저장이 되풀이되지 않게) */
const a = { b: 1, a: [1, 2] }
const b = { a: [1, 2], b: 1 }
check('지문 순서 무관', stableStringify(a) === stableStringify(b))
check('내용이 다르면 지문 다름', stableStringify(a) !== stableStringify({ a: [1, 2], b: 2 }))

/* 8. 서버가 비었을 때 새 기기의 빈 문서로 서버를 만들지 않는다 */
const emptyPull = sanitizeDoc(fresh)
check('빈 상태 문서에는 캠페인 없음', emptyPull.campaigns.length === 0)

/* 9. 빈 기기의 기본 설정이 서버의 금지어·말투를 덮지 않는다 */
const serverWithSettings = serverDoc([laser()], {
  settings: { workspaceName: '지선 작업실', forbidden: ['강추', '대박'] },
  settingsUpdatedAt: '2026-12-11T00:00:00.000Z',
})
const mergedSettings = applyRemoteDoc(defaultState(), serverWithSettings)
check(
  '서버 설정 유지',
  mergedSettings.settings.workspaceName === '지선 작업실' &&
    mergedSettings.settings.forbidden.includes('강추')
)

if (fails.length) {
  console.error(`✗ sync ${fails.length}건 실패`)
  for (const f of fails) console.error('  -', f)
  process.exit(1)
}
console.log(`✓ sync 시험 ${pass}건 통과`)
