import type { CoverageStatus } from '../scenario/model';
import type { ScenarioTimelineAnalysis } from '../scenario/temporalModel';

// Presentation only: do not replace coverage rules, authority or stored enums.
export const SCENARIO_STATUS_ORDER = ['COVERED', 'UNCONFIRMED', 'UNCOVERED', 'UNKNOWN'] as const;
export const SCENARIO_STATUS_COPY: Record<CoverageStatus, string> = {
  COVERED: '已有確認安排', UNCONFIRMED: '等待對方確認',
  UNCOVERED: '尚未找到替代安排', UNKNOWN: '資料不足，需要確認'
};
export const SCENARIO_DATA_LIMIT = '本次分析僅依據目前已記錄的照顧資料，未記錄的需求不代表沒有照顧缺口';
export const CARE_NEED_EDIT_LIMIT = '此入口只能新增照顧情況紀錄，不會修改照顧需求或補齊分析資料，也不會直接改變本次結果';

export function validScenarioStart(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.getUTCFullYear() > 0 && parsed.toISOString().slice(0, 16) === value;
}

export function scenarioDisplayRows(analysis: ScenarioTimelineAnalysis) {
  if (analysis.mode !== 'FINITE_WINDOW') return analysis.coverage.results.map(item => ({ occurrence: null, item }));
  return [...analysis.affected]
    .sort((a, b) => Date.parse(a.occurrence.startsAt) - Date.parse(b.occurrence.startsAt) || a.occurrence.id.localeCompare(b.occurrence.id))
    .map(({ occurrence, coverage }) => ({ occurrence, item: coverage }));
}
