<template>
  <section class="comm-handover-panel" data-testid="comm-handover-panel">
    <header class="panel-head">
      <h3>在途交接接续 · 通讯记录办理</h3>
      <button type="button" class="btn ghost big-touch" data-testid="back-to-handover" @click="back">
        返回交班视图
      </button>
    </header>

    <div v-if="!card" class="panel-empty" data-testid="panel-empty">
      呼叫号 {{ callNo }} 没有对应的交班待应答卡。已完成的呼叫不再派为新待办，可在交班视图回查。
    </div>

    <article v-else class="panel-card" :data-testid="`panel-card-${card.callNo}`">
      <div class="panel-meta">
        <span class="call-no">{{ card.callNo }}</span>
        <span class="card-status" data-testid="panel-status">{{ statusLabel }}</span>
        <span class="eligibility-badge" data-testid="panel-eligibility">
          我的办理资格：{{ eligibilityLabel }}
        </span>
      </div>
      <dl class="card-meta">
        <div><dt>原呼叫号</dt><dd>{{ card.callNo }}</dd></div>
        <div><dt>原经办人</dt><dd>{{ card.originHandler }}</dd></div>
        <div><dt>当前持有人</dt><dd data-testid="panel-owner">{{ card.owner ?? '待领取' }}</dd></div>
      </dl>

      <p v-if="answer" class="card-answer" data-testid="panel-answer">
        <span class="answer-tag">有效应答 · {{ answer.author }}（{{ answer.role }}）</span>{{ answer.text }}
      </p>
      <p v-else class="card-answer empty">尚无有效应答</p>

      <ul v-if="card.notes.length" class="note-list">
        <li v-for="note in card.notes" :key="note.id" :class="{ adopted: note.adopted }">
          <strong>{{ note.author }}（{{ note.role }}）{{ note.adopted ? '· 有效应答' : '· 补记' }}：</strong>
          {{ note.text }}
        </li>
      </ul>

      <div v-if="card.status !== '已完成'" class="panel-actions">
        <button
          v-if="!claimedByMe"
          type="button"
          class="btn primary big-touch"
          data-testid="panel-claim"
          @click="onClaim"
        >
          领取该联络
        </button>

        <template v-else>
          <div v-if="!answer" class="reply-box">
            <textarea
              v-model="answerDraft"
              class="reply-input"
              rows="2"
              data-testid="panel-answer-text"
              placeholder="在此继续提交接续回话"
            ></textarea>
            <button
              type="button"
              class="btn primary big-touch"
              :disabled="!answerDraft.trim()"
              data-testid="panel-submit-answer"
              @click="onSubmit(true)"
            >
              提交有效应答
            </button>
          </div>

          <div v-else class="answer-decision">
            <p class="decision-hint">
              原回话已受理、等待回执确认。请明确「接受原应答」沿用其内容，或仅补充原回话；
              两人同时提交时本呼叫只保留一次有效应答。
            </p>
            <div class="decision-buttons">
              <button type="button" class="btn big-touch" data-testid="panel-accept" @click="onAccept">
                接受原应答
              </button>
              <button
                v-if="canConfirm"
                type="button"
                class="btn primary big-touch"
                data-testid="panel-confirm"
                @click="onConfirm"
              >
                回执确认办结
              </button>
              <p v-else class="decision-hint" data-testid="panel-confirm-hint">
                本回话由 {{ answer?.author }} 受理，等待其回执确认；你可保存现场补记。
              </p>
            </div>
          </div>

          <div class="reply-box supplement">
            <textarea
              v-model="supplementDraft"
              class="reply-input"
              rows="2"
              data-testid="panel-supplement-text"
              placeholder="现场补记 / 补充原回话"
            ></textarea>
            <button
              type="button"
              class="btn big-touch"
              :disabled="!supplementDraft.trim()"
              data-testid="panel-submit-supplement"
              @click="onSubmit(false)"
            >
              保存为原联络补记
            </button>
          </div>
        </template>
      </div>
      <p v-else class="done-text">呼叫已办结，应答结果已回写通讯记录。</p>

      <p class="panel-message" :class="{ 'error-text': !lastOk }" data-testid="panel-message">{{ message }}</p>
    </article>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import {
  acceptAnswer,
  cardByCallNo,
  claim,
  confirm,
  eligibility,
  submitReply,
} from '@/api/handover-service'
import { HANDOVER_USERS, currentUser } from '@/data/handover-store'
import type { HandoverCard } from '@/domain/handover'
import { effectiveAnswer, isAnswering } from '@/domain/handover'

const route = useRoute()
const router = useRouter()
const callNo = String(route.query.call ?? '')
const user = ref(currentUser())
const tick = ref(0)
const message = ref('通讯记录已按交班卡预填呼叫号')
const lastOk = ref(true)
const answerDraft = ref('')
const supplementDraft = ref('')

const role = computed(() => HANDOVER_USERS.find((item) => item.name === user.value)?.role ?? '接班人')
const card = computed<HandoverCard | undefined>(() => {
  // tick 用于动作后强制重读 localStorage
  void tick.value
  return cardByCallNo(callNo)
})
const answer = computed(() => (card.value ? effectiveAnswer(card.value) : undefined))
const claimedByMe = computed(() => Boolean(card.value?.claims.some((item) => item.claimant === user.value)))
const canConfirm = computed(() => answer.value?.author === user.value)
const eligibilityLabel = computed(() => (card.value ? eligibility(card.value, user.value) : '仅可查看'))
const statusLabel = computed(() => {
  if (!card.value) return ''
  if (card.value.status === '已完成') return '已完成'
  return isAnswering(card.value) ? '回话中·待回执' : '待回应'
})

function flash(text: string, ok = true) {
  message.value = text
  lastOk.value = ok
}
function refresh() {
  tick.value += 1
}
function back() {
  router.push('/team/handover')
}
function onClaim() {
  if (!card.value) return
  const result = claim(card.value.id, user.value, role.value)
  flash(result.message, result.ok)
  refresh()
}
function onSubmit(asAnswer: boolean) {
  if (!card.value) return
  const text = asAnswer ? answerDraft.value : supplementDraft.value
  const result = submitReply(card.value.id, user.value, role.value, text, asAnswer)
  flash(result.message, result.ok)
  if (result.ok && asAnswer) answerDraft.value = ''
  if (result.ok && !asAnswer) supplementDraft.value = ''
  refresh()
}
function onAccept() {
  if (!card.value) return
  const result = acceptAnswer(card.value.id, user.value)
  flash(result.message, result.ok)
  refresh()
}
function onConfirm() {
  if (!card.value) return
  const result = confirm(card.value.id, user.value)
  flash(result.message, result.ok)
  refresh()
}
</script>
