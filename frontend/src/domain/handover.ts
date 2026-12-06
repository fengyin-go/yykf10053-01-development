import type { EntryRow } from '@/data/types'

/**
 * 班组在途交接与应答接续 —— 纯领域逻辑。
 *
 * 一笔「联络呼叫」在班组交接时生成一张交班待应答卡（HandoverCard）。
 * 卡片不复制业务数据，只记录呼叫号、经办人以及接续过程中的回话、补记和领取回执，
 * 通讯记录（comm）通过呼叫号回写应答结果，保持两边一致。
 *
 * 状态机：
 *   待应答 ──领取(claim)──▶ 接续中（出现有效应答后保持接续中，直到回执确认）
 *   接续中 ──确认回执(confirmReceipt)──▶ 已完成
 *   已完成的呼叫不再派成新的待办。
 */

export const HANDOVER_MODULE = 'handover'
export const CARD_STATUSES = ['待应答', '接续中', '已完成'] as const
export type CardStatus = (typeof CARD_STATUSES)[number]

/** 回话或补记。原值班员的回话与接班人的现场补记都落在这里，可逐条回查。 */
export type HandoverNote = {
  id: number
  /** 提交人（经办人）姓名 */
  author: string
  /** 提交人所属角色 */
  role: '原值班员' | '接班人'
  /** true = 被采纳为本呼叫的有效应答；false = 原联络补记 */
  adopted: boolean
  text: string
  createdAt: string
}

/** 领取回执：谁在什么时候领取过这张卡，重开页面仍可回查自身办理资格。 */
export type HandoverClaim = {
  id: number
  claimant: string
  role: '原值班员' | '接班人'
  at: string
}

export type HandoverCard = {
  id: number
  /** 原呼叫号，对应通讯记录里的通讯编号，如 C21 */
  callNo: string
  /** 班组编号，如 B7 */
  teamNo: string
  /** 原呼叫经办人（原值班员） */
  originHandler: string
  /** 呼入时间 */
  calledAt: string
  status: CardStatus
  /** 当前持有办理权的人；未领取时为 null */
  owner: string | null
  notes: HandoverNote[]
  claims: HandoverClaim[]
  /** 关联的通讯记录条目 id，回写应答结果用 */
  commId: number | null
  createdAt: string
  updatedAt: string
}

export type ActionOutcome = { ok: boolean; message: string }

export type CardResult = { ok: true; message: string; card: HandoverCard }

export type Eligibility =
  | '可领取'
  | '可继续提交有效应答'
  | '可补充原回话'
  | '可确认回执'
  | '仅可查看'

export function nowText(): string {
  return new Date().toISOString()
}

function nextId(items: { id: number }[]): number {
  return items.reduce((max, item) => Math.max(max, item.id), 0) + 1
}

/** 有效应答：被采纳的那条回话；一笔呼叫至多一条。 */
export function effectiveAnswer(card: HandoverCard): HandoverNote | undefined {
  return card.notes.find((note) => note.adopted)
}

/** 原联络补记：未被采纳的所有文字，原值班员、接班人写的都保留。 */
export function supplements(card: HandoverCard): HandoverNote[] {
  return card.notes.filter((note) => !note.adopted)
}

export function isCompleted(card: HandoverCard): boolean {
  return card.status === '已完成'
}

/** 「正在回话」：已有有效应答送达、但还没回执确认。 */
export function isAnswering(card: HandoverCard): boolean {
  return Boolean(effectiveAnswer(card)) && card.status !== '已完成'
}

/** 待回应 = 还没有有效应答；已回应 = 已有有效应答（含接续中与已完成）。 */
export function isPendingResponse(card: HandoverCard): boolean {
  return !effectiveAnswer(card)
}

/**
 * 办理资格。接班人领取迟到、原值班员回话已受理未确认等场景下，
 * 页面据此明确区分「继续提交」还是「只能补充原回话」。
 *
 * 规则：出现有效应答后，应答进入受理待确认阶段——
 * 只有应答作者可以回执确认；其他领取人（含同时在岗的接班人）只能补充原回话，
 * 或显式「接受原应答」，不能再产生第二条有效应答。
 */
export function eligibilityFor(card: HandoverCard, user: string): Eligibility {
  if (card.status === '已完成') return '仅可查看'
  const answer = effectiveAnswer(card)
  const isOwner = card.owner === user
  if (!answer) {
    // 还没有任何有效应答：持有者可以提交有效应答，未领取者先领取。
    return isOwner ? '可继续提交有效应答' : '可领取'
  }
  // 已有受理但未确认的回话：应答作者负责确认，其他人只能补充原回话。
  if (answer.author === user) return '可确认回执'
  return '可补充原回话'
}

/** 已完成的呼叫不再派成新的待办。 */
export function canDispatch(card: HandoverCard): boolean {
  return card.status !== '已完成'
}

/** 同一呼叫号若已存在未完成卡片，不再派新待办；已完成的呼叫同样不再派。 */
export function findOpenCardByCallNo(cards: HandoverCard[], callNo: string): HandoverCard | undefined {
  return cards.find((card) => card.callNo === callNo && canDispatch(card))
}

export function createCard(input: {
  callNo: string
  teamNo: string
  originHandler: string
  calledAt: string
  commId?: number | null
  existing: HandoverCard[]
}): CardResult | ActionOutcome {
  const callNo = input.callNo.trim()
  if (!callNo) return { ok: false, message: '缺少原呼叫号' }
  const duplicated = input.existing.find((card) => card.callNo === callNo)
  if (duplicated) {
    return {
      ok: false,
      message:
        duplicated.status === '已完成'
          ? `呼叫 ${callNo} 已完成，不再派成新的待办`
          : `呼叫 ${callNo} 已有交接待办，不能重复派发`,
    }
  }
  const stamp = nowText()
  const card: HandoverCard = {
    id: nextId(input.existing),
    callNo,
    teamNo: input.teamNo.trim(),
    originHandler: input.originHandler.trim(),
    calledAt: input.calledAt.trim(),
    status: '待应答',
    owner: null,
    notes: [],
    claims: [],
    commId: input.commId ?? null,
    createdAt: stamp,
    updatedAt: stamp,
  }
  return { ok: true, message: `呼叫 ${callNo} 已生成交班待应答卡`, card }
}

/**
 * 领取待办。已被别人领取也允许「迟到领取」——领取本身始终留痕，
 * 但办理资格由 eligibilityFor 决定，不会抢走别人办到一半的回执。
 */
export function claimCard(card: HandoverCard, user: string, role: '原值班员' | '接班人'): HandoverCard {
  const stamp = nowText()
  const already = card.claims.some((claim) => claim.claimant === user)
  const claims = already
    ? card.claims
    : [...card.claims, { id: nextId(card.claims), claimant: user, role, at: stamp }]
  return {
    ...card,
    // 只有无人持有时才接管持有权；已有人办理时不顶替，保证两人各见各的回执。
    owner: card.owner ?? user,
    status: card.status === '待应答' ? '接续中' : card.status,
    claims,
    updatedAt: stamp,
  }
}

export type SubmitInput = {
  card: HandoverCard
  user: string
  role: '原值班员' | '接班人'
  text: string
  /** true=提交/接续有效应答；false=只做原联络补记 */
  asAnswer: boolean
}

/**
 * 提交回话。两人同时提交时一笔呼叫只产生一次有效应答：
 * 第二条有效应答自动降级为补记，原应答保持采用。
 */
export function submitNote(input: SubmitInput): CardResult | ActionOutcome {
  const { card, user, role, asAnswer } = input
  const text = input.text.trim()
  if (!text) return { ok: false, message: '回话内容不能为空' }
  if (card.status === '已完成') return { ok: false, message: `呼叫 ${card.callNo} 已完成，不能再提交回话` }

  const answer = effectiveAnswer(card)
  // 已有有效应答时，任何人再提交都只能作为原联络补记。
  const adopted = asAnswer && !answer
  const stamp = nowText()
  const note: HandoverNote = {
    id: nextId(card.notes),
    author: user,
    role,
    adopted,
    text,
    createdAt: stamp,
  }
  const next: HandoverCard = {
    ...card,
    notes: [...card.notes, note],
    status: '接续中',
    updatedAt: stamp,
  }
  if (asAnswer && answer) {
    return {
      card: next,
      ok: true,
      message: `呼叫 ${card.callNo} 已有有效应答，本次内容已存为原联络补记`,
    }
  }
  return {
    card: next,
    ok: true,
    message: adopted ? `呼叫 ${card.callNo} 的应答已送达，等待回执确认` : `补记已保存到呼叫 ${card.callNo}`,
  }
}

/** 接班人面对「已受理未确认」的原回话时，明确接受原应答（不替换内容）。 */
export function acceptExistingAnswer(card: HandoverCard, user: string): CardResult | ActionOutcome {
  const answer = effectiveAnswer(card)
  if (!answer) return { ok: false, message: `呼叫 ${card.callNo} 还没有可接受的原回话` }
  if (card.status === '已完成') return { ok: false, message: `呼叫 ${card.callNo} 已完成` }
  const stamp = nowText()
  return {
    card: { ...card, owner: card.owner ?? user, updatedAt: stamp },
    ok: true,
    message: `已接受 ${answer.author} 对呼叫 ${card.callNo} 的原应答`,
  }
}

/** 回执确认：应答送达并被确认，呼叫办结。 */
export function confirmReceipt(card: HandoverCard, user: string): CardResult | ActionOutcome {
  const answer = effectiveAnswer(card)
  if (!answer) return { ok: false, message: `呼叫 ${card.callNo} 尚无有效应答，不能回执确认` }
  if (card.status === '已完成') return { ok: false, message: `呼叫 ${card.callNo} 已完成` }
  const stamp = nowText()
  return {
    card: { ...card, status: '已完成', owner: card.owner ?? user, updatedAt: stamp },
    ok: true,
    message: `呼叫 ${card.callNo} 回执已确认，呼叫办结`,
  }
}

/** 交接视图默认排序：待回应在前、已回应在后，组内按呼入时间。 */
export function sortCards(cards: HandoverCard[]): HandoverCard[] {
  return [...cards].sort((a, b) => {
    const pendingGap = Number(isPendingResponse(b)) - Number(isPendingResponse(a))
    if (pendingGap !== 0) return pendingGap
    return a.calledAt.localeCompare(b.calledAt) || a.id - b.id
  })
}

/** 某人办到一半的回执：领取过、且呼叫尚未办结。回到前台只见自己的那部分。 */
export function myOpenReceipts(cards: HandoverCard[], user: string): HandoverCard[] {
  return cards.filter((card) => card.claims.some((claim) => claim.claimant === user) && card.status !== '已完成')
}

/** 把交接应答结果回写到通讯记录条目（不新建通讯，只更新原条目）。 */
export function writeBackToComm(
  rows: EntryRow[],
  card: HandoverCard,
): { rows: EntryRow[]; matched: EntryRow | null } {
  if (card.commId == null) return { rows, matched: null }
  const answer = effectiveAnswer(card)
  const index = rows.findIndex((row) => Number(row.id) === Number(card.commId))
  if (index < 0) return { rows, matched: null }
  const target = rows[index]
  const updated: EntryRow = {
    ...target,
    status: card.status === '已完成' ? '已确认' : '待确认',
    pending: card.status !== '已完成',
    附注: answer ? `有效应答（${answer.author}）：${answer.text}` : '交班待应答，尚未提交回话',
  }
  const next = [...rows]
  next[index] = updated
  return { rows: next, matched: updated }
}
