import * as mission from './mission'
import * as team from './team'
import * as casualty from './casualty'
import * as supply from './supply'
import * as triage from './triage'
import * as area from './area'
import * as vital from './vital'
import * as transport from './transport'
import * as hazard from './hazard'
import * as debrief from './debrief'
import * as comm from './comm'
import * as weather from './weather'
import * as drill from './drill'
import * as gear from './gear'
import * as medkit from './medkit'
import * as oxygen from './oxygen'
import * as position from './position'
import * as hydrant from './hydrant'
import * as barrier from './barrier'
import * as report from './report'

const DOMAINS = {
  mission,
  team,
  casualty,
  supply,
  triage,
  area,
  vital,
  transport,
  hazard,
  debrief,
  comm,
  weather,
  drill,
  gear,
  medkit,
  oxygen,
  position,
  hydrant,
  barrier,
  report,
}

export function domainFor(key: string) {
  const domain = DOMAINS[key as keyof typeof DOMAINS]
  if (!domain) throw new Error(`没有登记名为 ${key} 的本地领域模块`)
  return domain
}
