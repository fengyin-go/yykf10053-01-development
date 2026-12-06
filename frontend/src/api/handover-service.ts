import { listRows, saveRows } from '@/data/local-store'
import {
  getCard as findCard,
  listCards,
  saveCards,
} from '@/data/handover-store'
import {
  acceptExistingAnswer,
  canDispatch,
  claimCard,
  confirmReceipt,
  createCard,
  effectiveAnswer,
  eligibilityFor,
  findOpenCardByCallNo,
  myOpenReceipts,
  sortCards,
  submitNote,
  writeBackToComm,
  type ActionOutcome,
  type Eligibility,
  type HandoverCard,
} from '@/domain/handover'

/** 所有动作落盘后，统一把应答结果回写到通讯记录交班待办。 */
function persist(card: HandoverCard): HandoverCard {
  const cards = listCards().map((item) => (item.id === card.id ? card : item))
  saveCards(cards)
  const commRows = listRows('comm')
  const { rows } = writeBackToComm(commRows, card)
  if (rows !== commRows) saveRows('comm', rows)
  return card
}

export function listHandoverCards(): HandoverCard[] {
  return sortCards(listCards())
}

export function cardById(id: number): HandoverCard | undefined {
  return findCard(id)
}

export function cardByCallNo(callNo: string): HandoverCard | undefined {
  return listCards().find((card) => card.callNo === callNo)
}

export function myReceipts(user: string): HandoverCard[] {
  return sortCards(myOpenReceipts(listCards(), user))
}

export function eligibility(card: HandoverCard, user: string): Eligibility {
  return eligibilityFor(card, user)
}

export function dispatchCard(input: {
  callNo: string
  teamNo: string
  originHandler: string
  calledAt: string
  commId?: number | null
}): ActionOutcome {
  // 已完成（或已有未完成待办）的呼叫不再派成新的待办。
  const open = findOpenCardByCallNo(listCards(), input.callNo.trim())
  if (open) {
    return {
      ok: false,
      message:
        open.status === '已完成'
          ? `呼叫 ${input.callNo} 已完成，不再派成新的待办`
          : `呼叫 ${input.callNo} 已有交接待办`,
    }
  }
  const made = createCard({ ...input, existing: listCards() })
  if (!('card' in made)) return made
  saveCards([...listCards(), made.card])
  return { ok: true, message: `呼叫 ${made.card.callNo} 已派为交班待应答卡` }
}

export function claim(id: number, user: string, role: '原值班员' | '接班人'): ActionOutcome {
  const card = findCard(id)
  if (!card) return { ok: false, message: '没有找到这张交班卡' }
  if (!canDispatch(card)) return { ok: false, message: `呼叫 ${card.callNo} 已完成，无需领取` }
  persist(claimCard(card, user, role))
  const fresh = findCard(id)!
  return { ok: true, message: `已领取呼叫 ${card.callNo}，当前办理资格：${eligibilityFor(fresh, user)}` }
}

export function submitReply(
  id: number,
  user: string,
  role: '原值班员' | '接班人',
  text: string,
  asAnswer: boolean,
): ActionOutcome {
  const card = findCard(id)
  if (!card) return { ok: false, message: '没有找到这张交班卡' }
  // 未领取先补一次领取，保证回话人与领取回执对得上。
  const claimed = card.claims.some((item) => item.claimant === user)
    ? card
    : claimCard(card, user, role)
  const result = submitNote({ card: claimed, user, role, text, asAnswer })
  if (!('card' in result)) return result
  persist(result.card)
  return { ok: true, message: result.message }
}

export function acceptAnswer(id: number, user: string): ActionOutcome {
  const card = findCard(id)
  if (!card) return { ok: false, message: '没有找到这张交班卡' }
  const result = acceptExistingAnswer(card, user)
  if (!('card' in result)) return result
  persist(result.card)
  return { ok: true, message: result.message }
}

export function confirm(id: number, user: string): ActionOutcome {
  const card = findCard(id)
  if (!card) return { ok: false, message: '没有找到这张交班卡' }
  const answer = effectiveAnswer(card)
  // 只有应答作者可以回执确认，接班人可「接受原应答」或补记，但不能替其确认。
  if (answer && answer.author !== user && card.status !== '已完成') {
    return { ok: false, message: `呼叫 ${card.callNo} 的回话由 ${answer.author} 受理，等待其回执确认` }
  }
  const result = confirmReceipt(card, user)
  if (!('card' in result)) return result
  persist(result.card)
  return { ok: true, message: result.message }
}

/** 通讯记录侧回查：一张卡对应的原呼叫号、应答人和实际采用内容。 */
export function auditOf(card: HandoverCard) {
  const answer = effectiveAnswer(card)
  return {
    callNo: card.callNo,
    teamNo: card.teamNo,
    originHandler: card.originHandler,
    status: card.status,
    answerAuthor: answer?.author ?? null,
    answerText: answer?.text ?? null,
    supplements: card.notes
      .filter((note) => !note.adopted)
      .map((note) => ({ author: note.author, role: note.role, text: note.text, at: note.createdAt })),
    claims: card.claims.map((claim) => ({ claimant: claim.claimant, role: claim.role, at: claim.at })),
  }
}
