<template>
  <section class="page handover-page" data-testid="handover-page" data-module="handover">
    <header class="page-head">
      <div>
        <h2>班组在途交接与应答接续</h2>
        <p class="page-desc">
          班组 {{ activeTeam }} 的交班待应答卡：默认按待回应、已回应排列；点卡片进通讯记录继续办理。
        </p>
      </div>
      <div class="page-actions">
        <RouterLink class="btn ghost" to="/team">返回出动班组</RouterLink>
        <button class="btn" type="button" data-testid="reset-handover" @click="resetAll">重置演练数据</button>
      </div>
    </header>

    <!-- 经办人切换：原值班员与接班人同时在线，各自只见自己办到一半的回执 -->
    <div class="operator-bar" data-testid="operator-bar">
      <span class="operator-label">当前经办人</span>
      <div class="operator-switch" role="group" aria-label="切换经办人">
        <button
          v-for="member in HANDOVER_USERS"
          :key="member.name"
          type="button"
          class="operator-chip"
          :class="{ active: user === member.name }"
          :data-testid="`user-${member.name}`"
          @click="switchUser(member.name)"
        >
          <strong>{{ member.name }}</strong>
          <span>{{ member.role }}</span>
        </button>
      </div>
      <span class="operator-eligibility" data-testid="operator-role">
        身份：{{ currentRole === '接班人' ? '接班人（可领取待办）' : '原值班员（原呼叫经办人）' }}
      </span>
    </div>

    <div class="stat-row handover-stats">
      <article class="stat-card"><span class="stat-label">待回应</span>
        <strong class="stat-value" data-testid="stat-pending">{{ pendingCards.length }}</strong>
      </article>
      <article class="stat-card"><span class="stat-label">已回应（含确认中）</span>
        <strong class="stat-value" data-testid="stat-answered">{{ answeredCards.length }}</strong>
      </article>
      <article class="stat-card"><span class="stat-label">我的在办回执</span>
        <strong class="stat-value" data-testid="stat-mine">{{ myCards.length }}</strong>
      </article>
    </div>

    <nav class="handover-tabs" role="tablist">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        role="tab"
        class="handover-tab"
        :class="{ active: activeTab === tab.key }"
        :data-testid="`tab-${tab.key}`"
        @click="activeTab = tab.key"
      >
        {{ tab.label }}
      </button>
    </nav>

    <div v-if="activeTab === 'cards'" class="handover-board">
      <section class="card-group" data-testid="group-pending">
        <h3 class="group-title">待回应（{{ pendingCards.length }}）</h3>
        <p v-if="!pendingCards.length" class="group-empty">暂无待回应联络</p>
        <HandoverCardView
          v-for="card in pendingCards"
          :key="card.id"
          :card="card"
          :user="user"
          :selected-id="selectedId"
          @select="selectCard"
          @claim="onClaim"
          @submit="onSubmit"
          @accept="onAccept"
          @confirm="onConfirm"
        />
      </section>

      <section class="card-group" data-testid="group-answered">
        <h3 class="group-title">已回应（{{ answeredCards.length }}）</h3>
        <p v-if="!answeredCards.length" class="group-empty">暂无已回应联络</p>
        <HandoverCardView
          v-for="card in answeredCards"
          :key="card.id"
          :card="card"
          :user="user"
          :selected-id="selectedId"
          @select="selectCard"
          @claim="onClaim"
          @submit="onSubmit"
          @accept="onAccept"
          @confirm="onConfirm"
        />
      </section>
    </div>

    <div v-else-if="activeTab === 'mine'" class="handover-board" data-testid="tab-mine-panel">
      <p class="group-empty" v-if="!myCards.length">
        {{ user }} 还没有领取过联络；领取后锁屏重开仍能在这里看到自己办到一半的回执。
      </p>
      <HandoverCardView
        v-for="card in myCards"
        :key="card.id"
        :card="card"
        :user="user"
        :selected-id="selectedId"
        @select="selectCard"
        @claim="onClaim"
        @submit="onSubmit"
        @accept="onAccept"
        @confirm="onConfirm"
      />
    </div>

    <div v-else class="audit-panel" data-testid="tab-audit-panel">
      <h3 class="group-title">交接回查：原联络号 · 应答人 · 实际采用内容</h3>
      <div class="table-scroll">
        <table class="data-table audit-table">
          <thead>
            <tr>
              <th>原联络号</th><th>班组</th><th>原经办人</th><th>状态</th>
              <th>有效应答人</th><th>实际采用内容</th><th>原联络补记</th><th>领取记录</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in audits" :key="item.callNo" :data-testid="`audit-row-${item.callNo}`">
              <td>{{ item.callNo }}</td>
              <td>{{ item.teamNo }}</td>
              <td>{{ item.originHandler }}</td>
              <td>{{ item.status }}</td>
              <td data-testid="audit-answer-author">{{ item.answerAuthor ?? '—' }}</td>
              <td data-testid="audit-answer-text">{{ item.answerText ?? '—' }}</td>
              <td class="audit-notes">
                <p v-if="!item.supplements.length">—</p>
                <p v-for="(note, idx) in item.supplements" :key="idx" class="audit-note">
                  <strong>{{ note.author }}（{{ note.role }}）：</strong>{{ note.text }}
                </p>
              </td>
              <td class="audit-notes">
                <p v-for="(claim, idx) in item.claims" :key="idx" class="audit-note">
                  {{ claim.claimant }}（{{ claim.role }}）
                </p>
                <span v-if="!item.claims.length">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <footer class="page-foot">
      <span data-testid="handover-message" :class="{ 'error-text': !lastOk }">{{ message }}</span>
      <span>数据保存在本机，锁屏或重开浏览器后领取记录与选中卡片仍保留</span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import {
  acceptAnswer,
  auditOf,
  cardById,
  claim,
  confirm,
  listHandoverCards,
  myReceipts,
  submitReply,
} from '@/api/handover-service'
import {
  HANDOVER_USERS,
  currentUser,
  loadSelectedCardId,
  resetHandover,
  saveSelectedCardId,
  setCurrentUser,
} from '@/data/handover-store'
import type { HandoverCard } from '@/domain/handover'
import { isPendingResponse } from '@/domain/handover'
import HandoverCardView from '@/views/HandoverCardView.vue'

type TabKey = 'cards' | 'mine' | 'audit'
const tabs: { key: TabKey; label: string }[] = [
  { key: 'cards', label: '交班待应答卡' },
  { key: 'mine', label: '我的在办回执' },
  { key: 'audit', label: '交接回查' },
]

const router = useRouter()
const cards = ref<HandoverCard[]>([])
const user = ref(currentUser())
const activeTab = ref<TabKey>('cards')
const selectedId = ref<number | null>(loadSelectedCardId())
const message = ref('在途交接视图已就绪')
const lastOk = ref(true)

const activeTeam = 'B7'
const currentRole = computed(() => HANDOVER_USERS.find((item) => item.name === user.value)?.role ?? '接班人')

function reload() {
  cards.value = listHandoverCards()
  // 后台返回时手指放下的那张卡片不能换成另一笔呼叫：选中 id 失效才清空。
  if (selectedId.value != null && !cardById(selectedId.value)) {
    selectedId.value = null
    saveSelectedCardId(null)
  }
}

onMounted(reload)

// 从通讯记录返回（含锁屏重开、后台切回）：保持原本选中的卡片，不漂移到别的呼叫。
function onVisibility() {
  if (document.visibilityState === 'visible') {
    selectedId.value = loadSelectedCardId()
    reload()
  }
}
onMounted(() => document.addEventListener('visibilitychange', onVisibility))

const pendingCards = computed(() => cards.value.filter(isPendingResponse))
const answeredCards = computed(() => cards.value.filter((card) => !isPendingResponse(card)))
const myCards = computed(() => myReceipts(user.value))
const audits = computed(() => cards.value.map(auditOf))

function flash(text: string, ok = true) {
  message.value = text
  lastOk.value = ok
}

function switchUser(name: string) {
  user.value = name
  setCurrentUser(name)
  reload()
  flash(`已切换为 ${name}（${currentRole.value}）`)
}

function selectCard(card: HandoverCard) {
  // 先固化选中卡片，再跳通讯记录；返回时仍是这一笔呼叫。
  selectedId.value = card.id
  saveSelectedCardId(card.id)
  router.push({ path: '/comm', query: { call: card.callNo, from: 'handover' } })
}

function onClaim(card: HandoverCard) {
  const result = claim(card.id, user.value, currentRole.value)
  flash(result.message, result.ok)
  reload()
}

function onSubmit(payload: { card: HandoverCard; text: string; asAnswer: boolean }) {
  const result = submitReply(payload.card.id, user.value, currentRole.value, payload.text, payload.asAnswer)
  flash(result.message, result.ok)
  reload()
}

function onAccept(card: HandoverCard) {
  const result = acceptAnswer(card.id, user.value)
  flash(result.message, result.ok)
  reload()
}

function onConfirm(card: HandoverCard) {
  const result = confirm(card.id, user.value)
  flash(result.message, result.ok)
  reload()
}

function resetAll() {
  resetHandover()
  user.value = currentUser()
  selectedId.value = null
  reload()
  flash('已重置为初始演练数据（C21、C22 待领取）')
}
</script>
