import type { EntryRow } from '@/data/types'

export const MODULE = 'position'
export const ENTITY = '定位'
export const NAME = '队员定位'
export const OPERATION_TERM = "定位确认"
export const FIELDS = ["定位编号", "队员编号", "经度坐标", "纬度坐标", "负责人", "附注"]
export const REQUIRED_FIELDS = ["定位编号", "队员编号", "经度坐标"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"定位确认": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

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
