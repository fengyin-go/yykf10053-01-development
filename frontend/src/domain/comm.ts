import type { EntryRow } from '@/data/types'

export const MODULE = 'comm'
export const ENTITY = '通讯'
export const NAME = '通讯记录'
export const OPERATION_TERM = "通讯确认"
export const FIELDS = ["通讯编号", "通讯时间", "通话对象", "通话摘要", "负责人", "附注"]
export const REQUIRED_FIELDS = ["通讯编号", "通讯时间", "通话对象"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"通讯确认": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

export function validate(values: Record<string, string>): string[] {
  return REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
}

export function actionTarget(action: string): string | undefined {
  return ACTION_RULES[action]
}

export function domainSnapshot(rows: EntryRow[]) {
  return {
    module: MODULE,
    entity: ENTITY,
    artifact: `${ENTITY}状态记录`,
    count: rows.length,
    abnormal: rows.filter((row) => row.abnormal).length,
    byStatus: Object.fromEntries(
      STATUS_ORDER.map((status) => [status, rows.filter((row) => row.status === status).length]),
    ),
  }
}
