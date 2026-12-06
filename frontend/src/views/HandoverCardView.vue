<template>
  <article
    class="handover-card"
    :class="{ selected: selectedId === card.id, answering: answering, done: card.status === '已完成' }"
    :data-testid="`handover-card-${card.callNo}`"
    :data-status="card.status"
    :data-callno="card.callNo"
  >
    <button type="button" class="card-main" :data-testid="`card-open-${card.callNo}`" @click="emit('select', card)">
      <div class="card-top">
        <span class="call-no" data-testid="card-callno">{{ card.callNo }}</span>
        <span class="card-status" :data-testid="`card-status-${card.callNo}`">{{ statusLabel }}</span>
      </div>
      <dl class="card-meta">
        <div><dt>原呼叫号</dt><dd>{{ card.callNo }}</dd></div>
        <div><dt>原经办人</dt><dd data-testid="card-origin-handler">{{ card.originHandler }}</dd></div>
        <div><dt>呼入时间</dt><dd>{{ calledAtLabel }}</dd></div>
        <div><dt>当前持有人</dt><dd data-testid="card-owner">{{ card.owner ?? '待领取' }}</dd></div>
      </dl>
      <p v-if="answer" class="card-answer" data-testid="card-answer">
        <span class="answer-tag">有效应答 · {{ answer.author }}（{{ answer.role }}）</span>
        {{ answer.text }}
      </p>
      <p v-else class="card-answer empty">尚无有效应答，等待接续</p>
      <ul v-if="card.notes.length" class="note-list" data-testid="card-notes">
        <li v-for="note in card.notes" :key="note.id" :class="{ adopted: note.adopted }">
          <strong>{{ note.author }}（{{ note.role }}）{{ note.adopted ? '· 有效应答' : '· 补记' }}：</strong>
          {{ note.text }}
        </li>
      </ul>
      <span class="goto-hint">点卡片进通讯记录继续办理 →</span>
    </button>

    <div class="card-actions" :data-testid="`card-actions-${card.callNo}`">
      <span class="eligibility-badge" :data-testid="`eligibility-${card.callNo}`">
        我的办理资格：{{ eligibilityLabel }}
      </span>

      <button
        v-if="card.status !== '已完成' && !claimedByMe"
        type="button"
        class="btn primary big-touch"
        :data-testid="`claim-${card.callNo}`"
        @click="emit('claim', card)"
      >
        领取该联络
      </button>

      <template v-if="card.status !== '已完成'">
        <!-- 无有效应答：持有者直接接续提交；未持有者只能先领取 -->
        <div v-if="!answer && claimedByMe" class="reply-box" data-testid="reply-box">
          <textarea
            v-model="draft"
            class="reply-input"
            rows="2"
            :data-testid="`reply-text-${card.callNo}`"
            placeholder="填写接续回话，提交后送达并等待回执确认"
          ></textarea>
          <button
            type="button"
            class="btn primary big-touch"
            :disabled="!draft.trim()"
            :data-testid="`submit-answer-${card.callNo}`"
            @click="send(true)"
          >
            提交有效应答
          </button>
        </div>

        <!-- 已有受理未确认的原回话：明确二选一，接受原应答或继续接手 -->
        <div v-if="answer" class="answer-decision" data-testid="answer-decision">
          <p class="decision-hint">
            原回话已受理、等待确认。可「接受原应答」沿用其内容，或继续接手补充；
            一笔呼叫只有一次有效应答，新文字将作为原联络补记保留。
          </p>
          <div class="decision-buttons">
            <button
              v-if="claimedByMe"
              type="button"
              class="btn big-touch"
              :data-testid="`accept-answer-${card.callNo}`"
              @click="emit('accept', card)"
            >
              接受原应答
            </button>
            <button
              v-if="canConfirm"
              type="button"
              class="btn primary big-touch"
              :data-testid="`confirm-${card.callNo}`"
              @click="emit('confirm', card)"
            >
              回执确认办结
            </button>
            <p v-else-if="answer && claimedByMe" class="decision-hint" data-testid="confirm-hint">
              本回话由 {{ answer.author }} 受理，等待其回执确认；你可保存现场补记。
            </p>
          </div>
        </div>

        <!-- 任何在办状态都允许补记：接班人现场补记、迟到说明都可回查 -->
        <div v-if="claimedByMe" class="reply-box supplement">
          <textarea
            v-model="supplementDraft"
            class="reply-input"
            rows="2"
            :data-testid="`supplement-text-${card.callNo}`"
            :placeholder="answer ? '补充原回话（不改有效应答）' : '现场补记（不提交有效应答时使用）'"
          ></textarea>
          <button
            type="button"
            class="btn big-touch"
            :disabled="!supplementDraft.trim()"
            :data-testid="`submit-supplement-${card.callNo}`"
            @click="send(false)"
          >
            保存为原联络补记
          </button>
        </div>
      </template>

      <p v-else class="done-text" data-testid="done-text">该呼叫已办结，不再派为新待办，仅可回查。</p>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import { eligibility } from '@/api/handover-service'
import type { HandoverCard } from '@/domain/handover'
import { effectiveAnswer, isAnswering } from '@/domain/handover'

const props = defineProps<{ card: HandoverCard; user: string; selectedId: number | null }>()
const emit = defineEmits<{
  (e: 'select', card: HandoverCard): void
  (e: 'claim', card: HandoverCard): void
  (e: 'submit', payload: { card: HandoverCard; text: string; asAnswer: boolean }): void
  (e: 'accept', card: HandoverCard): void
  (e: 'confirm', card: HandoverCard): void
}>()

const draft = ref('')
const supplementDraft = ref('')

const answer = computed(() => effectiveAnswer(props.card))
const answering = computed(() => isAnswering(props.card))
const claimedByMe = computed(() => props.card.claims.some((claim) => claim.claimant === props.user))
const canConfirm = computed(() => answer.value?.author === props.user)
const eligibilityLabel = computed(() => eligibility(props.card, props.user))
const calledAtLabel = computed(() => props.card.calledAt.replace('T', ' ').replace('.000Z', ''))
const statusLabel = computed(() => {
  if (props.card.status === '已完成') return '已完成'
  return answering.value ? '回话中·待回执' : '待回应'
})

function send(asAnswer: boolean) {
  const text = asAnswer ? draft.value : supplementDraft.value
  if (!text.trim()) return
  emit('submit', { card: props.card, text, asAnswer })
  if (asAnswer) draft.value = ''
  else supplementDraft.value = ''
}
</script>
