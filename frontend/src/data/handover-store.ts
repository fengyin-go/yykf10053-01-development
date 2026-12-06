import type { HandoverCard } from '@/domain/handover'
import { nowText } from '@/domain/handover'

/**
 * 交接数据独立持久化：通用条目存 rescue-logger:entries，
 * 交接卡片与当前经办人存 rescue-logger:handover:v1，刷新、锁屏重开都还在。
 */
const STORAGE_KEY = 'rescue-logger:handover:v1'
const USER_KEY = 'rescue-logger:handover-user:v1'
const SELECTED_KEY = 'rescue-logger:handover-selected:v1'

/** B7 班组的经办人，演练「原值班员 → 接班人」两人同时在线的场景。 */
export const HANDOVER_USERS = [
  { name: '周岭', role: '原值班员' as const, teamNo: 'B7' },
  { name: '高夜', role: '接班人' as const, teamNo: 'B7' },
]

export type HandoverState = {
  cards: HandoverCard[]
}

function seedCards(): HandoverCard[] {
  const base = '2026-12-06T20:1'
  return [
    {
      id: 1,
      callNo: 'C21',
      teamNo: 'B7',
      originHandler: '周岭',
      calledAt: `${base}0:00.000Z`,
      status: '待应答',
      owner: null,
      notes: [],
      claims: [],
      commId: 101,
      createdAt: `${base}0:00.000Z`,
      updatedAt: `${base}0:00.000Z`,
    },
    {
      id: 2,
      callNo: 'C22',
      teamNo: 'B7',
      originHandler: '周岭',
      calledAt: `${base}5:00.000Z`,
      status: '待应答',
      owner: null,
      notes: [],
      claims: [],
      commId: 102,
      createdAt: `${base}5:00.000Z`,
      updatedAt: `${base}5:00.000Z`,
    },
  ]
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function hasStorage(): boolean {
  return typeof window !== 'undefined' && Boolean(window.localStorage)
}

function readState(): HandoverState {
  const fallback: HandoverState = { cards: seedCards() }
  if (!hasStorage()) return fallback
  const raw = window.localStorage.getItem(STORAGE_KEY)
  if (!raw) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
  try {
    const parsed = JSON.parse(raw) as HandoverState
    if (!Array.isArray(parsed.cards)) return fallback
    return parsed
  } catch {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
}

let cache: HandoverState | null = null

export function handoverState(): HandoverState {
  if (cache === null) cache = readState()
  return cache
}

export function listCards(): HandoverCard[] {
  return handoverState().cards
}

export function saveCards(cards: HandoverCard[]): HandoverCard[] {
  const next = clone(cards)
  cache = { cards: next }
  if (hasStorage()) window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ cards: next }))
  return next
}

export function getCard(id: number): HandoverCard | undefined {
  return listCards().find((card) => card.id === id)
}

export function getCardByCallNo(callNo: string): HandoverCard | undefined {
  return listCards().find((card) => card.callNo === callNo)
}

export function currentUser(): string {
  if (hasStorage()) {
    const saved = window.localStorage.getItem(USER_KEY)
    if (saved) return saved
  }
  // 夜班长戴手套领任务：默认以接班人「高夜」进入。
  return HANDOVER_USERS[1].name
}

export function setCurrentUser(name: string): void {
  if (hasStorage()) window.localStorage.setItem(USER_KEY, name)
}

/** 手机重新进入还能看到原本选中的卡片。 */
export function saveSelectedCardId(id: number | null): void {
  if (!hasStorage()) return
  if (id == null) window.localStorage.removeItem(SELECTED_KEY)
  else window.localStorage.setItem(SELECTED_KEY, String(id))
}

export function loadSelectedCardId(): number | null {
  if (!hasStorage()) return null
  const raw = window.localStorage.getItem(SELECTED_KEY)
  const id = Number(raw)
  return Number.isFinite(id) && raw ? id : null
}

export function resetHandover(): HandoverCard[] {
  cache = null
  if (hasStorage()) {
    window.localStorage.removeItem(USER_KEY)
    window.localStorage.removeItem(SELECTED_KEY)
  }
  return saveCards(seedCards())
}

export function touchStamp(): string {
  return nowText()
}
