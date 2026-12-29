/**
 * Pure planning/analysis core for dsh-plugin-ddl-coach.
 *
 * No Cordis or DSH imports here so the rules can be unit-tested with plain Node.
 * The public tool layer is lib/index.js.
 */

const TYPE_LABELS = {
  paper: '论文 / 报告',
  code: '编程 / 项目',
  exam: '考试复习',
  presentation: '展示 / 汇报',
  general: '综合任务'
};

const GOAL_TYPES = {
  exam: { label: '考试复习', baseHours: 24 },
  project: { label: '项目交付', baseHours: 36 },
  paper: { label: '论文 / 报告', baseHours: 28 },
  presentation: { label: '展示 / 汇报', baseHours: 18 },
  general: { label: '其他目标', baseHours: 20 }
};

const GOAL_SCOPES = {
  small: { label: '小规模', factor: 0.7 },
  medium: { label: '中等规模', factor: 1 },
  large: { label: '大规模', factor: 1.35 }
};

const PERIODS = [
  { key: 'dawn', label: '清晨', start: 0, end: 9 * 60 },
  { key: 'morning', label: '上午', start: 9 * 60, end: 12 * 60 },
  { key: 'noon', label: '午间', start: 12 * 60, end: 14 * 60 },
  { key: 'afternoon', label: '下午', start: 14 * 60, end: 18 * 60 },
  { key: 'evening', label: '晚间', start: 18 * 60, end: 21 * 60 },
  { key: 'night', label: '深夜', start: 21 * 60, end: 24 * 60 }
];

const TASK_TEMPLATES = {
  paper: [
    ['拆解题目与评分点', '研究与定义', 'low', 25, 'fragment', [], '列出 3 个必须拿到的评分点，标出仍不明确的要求。'],
    ['建立资料池，筛选可用来源', '研究', 'medium', 40, 'deep', [0], '至少 4 个来源入库，每个摘录 2 条可用的论据。'],
    ['搭一页论证骨架', '结构', 'medium', 40, 'deep', [1], '引言—论点—案例—结论齐全，每段只写一句主旨。'],
    ['完成初稿上半（引言 + 第一论点）', '产出', 'high', 50, 'deep', [2], '约 800 字，核心论点有出处。'],
    ['完成初稿下半（第二论点 + 结论）', '产出', 'high', 45, 'deep', [3], '形成完整初稿，结论回应题目。'],
    ['统一引文与格式自查', '质检', 'low', 30, 'fragment', [1], '引文格式统一，页码与标题符合要求。'],
    ['返工检查与提交压测', '提交', 'low', 25, 'fragment', [4, 5], '对照评分表逐项打勾，能正常打开。']
  ],
  code: [
    ['写清验收条件与最小边界', '定义', 'low', 25, 'fragment', [], '三句话写清输入、输出和完成判定。'],
    ['搭起可运行骨架', '搭建', 'high', 50, 'deep', [0], '本地跑通最小流程。'],
    ['实现主流程核心功能', '实现', 'high', 60, 'deep', [1], '最小闭环可用，核心路径无阻塞错误。'],
    ['补边界情况与错误提示', '实现', 'medium', 40, 'deep', [2], '至少测试 3 个异常输入。'],
    ['写 3 条可复现测试', '质检', 'medium', 30, 'deep', [3], '测试可以一键运行。'],
    ['README 与提交材料打包', '提交', 'low', 25, 'fragment', [4], '启动方式、功能、已知限制写清楚。']
  ],
  presentation: [
    ['定展示主线和分工', '定义', 'low', 20, 'fragment', [], '一句话写出观众应记住什么。'],
    ['收集案例与图片素材', '研究', 'low', 30, 'fragment', [0], '每个核心观点至少一个例子。'],
    ['搭 10 页 PPT 骨架', '结构', 'medium', 40, 'deep', [0], '每页只承担一个信息任务。'],
    ['写完讲稿与提示卡', '产出', 'high', 45, 'deep', [2], '全文可在规定时间内讲完。'],
    ['计时演练并删减', '质检', 'medium', 30, 'deep', [3], '完整走场至少一次，时长误差小于 30 秒。'],
    ['导出备份与设备检查', '提交', 'low', 20, 'fragment', [4], '本地与云端各一份，在展示设备上打开。']
  ],
  exam: [
    ['整理考纲与题型清单', '定义', 'low', 25, 'fragment', [], '列出章节、题型和分值，标出最不熟的两块。'],
    ['做一版章节知识卡片', '研究', 'medium', 45, 'deep', [0], '每章一张 A4，公式与定义无缺漏。'],
    ['刷第一轮典型题', '练习', 'high', 50, 'deep', [1], '每类题型至少 2 题，标出卡住步骤。'],
    ['整理错题与易混点', '质检', 'high', 40, 'deep', [2], '每道错题写下错因和下回判断线索。'],
    ['限时模拟一次', '模考', 'high', 60, 'deep', [3], '按考试时长独立完成并记录时间。'],
    ['做一页考前速记单', '提交', 'low', 25, 'fragment', [4], '只留最容易忘的 10 个点。']
  ],
  general: [
    ['拆清交付标准与边界', '定义', 'low', 20, 'fragment', [], '用 3 条标准说明什么算完成。'],
    ['准备所需材料与信息', '准备', 'medium', 35, 'deep', [0], '输入材料到位，缺失项有替代方案。'],
    ['完成核心产出初版', '产出', 'high', 50, 'deep', [1], '形成可以给人看的初版。'],
    ['自查一次并修改', '质检', 'medium', 35, 'deep', [2], '对照交付标准逐项检查。'],
    ['打包提交并留底', '提交', 'low', 15, 'fragment', [3], '在截止前提交并保留本地副本。']
  ]
};

const GOAL_PHASE_TEMPLATES = {
  exam: [
    ['盘点考点与薄弱模块', '先把不会的找出来', .12, ['按章节列出题型与分值', '标出最不熟悉的两块内容', '建立第一版复习清单'], '薄弱点清单'],
    ['建立知识地图', '把散点连成结构', .2, ['整理章节框架与核心概念', '补齐公式、定义和例子', '做一页知识地图'], '知识地图 / 速记卡'],
    ['第一轮系统复习', '覆盖全部考点', .28, ['按知识地图逐章过一遍', '每章完成 2 道典型题', '记录卡壳位置'], '第一轮复习笔记'],
    ['刷题与错题回收', '把失分点变成得分点', .24, ['完成两套专项练习', '整理错题与易混点', '回到知识地图补洞'], '错题本 + 补洞记录'],
    ['限时模拟与考前速记', '在真实节奏下走一遍', .16, ['完成一次限时模拟', '按得分结构复盘', '制作考前最后一页'], '模拟成绩 + 考前速记单']
  ],
  project: [
    ['定义验收与边界', '先写清楚怎样算完成', .12, ['列出最小验收条件', '确认技术栈和依赖', '划掉本期不做的功能'], '验收清单 / 范围说明'],
    ['搭骨架，跑通最小闭环', '让项目先动起来', .22, ['建立目录和启动脚本', '跑通一条最小链路', '记录已知风险'], '可运行骨架'],
    ['完成核心功能', '把主路径做扎实', .3, ['实现主流程', '每日保留可运行版本', '单独记录阻塞问题'], '核心功能闭环'],
    ['补边界、测试与打磨', '把“能跑”变成“可用”', .22, ['覆盖异常和边界输入', '补齐错误提示', '完成回归测试'], '测试记录 / 稳定版本'],
    ['交付材料与演示', '让完成被看见', .14, ['写 README 与启动说明', '准备演示脚本', '打包并最终验证'], '交付包 + 演示稿']
  ],
  paper: [
    ['定题、拆要求与资料池', '先确认评分点在问什么', .14, ['整理评分标准与必答问题', '建立来源清单', '摘录可使用的证据'], '资料池 / 题目边界'],
    ['搭一页论证骨架', '先做结构，不写长句', .18, ['写出中心论点', '安排每段功能', '标出仍需补证据的位置'], '一页提纲'],
    ['完成完整初稿', '允许粗糙，但必须完整', .34, ['按提纲逐段写作', '引文与案例同步插入', '先不纠结措辞'], '完整初稿'],
    ['修订论证与压缩冗词', '从“写完”到“说清”', .22, ['检查论点是否有证据', '压缩重复表达', '统一术语和格式'], '修订稿'],
    ['格式、引文与提交压测', '消除低级扣分', .12, ['核对引用格式', '检查文件名与页数', '导出后实际打开'], '最终提交文件']
  ],
  presentation: [
    ['定主线与观众记忆点', '一句话说清要讲什么', .16, ['写出核心信息', '确定开场和收尾', '按时间做内容取舍'], '展示主线'],
    ['素材与结构', '让每页只做一件事', .24, ['收集案例与图片', '搭 10 页结构', '完成第一轮视觉草稿'], 'PPT 骨架'],
    ['讲稿与页面打磨', '把书面语改成口头表达', .3, ['完成逐页提示卡', '统一视觉层级', '删掉不需要读的字'], '完整初稿'],
    ['计时演练与提交', '在真实设备上走场', .3, ['至少完整演练两次', '按目标时长删减', '导出备份并检查设备'], '最终 PPT + 讲稿']
  ],
  general: [
    ['定义交付物与验收标准', '先定义完成', .15, ['写清交付物', '列出验收条件', '确认不做什么'], '目标说明'],
    ['准备材料与关键依赖', '让开始变容易', .2, ['收集必要材料', '确认依赖和工具', '排出第一周动作'], '材料清单'],
    ['完成核心产出', '做出可以被看见的版本', .4, ['完成主体内容', '每两天留下一次版本', '记录未解决项'], '可审阅初版'],
    ['检查、修订与交付', '收尾也算工作量', .25, ['对照验收清单检查', '完成一轮修改', '打包提交并留底'], '最终交付物']
  ]
};

const DEFAULT_PROFILE = {
  focusMinutes: 50,
  dailyLimit: 4,
  unavailable: [],
  highEnergy: [
    { days: [1, 2, 3, 4, 5], start: '09:00', end: '11:30' },
    { days: [1, 2, 3, 4, 5], start: '14:00', end: '17:00' },
    { days: [1, 2, 3, 4, 5], start: '20:00', end: '22:30' },
    { days: [6, 7], start: '09:30', end: '12:00' },
    { days: [6, 7], start: '14:00', end: '17:00' }
  ]
};

// ---------------------------------------------------------------------------
// Generic helpers
// ---------------------------------------------------------------------------
const pad2 = (value) => String(value).padStart(2, '0');
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const sum = (values) => values.reduce((total, value) => total + Number(value || 0), 0);
const round1 = (value) => Math.round(Number(value || 0) * 10) / 10;

function dateKey(date) {
  const value = new Date(date);
  return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}`;
}

function parseDateKey(key) {
  if (!key) return null;
  const match = String(key).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, 0, 0, 0);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseDateInput(value, endOfDay = false) {
  if (!value) return null;
  const text = String(value).trim();
  let date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    date = parseDateKey(text);
    if (date && endOfDay) date.setHours(23, 59, 59, 999);
  } else {
    date = new Date(text);
  }
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

function startOfDay(date) {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  return value;
}

function addDays(date, days) {
  const value = new Date(date);
  value.setDate(value.getDate() + days);
  return value;
}

function addMinutes(date, minutes) {
  return new Date(new Date(date).getTime() + minutes * 60000);
}

function isoWeekday(date) {
  const day = new Date(date).getDay();
  return day === 0 ? 7 : day;
}

function startOfWeek(date) {
  return addDays(startOfDay(date), -(isoWeekday(date) - 1));
}

function minutesFromHHMM(value) {
  if (!value) return null;
  const match = String(value).match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function hhmmFromMinutes(minutes) {
  const normalized = clamp(Math.round(minutes), 0, 23 * 60 + 59);
  return `${pad2(Math.floor(normalized / 60))}:${pad2(normalized % 60)}`;
}

function combineDateAndMinutes(date, minutes) {
  const value = startOfDay(date);
  value.setMinutes(clamp(Math.round(minutes), 0, 23 * 60 + 59));
  return value;
}

function diffDays(from, to) {
  const start = startOfDay(from).getTime();
  const end = startOfDay(to).getTime();
  return Math.max(0, Math.round((end - start) / 86400000));
}

function detectTaskType(name = '', description = '') {
  const text = `${name} ${description}`.toLowerCase();
  if (/论文|报告|综述|文献|写作|paper|essay|report/.test(text)) return 'paper';
  if (/编程|代码|项目|开发|程序|网页|数据集|爬虫|code|project|build/.test(text)) return 'code';
  if (/复习|考试|期末|期中|quiz|exam|test/.test(text)) return 'exam';
  if (/展示|汇报|pre|ppt|演讲|presentation|demo/.test(text)) return 'presentation';
  return 'general';
}

function getPeriod(start) {
  const minutes = minutesFromHHMM(start);
  if (minutes == null) return PERIODS[3];
  return PERIODS.find((period) => minutes >= period.start && minutes < period.end) || PERIODS[5];
}

function stripFence(value) {
  const text = String(value).trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) return fence[1].trim();
  if (text.startsWith('{') || text.startsWith('[')) return text;
  const firstObject = text.indexOf('{');
  const firstArray = text.indexOf('[');
  const first = firstObject < 0 ? firstArray : firstArray < 0 ? firstObject : Math.min(firstObject, firstArray);
  if (first > 0) {
    const lastObject = text.lastIndexOf('}');
    const lastArray = text.lastIndexOf(']');
    const last = Math.max(lastObject, lastArray);
    if (last > first) return text.slice(first, last + 1);
  }
  return text;
}

export function parseJsonArg(value, label = 'JSON') {
  if (value == null || value === '') return null;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(stripFence(value));
  } catch (error) {
    throw new Error(`${label} 不是合法 JSON：${error.message}`);
  }
}

function normalizeTaskType(value, name = '', description = '') {
  if (value && TYPE_LABELS[value]) return value;
  const detected = detectTaskType(name, description);
  if (value === 'project') return 'code';
  return detected;
}

function normalizeBehaviorRecord(raw = {}) {
  const taskName = raw.taskName || raw.task_name || raw.name || '未命名任务';
  const estimateMinutes = Math.max(1, Math.round(Number(raw.estimateMinutes ?? raw.estimatedMinutes ?? raw.estimated ?? raw.estimate ?? 0) || 0));
  const actualMinutes = Math.max(1, Math.round(Number(raw.actualMinutes ?? raw.actual_minutes ?? raw.actual ?? 0) || estimateMinutes));
  const plannedDate = raw.plannedDate || raw.planned_date || dateKey(raw.completedAt || raw.completed_at || new Date());
  const plannedStart = raw.plannedStart || raw.planned_start || raw.start || '09:00';
  const completedAtRaw = raw.completedAt || raw.completed_at || raw.finishedAt || raw.finished_at;
  const completedAt = completedAtRaw ? new Date(completedAtRaw) : combineDateAndMinutes(parseDateKey(plannedDate) || new Date(), minutesFromHHMM(plannedStart) + actualMinutes);
  const safeCompleted = Number.isNaN(completedAt.getTime()) ? new Date() : completedAt;
  const plannedEndRaw = raw.plannedEnd || raw.planned_end || raw.end;
  const plannedEnd = plannedEndRaw
    ? (String(plannedEndRaw).includes('T') ? new Date(plannedEndRaw) : combineDateAndMinutes(parseDateKey(plannedDate) || safeCompleted, minutesFromHHMM(plannedEndRaw) || 0))
    : combineDateAndMinutes(parseDateKey(plannedDate) || safeCompleted, (minutesFromHHMM(plannedStart) || 9 * 60) + estimateMinutes);
  const wasOverdue = raw.wasOverdue === true || raw.overdue === true || raw.late === true || raw.isOverdue === true;
  const pressureValue = raw.pressureScore ?? raw.pressure_score ?? raw.pressure ?? null;
  const week = raw.weekKey || raw.week_key || dateKey(startOfWeek(plannedDate));
  return {
    id: raw.id || `record-${taskName}-${plannedDate}-${actualMinutes}`,
    source: raw.source || 'plugin-input',
    taskId: raw.taskId || raw.task_id || null,
    subtaskId: raw.subtaskId || raw.subtask_id || null,
    taskName,
    subtaskName: raw.subtaskName || raw.subtask_name || '',
    course: raw.course || '综合任务',
    taskType: normalizeTaskType(raw.taskType || raw.task_type || raw.type, taskName, raw.subtaskName || ''),
    priority: raw.priority || 'medium',
    estimateMinutes,
    actualMinutes,
    plannedDate,
    plannedStart,
    plannedEnd: (plannedEnd instanceof Date && !Number.isNaN(plannedEnd.getTime())) ? plannedEnd.toISOString() : null,
    completedAt: safeCompleted.toISOString(),
    wasOverdue,
    pressureScore: pressureValue == null ? null : clamp(Number(pressureValue) || 0, 0, 100),
    periodKey: getPeriod(plannedStart).key,
    weekKey: week,
    createdAt: raw.createdAt || raw.created_at || safeCompleted.toISOString()
  };
}

function recordsFromTasks(tasks = []) {
  const records = [];
  tasks.forEach((task) => {
    const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
    subtasks.filter((subtask) => subtask && subtask.status === 'done').forEach((subtask) => {
      const completedAt = subtask.completedAt || subtask.completed_at || null;
      if (!completedAt) return;
      const estimated = subtask.estimated || subtask.estimatedMinutes || subtask.minutes || 1;
      const actual = subtask.actualMinutes || subtask.actual_minutes || estimated;
      const plannedDate = subtask.planDate || subtask.plan_date || dateKey(completedAt);
      const start = subtask.start || '09:00';
      const end = subtask.end || hhmmFromMinutes((minutesFromHHMM(start) || 540) + Number(estimated || 0));
      const plannedEnd = combineDateAndMinutes(parseDateKey(plannedDate) || new Date(completedAt), minutesFromHHMM(end) || 0);
      records.push(normalizeBehaviorRecord({
        id: `task-${task.id || task.name}-${subtask.id || subtask.name}`,
        source: 'task-history',
        taskId: task.id || null,
        subtaskId: subtask.id || null,
        taskName: task.name || '未命名任务',
        subtaskName: subtask.name || '',
        course: task.course || '综合任务',
        taskType: task.type,
        priority: task.priority,
        estimateMinutes: estimated,
        actualMinutes: actual,
        plannedDate,
        plannedStart: start,
        plannedEnd: end,
        completedAt,
        wasOverdue: new Date(completedAt) > plannedEnd,
        pressureScore: subtask.pressureScore ?? null,
        weekKey: dateKey(startOfWeek(plannedDate)),
        createdAt: completedAt
      }));
    });
  });
  return records;
}

function mergeRecords(...groups) {
  const map = new Map();
  groups.flat().filter(Boolean).forEach((record) => {
    const normalized = normalizeBehaviorRecord(record);
    map.set(normalized.id, normalized);
  });
  return Array.from(map.values());
}

/**
 * Accepts a full web export, a behavior history array, or separate history/profile strings.
 */
export function extractStudyContext({ bundleJson, historyJson, profileJson } = {}) {
  const bundle = parseJsonArg(bundleJson, 'bundle_json');
  const history = parseJsonArg(historyJson, 'history_json');
  const explicitProfile = parseJsonArg(profileJson, 'profile_json');
  let tasks = [];
  let profile = explicitProfile && typeof explicitProfile === 'object' ? explicitProfile : DEFAULT_PROFILE;
  let records = [];

  const bundleObject = bundle && !Array.isArray(bundle) && typeof bundle === 'object' ? bundle : null;
  const historyObject = history && !Array.isArray(history) && typeof history === 'object' ? history : null;
  if (bundleObject) {
    if (Array.isArray(bundleObject.tasks)) tasks = bundleObject.tasks;
    if (!profile || profile === DEFAULT_PROFILE) profile = bundleObject.profile || profile;
    if (Array.isArray(bundleObject.behaviorLog)) records.push(...bundleObject.behaviorLog);
    if (Array.isArray(bundleObject.history)) records.push(...bundleObject.history);
    if (Array.isArray(bundleObject.behaviorRecords)) records.push(...bundleObject.behaviorRecords);
    if (!records.length && tasks.length) records.push(...recordsFromTasks(tasks));
  } else if (Array.isArray(bundle)) {
    records.push(...bundle);
  }
  if (historyObject) {
    if (Array.isArray(historyObject.tasks) && !tasks.length) tasks = historyObject.tasks;
    if (historyObject.profile && (!profile || profile === DEFAULT_PROFILE)) profile = historyObject.profile;
    records.push(...(Array.isArray(historyObject.behaviorLog) ? historyObject.behaviorLog
      : Array.isArray(historyObject.history) ? historyObject.history
        : Array.isArray(historyObject.records) ? historyObject.records : []));
    if (!records.length && tasks.length) records.push(...recordsFromTasks(tasks));
  } else if (Array.isArray(history)) {
    records.push(...history);
  }
  return {
    profile: { ...DEFAULT_PROFILE, ...(profile || {}) },
    tasks,
    records: mergeRecords(records)
  };
}

// ---------------------------------------------------------------------------
// Behavior analysis
// ---------------------------------------------------------------------------
export function analyzeBehavior(records = [], { weeks = 8, now = new Date() } = {}) {
  const safeWeeks = clamp(Number(weeks) || 8, 1, 52);
  const cutoff = addDays(startOfDay(now), -safeWeeks * 7);
  const normalized = records
    .map((record) => normalizeBehaviorRecord(record))
    .filter((record) => new Date(record.completedAt) >= cutoff || (parseDateKey(record.plannedDate) || new Date(0)) >= cutoff)
    .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
  const total = normalized.length;
  if (!total) {
    return {
      windowWeeks: safeWeeks,
      totalRecords: 0,
      overview: { totalEstimated: 0, totalActual: 0, ratio: 1, deviationPct: 0, delayRate: 0, onTimeRate: 0, accuracy: 0 },
      byType: [],
      periods: [],
      pressureWeeks: [],
      highPressureWeeks: [],
      profile: {
        archetype: '数据不足',
        summary: '没有找到可分析的历史记录。请先导入 DDL 不爆炸导出的完整 JSON，或传入行为记录数组。',
        tags: ['样本不足'],
        strengths: [],
        risks: [],
        recommendation: '完成任务时记录实际用时，再让插件重新分析。',
        bestWindow: '未形成',
        worstWindow: '未形成',
        topDelayedType: '未形成'
      },
      insights: [],
      recommendations: [],
      dataWindow: { start: null, end: null }
    };
  }

  const totalEstimated = sum(normalized.map((record) => record.estimateMinutes));
  const totalActual = sum(normalized.map((record) => record.actualMinutes));
  const ratio = totalEstimated ? totalActual / totalEstimated : 1;
  const lateCount = normalized.filter((record) => record.wasOverdue).length;
  const delayRate = lateCount / total;
  const withinTolerance = normalized.filter((record) => Math.abs(record.actualMinutes - record.estimateMinutes) / Math.max(1, record.estimateMinutes) <= .15).length;
  const accuracy = Math.round((withinTolerance / total) * 100);
  const completedTimes = normalized.map((record) => new Date(record.completedAt)).filter((date) => !Number.isNaN(date.getTime()));
  const dataWindow = {
    start: dateKey(new Date(Math.min(...completedTimes.map((date) => date.getTime())))),
    end: dateKey(new Date(Math.max(...completedTimes.map((date) => date.getTime()))))
  };

  const typeGroups = new Map();
  normalized.forEach((record) => {
    if (!typeGroups.has(record.taskType)) typeGroups.set(record.taskType, { type: record.taskType, count: 0, estimated: 0, actual: 0, lateCount: 0 });
    const item = typeGroups.get(record.taskType);
    item.count += 1;
    item.estimated += record.estimateMinutes;
    item.actual += record.actualMinutes;
    if (record.wasOverdue) item.lateCount += 1;
  });
  const byType = Array.from(typeGroups.values()).map((item) => {
    const itemRatio = item.estimated ? item.actual / item.estimated : 1;
    return {
      ...item,
      label: TYPE_LABELS[item.type] || '综合任务',
      ratio: round1(itemRatio * 100) / 100,
      overrunPct: Math.round((itemRatio - 1) * 100),
      delayRate: Math.round((item.lateCount / Math.max(1, item.count)) * 100),
      avgMinutes: Math.round(item.actual / Math.max(1, item.count))
    };
  }).sort((a, b) => b.overrunPct - a.overrunPct);

  const periodGroups = new Map(PERIODS.map((period) => [period.key, {
    key: period.key,
    label: period.label,
    count: 0,
    estimated: 0,
    actual: 0,
    lateCount: 0
  }]));
  normalized.forEach((record) => {
    const period = periodGroups.get(record.periodKey) || periodGroups.get('afternoon');
    period.count += 1;
    period.estimated += record.estimateMinutes;
    period.actual += record.actualMinutes;
    if (record.wasOverdue) period.lateCount += 1;
  });
  const periods = Array.from(periodGroups.values()).map((period) => {
    const periodRatio = period.estimated ? period.actual / period.estimated : 1;
    return {
      ...period,
      ratio: round1(periodRatio * 100) / 100,
      overrunPct: Math.round((periodRatio - 1) * 100),
      delayRate: Math.round((period.lateCount / Math.max(1, period.count)) * 100)
    };
  });

  const weekGroups = new Map();
  normalized.forEach((record) => {
    const key = record.weekKey || dateKey(startOfWeek(record.plannedDate));
    if (!weekGroups.has(key)) weekGroups.set(key, { key, records: [], pressureSamples: [], lateCount: 0, actualMinutes: 0 });
    const week = weekGroups.get(key);
    week.records.push(record);
    if (record.pressureScore != null) week.pressureSamples.push(record.pressureScore);
    if (record.wasOverdue) week.lateCount += 1;
    week.actualMinutes += record.actualMinutes;
  });
  const pressureWeeks = Array.from(weekGroups.values()).map((week) => {
    const weekLateRate = week.lateCount / Math.max(1, week.records.length);
    const derived = clamp(32 + week.records.length * 11 + weekLateRate * 32, 0, 100);
    const base = week.pressureSamples.length ? sum(week.pressureSamples) / week.pressureSamples.length : derived;
    const score = clamp(Math.round(base * .58 + weekLateRate * 100 * .27 + Math.min(100, week.records.length * 14) * .15), 0, 100);
    return {
      key: week.key,
      date: week.key,
      count: week.records.length,
      lateCount: week.lateCount,
      lateRate: Math.round(weekLateRate * 100),
      actualMinutes: week.actualMinutes,
      score,
      level: score >= 76 ? 'danger' : score >= 58 ? 'tense' : 'safe'
    };
  }).sort((a, b) => a.key.localeCompare(b.key));
  const highPressureWeeks = pressureWeeks.filter((week) => week.level !== 'safe').sort((a, b) => b.score - a.score);
  const topDelayedType = [...byType].sort((a, b) => b.delayRate - a.delayRate || b.overrunPct - a.overrunPct)[0] || null;
  const topOverrunType = [...byType].sort((a, b) => b.overrunPct - a.overrunPct)[0] || null;
  const worstPeriod = [...periods].filter((period) => period.count).sort((a, b) => b.delayRate - a.delayRate || b.overrunPct - a.overrunPct)[0] || null;
  const bestPeriod = [...periods].filter((period) => period.count).sort((a, b) => a.delayRate - b.delayRate || a.overrunPct - b.overrunPct)[0] || null;
  const archetype = ratio > 1.2 && delayRate > .25
    ? '乐观冲刺型'
    : ratio > 1.15
      ? '低估耗时型'
      : delayRate > .3
        ? '临界启动型'
        : '稳健推进型';
  const tags = [];
  if (ratio > 1.18) tags.push(`平均低估耗时 ${Math.round((ratio - 1) * 100)}%`);
  if (delayRate > .3) tags.push(`拖延率 ${Math.round(delayRate * 100)}%`);
  if (worstPeriod && ['night', 'evening'].includes(worstPeriod.key)) tags.push(`${worstPeriod.label}容易失控`);
  if (highPressureWeeks.length >= 2) tags.push('高压力周重复出现');
  if (!tags.length) tags.push('节奏相对稳定');

  const summary = `共分析 ${total} 个完成步骤：实际投入约为预估的 ${Math.round(ratio * 100)}%。${topDelayedType ? `「${topDelayedType.label}」拖延率最高（${topDelayedType.delayRate}%）。` : ''}${worstPeriod ? `${worstPeriod.label}是相对容易超时的时段。` : ''}${highPressureWeeks.length ? `共识别出 ${highPressureWeeks.length} 个偏高压周。` : ''}`;
  const strengths = [];
  const risks = [];
  const bestType = [...byType].sort((a, b) => a.delayRate - b.delayRate || a.overrunPct - b.overrunPct)[0];
  if (bestType) strengths.push(`「${bestType.label}」相对稳定，拖延率 ${bestType.delayRate}%。`);
  if (bestPeriod) strengths.push(`${bestPeriod.label}的按时完成表现最好（拖延率 ${bestPeriod.delayRate}%）。`);
  if (accuracy >= 45) strengths.push(`${accuracy}% 的记录把耗时误差控制在 15% 以内。`);
  if (topOverrunType) risks.push(`「${topOverrunType.label}」平均耗时偏差 ${topOverrunType.overrunPct > 0 ? '+' : ''}${topOverrunType.overrunPct}%，需要在估算时加缓冲。`);
  if (worstPeriod) risks.push(`${worstPeriod.label}拖延率 ${worstPeriod.delayRate}%，不适合承担高返工关键步骤。`);
  if (highPressureWeeks.length) risks.push(`${highPressureWeeks.length} 个高压周出现，说明截止日容易聚集。`);
  const recommendation = worstPeriod && ['night', 'evening'].includes(worstPeriod.key)
    ? `把需要深度思考的第一步移到${bestPeriod?.label || '上午'}，${worstPeriod.label}只安排收尾、整理和提交检查。`
    : `把高认知任务放进${bestPeriod?.label || '稳定时段'}，预估时主动增加 15–20% 的缓冲。`;
  const insights = [];
  if (topDelayedType) insights.push({ kind: 'delay', title: `${topDelayedType.label}最容易拖`, detail: `平均耗时 ${topDelayedType.overrunPct > 0 ? '+' : ''}${topDelayedType.overrunPct}%，拖延率 ${topDelayedType.delayRate}%。` });
  if (worstPeriod) insights.push({ kind: 'time', title: `${worstPeriod.label}不是最佳战场`, detail: `${worstPeriod.label}拖延率 ${worstPeriod.delayRate}%，平均耗时偏差 ${worstPeriod.overrunPct}%。` });
  if (highPressureWeeks.length) insights.push({ kind: 'pressure', title: `最高压力出现在 ${highPressureWeeks[0].key} 那周`, detail: `压力指数 ${highPressureWeeks[0].score}，${highPressureWeeks[0].count} 个完成记录中 ${highPressureWeeks[0].lateCount} 个逾期。` });
  const latestWeek = pressureWeeks[pressureWeeks.length - 1];
  if (latestWeek) insights.push({ kind: 'recent', title: '最近一周的节奏', detail: `压力 ${latestWeek.score}，拖延率 ${latestWeek.lateRate}%。${latestWeek.level === 'danger' ? '需要主动减负。' : latestWeek.level === 'tense' ? '还有余量，但不要再加临时任务。' : '节奏可控。'}` });

  const recommendations = [
    `下一次同类任务，把预估时间上调至少 ${Math.max(10, Math.round(Math.abs((topOverrunType?.overrunPct || 0)) / 10) * 10)}%。`,
    `把${worstPeriod?.label || '最容易拖延的时段'}留给整理、格式和提交检查；关键产出放到${bestPeriod?.label || '稳定时段'}。`,
    highPressureWeeks.length ? '下一周先看 DDL 聚集，提前后置一个低优先级任务，不要靠最后一晚补。' : '继续保留每周一个完全空的缓冲晚上。'
  ];

  return {
    windowWeeks: safeWeeks,
    totalRecords: total,
    overview: {
      totalEstimated,
      totalActual,
      ratio: round1(ratio * 100) / 100,
      deviationPct: Math.round((ratio - 1) * 100),
      delayRate: Math.round(delayRate * 100),
      onTimeRate: Math.round((1 - delayRate) * 100),
      accuracy
    },
    byType,
    periods,
    pressureWeeks,
    highPressureWeeks,
    topDelayedType,
    topOverrunType,
    worstPeriod,
    bestPeriod,
    profile: {
      archetype,
      summary,
      tags,
      strengths: strengths.slice(0, 3),
      risks: risks.slice(0, 3),
      recommendation,
      bestWindow: bestPeriod?.label || '未形成',
      worstWindow: worstPeriod?.label || '未形成',
      topDelayedType: topDelayedType?.label || '未形成'
    },
    insights,
    recommendations,
    dataWindow
  };
}

// ---------------------------------------------------------------------------
// Goal forecast
// ---------------------------------------------------------------------------
function makePhasePlan(goal, requiredHours, weeklyHours, weeks, now) {
  const template = GOAL_PHASE_TEMPLATES[goal.type] || GOAL_PHASE_TEMPLATES.general;
  // Keep the full learning arc. Short timelines compress phases instead of
  // dropping practice, simulation, and final submission.
  const ratioSum = sum(template.map((phase) => phase[2]));
  const phases = template.map((phase) => [phase[0], phase[1], phase[2] / ratioSum, phase[3], phase[4]]);
  const deadline = parseDateInput(goal.deadline, true) || addDays(now, 30);
  const totalMs = Math.max(86400000, deadline.getTime() - now.getTime());
  let elapsed = 0;
  return phases.map((phase, index) => {
    const startRatio = elapsed;
    const endRatio = Math.min(1, elapsed + phase[2]);
    elapsed = endRatio;
    const start = new Date(now.getTime() + totalMs * startRatio);
    const end = new Date(now.getTime() + totalMs * endRatio);
    const phaseWeeks = Math.max(.25, (end - start) / (7 * 86400000));
    const hours = Math.max(.5, round1(requiredHours * phase[2]));
    const weekly = round1(hours / phaseWeeks);
    return {
      index: index + 1,
      title: phase[0],
      focus: phase[1],
      actions: phase[3],
      deliverable: phase[4],
      startDate: start.toISOString(),
      endDate: end.toISOString(),
      hours,
      weeklyHours: weekly,
      overCapacity: weekly > weeklyHours * 1.08,
      level: weekly > weeklyHours * 1.2 ? 'danger' : weekly > weeklyHours * 1.05 ? 'tense' : 'safe'
    };
  });
}

export function forecastGoal(goal, context = {}, now = new Date()) {
  const type = GOAL_TYPES[goal.type] ? goal.type : 'general';
  const scope = GOAL_SCOPES[goal.scope] ? goal.scope : 'medium';
  const typeMeta = GOAL_TYPES[type];
  const scopeMeta = GOAL_SCOPES[scope];
  const behavior = context.analysis || analyzeBehavior(context.records || [], { weeks: 8, now });
  const records = context.records || [];
  const tasks = context.tasks || [];
  const deadline = parseDateInput(goal.deadline, true) || addDays(now, 30);
  const totalDays = Math.max(1, diffDays(now, deadline));
  const weeks = Math.max(.35, totalDays / 7);
  const weeklyHours = clamp(Number(goal.weeklyHours ?? goal.weekly_hours ?? 6) || 6, .5, 80);
  const progress = clamp(Number(goal.currentProgress ?? goal.current_progress ?? 0) || 0, 0, 95) / 100;
  const historyType = type === 'project' ? 'code' : type;
  const typeStats = behavior.byType.find((item) => item.type === historyType) || null;
  const ratio = typeStats && typeStats.count >= 2 ? clamp(typeStats.ratio, .85, 1.9) : clamp(behavior.overview.ratio || 1, .85, 1.9);
  const typeDelay = typeStats ? typeStats.delayRate / 100 : (behavior.overview.delayRate || 0) / 100;
  const baseHours = typeMeta.baseHours * scopeMeta.factor;
  const adjusted = baseHours * (1 - progress) * ratio;
  const buffer = adjusted * (.12 + typeDelay * .2);
  const requiredHours = Math.max(1, round1(adjusted + buffer));
  const nominalAvailable = weeklyHours * weeks;
  const activeWorkloadMinutes = tasks
    .filter((task) => task && task.status !== 'done' && (!task.deadline || new Date(task.deadline) <= deadline))
    .flatMap((task) => Array.isArray(task.subtasks) ? task.subtasks.filter((subtask) => subtask.status !== 'done') : [])
    .reduce((total, subtask) => total + Number(subtask.estimated || subtask.estimatedMinutes || 0), 0);
  const activeWorkloadHours = round1(activeWorkloadMinutes / 60);
  const reserve = Math.min(nominalAvailable * .3, activeWorkloadHours * .25);
  const availableHours = Math.max(0, round1(nominalAvailable - reserve));
  const gapHours = round1(availableHours - requiredHours);
  const ratioAvailable = requiredHours > 0 ? availableHours / requiredHours : 1;
  const feasibilityScore = clamp(Math.round(ratioAvailable * 76 + (typeDelay < .25 ? 4 : 0)), 0, 100);
  const feasibilityLevel = feasibilityScore >= 82 ? 'safe' : feasibilityScore >= 58 ? 'tense' : 'danger';
  const difficultyScore = clamp(Math.round(1 + requiredHours / 14 + Math.max(0, 1 - ratioAvailable) * 2), 1, 5);
  const difficultyLabel = ['轻量', '适中', '偏重', '困难', '高压'][difficultyScore - 1];
  const phases = makePhasePlan({ ...goal, type, deadline: deadline.toISOString() }, requiredHours, weeklyHours, weeks, now);
  const bottlenecks = [];
  if (gapHours > 0) {
    bottlenecks.push({
      title: '时间缺口',
      detail: `按每周 ${weeklyHours} 小时投入，还差 ${gapHours} 小时。需要把周投入提高到约 ${Math.ceil((requiredHours / weeks) * 10) / 10} 小时，或缩小目标范围。`,
      tone: 'danger'
    });
  } else {
    bottlenecks.push({
      title: '时间覆盖充足',
      detail: `有效可用时间比预计需求多 ${Math.abs(gapHours)} 小时。把余量留在后半程，不要提前填满。`,
      tone: 'safe'
    });
  }
  if (behavior.worstPeriod) {
    bottlenecks.push({
      title: `${behavior.worstPeriod.label}需要更保守`,
      detail: `你在${behavior.worstPeriod.label}的历史拖延率为 ${behavior.worstPeriod.delayRate}%。关键产出优先放到${behavior.bestPeriod?.label || '上午'}。`,
      tone: 'tense'
    });
  }
  if (behavior.highPressureWeeks?.length) {
    bottlenecks.push({
      title: '会撞上高压周',
      detail: `过去有 ${behavior.highPressureWeeks.length} 个偏高压周。至少给目标预留一周纯缓冲，避免所有阶段压到 DDL 前。`,
      tone: 'tense'
    });
  }
  if (activeWorkloadHours > 0) {
    bottlenecks.push({
      title: '现有任务占用注意力',
      detail: `目标截止前还有约 ${activeWorkloadHours} 小时待完成，本预测已预留 ${round1(reserve)} 小时缓冲。`,
      tone: activeWorkloadHours > availableHours * .5 ? 'tense' : 'safe'
    });
  }
  const recommendations = [
    gapHours > 0
      ? `把每周投入提高到约 ${Math.ceil((requiredHours / weeks) * 10) / 10} 小时；做不到时，主动缩小目标范围 15–25%。`
      : `当前时间覆盖足够，建议至少留出 ${Math.max(1, Math.round(Math.abs(gapHours) * .2))} 小时不可挪用的缓冲。`,
    '把第一阶段改写成 25 分钟可启动动作，避免先做资料搜集到停不下来。',
    behavior.worstPeriod ? `避免在${behavior.worstPeriod.label}安排高返工关键步骤。` : '把高认知任务放进最稳定的时段。'
  ];
  return {
    goal: {
      title: goal.title || goal.goal_title || '未命名目标',
      type,
      typeLabel: typeMeta.label,
      scope,
      scopeLabel: scopeMeta.label,
      deadline: deadline.toISOString(),
      weeklyHours,
      currentProgress: Math.round(progress * 100),
      notes: goal.notes || goal.description || ''
    },
    typeLabel: typeMeta.label,
    scopeLabel: scopeMeta.label,
    totalDays,
    weeks: round1(weeks),
    baseHours: round1(baseHours),
    requiredHours,
    nominalAvailableHours: round1(nominalAvailable),
    availableHours,
    activeWorkloadHours,
    workloadReserve: round1(reserve),
    gapHours,
    availabilityRatio: round1(ratioAvailable * 100) / 100,
    feasibilityScore,
    feasibilityLevel,
    difficultyScore,
    difficultyLabel,
    personalRatio: round1(ratio * 100) / 100,
    delayRate: Math.round(typeDelay * 100),
    phasePlan: phases,
    bottlenecks,
    recommendations,
    basis: {
      records: behavior.totalRecords,
      matchingTypeRecords: typeStats?.count || 0,
      overallDeviationPct: behavior.overview.deviationPct,
      typeDeviationPct: typeStats?.overrunPct ?? null,
      bestWindow: behavior.bestPeriod?.label || '未形成',
      worstWindow: behavior.worstPeriod?.label || '未形成',
      confidence: (typeStats?.count || 0) >= 4 ? 'high' : (typeStats?.count || 0) >= 2 ? 'medium' : behavior.totalRecords >= 8 ? 'medium' : 'low'
    },
    summary: `目标「${goal.title || goal.goal_title || '未命名目标'}」预计需要 ${requiredHours} 小时，有效可用 ${availableHours} 小时，${gapHours >= 0 ? `余量 ${gapHours} 小时` : `缺口 ${Math.abs(gapHours)} 小时`}。可行性 ${feasibilityScore}/100，难度 ${difficultyScore}/5。`
  };
}

// ---------------------------------------------------------------------------
// Scheduling
// ---------------------------------------------------------------------------
function getProfileWindows(profile, date, deep) {
  const weekday = isoWeekday(date);
  const windows = [];
  if (Array.isArray(profile.highEnergy)) {
    profile.highEnergy.forEach((entry) => {
      if (entry && Array.isArray(entry.days) && entry.days.map(Number).includes(weekday)) {
        const start = minutesFromHHMM(entry.start);
        const end = minutesFromHHMM(entry.end);
        if (start != null && end != null && end > start) windows.push({ start, end, source: 'highEnergy' });
      }
    });
  }
  if (!windows.length) {
    if (deep) {
      windows.push({ start: 9 * 60, end: 11 * 60 + 30, source: 'fallback' });
      windows.push({ start: 14 * 60, end: 17 * 60, source: 'fallback' });
      windows.push({ start: 20 * 60, end: 21 * 60 + 30, source: 'fallback' });
    } else {
      windows.push({ start: 9 * 60, end: 21 * 60 + 30, source: 'fallback' });
    }
  }
  if (deep) windows.sort((a, b) => a.start - b.start);
  return windows;
}

function getBusyWindows(profile, date) {
  const weekday = isoWeekday(date);
  return (Array.isArray(profile.unavailable) ? profile.unavailable : [])
    .filter((entry) => Number(entry.day) === weekday)
    .map((entry) => {
      const start = minutesFromHHMM(entry.start);
      const end = minutesFromHHMM(entry.end);
      return start != null && end != null && end > start ? { start, end } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.start - b.start);
}

function subtractIntervals(windows, blockers) {
  let result = windows.slice();
  blockers.forEach((blocker) => {
    const next = [];
    result.forEach((window) => {
      if (blocker.end <= window.start || blocker.start >= window.end) {
        next.push(window);
        return;
      }
      if (blocker.start > window.start) next.push({ ...window, end: blocker.start });
      if (blocker.end < window.end) next.push({ ...window, start: blocker.end });
    });
    result = next;
  });
  return result.filter((window) => window.end - window.start >= 15);
}

function scheduleSubtasks(subtasks, { profile = DEFAULT_PROFILE, now = new Date(), deadline = null, maxDays = 60, dailyLimit = null } = {}) {
  const mergedProfile = { ...DEFAULT_PROFILE, ...profile };
  const dailyCap = Math.max(1, Number(dailyLimit || mergedProfile.dailyLimit) || 4);
  const schedule = [];
  const unscheduled = [];
  const perDayCount = new Map();
  const perDayBusy = new Map();
  const earliest = startOfDay(now);
  const hardDeadline = deadline ? parseDateInput(deadline, true) : addDays(now, 30);
  const stepList = subtasks.slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  stepList.forEach((step) => {
    const duration = Math.max(15, Number(step.estimated || step.minutes || 30));
    const stepDeadline = step.deadline ? parseDateInput(step.deadline, true) : hardDeadline;
    let placed = null;
    for (let offset = 0; offset <= maxDays; offset++) {
      const day = addDays(earliest, offset);
      if (stepDeadline && startOfDay(day) > startOfDay(stepDeadline)) break;
      const key = dateKey(day);
      if ((perDayCount.get(key) || 0) >= dailyCap) continue;
      const busy = getBusyWindows(mergedProfile, day);
      const scheduled = perDayBusy.get(key) || [];
      const windows = getProfileWindows(mergedProfile, day, step.timeType === 'deep');
      const free = subtractIntervals(windows, [...busy, ...scheduled]);
      const candidate = free.find((window) => window.end - window.start >= duration);
      if (candidate) {
        const start = Math.max(candidate.start, offset === 0 ? Math.max(0, now.getHours() * 60 + now.getMinutes()) : 0);
        if (candidate.end - start < duration) continue;
        const end = start + duration;
        placed = {
          planDate: key,
          start: hhmmFromMinutes(start),
          end: hhmmFromMinutes(end),
          timeType: step.timeType || 'deep',
          offPeak: step.timeType === 'deep' && candidate.source !== 'highEnergy'
        };
        perDayCount.set(key, (perDayCount.get(key) || 0) + 1);
        perDayBusy.set(key, [...scheduled, { start, end }]);
        break;
      }
    }
    if (placed) {
      schedule.push({
        subtaskId: step.id,
        taskId: step.taskId || null,
        taskName: step.taskName || '任务',
        name: step.name,
        ...placed
      });
      step.planDate = placed.planDate;
      step.start = placed.start;
      step.end = placed.end;
      step.scheduled = true;
    } else {
      step.planDate = null;
      step.start = null;
      step.end = null;
      step.scheduled = false;
      unscheduled.push(step);
    }
  });
  return { schedule, unscheduled };
}

function normalizeProfile(raw) {
  return { ...DEFAULT_PROFILE, ...(raw && typeof raw === 'object' ? raw : {}) };
}

// ---------------------------------------------------------------------------
// Task plan and rescue
// ---------------------------------------------------------------------------
export function buildTaskPlan(taskInput = {}, context = {}, now = new Date()) {
  const profile = normalizeProfile(context.profile);
  const type = normalizeTaskType(taskInput.type || taskInput.taskType, taskInput.name || taskInput.taskName || '', taskInput.description || '');
  const name = String(taskInput.name || taskInput.taskName || '未命名任务').trim();
  const deadline = parseDateInput(taskInput.deadline, true) || addDays(now, 7);
  const task = {
    name,
    course: taskInput.course || '综合任务',
    deadline: deadline.toISOString(),
    deliverable: taskInput.deliverable || '',
    priority: taskInput.priority || 'medium',
    type,
    typeLabel: TYPE_LABELS[type],
    description: taskInput.description || ''
  };
  const template = TASK_TEMPLATES[type] || TASK_TEMPLATES.general;
  const scale = clamp((Number(profile.focusMinutes) || 50) / 50, .6, 1.2);
  const steps = template.map((step, index) => ({
    id: `plan-step-${index + 1}`,
    taskId: 'plan-task',
    taskName: name,
    name: step[0],
    stage: step[1],
    cognitive: step[2],
    estimated: Math.max(15, Math.round((step[3] * scale) / 5) * 5),
    timeType: step[4],
    dependIds: step[5].map((parent) => `plan-step-${parent + 1}`),
    completionCriteria: step[6],
    order: index,
    status: 'todo'
  }));
  const { schedule, unscheduled } = scheduleSubtasks(steps, { profile, now, deadline: task.deadline, maxDays: 45 });
  const totalMinutes = sum(steps.map((step) => step.estimated));
  const latestStart = addDays(deadline, -Math.max(1, Math.ceil(totalMinutes / (50 * Math.max(2, Number(profile.dailyLimit) || 4)))));
  const riskNotes = [];
  let riskLevel = 'safe';
  if (unscheduled.length) {
    riskLevel = 'danger';
    riskNotes.push(`${unscheduled.length} 个步骤在截止日前找不到可用时间，需要减少范围或提高每日容量。`);
  } else if (schedule.some((item) => item.offPeak)) {
    riskLevel = 'tense';
    riskNotes.push('部分深度步骤落到了非高效时段，完成速度可能低于预估。');
  }
  if (startOfDay(now) > startOfDay(latestStart)) {
    riskLevel = riskLevel === 'safe' ? 'tense' : riskLevel;
    riskNotes.push('现在已晚于建议最晚启动日，需要立即启动第一阶段。');
  }
  if (!riskNotes.length) riskNotes.push('所有步骤都找到了合法时间块，保留至少一天提交缓冲。');
  const feasibilityScore = clamp(Math.round(100 - unscheduled.length * 22 - (riskLevel === 'tense' ? 8 : 0) - Math.max(0, diffDays(latestStart, now)) * 2), 0, 100);
  return {
    task,
    summary: `「${name}」被拆成 ${steps.length} 个步骤，共约 ${round1(totalMinutes / 60)} 小时；${unscheduled.length ? `${unscheduled.length} 个步骤未排入` : '全部步骤已排入截止日前'}。`,
    subtasks: steps,
    schedule,
    unscheduled: unscheduled.map((step) => ({ id: step.id, name: step.name, estimated: step.estimated, stage: step.stage })),
    totalMinutes,
    latestStartDate: dateKey(latestStart),
    risk: {
      level: riskLevel,
      score: riskLevel === 'danger' ? 82 : riskLevel === 'tense' ? 58 : 24,
      feasibilityScore,
      notes: riskNotes
    },
    riskNotes,
    recommendations: [
      `建议最晚在 ${dateKey(latestStart)} 前开始第一阶段。`,
      '每天只安排一个高返工步骤，不要把初稿和格式检查塞在同一天。',
      type === 'paper' ? '初稿日至少预留 30 分钟单独用于引文和格式。' : '提交前保留一次独立的全流程走查。'
    ]
  };
}

function coerceRescueTasks(input) {
  if (!input) return [];
  if (Array.isArray(input)) return input;
  if (Array.isArray(input.tasks)) return input.tasks;
  if (input.task) return [input.task];
  return [];
}

export function buildRescuePlan({ tasks = [], profile = null, now = new Date(), tasksJson = null, bundleJson = null } = {}) {
  const context = extractStudyContext({ bundleJson });
  const parsedTasks = coerceRescueTasks(tasksJson);
  const sourceTasks = parsedTasks.length ? parsedTasks : (tasks.length ? tasks : context.tasks);
  const normalizedProfile = normalizeProfile(profile || context.profile);
  if (!sourceTasks.length) throw new Error('ddl_emergency_rescue 需要至少一个任务，请通过 tasks_json 或 bundle_json 传入。');
  const allSteps = [];
  const taskSummaries = [];
  sourceTasks.forEach((rawTask, taskIndex) => {
    const name = rawTask.name || rawTask.title || `任务 ${taskIndex + 1}`;
    const type = normalizeTaskType(rawTask.type || rawTask.taskType, name, rawTask.description || '');
    const deadline = parseDateInput(rawTask.deadline || rawTask.due || addDays(now, 3), true) || addDays(now, 3);
    const existing = Array.isArray(rawTask.subtasks)
      ? rawTask.subtasks.filter((subtask) => subtask.status !== 'done')
      : [];
    let steps = existing.map((subtask, index) => ({
      id: subtask.id || `rescue-${taskIndex}-${index}`,
      taskId: rawTask.id || `task-${taskIndex}`,
      taskName: name,
      name: subtask.name || `步骤 ${index + 1}`,
      stage: subtask.stage || '任务',
      estimated: Math.max(15, Number(subtask.estimated || subtask.minutes || 30)),
      timeType: subtask.timeType || (subtask.cognitive === 'high' ? 'deep' : 'fragment'),
      order: Number(subtask.order ?? index),
      deadline: deadline.toISOString(),
      priority: rawTask.priority || 'medium',
      completionCriteria: subtask.completionCriteria || ''
    }));
    if (!steps.length) {
      const template = TASK_TEMPLATES[type] || TASK_TEMPLATES.general;
      steps = template.map((step, index) => ({
        id: `rescue-${taskIndex}-${index + 1}`,
        taskId: rawTask.id || `task-${taskIndex}`,
        taskName: name,
        name: step[0],
        stage: step[1],
        estimated: step[3],
        timeType: step[4],
        order: index,
        deadline: deadline.toISOString(),
        priority: rawTask.priority || 'medium',
        completionCriteria: step[6]
      }));
    }
    const priorityScore = rawTask.priority === 'high' ? 2 : rawTask.priority === 'low' ? 0 : 1;
    taskSummaries.push({
      id: rawTask.id || `task-${taskIndex}`,
      name,
      type,
      typeLabel: TYPE_LABELS[type],
      deadline: deadline.toISOString(),
      priority: rawTask.priority || 'medium',
      pendingSteps: steps.length,
      requiredMinutes: sum(steps.map((step) => step.estimated))
    });
    steps.forEach((step) => allSteps.push({ ...step, priorityScore, deadlineMs: deadline.getTime() }));
  });
  allSteps.sort((a, b) => a.deadlineMs - b.deadlineMs || b.priorityScore - a.priorityScore || a.order - b.order);
  // The scheduler preserves `order`; after urgency sorting, use itinerary order.
  allSteps.forEach((step, index) => { step.order = index; });
  const { schedule, unscheduled } = scheduleSubtasks(allSteps, {
    profile: normalizedProfile,
    now,
    deadline: new Date(Math.max(...allSteps.map((step) => step.deadlineMs))),
    maxDays: 45
  });
  const deferred = unscheduled.map((step) => ({
    id: step.id,
    taskId: step.taskId,
    taskName: step.taskName,
    name: step.name,
    estimated: step.estimated,
    reason: '截止日前没有合法时间块'
  }));
  const priorityTaskNames = [...taskSummaries].sort((a, b) => new Date(a.deadline) - new Date(b.deadline)).map((task) => task.name);
  const tradeoffs = [];
  if (deferred.length) tradeoffs.push(`建议放弃或后置 ${deferred.length} 个步骤，优先保住 ${priorityTaskNames.slice(0, 2).join('、')} 的交付闭环。`);
  const nightSteps = schedule.filter((item) => (minutesFromHHMM(item.start) || 0) >= 21 * 60);
  if (nightSteps.length) tradeoffs.push(`有 ${nightSteps.length} 个步骤落在 21:00 后；只保留低返工步骤，不要安排初稿或核心实现。`);
  const overlapping = taskSummaries.filter((task) => taskSummaries.some((other) => other.id !== task.id && dateKey(task.deadline) === dateKey(other.deadline)));
  if (overlapping.length) tradeoffs.push('多个任务截止日相同，建议提前把低优先级任务的一个步骤移出本周。');
  if (!tradeoffs.length) tradeoffs.push('所有步骤都能放进现有时间窗，优先按排期执行，不要再新增临时任务。');
  const totalMinutes = sum(allSteps.map((step) => step.estimated));
  const scheduledMinutes = sum(schedule.map((item) => minutesFromHHMM(item.end) - minutesFromHHMM(item.start)));
  const riskLevel = deferred.length ? 'danger' : nightSteps.length >= 2 ? 'tense' : 'safe';
  const riskNotes = [
    deferred.length ? `${deferred.length} 个步骤无法在 DDL 前排入。` : '所有步骤已排入截止日前。',
    `${schedule.length}/${allSteps.length} 个步骤已获得时间块，共 ${round1(scheduledMinutes / 60)} 小时。`,
    '救援方案优先保证可交付闭环，其次才考虑完整度。'
  ];
  return {
    summary: `DDL 急救完成：${taskSummaries.length} 个任务、${allSteps.length} 个步骤，已排入 ${schedule.length} 个；${deferred.length ? `${deferred.length} 个建议后置` : '全部可完成'}。`,
    tasks: taskSummaries,
    subtasks: allSteps.map((step) => ({
      id: step.id,
      taskName: step.taskName,
      name: step.name,
      stage: step.stage,
      estimated: step.estimated,
      priority: step.priority,
      completionCriteria: step.completionCriteria,
      planDate: step.planDate || null,
      start: step.start || null,
      end: step.end || null,
      scheduled: step.scheduled
    })),
    schedule,
    deferred,
    totalMinutes,
    scheduledMinutes,
    risk: { level: riskLevel, score: riskLevel === 'danger' ? 86 : riskLevel === 'tense' ? 61 : 25, notes: riskNotes },
    riskNotes,
    tradeoffs,
    recommendations: tradeoffs
  };
}

export const __internals = {
  addDays,
  combineDateAndMinutes,
  dateKey,
  detectTaskType,
  minutesFromHHMM,
  normalizeBehaviorRecord,
  parseDateInput,
  startOfWeek,
  DEFAULT_PROFILE
};
