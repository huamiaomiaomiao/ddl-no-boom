/* ==========================================================================
   DDL 不爆炸 · 纯前端交互脚本
   结构：
   1. 常量与工具函数
   2. 示例数据 / 本地存储
   3. 任务拆解与排期引擎
   4. 风险、压力与复盘计算
   5. 页面渲染
   6. 弹窗、交互与初始化
   注：数据只写入当前浏览器的 localStorage，不发送到任何服务器。
   ========================================================================== */
(() => {
  'use strict';

  /* ======================================================================
     1. 常量与工具
     ====================================================================== */
  const STORAGE_KEY = 'ddl_no_boom_state_v1';
  const APP_VERSION = 1;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const BASE_START = 8 * 60;
  const BASE_END = 23 * 60;
  const HOUR_HEIGHT = 50;

  const WEEKDAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const WEEKDAY_SHORT = ['一', '二', '三', '四', '五', '六', '日'];

  const PRIORITY_META = {
    high: { label: '高优先级', short: '高', rank: 3, tone: 'hot' },
    medium: { label: '中优先级', short: '中', rank: 2, tone: 'warm' },
    low: { label: '低优先级', short: '低', rank: 1, tone: 'muted' }
  };

  const TYPE_META = {
    paper: { label: '论文 / 报告', short: '论文', icon: 'i-book' },
    code: { label: '编程 / 项目', short: '编程', icon: 'i-layers' },
    presentation: { label: '展示 / PPT', short: '展示', icon: 'i-grid' },
    exam: { label: '考试 / 复习', short: '复习', icon: 'i-target' },
    general: { label: '通用任务', short: '通用', icon: 'i-flag' }
  };

  const COGNITIVE_META = {
    high: { label: '高认知', tone: 'danger' },
    medium: { label: '中认知', tone: 'tense' },
    low: { label: '低认知', tone: 'safe' }
  };

  const REWORK_META = {
    high: { label: '返工代价高' },
    medium: { label: '返工代价中' },
    low: { label: '返工代价低' }
  };

  const RISK_META = {
    safe: { label: '安全', tone: 'safe', index: 0 },
    tense: { label: '紧张', tone: 'tense', index: 1 },
    danger: { label: '危险', tone: 'danger', index: 2 }
  };

  const STATUS_META = {
    todo: '未开始',
    doing: '进行中',
    done: '已完成'
  };

  const COURSE_COLORS = ['#5f7f5a', '#8c7862', '#617e8e', '#8d6f8f', '#8a7b4a', '#6875a1', '#987063'];

  /*
   * 规则拆解模板：
   * cognitive = 认知负荷（low / medium / high）
   * rework    = 返工代价（low / medium / high）
   * timeType  = 碎片时间任务 / 深度专注任务
   * after     = 前置步骤在模板中的下标
   * 模板全部在本地展开，不依赖后端或在线服务。
   */
  const TASK_TEMPLATES = {
    paper: [
      { name: '拆解题目与评分点', stage: '研究与定义', cognitive: 'low', rework: 'low', minutes: 25, timeType: 'fragment', after: [], criteria: '列出 3 个必须拿到的评分点，并标出仍不明确的要求。' },
      { name: '建立资料池，筛选可用来源', stage: '研究', cognitive: 'medium', rework: 'low', minutes: 40, timeType: 'deep', after: [0], criteria: '至少 4 个来源入库，每个来源摘录 2 条可直接使用的论据。' },
      { name: '搭一页论证骨架', stage: '结构', cognitive: 'medium', rework: 'high', minutes: 40, timeType: 'deep', after: [1], criteria: '引言—论点—案例—结论齐全，每一段只写一句主旨。' },
      { name: '完成初稿上半（引言 + 第一论点）', stage: '产出', cognitive: 'high', rework: 'high', minutes: 50, timeType: 'deep', after: [2], criteria: '约 800 字，核心论点有出处，不用等完美再继续。' },
      { name: '完成初稿下半（第二论点 + 结论）', stage: '产出', cognitive: 'high', rework: 'high', minutes: 45, timeType: 'deep', after: [3], criteria: '形成完整初稿，结论回应题目的核心问题。' },
      { name: '统一引文与格式自查', stage: '质检', cognitive: 'low', rework: 'medium', minutes: 30, timeType: 'fragment', after: [1], criteria: '引文格式统一，页码、标题和姓名完全符合要求。' },
      { name: '返工检查与提交压测', stage: '提交', cognitive: 'low', rework: 'high', minutes: 25, timeType: 'fragment', after: [4, 5], criteria: '对照评分表逐项打勾，PDF 可以正常打开。' }
    ],
    code: [
      { name: '写清验收条件与最小功能边界', stage: '定义', cognitive: 'low', rework: 'low', minutes: 25, timeType: 'fragment', after: [], criteria: '用 3 句话写清输入、输出和“做完了”的判定标准。' },
      { name: '搭起可运行的骨架', stage: '搭建', cognitive: 'high', rework: 'medium', minutes: 50, timeType: 'deep', after: [0], criteria: '本地跑通 Hello World 级别流程，知道每一步怎么启动。' },
      { name: '实现主流程核心功能', stage: '实现', cognitive: 'high', rework: 'high', minutes: 60, timeType: 'deep', after: [1], criteria: '最小闭环可用，核心路径没有阻塞性错误。' },
      { name: '补边界情况与错误提示', stage: '实现', cognitive: 'medium', rework: 'high', minutes: 40, timeType: 'deep', after: [2], criteria: '至少测试 3 个异常输入，错误提示清晰可理解。' },
      { name: '写 3 条可复现的测试', stage: '质检', cognitive: 'medium', rework: 'medium', minutes: 30, timeType: 'deep', after: [3], criteria: '测试能一键运行，记录通过数量与已知问题。' },
      { name: 'README 与提交材料打包', stage: '提交', cognitive: 'low', rework: 'low', minutes: 25, timeType: 'fragment', after: [4], criteria: 'README 包含启动方式、功能和已知限制，压缩包结构清晰。' }
    ],
    presentation: [
      { name: '定展示主线和分工', stage: '定义', cognitive: 'low', rework: 'low', minutes: 20, timeType: 'fragment', after: [], criteria: '用一句话写出“听完之后希望观众记住什么”，分工明确。' },
      { name: '收集案例与图片素材', stage: '研究', cognitive: 'low', rework: 'low', minutes: 30, timeType: 'fragment', after: [0], criteria: '每个核心观点至少有一个例子，素材来源可追溯。' },
      { name: '搭 10 页 PPT 骨架', stage: '结构', cognitive: 'medium', rework: 'high', minutes: 40, timeType: 'deep', after: [0], criteria: '每页只承担一个信息任务，有清晰的起承转合。' },
      { name: '写完讲稿与提示卡', stage: '产出', cognitive: 'high', rework: 'high', minutes: 45, timeType: 'deep', after: [2], criteria: '全文可在规定时间内讲完，口头表达而非逐字朗读。' },
      { name: '计时演练并删减', stage: '质检', cognitive: 'medium', rework: 'high', minutes: 30, timeType: 'deep', after: [3], criteria: '完整走场至少一次，时长控制在目标时长 ±30 秒。' },
      { name: '导出备份与设备检查', stage: '提交', cognitive: 'low', rework: 'low', minutes: 20, timeType: 'fragment', after: [4], criteria: '本地与云端各一份，在展示设备上实际打开。' }
    ],
    exam: [
      { name: '整理考纲与题型清单', stage: '定义', cognitive: 'low', rework: 'low', minutes: 25, timeType: 'fragment', after: [], criteria: '列出章节、题型和分值分布，标出最不熟悉的两块。' },
      { name: '做一版章节知识卡片', stage: '研究', cognitive: 'medium', rework: 'medium', minutes: 45, timeType: 'deep', after: [0], criteria: '每个章节能用一张 A4 概括，公式与定义无缺漏。' },
      { name: '刷第一轮典型题', stage: '练习', cognitive: 'high', rework: 'medium', minutes: 50, timeType: 'deep', after: [1], criteria: '完成每种题型至少 2 题，标出卡住的步骤。' },
      { name: '整理错题与易混点', stage: '质检', cognitive: 'high', rework: 'high', minutes: 40, timeType: 'deep', after: [2], criteria: '每道错题写下错因和下一次的判断线索。' },
      { name: '限时模拟一次', stage: '模考', cognitive: 'high', rework: 'high', minutes: 60, timeType: 'deep', after: [3], criteria: '按考试时长独立完成，记录时间和未答完部分。' },
      { name: '做一页考前速记单', stage: '提交', cognitive: 'low', rework: 'low', minutes: 25, timeType: 'fragment', after: [4], criteria: '只保留最容易忘的 10 个点，考前一晚能复习完。' }
    ],
    general: [
      { name: '拆清交付标准与边界', stage: '定义', cognitive: 'low', rework: 'low', minutes: 20, timeType: 'fragment', after: [], criteria: '用 3 条标准说明什么算完成，明确不做什么。' },
      { name: '准备所需材料与信息', stage: '准备', cognitive: 'medium', rework: 'low', minutes: 35, timeType: 'deep', after: [0], criteria: '所有输入材料到位，缺失项有替代方案。' },
      { name: '完成核心产出初版', stage: '产出', cognitive: 'high', rework: 'high', minutes: 50, timeType: 'deep', after: [1], criteria: '形成可以给人看的初版，不追求最后美化。' },
      { name: '自查一次并修改', stage: '质检', cognitive: 'medium', rework: 'high', minutes: 35, timeType: 'deep', after: [2], criteria: '对照交付标准逐项检查，修掉明显问题。' },
      { name: '打包提交并留底', stage: '提交', cognitive: 'low', rework: 'low', minutes: 15, timeType: 'fragment', after: [3], criteria: '在截止前完成提交，并在本地保留一份副本。' }
    ]
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const pad2 = (number) => String(number).padStart(2, '0');
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const sum = (values) => values.reduce((total, value) => total + value, 0);
  const uniq = (values) => Array.from(new Set(values));
  const roundTo = (value, step = 5) => Math.round(value / step) * step;
  const roundUpTo = (value, step = 5) => Math.ceil(value / step) * step;

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  const esc = escapeHTML;

  function uid(prefix = 'id') {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return `${prefix}_${window.crypto.randomUUID().slice(0, 8)}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function startOfDay(date) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function endOfDay(date) {
    const d = new Date(date);
    d.setHours(23, 59, 59, 999);
    return d;
  }

  function addDays(date, days) {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
  }

  function addMinutes(date, minutes) {
    return new Date(date.getTime() + minutes * 60000);
  }

  function dateKey(date) {
    const d = new Date(date);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function parseDateKey(key) {
    if (!key) return null;
    const [year, month, day] = key.split('-').map(Number);
    if (!year || !month || !day) return null;
    return new Date(year, month - 1, day, 0, 0, 0, 0);
  }

  function isoWeekday(date) {
    const day = new Date(date).getDay();
    return day === 0 ? 7 : day;
  }

  function startOfWeek(date) {
    return addDays(startOfDay(date), -(isoWeekday(date) - 1));
  }

  function endOfWeek(date) {
    return endOfDay(addDays(startOfWeek(date), 6));
  }

  function diffDays(a, b) {
    return Math.round((startOfDay(b) - startOfDay(a)) / DAY_MS);
  }

  function minutesFromHHMM(value) {
    if (!value || !/^\d{1,2}:\d{2}$/.test(value)) return null;
    const [hours, minutes] = value.split(':').map(Number);
    if (hours > 23 || minutes > 59) return null;
    return hours * 60 + minutes;
  }

  function hhmmFromMinutes(minutes) {
    const safe = clamp(roundTo(minutes), 0, 24 * 60);
    if (safe >= 24 * 60) return '23:59';
    return `${pad2(Math.floor(safe / 60))}:${pad2(safe % 60)}`;
  }

  function minutesOfDay(date) {
    return date.getHours() * 60 + date.getMinutes();
  }

  function combineDateAndMinutes(date, minutes) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return addMinutes(d, minutes);
  }

  function combineDateAndTime(date, time) {
    const minutes = minutesFromHHMM(time);
    if (minutes == null) return null;
    return combineDateAndMinutes(date, minutes);
  }

  function subtaskEnd(subtask) {
    if (!subtask || !subtask.planDate || !subtask.start || !subtask.end) return null;
    const date = parseDateKey(subtask.planDate);
    if (!date) return null;
    return combineDateAndTime(date, subtask.end);
  }

  function subtaskStart(subtask) {
    if (!subtask || !subtask.planDate || !subtask.start) return null;
    const date = parseDateKey(subtask.planDate);
    if (!date) return null;
    return combineDateAndTime(date, subtask.start);
  }

  function formatDuration(minutes) {
    const value = Math.max(0, Math.round(Number(minutes) || 0));
    if (value < 60) return `${value} 分钟`;
    const hours = Math.floor(value / 60);
    const rest = value % 60;
    return rest ? `${hours} 小时 ${rest} 分钟` : `${hours} 小时`;
  }

  function formatDurationShort(minutes) {
    const value = Math.max(0, Math.round(Number(minutes) || 0));
    if (value < 60) return `${value}m`;
    const hours = Math.floor(value / 60);
    const rest = value % 60;
    return rest ? `${hours}h ${pad2(rest)}m` : `${hours}h`;
  }

  function formatClock(minutes) {
    return hhmmFromMinutes(minutes);
  }

  function formatDateCN(date, withWeekday = true) {
    const d = new Date(date);
    const weekday = WEEKDAY_NAMES[isoWeekday(d) - 1];
    return `${d.getMonth() + 1}月${d.getDate()}日${withWeekday ? ` · ${weekday}` : ''}`;
  }

  function formatDateShort(date) {
    const d = new Date(date);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }

  function formatDateRange(start, end) {
    const a = new Date(start);
    const b = new Date(end);
    if (a.getFullYear() !== b.getFullYear()) {
      return `${a.getFullYear()}.${formatDateShort(a)} – ${b.getFullYear()}.${formatDateShort(b)}`;
    }
    return `${formatDateShort(a)} – ${formatDateShort(b)}`;
  }

  function formatDeadlineExact(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '未设置';
    return `${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAY_NAMES[isoWeekday(date) - 1]} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  }

  function formatDateTimeShort(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return `${date.getMonth() + 1}/${date.getDate()} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  }

  function daysLeft(deadline, now = new Date()) {
    return Math.ceil((new Date(deadline).getTime() - now.getTime()) / DAY_MS);
  }

  function dueDayLabel(deadline, now = new Date()) {
    const diff = diffDays(now, deadline);
    if (new Date(deadline) < now) return '已过 DDL';
    if (diff === 0) return '今天截止';
    if (diff === 1) return '明天截止';
    return `${diff} 天后截止`;
  }

  function greeting(now = new Date()) {
    const hour = now.getHours();
    if (hour < 6) return '夜深了';
    if (hour < 9) return '早上好';
    if (hour < 12) return '上午好';
    if (hour < 14) return '中午好';
    if (hour < 18) return '下午好';
    if (hour < 22) return '晚上好';
    return '夜深了';
  }

  function getSemesterInfo(date = new Date()) {
    const month = date.getMonth();
    let start;
    if (month >= 7) {
      start = new Date(date.getFullYear(), 8, 1);
    } else if (month === 0) {
      start = new Date(date.getFullYear() - 1, 8, 1);
    } else {
      start = new Date(date.getFullYear(), 1, 17);
    }
    const week = Math.max(1, Math.floor(diffDays(startOfWeek(start), startOfWeek(date)) / 7) + 1);
    const season = month >= 7 || month === 0 ? '秋季学期' : '春季学期';
    return { week, season };
  }

  function getWeekNumberLabel(date = new Date()) {
    const info = getSemesterInfo(date);
    return `${info.season} · 第 ${info.week} 周`;
  }

  function courseColor(name) {
    const text = String(name || '');
    let hash = 0;
    for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) % 997;
    return COURSE_COLORS[hash % COURSE_COLORS.length];
  }

  function relativeTimeFromNow(date, now = new Date()) {
    const diff = new Date(date).getTime() - now.getTime();
    if (diff < 0) return '已过期';
    const mins = Math.round(diff / 60000);
    if (mins < 60) return `${mins} 分钟后`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} 小时后`;
    return `${Math.floor(hours / 24)} 天后`;
  }

  function safeNumber(value, fallback = 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function groupBy(items, getter) {
    const map = new Map();
    items.forEach((item) => {
      const key = getter(item);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    });
    return map;
  }

  function isTimeWithinHighEnergy(date, startMin, endMin, profile) {
    if (!date || startMin == null || endMin == null) return false;
    return getHighWindowsForDate(date, profile).some((window) => startMin >= window.start && endMin <= window.end);
  }

  /* ======================================================================
     2. 示例数据 / 本地存储
     ====================================================================== */
  function makeDefaultProfile() {
    return {
      unavailable: [
        { id: 'course-1', label: '传播学概论', type: 'course', day: 1, start: '08:00', end: '09:40' },
        { id: 'course-2', label: '大学英语', type: 'course', day: 1, start: '14:00', end: '15:40' },
        { id: 'course-3', label: '社会调查方法', type: 'course', day: 2, start: '10:00', end: '11:40' },
        { id: 'course-4', label: '媒介与社会', type: 'course', day: 3, start: '08:00', end: '09:40' },
        { id: 'fixed-1', label: '体育', type: 'fixed', day: 3, start: '15:00', end: '16:40' },
        { id: 'course-5', label: '数据分析基础', type: 'course', day: 4, start: '09:00', end: '11:40' },
        { id: 'course-6', label: '传播学概论', type: 'course', day: 5, start: '10:00', end: '11:40' },
        { id: 'fixed-2', label: '社团例会', type: 'fixed', day: 6, start: '15:00', end: '16:30' }
      ],
      highEnergy: [
        { id: 'energy-1', label: '上午深度区', days: [1, 2, 3, 4, 5], start: '09:00', end: '11:30' },
        { id: 'energy-2', label: '下午整块区', days: [1, 2, 3, 4, 5], start: '14:00', end: '17:00' },
        { id: 'energy-3', label: '夜间专注区', days: [1, 2, 3, 4, 5], start: '20:00', end: '22:30' },
        { id: 'energy-4', label: '周末黄金区', days: [6, 7], start: '09:30', end: '12:00' },
        { id: 'energy-5', label: '周末午后', days: [6, 7], start: '14:00', end: '17:00' }
      ],
      focusMinutes: 50,
      style: 'early',
      dailyLimit: 4,
      bufferMinutes: 35,
      coursePriority: {
        '传播学概论': 5,
        '社会调查方法': 4,
        '大学英语': 3,
        '媒介与社会': 3,
        '数据分析基础': 3
      }
    };
  }

  function detectTaskType(name = '', description = '') {
    const text = `${name} ${description}`.toLowerCase();
    if (/论文|文献|研究|课程报告|essay|paper|report/.test(text)) return 'paper';
    if (/展示|汇报|演讲|pre|ppt|presentation|路演/.test(text)) return 'presentation';
    if (/代码|编程|项目|算法|程序|开发|网站|app|code|coding/.test(text)) return 'code';
    if (/考试|复习|期中|期末|刷题|quiz|exam/.test(text)) return 'exam';
    return 'general';
  }

  function buildSubtasksForTask(task, profile) {
    const template = TASK_TEMPLATES[task.type] || TASK_TEMPLATES.general;
    const scale = clamp((profile.focusMinutes || 50) / 50, 0.6, 1.2);
    const subtasks = template.map((step, index) => ({
      id: `${task.id}_s${index + 1}`,
      taskId: task.id,
      name: step.name,
      stage: step.stage,
      order: index,
      dependIds: [],
      cognitive: step.cognitive,
      rework: step.rework,
      estimated: Math.max(15, roundTo(step.minutes * scale, 5)),
      timeType: step.timeType,
      planDate: null,
      start: null,
      end: null,
      completionCriteria: step.criteria,
      status: 'todo',
      completedAt: null,
      actualMinutes: null,
      offPeak: false,
      stacked: false,
      deferred: false
    }));

    subtasks.forEach((subtask, index) => {
      subtask.dependIds = template[index].after
        .map((parentIndex) => subtasks[parentIndex] && subtasks[parentIndex].id)
        .filter(Boolean);
    });

    return subtasks;
  }

  function makeTask({ name, course = '综合任务', deadline, deliverable = '', weight = 0, priority = 'medium', type, description = '', profile = null }) {
    const taskId = uid('task');
    const now = new Date();
    const resolvedType = type || detectTaskType(name, description);
    const task = {
      id: taskId,
      name: name.trim(),
      course: (course || '综合任务').trim(),
      deadline: new Date(deadline).toISOString(),
      deliverable: deliverable.trim(),
      weight: clamp(safeNumber(weight, 0), 0, 100),
      priority,
      status: 'active',
      originalDescription: description.trim(),
      createdAt: now.toISOString(),
      type: resolvedType,
      deferred: false,
      risk: { level: 'safe', score: 0, notes: [] }
    };
    task.subtasks = buildSubtasksForTask(task, profile || { focusMinutes: 50 });
    return task;
  }

  function seedTask({ id, name, course, daysUntilDue, dueTime = '23:59', weight, priority, type, deliverable, description, completed, createdAtDaysAgo }) {
    const now = new Date();
    const deadline = new Date(now);
    deadline.setDate(deadline.getDate() + daysUntilDue);
    const [hour, minute] = dueTime.split(':').map(Number);
    deadline.setHours(hour, minute, 0, 0);

    const task = {
      id,
      name,
      course,
      deadline: deadline.toISOString(),
      deliverable,
      weight,
      priority,
      status: 'active',
      originalDescription: description,
      createdAt: addDays(now, -createdAtDaysAgo).toISOString(),
      type,
      deferred: false,
      risk: { level: 'safe', score: 0, notes: [] }
    };
    const profile = makeDefaultProfile();
    task.subtasks = buildSubtasksForTask(task, profile);

    completed.forEach((entry) => {
      const subtask = task.subtasks[entry.index];
      if (!subtask) return;
      subtask.status = 'done';
      subtask.actualMinutes = entry.actual;
    });

    return task;
  }

  function createSeedState() {
    const now = new Date();
    const profile = makeDefaultProfile();
    const tasks = [
      seedTask({
        id: 'seed-paper',
        name: '传播学概论 · 期末课程论文',
        course: '传播学概论',
        daysUntilDue: 3,
        weight: 30,
        priority: 'high',
        type: 'paper',
        deliverable: '3000 字课程论文 + 参考文献（PDF）',
        description: '题目：以「短视频使用对大学生注意力分配的影响」为题，完成一篇 3000 字课程论文。\n要求包含摘要、文献综述、案例分析、结论；至少引用 5 篇学术文献，APA 格式；提交 PDF 与 Word 版本。\n评分重点：论证逻辑 40%，文献质量 30%，格式规范 20%，问题意识 10%。',
        completed: [
          { index: 0, actual: 25 },
          { index: 1, actual: 65 },
          { index: 2, actual: 55 }
        ],
        createdAtDaysAgo: 9
      }),
      seedTask({
        id: 'seed-data',
        name: '社会调查方法 · 数据分析报告',
        course: '社会调查方法',
        daysUntilDue: 5,
        weight: 25,
        priority: 'low',
        type: 'paper',
        deliverable: '2000 字分析报告 + 3 张图表 + 图表源文件',
        description: '根据课堂问卷数据完成分析报告。至少包含 3 张可独立阅读的图表，解释相关方向与样本局限。\n交付：PDF 报告、图表源文件。优秀作业会在课堂上展示，请在结论部分给出一个可落地的建议。',
        completed: [
          { index: 0, actual: 20 },
          { index: 1, actual: 55 }
        ],
        createdAtDaysAgo: 8
      }),
      seedTask({
        id: 'seed-ppt',
        name: '大学英语 · 小组展示 PPT',
        course: '大学英语',
        daysUntilDue: 9,
        weight: 15,
        priority: 'medium',
        type: 'presentation',
        deliverable: '10 页英文 PPT + 3 分钟讲稿',
        description: '4 人小组完成 10 页英文展示，主题为 Campus Life。每人负责 3 分钟讲稿。\n下周四课堂展示，需提前一天把 PPT 发到小组群；展示当天自带 U 盘备份。',
        completed: [{ index: 0, actual: 20 }],
        createdAtDaysAgo: 4
      })
    ];

    // 把已完成步骤铺进「本周」，让周复盘打开就有可观察的数据。
    const monday = startOfWeek(now);
    const availableDays = [];
    for (let day = new Date(monday); day <= startOfDay(now); day = addDays(day, 1)) {
      availableDays.push(new Date(day));
    }
    if (!availableDays.length) availableDays.push(startOfDay(now));

    const completedRefs = [];
    tasks.forEach((task) => {
      task.subtasks.filter((subtask) => subtask.status === 'done').forEach((subtask) => {
        completedRefs.push({ task, subtask });
      });
    });

    const todayMinutes = minutesOfDay(now);
    const usedHistoryByDay = new Map();
    const fallbackDays = Array.from({ length: 10 }, (_, index) => addDays(startOfDay(now), -index));
    const datePool = [];
    availableDays.forEach((day) => datePool.push(day));
    fallbackDays.forEach((day) => {
      if (!datePool.some((item) => dateKey(item) === dateKey(day))) datePool.push(day);
    });

    function findHistorySlot(day, duration, preferredIndex) {
      const key = dateKey(day);
      const cap = key === dateKey(now) ? Math.max(BASE_START, todayMinutes - 15) : BASE_END;
      if (cap - BASE_START < duration) return null;
      const busy = [
        ...getUnavailableBlocksForDate(day, profile).map((item) => ({ start: item.startMin, end: item.endMin })),
        ...(usedHistoryByDay.get(key) || [])
      ];
      const free = subtractIntervals(BASE_START, cap, busy);
      const fits = free.filter((interval) => interval.end - interval.start >= duration);
      if (!fits.length) return null;
      // 优先放在下午 / 晚上，更符合“完成作业”的生活叙事，同时避开课程。
      const preferred = fits[preferredIndex % Math.max(1, fits.length)] || fits[0];
      let start = roundUpTo(Math.max(preferred.start, 14 * 60), 5);
      if (start + duration > preferred.end) start = roundUpTo(preferred.start, 5);
      if (start + duration > preferred.end) return null;
      const event = { start, end: start + duration };
      if (!usedHistoryByDay.has(key)) usedHistoryByDay.set(key, []);
      usedHistoryByDay.get(key).push(event);
      return { day, start, end: start + duration };
    }

    completedRefs.forEach(({ task, subtask }, index) => {
      const dateIndex = Math.min(
        availableDays.length - 1,
        Math.floor((index * availableDays.length) / Math.max(1, completedRefs.length))
      );
      const desiredDay = availableDays[dateIndex] || startOfDay(now);
      let placement = null;
      const orderedDays = [desiredDay, ...availableDays.slice().reverse(), ...datePool];
      for (const day of orderedDays) {
        placement = findHistorySlot(day, subtask.estimated, index);
        if (placement) break;
      }
      if (!placement) {
        const fallback = addDays(startOfDay(now), -7 - index);
        const start = 18 * 60;
        placement = { day: fallback, start, end: start + subtask.estimated };
      }
      const start = combineDateAndMinutes(placement.day, placement.start);
      const duration = Math.max(subtask.estimated, subtask.actualMinutes || subtask.estimated);
      let completedAt = addMinutes(start, duration);
      if (completedAt > now) completedAt = new Date(now.getTime() - (index + 1) * 2 * 60000);
      subtask.planDate = dateKey(placement.day);
      subtask.start = hhmmFromMinutes(placement.start);
      subtask.end = hhmmFromMinutes(placement.end);
      subtask.completedAt = completedAt.toISOString();
      subtask.status = 'done';
      if (!subtask.actualMinutes) subtask.actualMinutes = subtask.estimated;
    });

    const state = {
      version: APP_VERSION,
      profile,
      tasks,
      plan: {
        generatedAt: now.toISOString(),
        buffers: []
      },
      meta: {
        configDirty: false,
        lastCascade: null,
        lastRescue: null,
        createdAt: now.toISOString()
      }
    };

    const scheduled = computeSchedule({
      tasks: state.tasks,
      profile: state.profile,
      now,
      options: { source: 'seed' }
    });

    applyScheduleResultToState(state, scheduled, { onlyTaskIds: state.tasks.map((task) => task.id) });

    // 让演示打开时至少有一个“进行中”的真实行动。
    const todayKey = dateKey(now);
    const todayAction = state.tasks
      .flatMap((task) => task.subtasks.map((subtask) => ({ task, subtask })))
      .find(({ subtask }) => subtask.status === 'todo' && subtask.planDate === todayKey);
    if (todayAction) todayAction.subtask.status = 'doing';

    recomputeState(state, now);
    return state;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== APP_VERSION || !Array.isArray(parsed.tasks) || !parsed.profile) return null;
      return parsed;
    } catch (error) {
      console.warn('读取本地数据失败，将使用新的示例数据。', error);
      return null;
    }
  }

  function saveState() {
    if (!state) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.warn('写入 localStorage 失败。', error);
      toast('本地存储空间不足，本次改动没有成功保存。', 'danger');
    }
  }

  function resetDemoData() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.warn(error);
    }
    window.location.reload();
  }

  /* ======================================================================
     3. 排期引擎
     ====================================================================== */

  function getUnavailableBlocksForDate(date, profile) {
    const day = isoWeekday(date);
    return (profile.unavailable || [])
      .filter((item) => Number(item.day) === day && minutesFromHHMM(item.start) != null && minutesFromHHMM(item.end) != null)
      .map((item) => ({
        ...item,
        startMin: minutesFromHHMM(item.start),
        endMin: minutesFromHHMM(item.end)
      }))
      .filter((item) => item.endMin > item.startMin)
      .sort((a, b) => a.startMin - b.startMin);
  }

  function getHighWindowsForDate(date, profile) {
    const day = isoWeekday(date);
    const windows = (profile.highEnergy || [])
      .filter((item) => Array.isArray(item.days) && item.days.map(Number).includes(day))
      .map((item) => ({
        ...item,
        start: minutesFromHHMM(item.start),
        end: minutesFromHHMM(item.end)
      }))
      .filter((item) => item.start != null && item.end != null && item.end > item.start)
      .map((item) => ({ start: Math.max(BASE_START, item.start), end: Math.min(BASE_END, item.end) }))
      .filter((item) => item.end > item.start);
    return mergeIntervals(windows);
  }

  function mergeIntervals(intervals) {
    if (!intervals.length) return [];
    const sorted = intervals
      .map((item) => ({ start: Number(item.start), end: Number(item.end) }))
      .sort((a, b) => a.start - b.start);
    const merged = [sorted[0]];
    for (let i = 1; i < sorted.length; i += 1) {
      const last = merged[merged.length - 1];
      const current = sorted[i];
      if (current.start <= last.end) {
        last.end = Math.max(last.end, current.end);
      } else {
        merged.push({ ...current });
      }
    }
    return merged;
  }

  function subtractIntervals(start, end, blocks) {
    const clipped = blocks
      .map((item) => ({
        start: Math.max(start, Number(item.start)),
        end: Math.min(end, Number(item.end))
      }))
      .filter((item) => Number.isFinite(item.start) && Number.isFinite(item.end) && item.end > item.start)
      .sort((a, b) => a.start - b.start);

    const result = [];
    let cursor = start;
    clipped.forEach((block) => {
      if (block.start > cursor) result.push({ start: cursor, end: Math.min(block.start, end) });
      cursor = Math.max(cursor, block.end);
    });
    if (cursor < end) result.push({ start: cursor, end });
    return result.filter((item) => item.end - item.start >= 5);
  }

  function intersectIntervals(a, b) {
    const result = [];
    a.forEach((left) => {
      b.forEach((right) => {
        const start = Math.max(left.start, right.start);
        const end = Math.min(left.end, right.end);
        if (end - start >= 5) result.push({ start, end });
      });
    });
    return result.sort((x, y) => x.start - y.start);
  }

  function createDayOccupancy() {
    return { events: [], taskCount: 0, highCount: 0 };
  }

  function addOccupancyEvent(occupancy, event) {
    occupancy.events.push(event);
    if (event.kind === 'task') {
      occupancy.taskCount += 1;
      if (event.cognitive === 'high') occupancy.highCount += 1;
    }
  }

  function normalizeShiftValue(value) {
    return clamp(safeNumber(value, 0), -4, 4);
  }

  function getTaskPendingMinutes(task) {
    return sum(task.subtasks.filter((subtask) => subtask.status !== 'done').map((subtask) => subtask.estimated));
  }

  /**
   * 纯排期计算：返回 assignments / failures / buffers，不直接改写任务。
   * 关键约束：
   * - 08:00–23:00 之外不排任务
   * - 课表与不可用时间不可占用
   * - 高认知任务优先进入高效时段；同一天尽量不超过 1 个高认知任务
   * - 每日子任务数量不超过 profile.dailyLimit
   * - 深度任务需要连续整块；碎片任务优先进小空隙
   * - 前后置关系必须满足；高返工任务后自动预留缓冲
   */
  function computeSchedule({ tasks, profile, now = new Date(), options = {} }) {
    const opts = {
      onlyTaskId: options.onlyTaskId || null,
      skipTaskIds: new Set(options.skipTaskIds || []),
      fixedSubtaskIds: new Set(options.fixedSubtaskIds || []),
      extraBusy: Array.isArray(options.extraBusy) ? options.extraBusy : [],
      bufferScale: options.bufferScale == null ? 1 : options.bufferScale,
      dailyLimit: clamp(safeNumber(options.dailyLimit, profile.dailyLimit || 4), 1, 12),
      startMode: options.startMode || profile.style || 'early',
      aggressive: Boolean(options.aggressive),
      includeDeferred: Boolean(options.includeDeferred),
      minDateBySubtask: options.minDateBySubtask || {},
      horizonDays: options.horizonDays || 60,
      variant: options.variant || null,
      balanceDays: Boolean(options.balanceDays),
      sprintLeadDays: Number.isFinite(options.sprintLeadDays) ? options.sprintLeadDays : null
    };

    const allSubtasks = tasks.flatMap((task) => task.subtasks.map((subtask) => ({ task, subtask })));
    const allSubtaskMap = new Map(allSubtasks.map((item) => [item.subtask.id, item]));
    const targetTasks = tasks.filter((task) => {
      if (task.status === 'done') return false;
      if (task.deferred && !opts.includeDeferred) return false;
      if (opts.onlyTaskId && task.id !== opts.onlyTaskId) return false;
      if (opts.skipTaskIds.has(task.id)) return false;
      return true;
    });

    const nodes = [];
    targetTasks.forEach((task) => {
      task.subtasks
        .filter((subtask) => subtask.status !== 'done' && !opts.fixedSubtaskIds.has(subtask.id))
        .forEach((subtask, index) => {
          nodes.push({
            task,
            subtask,
            order: Number.isFinite(subtask.order) ? subtask.order : index,
            nodeId: subtask.id
          });
        });
    });

    const nodeMap = new Map(nodes.map((node) => [node.nodeId, node]));
    const children = new Map(nodes.map((node) => [node.nodeId, []]));
    const indegree = new Map(nodes.map((node) => [node.nodeId, 0]));
    const blockedDependencies = new Map();

    nodes.forEach((node) => {
      (node.subtask.dependIds || []).forEach((depId) => {
        if (nodeMap.has(depId)) {
          indegree.set(node.nodeId, indegree.get(node.nodeId) + 1);
          if (!children.has(depId)) children.set(depId, []);
          children.get(depId).push(node.nodeId);
        } else {
          const depItem = allSubtaskMap.get(depId);
          if (!depItem) return;
          if (depItem.subtask.status === 'done') return;
          if (opts.fixedSubtaskIds.has(depId) && depItem.subtask.planDate) return;
          if (!blockedDependencies.has(node.nodeId)) blockedDependencies.set(node.nodeId, []);
          blockedDependencies.get(node.nodeId).push(depId);
        }
      });
    });

    const occupancy = new Map();
    function ensureDay(key) {
      if (!occupancy.has(key)) occupancy.set(key, createDayOccupancy());
      return occupancy.get(key);
    }

    opts.extraBusy.forEach((event) => {
      if (!event || !event.date) return;
      const day = ensureDay(event.date);
      addOccupancyEvent(day, { ...event });
    });

    const assignments = new Map();
    const failures = [];
    const buffers = [];
    const scheduledIds = new Set();
    const assignedEnds = new Map();

    const ready = nodes.filter((node) => indegree.get(node.nodeId) === 0);

    function getTaskUrgency(task) {
      // DDL 仍是第一位，但优先级 / 课程权重可以在截止日相邻时拉开差距。
      const dueDays = (new Date(task.deadline).getTime() - now.getTime()) / DAY_MS;
      const priorityBoost = task.priority === 'high' ? 0.65 : task.priority === 'low' ? -0.35 : 0;
      const courseBoost = ((Number(profile.coursePriority?.[task.course]) || 3) - 3) * 0.12;
      const weightBoost = (Number(task.weight) || 0) / 100 * 0.2;
      return dueDays - priorityBoost - courseBoost - weightBoost;
    }

    const compareNode = (a, b) => {
      const urgencyA = getTaskUrgency(a.task);
      const urgencyB = getTaskUrgency(b.task);
      if (Math.abs(urgencyA - urgencyB) > 0.001) return urgencyA - urgencyB;
      // 同一任务内部，必须按拆解阶段推进。
      if (a.task.id === b.task.id) return a.order - b.order;
      const priorityA = PRIORITY_META[a.task.priority]?.rank || 2;
      const priorityB = PRIORITY_META[b.task.priority]?.rank || 2;
      if (priorityA !== priorityB) return priorityB - priorityA;
      if (a.order !== b.order) return a.order - b.order;
      return a.subtask.id.localeCompare(b.subtask.id);
    };

    function getTaskStartDate(task) {
      if (opts.aggressive || opts.startMode === 'early') return startOfDay(now);
      if (opts.startMode === 'sprint') {
        const total = getTaskPendingMinutes(task);
        const perDay = Math.max(1, (profile.focusMinutes || 50) * (opts.variant === 'sprint' ? 1.45 : 2));
        const leadDays = opts.sprintLeadDays != null
          ? Math.max(1, opts.sprintLeadDays)
          : Math.max(opts.variant === 'sprint' ? 1 : 2, Math.ceil(total / perDay));
        const threshold = addDays(startOfDay(new Date(task.deadline)), -leadDays);
        return threshold > startOfDay(now) ? threshold : startOfDay(now);
      }
      return startOfDay(now);
    }

    function getDependencyEarliest(node) {
      let earliest = null;
      (node.subtask.dependIds || []).forEach((depId) => {
        const depItem = allSubtaskMap.get(depId);
        if (!depItem) return;
        if (depItem.subtask.status === 'done') return;
        let end = null;
        if (assignedEnds.has(depId)) {
          end = assignedEnds.get(depId);
        } else if (opts.fixedSubtaskIds.has(depId)) {
          end = subtaskEnd(depItem.subtask);
        }
        if (end && (!earliest || end > earliest)) earliest = end;
      });
      return earliest;
    }

    function getSlotForDay({ date, duration, timeType, minStart, maxEnd, occupancyForDay, profileRef }) {
      const dateObj = new Date(date);
      const unavailable = getUnavailableBlocksForDate(dateObj, profileRef).map((item) => ({
        start: item.startMin,
        end: item.endMin
      }));
      const busy = occupancyForDay.events.map((event) => ({ start: event.startMin, end: event.endMin }));
      const free = subtractIntervals(BASE_START, Math.min(BASE_END, maxEnd), [...unavailable, ...busy]);
      if (!free.length) return null;
      const highWindows = getHighWindowsForDate(dateObj, profileRef);
      const clippedMinStart = Math.max(minStart, BASE_START);
      const highFree = [];
      const normalFree = [];

      free.forEach((interval) => {
        const highOverlap = intersectIntervals([interval], highWindows);
        const highParts = highOverlap;
        const normalParts = subtractIntervals(interval.start, interval.end, highWindows);
        highParts.forEach((part) => highFree.push({ ...part, wholeStart: interval.start, wholeEnd: interval.end }));
        normalParts.forEach((part) => normalFree.push({ ...part, wholeStart: interval.start, wholeEnd: interval.end }));
      });

      function candidatesFrom(parts) {
        return parts
          .map((part) => {
            const start = roundUpTo(Math.max(part.start, clippedMinStart), 5);
            const end = start + duration;
            if (end <= part.end && end <= maxEnd) {
              return { start, end, freeEnd: part.end, high: timeType === 'deep' ? isHighPart(part) : false };
            }
            return null;
          })
          .filter(Boolean);
      }

      function isHighPart(part) {
        return highWindows.some((window) => part.start >= window.start && part.end <= window.end);
      }

      if (timeType === 'deep') {
        const highCandidates = candidatesFrom(highFree).sort((a, b) => a.start - b.start);
        if (highCandidates.length) return { ...highCandidates[0], high: true };
        const normalCandidates = candidatesFrom(normalFree).sort((a, b) => a.start - b.start);
        if (normalCandidates.length) return { ...normalCandidates[0], high: false };
      } else {
        // 碎片任务：先填短空隙，再填普通时段，最后才借用高效时段。
        const normalCandidates = candidatesFrom(normalFree);
        const sortedGaps = normalCandidates.sort((a, b) => {
          const gapA = a.freeEnd - a.start;
          const gapB = b.freeEnd - b.start;
          return gapA - gapB || a.start - b.start;
        });
        if (sortedGaps.length) return { ...sortedGaps[0], high: false };
        const highCandidates = candidatesFrom(highFree).sort((a, b) => a.start - b.start);
        if (highCandidates.length) return { ...highCandidates[0], high: true };
      }
      return null;
    }

    function findPlacementForNode(node, { allowHighStack = false } = {}) {
      const taskDeadline = new Date(node.task.deadline);
      if (taskDeadline < now) {
        return { failure: '已超过截止时间，无法继续排期' };
      }
      const thresholdDate = getTaskStartDate(node.task);
      if (thresholdDate > endOfDay(taskDeadline)) {
        return { failure: '按照冲刺排期，启动窗口已经晚于截止时间' };
      }
      const minDateExtra = opts.minDateBySubtask[node.subtask.id] ? parseDateKey(opts.minDateBySubtask[node.subtask.id]) : null;
      const dependencyEnd = getDependencyEarliest(node);
      const startDate = maxDate(startOfDay(now), startOfDay(thresholdDate), minDateExtra || startOfDay(now), dependencyEnd ? startOfDay(dependencyEnd) : startOfDay(now));
      const lastDate = startOfDay(taskDeadline);
      const maxHighCount = allowHighStack ? 2 : 1;
      const duration = node.subtask.estimated;
      let cursor = new Date(startDate);
      const balancedCandidates = [];

      for (let guard = 0; guard < opts.horizonDays && cursor <= lastDate; guard += 1) {
        const day = ensureDay(dateKey(cursor));
        if (day.taskCount < opts.dailyLimit && !(node.subtask.cognitive === 'high' && day.highCount >= maxHighCount)) {
          const isToday = dateKey(cursor) === dateKey(now);
          let minStart = BASE_START;
          if (isToday) minStart = Math.max(minStart, roundUpTo(minutesOfDay(now) + 10, 5));
          if (dependencyEnd && dateKey(dependencyEnd) === dateKey(cursor)) {
            minStart = Math.max(minStart, roundUpTo(minutesOfDay(dependencyEnd) + 5, 5));
          }
          const deadlineDateKey = dateKey(taskDeadline);
          let maxEnd = BASE_END;
          if (dateKey(cursor) === deadlineDateKey) {
            maxEnd = Math.min(BASE_END, minutesOfDay(taskDeadline));
          }
          const slot = getSlotForDay({
            date: cursor,
            duration,
            timeType: node.subtask.timeType,
            minStart,
            maxEnd,
            occupancyForDay: day,
            profileRef: profile
          });
          if (slot) {
            const placement = {
              date: dateKey(cursor),
              startMin: slot.start,
              endMin: slot.end,
              high: slot.high,
              freeEnd: slot.freeEnd,
              stacked: day.highCount >= 1 && node.subtask.cognitive === 'high',
              occupancy: day
            };
            if (!opts.balanceDays) return placement;
            balancedCandidates.push(placement);
          }
        }
        cursor = addDays(cursor, 1);
      }

      if (opts.balanceDays && balancedCandidates.length) {
        // 急救模式下优先选择“当下负载更轻”的合法日期，避免把某一天再度塞爆。
        const loadScore = (placement) => {
          const taskEvents = placement.occupancy.events.filter((event) => event.kind === 'task');
          const existingMinutes = sum(taskEvents.map((event) => Math.max(0, event.endMin - event.startMin)));
          const cognitiveWeightValue = taskEvents.reduce((total, event) => {
            return total + (event.cognitive === 'high' ? 3 : event.cognitive === 'medium' ? 2 : 1);
          }, 0);
          const newCognitiveWeight = node.subtask.cognitive === 'high' ? 3 : node.subtask.cognitive === 'medium' ? 2 : 1;
          const capacityMin = Math.max(60, opts.dailyLimit * (profile.focusMinutes || 50));
          const timeRatio = (existingMinutes + duration) / capacityMin;
          const countRatio = (placement.occupancy.taskCount + 1) / opts.dailyLimit;
          const cognitiveRatio = (cognitiveWeightValue + newCognitiveWeight) / (opts.dailyLimit * 2);
          const rawLoad = 0.46 * Math.min(1.4, timeRatio) + 0.24 * Math.min(1.4, countRatio) + 0.3 * Math.min(1.4, cognitiveRatio);
          const offPeakPenalty = node.subtask.timeType === 'deep' && !placement.high ? 0.16 : 0;
          const stackPenalty = node.subtask.cognitive === 'high' && placement.occupancy.highCount > 0 ? 0.12 : 0;
          const datePenalty = diffDays(now, parseDateKey(placement.date)) * 0.012;
          return rawLoad + offPeakPenalty + stackPenalty + datePenalty;
        };
        return [...balancedCandidates].sort((a, b) => loadScore(a) - loadScore(b) || a.startMin - b.startMin)[0];
      }

      const daysText = Math.max(0, diffDays(now, taskDeadline));
      if (daysText <= 0) return { failure: '截止当天已没有连续可用时间' };
      return { failure: 'DDL 前没有同时满足课时表和每日上限的时间块' };
    }

    while (ready.length) {
      ready.sort(compareNode);
      const node = ready.shift();
      const blocked = blockedDependencies.get(node.nodeId) || [];
      const failedDeps = (node.subtask.dependIds || []).filter((depId) => {
        if (!nodeMap.has(depId) || scheduledIds.has(depId)) return false;
        return true;
      });
      const depFailed = failedDeps.some((depId) => failures.some((failure) => failure.subtaskId === depId));

      if (blocked.length || depFailed) {
        failures.push({
          taskId: node.task.id,
          taskName: node.task.name,
          subtaskId: node.subtask.id,
          subtaskName: node.subtask.name,
          reason: blocked.length ? '前置步骤尚未排入计划' : '前置步骤没有可用的排期'
        });
      } else {
        let placement = findPlacementForNode(node, { allowHighStack: false });
        if (!placement.failure) {
          commitPlacement(node, placement, false);
        } else if (node.subtask.cognitive === 'high') {
          placement = findPlacementForNode(node, { allowHighStack: true });
          if (!placement.failure) commitPlacement(node, placement, true);
          else registerFailure(node, placement.failure);
        } else {
          registerFailure(node, placement.failure);
        }
      }

      (children.get(node.nodeId) || []).forEach((childId) => {
        indegree.set(childId, Math.max(0, indegree.get(childId) - 1));
        if (indegree.get(childId) === 0) {
          const childNode = nodeMap.get(childId);
          if (childNode && !ready.includes(childNode) && !scheduledIds.has(childId) && !failures.some((failure) => failure.subtaskId === childId)) {
            ready.push(childNode);
          }
        }
      });
    }

    // 处理依赖环 / 没有进入队列的节点，保证每个待办都有明确结果。
    nodes.forEach((node) => {
      if (assignments.has(node.nodeId) || failures.some((failure) => failure.subtaskId === node.nodeId)) return;
      failures.push({
        taskId: node.task.id,
        taskName: node.task.name,
        subtaskId: node.subtask.id,
        subtaskName: node.subtask.name,
        reason: '前置依赖形成闭环或尚未解除'
      });
    });

    return {
      assignments,
      failures,
      buffers,
      scheduledIds,
      taskIds: uniq(nodes.map((node) => node.task.id)),
      generatedAt: new Date().toISOString(),
      options: opts
    };

    function registerFailure(node, reason) {
      failures.push({
        taskId: node.task.id,
        taskName: node.task.name,
        subtaskId: node.subtask.id,
        subtaskName: node.subtask.name,
        reason
      });
    }

    function commitPlacement(node, placement, stacked) {
      const day = placement.occupancy;
      const startMin = placement.startMin;
      const endMin = placement.endMin;
      const assignment = {
        date: placement.date,
        startMin,
        endMin,
        start: hhmmFromMinutes(startMin),
        end: hhmmFromMinutes(endMin),
        duration: node.subtask.estimated,
        high: placement.high,
        offPeak: node.subtask.timeType === 'deep' && !placement.high,
        stacked: Boolean(stacked || placement.stacked),
        bufferMinutes: 0
      };

      addOccupancyEvent(day, {
        kind: 'task',
        taskId: node.task.id,
        subtaskId: node.subtask.id,
        title: node.subtask.name,
        cognitive: node.subtask.cognitive,
        timeType: node.subtask.timeType,
        startMin,
        endMin
      });

      // 单次专注之间的短休息，避免无间断堆满。
      const breakMinutes = node.subtask.timeType === 'deep' ? 10 : 5;
      const bufferWanted = node.subtask.rework === 'high'
        ? Math.max(0, roundTo(profile.bufferMinutes * opts.bufferScale, 5))
        : 0;
      let postEnd = endMin;

      if (bufferWanted > 0) {
        const bufferEnd = Math.min(placement.freeEnd, BASE_END, endMin + bufferWanted);
        if (bufferEnd > endMin) {
          const actualBuffer = bufferEnd - endMin;
          assignment.bufferMinutes = actualBuffer;
          addOccupancyEvent(day, {
            kind: 'buffer',
            taskId: node.task.id,
            subtaskId: node.subtask.id,
            startMin: endMin,
            endMin: bufferEnd
          });
          buffers.push({
            id: uid('buffer'),
            taskId: node.task.id,
            subtaskId: node.subtask.id,
            date: placement.date,
            start: hhmmFromMinutes(endMin),
            end: hhmmFromMinutes(bufferEnd),
            minutes: actualBuffer,
            label: '返工缓冲'
          });
          postEnd = bufferEnd;
        }
      }

      if (placement.freeEnd - postEnd >= breakMinutes) {
        addOccupancyEvent(day, {
          kind: 'break',
          taskId: node.task.id,
          subtaskId: node.subtask.id,
          startMin: postEnd,
          endMin: postEnd + breakMinutes
        });
      }

      assignments.set(node.subtask.id, assignment);
      scheduledIds.add(node.nodeId);
      assignedEnds.set(node.nodeId, combineDateAndMinutes(parseDateKey(placement.date), endMin));
    }
  }

  function maxDate(...dates) {
    return new Date(Math.max(...dates.filter(Boolean).map((date) => new Date(date).getTime())));
  }

  function applyScheduleResultToState(targetState, result, options = {}) {
    const onlyTaskIds = options.onlyTaskIds ? new Set(options.onlyTaskIds) : null;
    const preserveIds = new Set(options.preserveSubtaskIds || []);
    const affectedTaskIds = new Set();

    targetState.tasks.forEach((task) => {
      if (onlyTaskIds && !onlyTaskIds.has(task.id)) return;
      affectedTaskIds.add(task.id);
      task.subtasks.forEach((subtask) => {
        if (subtask.status === 'done' || preserveIds.has(subtask.id)) return;
        const assignment = result.assignments.get(subtask.id);
        subtask.planDate = null;
        subtask.start = null;
        subtask.end = null;
        subtask.offPeak = false;
        subtask.stacked = false;
        if (assignment) {
          subtask.planDate = assignment.date;
          subtask.start = assignment.start;
          subtask.end = assignment.end;
          subtask.offPeak = assignment.offPeak;
          subtask.stacked = assignment.stacked;
        }
      });
    });

    const keepBuffers = (targetState.plan.buffers || []).filter((buffer) => {
      if (affectedTaskIds.has(buffer.taskId)) return false;
      return true;
    });
    const newBuffers = (result.buffers || []).filter((buffer) => affectedTaskIds.has(buffer.taskId));
    targetState.plan.buffers = [...keepBuffers, ...newBuffers];
    targetState.plan.generatedAt = result.generatedAt || new Date().toISOString();
    return result;
  }

  function buildExtraBusyFromState(excludeTaskId = null, options = {}) {
    const events = [];
    state.tasks.forEach((task) => {
      if (excludeTaskId && task.id === excludeTaskId) return;
      task.subtasks
        .filter((subtask) => subtask.status !== 'done' && subtask.planDate && subtask.start && subtask.end)
        .forEach((subtask) => {
          const startMin = minutesFromHHMM(subtask.start);
          const endMin = minutesFromHHMM(subtask.end);
          if (startMin == null || endMin == null) return;
          events.push({
            date: subtask.planDate,
            startMin,
            endMin,
            kind: 'task',
            taskId: task.id,
            subtaskId: subtask.id,
            title: subtask.name,
            cognitive: subtask.cognitive,
            timeType: subtask.timeType
          });
        });
    });
    (state.plan.buffers || []).forEach((buffer) => {
      if (excludeTaskId && buffer.taskId === excludeTaskId) return;
      const startMin = minutesFromHHMM(buffer.start);
      const endMin = minutesFromHHMM(buffer.end);
      if (startMin == null || endMin == null) return;
      events.push({
        date: buffer.date,
        startMin,
        endMin,
        kind: 'buffer',
        taskId: buffer.taskId,
        subtaskId: buffer.subtaskId
      });
    });
    return events;
  }

  function regenerateAllPlans({ now = new Date(), source = 'manual', rescue = false } = {}) {
    state.tasks.forEach((task) => {
      if (task.status !== 'done') task.deferred = false;
    });
    const result = computeSchedule({
      tasks: state.tasks,
      profile: state.profile,
      now,
      options: {
        source,
        aggressive: rescue,
        bufferScale: rescue ? 0.4 : 1,
        dailyLimit: rescue ? state.profile.dailyLimit + 2 : state.profile.dailyLimit,
        startMode: rescue ? 'early' : state.profile.style
      }
    });
    applyScheduleResultToState(state, result, { onlyTaskIds: state.tasks.map((task) => task.id) });
    recomputeState(state, now);
    saveState();
    return result;
  }

  /* ======================================================================
     4. 风险、压力与复盘计算
     ====================================================================== */

  function getAllSubtasks(tasks = state.tasks) {
    return tasks.flatMap((task) => task.subtasks.map((subtask) => ({ task, subtask })));
  }

  function findTask(taskId) {
    return state.tasks.find((task) => task.id === taskId);
  }

  function findSubtask(taskId, subtaskId) {
    const task = findTask(taskId);
    if (!task) return null;
    return task.subtasks.find((subtask) => subtask.id === subtaskId) || null;
  }

  function getDescendantIds(task, subtaskId) {
    const result = new Set();
    const visit = (parentId) => {
      task.subtasks.forEach((subtask) => {
        if ((subtask.dependIds || []).includes(parentId) && !result.has(subtask.id)) {
          result.add(subtask.id);
          visit(subtask.id);
        }
      });
    };
    visit(subtaskId);
    return result;
  }

  function evaluateTaskRisk(task, context) {
    const now = context.now || new Date();
    const profile = context.profile;
    const buffers = context.buffers || [];
    const deadline = new Date(task.deadline);
    const pending = task.subtasks.filter((subtask) => subtask.status !== 'done');
    const done = task.subtasks.filter((subtask) => subtask.status === 'done');
    const total = task.subtasks.length;
    const progress = total ? done.length / total : 0;
    const remainingMinutes = sum(pending.map((subtask) => subtask.estimated));
    const pendingWithPlan = pending.filter((subtask) => subtask.planDate && subtask.start && subtask.end);
    const unplanned = pending.filter((subtask) => !subtask.planDate || !subtask.start || !subtask.end);
    const overdueSteps = pending.filter((subtask) => {
      const end = subtaskEnd(subtask);
      return end && end < now;
    });
    const lastEnd = pendingWithPlan.reduce((latest, subtask) => {
      const end = subtaskEnd(subtask);
      return end && (!latest || end > latest) ? end : latest;
    }, null);
    const estimatedLate = Boolean(lastEnd && lastEnd > deadline);
    const deadlinePassed = deadline < now && pending.length > 0;
    const days = daysLeft(task.deadline, now);
    const activeOtherTasks = (context.tasks || state.tasks).filter((other) => other.id !== task.id && other.status !== 'done');
    const clusterTasks = activeOtherTasks.filter((other) => {
      const otherDeadline = new Date(other.deadline);
      return Math.abs(otherDeadline - deadline) <= 72 * 60 * 60 * 1000;
    });
    const offPeakSteps = pendingWithPlan.filter((subtask) => {
      if (subtask.timeType !== 'deep') return false;
      const startMin = minutesFromHHMM(subtask.start);
      const endMin = minutesFromHHMM(subtask.end);
      const date = parseDateKey(subtask.planDate);
      return date && !isTimeWithinHighEnergy(date, startMin, endMin, profile);
    });
    const highReworkPending = pending.filter((subtask) => subtask.rework === 'high');
    const neededBuffer = highReworkPending.length * Number(profile.bufferMinutes || 0);
    const taskBuffers = buffers.filter((buffer) => buffer.taskId === task.id);
    const reservedBuffer = sum(taskBuffers.map((buffer) => Number(buffer.minutes) || 0));
    const bufferShort = highReworkPending.length > 0 && neededBuffer > 0 && reservedBuffer < Math.max(10, neededBuffer * 0.55);
    const highByDay = new Map();
    pendingWithPlan.forEach((subtask) => {
      if (subtask.cognitive !== 'high') return;
      highByDay.set(subtask.planDate, (highByDay.get(subtask.planDate) || 0) + 1);
    });
    const stackedDays = Array.from(highByDay.entries()).filter(([, count]) => count > 1).map(([date]) => date);
    const totalWindow = Math.max(1, deadline.getTime() - new Date(task.createdAt).getTime());
    const elapsedRatio = clamp((now.getTime() - new Date(task.createdAt).getTime()) / totalWindow, 0, 1);
    const progressLag = total > 1 ? elapsedRatio - progress : 0;
    const lagThreshold = days <= 3 ? 0.12 : days <= 5 ? 0.2 : 0.35;
    const significantLag = progressLag > lagThreshold;
    const notes = [];
    let level = 'safe';

    if (!pending.length && total > 0) {
      return {
        level: 'safe',
        score: 0,
        notes: ['全部步骤已完成，允许自己真正收工一次。'],
        progress: 1,
        daysLeft: days,
        remainingMinutes: 0,
        overdueCount: 0,
        unplannedCount: 0,
        clusterCount: clusterTasks.length,
        bufferReserved: reservedBuffer,
        bufferNeeded: neededBuffer,
        completedSubtasks: done.length,
        totalSubtasks: total,
        lastEnd,
        deadlinePassed: false
      };
    }

    if (deadlinePassed) {
      level = 'danger';
      notes.push(`截止时间已经过去，仍有 ${pending.length} 个步骤没有完成；请先和老师确认补交方式，再启动急救重排。`);
    } else if (overdueSteps.length) {
      level = 'danger';
      notes.push(`有 ${overdueSteps.length} 个步骤超过了原计划时段，后续依赖会被连锁影响。`);
    } else if (unplanned.length) {
      level = 'danger';
      notes.push(`有 ${unplanned.length} 个步骤目前排不进 DDL 前，需要压缩任务或调整节奏。`);
    } else if (estimatedLate) {
      level = 'danger';
      notes.push(`按现有计划预计 ${formatDateCN(lastEnd, false)} 才能收尾，晚于任务截止时间。`);
    } else if (days <= 0) {
      level = 'danger';
      notes.push('距离截止不足 24 小时，剩余步骤需要今日集中处理。');
    }

    if (level !== 'danger' && ((significantLag && days <= 4) || (days <= 1 && remainingMinutes > 0) || (stackedDays.length && days <= 3))) {
      level = 'danger';
    } else if (level === 'safe' && (days <= 3 || clusterTasks.length || offPeakSteps.length || bufferShort || significantLag || stackedDays.length)) {
      level = 'tense';
    }

    if (level === 'safe') notes.push('高能时段与深度任务匹配，返工缓冲也在计划内。保持这个节奏。');
    if (days >= 0 && level !== 'danger') {
      notes.push(`距 DDL ${Math.max(0, days)} 天，仍有 ${formatDuration(remainingMinutes)} 未完成。`);
    }
    if (clusterTasks.length) {
      notes.push(`DDL 扎堆：另有 ${clusterTasks.length} 项任务在 72 小时内截止，像一个小型考试周。`);
    }
    if (offPeakSteps.length && level !== 'safe') {
      notes.push(`高难度任务有 ${offPeakSteps.length} 个落在非高效时段，启动阻力会变大。`);
    }
    if (bufferShort) {
      notes.push(`缓冲不足：高返工步骤还差 ${formatDuration(Math.max(0, neededBuffer - reservedBuffer))} 修改窗口，建议至少留 ${formatDuration(neededBuffer)}。`);
    }
    if (stackedDays.length) {
      notes.push(`有 ${stackedDays.length} 天叠放了 2 个高认知步骤，切换成本偏高。`);
    }
    if (significantLag && days > 0) {
      notes.push(`进度落后于时间轴：按时间本应完成约 ${Math.round(Math.min(0.95, elapsedRatio) * 100)}%，目前 ${Math.round(progress * 100)}%。`);
    }
    if (task.deferred) {
      notes.unshift('该任务已被手动后置，暂时没有占用本周排期；可在任务详情中重新排入，或在配置页重新生成计划。');
    }
    if (!notes.length) {
      notes.push('当前计划没有检测到明显冲突。');
    }

    let score = 12;
    score += clamp(30 - Math.max(0, days) * 4, 0, 30);
    score += Math.min(25, Math.max(0, progressLag) * 30);
    score += Math.min(14, overdueSteps.length * 10);
    score += Math.min(12, unplanned.length * 6);
    score += Math.min(12, clusterTasks.length * 7);
    score += offPeakSteps.length ? 6 : 0;
    score += stackedDays.length ? 6 : 0;
    score += bufferShort ? 5 : 0;
    if (deadlinePassed || estimatedLate) score += 20;
    score = clamp(Math.round(score), 8, 100);
    if (level === 'danger') score = Math.max(score, 76);
    if (level === 'tense') score = clamp(score, 45, 74);
    if (level === 'safe') score = Math.min(score, 42);

    return {
      level,
      score,
      notes: Array.from(new Set(notes)).slice(0, 4),
      progress,
      daysLeft: days,
      remainingMinutes,
      overdueCount: overdueSteps.length,
      unplannedCount: unplanned.length,
      clusterCount: clusterTasks.length,
      bufferReserved: reservedBuffer,
      bufferNeeded: neededBuffer,
      completedSubtasks: done.length,
      totalSubtasks: total,
      lastEnd,
      deadlinePassed,
      offPeakCount: offPeakSteps.length,
      stackedDays
    };
  }

  function recomputeState(targetState = state, now = new Date()) {
    const context = {
      tasks: targetState.tasks,
      profile: targetState.profile,
      buffers: targetState.plan?.buffers || [],
      now
    };
    targetState.tasks.forEach((task) => {
      const pending = task.subtasks.filter((subtask) => subtask.status !== 'done');
      if (!pending.length && task.subtasks.length) task.status = 'done';
      else if (task.status === 'done' && pending.length) task.status = 'active';
      task.risk = evaluateTaskRisk(task, context);
    });
    return targetState;
  }

  function getRiskCounts(tasks = state.tasks) {
    const active = tasks.filter((task) => task.status !== 'done');
    return {
      danger: active.filter((task) => task.risk.level === 'danger').length,
      tense: active.filter((task) => task.risk.level === 'tense').length,
      safe: active.filter((task) => task.risk.level === 'safe').length,
      total: active.length
    };
  }

  function getDayPressure(dateOrKey, context = {}) {
    const profile = context.profile || state.profile;
    const tasks = context.tasks || state.tasks;
    const key = typeof dateOrKey === 'string' ? dateOrKey : dateKey(dateOrKey);
    const items = getAllSubtasks(tasks).filter(({ subtask }) => subtask.planDate === key);
    const duration = sum(items.map(({ subtask }) => {
      if (!subtask.start || !subtask.end) return subtask.estimated || 0;
      const start = minutesFromHHMM(subtask.start);
      const end = minutesFromHHMM(subtask.end);
      return start != null && end != null ? Math.max(0, end - start) : subtask.estimated || 0;
    }));
    const high = items.filter(({ subtask }) => subtask.cognitive === 'high').length;
    const medium = items.filter(({ subtask }) => subtask.cognitive === 'medium').length;
    const low = items.filter(({ subtask }) => subtask.cognitive === 'low').length;
    const cognitiveLoad = high * 3 + medium * 2 + low;
    const count = items.length;
    const limit = Math.max(1, Number(profile.dailyLimit) || 4);
    const focus = Math.max(25, Number(profile.focusMinutes) || 50);
    const capacityMinutes = Math.max(60, limit * focus);
    const timeLoad = clamp(duration / capacityMinutes, 0, 1.4);
    const countLoad = clamp(count / limit, 0, 1.4);
    const cognitiveLoadRatio = clamp(cognitiveLoad / (limit * 2), 0, 1.4);
    const score = clamp(Math.round((timeLoad * 0.46 + countLoad * 0.24 + cognitiveLoadRatio * 0.3) * 100), 0, 100);
    let level = 'safe';
    if (score >= 80) level = 'danger';
    else if (score >= 55) level = 'tense';
    if (!count) level = 'safe';
    return {
      date: key,
      items,
      duration,
      count,
      high,
      medium,
      low,
      cognitiveLoad,
      score: count ? score : 0,
      level,
      timeLoad,
      countLoad,
      cognitiveLoadRatio,
      limit,
      capacityMinutes
    };
  }

  function getNextSevenDays(now = new Date()) {
    return Array.from({ length: 7 }, (_, index) => {
      const date = addDays(startOfDay(now), index);
      const pressure = getDayPressure(date, { now });
      return { date, key: dateKey(date), pressure };
    });
  }

  function getPeakDay(days) {
    return [...days].sort((a, b) => b.pressure.score - a.pressure.score || a.date - b.date)[0] || null;
  }

  function getTaskProgress(task) {
    const total = task.subtasks.length;
    const done = task.subtasks.filter((subtask) => subtask.status === 'done').length;
    return { done, total, ratio: total ? done / total : 0 };
  }

  function getWeekDailyStats(weekStart, tasks = state.tasks) {
    const startKey = dateKey(weekStart);
    const endKey = dateKey(addDays(weekStart, 6));
    const all = getAllSubtasks(tasks).filter(({ subtask }) => subtask.planDate && subtask.planDate >= startKey && subtask.planDate <= endKey);
    const completed = all.filter(({ subtask }) => subtask.status === 'done');
    const pending = all.filter(({ subtask }) => subtask.status !== 'done');
    const daily = Array.from({ length: 7 }, (_, index) => {
      const key = dateKey(addDays(weekStart, index));
      const dayItems = all.filter(({ subtask }) => subtask.planDate === key);
      const dayDone = dayItems.filter(({ subtask }) => subtask.status === 'done');
      return {
        date: addDays(weekStart, index),
        key,
        items: dayItems,
        planned: dayItems.length,
        done: dayDone.length,
        minutes: sum(dayItems.map(({ subtask }) => subtask.estimated))
      };
    });
    return { all, completed, pending, daily, startKey, endKey };
  }

  function getReviewData(weekStart, now = new Date()) {
    const week = getWeekDailyStats(weekStart);
    const totalPlanned = week.all.length;
    const completed = week.completed;
    const completionRate = totalPlanned ? Math.round((completed.length / totalPlanned) * 100) : 0;
    const completedOnTime = completed.filter(({ subtask }) => {
      const end = subtaskEnd(subtask);
      const completedAt = subtask.completedAt ? new Date(subtask.completedAt) : null;
      return Boolean(end && completedAt && completedAt <= end);
    }).length;
    const onTimeRate = completed.length ? Math.round((completedOnTime / completed.length) * 100) : 0;
    const focusMinutes = sum(completed.map(({ subtask }) => subtask.timeType === 'deep' ? (subtask.actualMinutes || subtask.estimated) : 0));
    const overdue = getAllSubtasks().filter(({ subtask }) => {
      if (subtask.status === 'done') return false;
      const end = subtaskEnd(subtask);
      return Boolean(end && end < now && subtask.planDate >= week.startKey && subtask.planDate <= week.endKey);
    });
    const overdueTasks = state.tasks.filter((task) => {
      if (task.status === 'done') return false;
      const deadline = new Date(task.deadline);
      return deadline < now && dateKey(deadline) <= week.endKey;
    });
    const byTypeMap = new Map();
    completed.forEach(({ task, subtask }) => {
      if (!subtask.actualMinutes || !subtask.estimated) return;
      const key = task.type || 'general';
      if (!byTypeMap.has(key)) byTypeMap.set(key, { type: key, estimated: 0, actual: 0, count: 0 });
      const entry = byTypeMap.get(key);
      entry.estimated += Number(subtask.estimated);
      entry.actual += Number(subtask.actualMinutes);
      entry.count += 1;
    });
    const byType = Array.from(byTypeMap.values())
      .map((entry) => ({
        ...entry,
        ratio: entry.estimated ? entry.actual / entry.estimated : 1,
        overMinutes: Math.max(0, entry.actual - entry.estimated)
      }))
      .sort((a, b) => b.ratio - a.ratio);
    const overallEstimated = sum(completed.map(({ subtask }) => subtask.estimated));
    const overallActual = sum(completed.map(({ subtask }) => subtask.actualMinutes || subtask.estimated));
    const overallRatio = overallEstimated ? overallActual / overallEstimated : 1;
    const suggestions = generateReviewSuggestions({
      completionRate,
      totalPlanned,
      completedCount: completed.length,
      onTimeRate,
      overdue,
      overdueTasks,
      byType,
      overallRatio,
      daily: week.daily,
      now
    });
    return {
      week,
      totalPlanned,
      completedCount: completed.length,
      completionRate,
      onTimeRate,
      completedOnTime,
      focusMinutes,
      overdue,
      overdueTasks,
      byType,
      overallRatio,
      overallEstimated,
      overallActual,
      suggestions
    };
  }

  /**
   * 本地规则复盘文案：只读取本机学习记录，不发起网络请求。
   */
  function generateReviewSuggestions(data) {
    const suggestions = [];
    if (!data.totalPlanned) {
      suggestions.push({
        title: '先把明天排进日历',
        text: '这一周还没有可统计的排期。先录入一个任务，让系统替你拆出第一步。'
      });
    } else if (data.completionRate >= 80) {
      suggestions.push({
        title: '这周的完成度很稳',
        text: `完成了 ${data.completedCount}/${data.totalPlanned} 个计划步骤。把当前节奏保留下来，比临时加量更重要。`
      });
    } else if (data.completionRate >= 55) {
      suggestions.push({
        title: '计划稍满，留白还不够',
        text: `完成率 ${data.completionRate}%。下周试着把每日任务上限下调 1 项，并把高返工步骤的缓冲写进计划。`
      });
    } else {
      suggestions.push({
        title: '不是自制力问题，是颗粒度问题',
        text: `本周计划完成率 ${data.completionRate}%。把“写论文”这类任务再拆小一倍，先做一个 25 分钟能开始的版本。`
      });
    }

    if (data.overdue.length) {
      const first = data.overdue[0]?.subtask.name || '';
      suggestions.push({
        title: '给逾期步骤一个更小的入口',
        text: `仍有 ${data.overdue.length} 个步骤超过原计划时段${first ? `，例如「${first}」` : ''}。下次把它们安排在刚上完相关课程的时段，启动成本更低。`
      });
    }

    if (data.byType.length) {
      const worst = data.byType[0];
      if (worst.ratio > 1.12) {
        const typeLabel = TYPE_META[worst.type]?.label || '这类任务';
        const percent = Math.round((worst.ratio - 1) * 100);
        suggestions.push({
          title: `你在「${typeLabel}」上容易低估时间`,
          text: `实际耗时比预估多 ${percent}%。下次录入同类任务时，把初稿 / 核心产出环节的预计时间上调 ${Math.max(10, Math.round(percent / 10) * 10)} 分钟，并预留一次独立返工。`
        });
      } else {
        suggestions.push({
          title: '耗时判断在变准',
          text: `已完成步骤的预估与真实投入相差约 ${Math.round(Math.abs(1 - data.overallRatio) * 100)}%。继续在完成时记录实际用时，复盘会更有用。`
        });
      }
    }

    const highPressureDay = [...data.daily].sort((a, b) => b.planned - a.planned)[0];
    if (highPressureDay && highPressureDay.planned >= 4) {
      suggestions.push({
        title: '把高峰日切成两个半天',
        text: `${formatDateCN(highPressureDay.date, true)}安排了 ${highPressureDay.planned} 个步骤。下次把其中一个改成“只启动 15 分钟”的版本，能明显减少拖延。`
      });
    }

    if (suggestions.length < 3) {
      suggestions.push({
        title: '保留一个无任务的晚上',
        text: '真正的恢复不是刷手机，而是让大脑知道今晚没有下一件事。每周至少留一个完全空的晚上。'
      });
    }

    return suggestions.slice(0, 4);
  }

  function getTaskDeadlineClass(deadline) {
    const date = new Date(deadline);
    const now = new Date();
    if (date < now) return 'danger';
    const days = daysLeft(deadline, now);
    if (days <= 2) return 'danger';
    if (days <= 4) return 'tense';
    return 'safe';
  }

  function getCourseList() {
    const names = new Set();
    state.profile.unavailable.filter((item) => item.type === 'course').forEach((item) => names.add(item.label));
    state.tasks.forEach((task) => {
      if (task.course) names.add(task.course);
    });
    Object.keys(state.profile.coursePriority || {}).forEach((name) => names.add(name));
    return Array.from(names).filter(Boolean).sort((a, b) => a.localeCompare(b, 'zh-CN'));
  }

  /* ======================================================================
     5. 全局状态与基础页面事件（渲染函数在下方定义）
     ====================================================================== */
  let state = null;
  const ui = {
    view: 'today',
    weekOffset: 0,
    reviewOffset: 0,
    pressureDay: null,
    showCompleted: true,
    modalOpen: false
  };

  const VIEW_META = {
    today: { title: '今日救援', doc: '今日救援', icon: 'i-sun' },
    radar: { title: 'DDL 风险雷达', doc: '风险雷达', icon: 'i-radar' },
    week: { title: '周计划', doc: '周计划', icon: 'i-calendar' },
    config: { title: '个人节奏配置', doc: '节奏配置', icon: 'i-sliders' },
    review: { title: '周复盘', doc: '周复盘', icon: 'i-chart' }
  };

  function resolveInitialView() {
    const hash = window.location.hash.replace('#', '');
    return VIEW_META[hash] ? hash : 'today';
  }

  function navigate(view) {
    if (!VIEW_META[view]) return;
    if (ui.modalOpen) closeModal();
    ui.view = view;
    if (view !== 'radar') ui.pressureDay = null;
    try {
      window.history.replaceState(null, '', `#${view}`);
    } catch (error) {
      // file:// 下如果浏览器历史记录被限制，忽略即可，导航仍然有效。
    }
    renderApp({ scrollTop: true });
  }

  function updateChrome() {
    const meta = VIEW_META[ui.view] || VIEW_META.today;
    const crumb = $('#crumb-title');
    if (crumb) crumb.textContent = meta.title;
    document.title = `${meta.doc} · DDL 不爆炸`;
    $$('.nav-item').forEach((item) => {
      const active = item.dataset.view === ui.view;
      item.classList.toggle('is-active', active);
      if (active) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
    const riskCounts = getRiskCounts();
    const navBadge = $('#nav-risk-badge');
    if (navBadge) {
      const activeRisk = riskCounts.danger;
      navBadge.textContent = activeRisk;
      navBadge.hidden = activeRisk === 0;
    }
    const contextChip = $('#context-chip');
    if (contextChip) {
      contextChip.classList.toggle('is-dirty', Boolean(state.meta.configDirty));
      contextChip.innerHTML = state.meta.configDirty
        ? '<span class="status-dot tense"></span>配置待重排'
        : '<span class="status-dot safe"></span>本地演示';
      contextChip.title = state.meta.configDirty ? '节奏配置已修改，点击去重排' : '打开节奏配置';
    }
    const pulse = $('#sidebar-pulse');
    if (pulse) {
      const week = getWeekDailyStats(startOfWeek(new Date()));
      const total = week.all.length;
      const done = week.completed.length;
      const pct = total ? Math.round((done / total) * 100) : 0;
      const numberEl = $('.pulse-head b', pulse);
      const barEl = $('.pulse-bar i', pulse);
      const copyEl = $('p', pulse);
      if (numberEl) numberEl.textContent = `${pct}%`;
      if (barEl) barEl.style.width = `${pct}%`;
      if (copyEl) copyEl.textContent = total ? `本周已收工 ${done}/${total} 个步骤，继续保持。` : '还没有本周排期，先录入一个任务吧。';
    }
  }

  function renderApp({ scrollTop = false } = {}) {
    if (!state) return;
    recomputeState(state, new Date());
    const root = $('#view-root');
    if (!root) return;
    let html = '';
    switch (ui.view) {
      case 'radar':
        html = renderRadarView();
        break;
      case 'week':
        html = renderWeekView();
        break;
      case 'config':
        html = renderConfigView();
        break;
      case 'review':
        html = renderReviewView();
        break;
      case 'today':
      default:
        html = renderTodayView();
        break;
    }
    root.innerHTML = html;
    updateChrome();
    bindRenderedView();
    if (scrollTop) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      try {
        root.focus({ preventScroll: true });
      } catch (error) {
        root.focus();
      }
    }
  }

  function bindRenderedView() {
    if (ui.view === 'week') {
      const scroller = $('.week-scroll');
      if (scroller && window.innerWidth < 900) {
        const todayHead = $('.week-day-head.is-today', scroller);
        if (todayHead) {
          window.requestAnimationFrame(() => {
            scroller.scrollLeft = Math.max(0, todayHead.offsetLeft - 62);
          });
        }
      }
    }
  }

  function getTodayActionItems() {
    const now = new Date();
    const todayK = dateKey(now);
    const items = getAllSubtasks();
    const pending = items.filter(({ subtask }) => subtask.status !== 'done');
    const overdue = pending
      .filter(({ subtask }) => {
        const end = subtaskEnd(subtask);
        return end && end < now;
      })
      .sort((a, b) => {
        const aStart = subtaskStart(a.subtask);
        const bStart = subtaskStart(b.subtask);
        return (aStart?.getTime() || 0) - (bStart?.getTime() || 0);
      });
    const todayPending = pending
      .filter(({ subtask }) => subtask.planDate === todayK)
      .sort((a, b) => (minutesFromHHMM(a.subtask.start) || 0) - (minutesFromHHMM(b.subtask.start) || 0));
    const activeMap = new Map();
    [...overdue, ...todayPending].forEach((item) => activeMap.set(item.subtask.id, item));
    const active = Array.from(activeMap.values()).sort((a, b) => {
      const aOverdue = subtaskEnd(a.subtask) < now;
      const bOverdue = subtaskEnd(b.subtask) < now;
      if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;
      const aStart = subtaskStart(a.subtask);
      const bStart = subtaskStart(b.subtask);
      return (aStart?.getTime() || 0) - (bStart?.getTime() || 0);
    });
    const completedToday = items
      .filter(({ subtask }) => subtask.status === 'done' && (subtask.planDate === todayK || (subtask.completedAt && dateKey(subtask.completedAt) === todayK)))
      .sort((a, b) => new Date(b.subtask.completedAt || 0) - new Date(a.subtask.completedAt || 0));
    const nextUp = pending
      .filter(({ subtask }) => subtask.planDate && subtask.planDate > todayK)
      .sort((a, b) => new Date(`${a.subtask.planDate}T${a.subtask.start || '23:59'}`) - new Date(`${b.subtask.planDate}T${b.subtask.start || '23:59'}`))[0];
    return { active, overdue, todayPending, completedToday, nextUp, todayK, now };
  }

  function getNextDeadlines(limit = 3) {
    return state.tasks
      .filter((task) => task.status !== 'done')
      .sort((a, b) => new Date(a.deadline) - new Date(b.deadline))
      .slice(0, limit);
  }

  function nextStepLabel() {
    const { active, nextUp } = getTodayActionItems();
    if (active.length) return active[0].subtask.name;
    if (nextUp) return nextUp.subtask.name;
    return '';
  }

  function getPressureAdvice(pressure) {
    if (!pressure || pressure.count === 0) return '今天没有排期，适合补觉或提前启动下一步。';
    if (pressure.level === 'danger') return '今天的量已经超过你的高效承载，建议立刻使用减压方案。';
    if (pressure.level === 'tense') return '安排偏紧，尽量保留最后一段完整时间给最重要的深度步骤。';
    return '节奏在可控范围内。保持一段完整专注，比频繁切换更划算。';
  }

  /* ======================================================================
     5.1 通用渲染组件
     ====================================================================== */
  function icon(name, className = '') {
    return `<svg class="icon ${className}" aria-hidden="true"><use href="#${name}"></use></svg>`;
  }

  function riskBadge(level, extra = '') {
    const meta = RISK_META[level] || RISK_META.safe;
    return `<span class="badge ${meta.tone}"><span class="status-dot ${meta.tone}"></span>${meta.label}${extra ? ` · ${esc(extra)}` : ''}</span>`;
  }

  function renderRiskDot(level) {
    const meta = RISK_META[level] || RISK_META.safe;
    return `<span class="status-dot ${meta.tone}" title="${meta.label}"></span>`;
  }

  function priorityPill(priority) {
    const meta = PRIORITY_META[priority] || PRIORITY_META.medium;
    const cls = meta.tone === 'hot' ? 'hot' : meta.tone === 'warm' ? 'warm' : '';
    return `<span class="meta-tag ${cls}">${meta.short}优先级</span>`;
  }

  function typeBadge(timeType, withLabel = true) {
    return timeType === 'deep'
      ? `<span class="type-tag deep"><i></i>${withLabel ? '深度任务' : '深度'}</span>`
      : `<span class="type-tag fragment"><i></i>${withLabel ? '碎片任务' : '碎片'}</span>`;
  }

  function progressBar(percent, tone = '', className = '') {
    const safe = clamp(Number(percent) || 0, 0, 100);
    return `<div class="progress ${tone} ${className}" role="progressbar" aria-valuenow="${Math.round(safe)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${safe}%"></i></div>`;
  }

  function renderPriority(priority) {
    const meta = PRIORITY_META[priority] || PRIORITY_META.medium;
    return `<span class="meta-tag ${meta.tone === 'hot' ? 'hot' : meta.tone === 'warm' ? 'warm' : ''}">${meta.label}</span>`;
  }

  function statusLabel(status) {
    return STATUS_META[status] || '未开始';
  }

  function renderTaskRiskLevel(level) {
    const meta = RISK_META[level] || RISK_META.safe;
    return `<span class="risk-level"><span class="status-dot ${meta.tone}"></span>${meta.label}</span>`;
  }

  function padMonthEnglish(date) {
    return ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][new Date(date).getMonth()];
  }

  function getSubtaskDependencies(task, subtask) {
    return (subtask.dependIds || [])
      .map((depId) => task.subtasks.find((item) => item.id === depId))
      .filter(Boolean);
  }

  function getUnfinishedDependencies(task, subtask) {
    return getSubtaskDependencies(task, subtask).filter((dep) => dep.status !== 'done');
  }

  function riskToneColor(level) {
    if (level === 'danger') return 'var(--danger-bright)';
    if (level === 'tense') return 'var(--warn-bright)';
    return 'var(--safe-bright)';
  }

  function renderPressureBadge(level, text = '') {
    const meta = RISK_META[level] || RISK_META.safe;
    return `<span class="pressure-badge ${meta.tone}"><span class="status-dot ${meta.tone}"></span>${text || meta.label}</span>`;
  }

  function renderChip(text, iconName = '', extraClass = '') {
    return `<span class="summary-chip ${extraClass}">${iconName ? icon(iconName) : ''}${text}</span>`;
  }

  function renderPageHeading({ eyebrow, title, subtitle, chips = [], side = '', actions = '' }) {
    const chipHTML = Array.isArray(chips) ? chips.join('') : String(chips || '');
    return `
      <header class="page-heading">
        <div class="heading-copy">
          <div class="eyebrow"><span class="eyebrow-dot"></span>${eyebrow}</div>
          <h1>${title}</h1>
          ${subtitle ? `<p class="page-subtitle">${subtitle}</p>` : ''}
          ${chipHTML ? `<div class="summary-chips">${chipHTML}</div>` : ''}
        </div>
        ${side || ''}
        ${actions ? `<div class="heading-actions">${actions}</div>` : ''}
      </header>
    `;
  }

  /* ======================================================================
     5.2 今日救援
     ====================================================================== */
  function renderActionCard(task, subtask, now = new Date(), options = {}) {
    const planStart = subtaskStart(subtask);
    const planEnd = subtaskEnd(subtask);
    const isDone = subtask.status === 'done';
    const isOverdue = Boolean(planEnd && planEnd < now && !isDone);
    const todayK = dateKey(now);
    const dependencies = getUnfinishedDependencies(task, subtask);
    const status = subtask.status;
    const timePrimary = subtask.start || '待排';
    let timeSecondary = `${subtask.estimated} min`;
    if (subtask.planDate && subtask.planDate !== todayK) {
      timeSecondary = `${formatDateShort(parseDateKey(subtask.planDate))} · ${subtask.estimated}m`;
    }
    if (isOverdue && subtask.planDate) {
      timeSecondary = `原定 ${formatDateShort(parseDateKey(subtask.planDate))}`;
    }
    const completionText = isDone && subtask.actualMinutes
      ? `实际 ${formatDurationShort(subtask.actualMinutes)} 收工`
      : '';
    const parentLabel = task.name.includes(task.course) ? task.name : `${task.course} · ${task.name}`;

    return `
      <article class="action-card priority-${esc(task.priority)} ${isDone ? 'is-done' : ''} ${isOverdue ? 'is-overdue' : ''}" data-subtask-card="${esc(subtask.id)}">
        <button class="task-check" type="button" data-action="complete-subtask"
          data-task-id="${esc(task.id)}" data-subtask-id="${esc(subtask.id)}"
          aria-label="${isDone ? '撤销完成' : '标记完成'}：${esc(subtask.name)}"
          title="${isDone ? '撤销完成' : '标记完成'}">
          ${icon('i-check')}
        </button>
        <div class="action-time">
          <strong class="${isOverdue ? 'overdue-time' : ''}">${esc(timePrimary)}</strong>
          <span>${esc(timeSecondary)}</span>
        </div>
        <div class="action-core">
          <div class="action-kicker">
            ${typeBadge(subtask.timeType)}
            ${priorityPill(task.priority)}
            ${isOverdue ? '<span class="meta-tag hot">已逾期</span>' : ''}
            ${subtask.offPeak && !isDone ? '<span class="meta-tag warm">非高效时段</span>' : ''}
            ${subtask.stacked && !isDone ? '<span class="meta-tag warm">高负荷叠放</span>' : ''}
          </div>
          <h3>${esc(subtask.name)}</h3>
          <div class="action-parent">
            <span>${esc(parentLabel)}</span>
            <span class="dot-sep">·</span>
            <button type="button" data-action="task-detail" data-task-id="${esc(task.id)}">查看拆解</button>
            ${isDone && completionText ? `<span class="dot-sep">·</span><span>${esc(completionText)}</span>` : ''}
          </div>
          <div class="action-criteria">
            ${icon('i-check')}
            <span><b>完成标准</b>${esc(subtask.completionCriteria)}</span>
          </div>
          <div class="action-deps ${dependencies.length ? 'is-warning' : ''}">
            ${dependencies.length
              ? `${icon('i-alert')} 等待前置：${dependencies.map((dep) => esc(dep.name)).join('、')}。现在完成会打乱依赖顺序。`
              : `${icon('i-layers')} ${COGNITIVE_META[subtask.cognitive]?.label || ''} · ${REWORK_META[subtask.rework]?.label || ''}${subtask.planDate ? ` · ${isOverdue ? '需要重排' : '已避开课表冲突'}` : ' · 尚无可排时段'}`}
          </div>
        </div>
        <div class="action-actions">
          <button class="status-pill ${status}" type="button" data-action="cycle-status"
            data-task-id="${esc(task.id)}" data-subtask-id="${esc(subtask.id)}"
            title="点击切换：未开始 → 进行中 → 已完成">${statusLabel(status)}</button>
          <button class="icon-btn" type="button" data-action="task-detail" data-task-id="${esc(task.id)}"
            aria-label="查看任务详情" title="查看任务详情">${icon('i-arrow')}</button>
        </div>
      </article>
    `;
  }

  function renderTodayView() {
    const now = new Date();
    const today = getTodayActionItems();
    const pressure = getDayPressure(now, { now });
    const riskCounts = getRiskCounts();
    const totalActiveMinutes = sum(today.active.map(({ subtask }) => subtask.estimated));
    const completedMinutes = sum(today.completedToday.map(({ subtask }) => subtask.actualMinutes || subtask.estimated));
    const todayUnavailable = getUnavailableBlocksForDate(now, state.profile).length;
    const highWindows = getHighWindowsForDate(now, state.profile);
    const highMinutes = sum(highWindows.map((window) => window.end - window.start));
    const earliestDeadline = getNextDeadlines(1)[0];
    const allOverdue = getAllSubtasks().filter(({ subtask }) => {
      const end = subtaskEnd(subtask);
      return subtask.status !== 'done' && end && end < now;
    });
    const activeCount = today.active.length;
    const totalPlanToday = pressure.count;
    const courseCount = todayUnavailable;
    const greetingText = greeting(now);
    const weekInfo = getWeekNumberLabel(now);
    const titleLine = activeCount
      ? `先完成这 ${activeCount} 步。`
      : today.completedToday.length
        ? '今天的你，已经收工。'
        : '给大脑留一点空白。';
    const subtitle = allOverdue.length
      ? `检测到 ${allOverdue.length} 个步骤已经越过原计划时段。别急着补完所有事，先让急救重排把剩余路径重新铺平。`
      : activeCount
        ? `${courseCount ? `已避开 ${courseCount} 段课程与固定事项` : '今天没有固定课程占用'}，为你留出 ${formatDuration(highMinutes)} 高效窗口。先把下一步做好，爆炸会自己变小。`
        : '今天没有硬性排期。你可以真正休息，也可以用 25 分钟提前启动下一步。';
    const chips = [
      renderChip(`<strong>${activeCount}</strong> 项核心行动`, 'i-target', activeCount ? 'is-accent' : ''),
      renderChip(`<strong>${formatDurationShort(totalActiveMinutes)}</strong> 待投入`, 'i-clock'),
      courseCount ? renderChip(`避开 <strong>${courseCount}</strong> 段课程`, 'i-calendar') : renderChip('今日无固定课程', 'i-calendar'),
      renderChip(pressure.level === 'safe' ? '节奏可控' : pressure.level === 'tense' ? '今日偏紧' : '今日容易过载', 'i-radar')
    ].join('');

    const alertMarkup = renderTodayAlert({ allOverdue, pressure, activeCount });
    const completedSection = today.completedToday.length
      ? `
        <button class="action-completed-toggle" type="button" data-action="toggle-completed" aria-expanded="${ui.showCompleted}">
          ${icon('i-chevron')} 今日已收工 <span>${today.completedToday.length}</span>
        </button>
        ${ui.showCompleted ? `<div class="action-list completed-list">${today.completedToday.map(({ task, subtask }) => renderActionCard(task, subtask, now)).join('')}</div>` : ''}
      `
      : '';

    const actionListMarkup = (() => {
      if (today.active.length) {
        return `<div class="action-list">${today.active.map(({ task, subtask }) => renderActionCard(task, subtask, now)).join('')}</div>`;
      }
      if (today.completedToday.length) {
        return `<div class="empty-state" style="padding-bottom:20px">
          <div class="empty-icon">${icon('i-check')}</div>
          <h3>今天的行动清单已经清空</h3>
          <p>允许自己收工。去散步、洗澡、看点无用的东西，明天的专注力会回报你。</p>
        </div>`;
      }
      const next = today.nextUp;
      return `<div class="empty-state">
        <div class="empty-icon">${icon('i-moon')}</div>
        <h3>今天没有安排硬任务</h3>
        <p>${next ? `下一块安排是 ${formatDateCN(parseDateKey(next.subtask.planDate), true)} 的「${esc(next.subtask.name)}」。如果今天状态好，可以提前启动 15 分钟。` : '去「录入任务」，让系统替你拆出第一个可执行动作。'}</p>
        <button class="btn btn-dark btn-sm" type="button" data-action="new-task">${icon('i-plus')} 录入一个任务</button>
      </div>`;
    })();

    const pressureRows = [
      { key: '体量', value: pressure.duration, max: pressure.capacityMinutes, display: `${Math.round(pressure.timeLoad * 100)}%`, rowClass: pressure.timeLoad > .92 ? 'is-hot' : '' },
      { key: '任务数', value: pressure.count, max: pressure.limit, display: `${pressure.count}/${pressure.limit}`, rowClass: pressure.count >= pressure.limit ? 'is-hot' : '' },
      { key: '认知负荷', value: pressure.cognitiveLoad, max: Math.max(1, pressure.limit * 2), display: `${pressure.cognitiveLoad}/${Math.max(1, pressure.limit * 2)}`, rowClass: pressure.high >= 2 || pressure.cognitiveLoadRatio > 1 ? 'is-danger' : pressure.high ? 'is-hot' : '' }
    ];
    const ringColor = riskToneColor(pressure.level);
    const nextDl = earliestDeadline;

    return `
      <section class="view page today-page">
        ${renderPageHeading({
          eyebrow: `${formatDateCN(now, true)} · ${weekInfo}`,
          title: `今天不爆炸，<br><em>${titleLine}</em>`,
          subtitle,
          chips,
          side: `
            <div class="today-stamp" aria-label="今天的日期">
              <div class="stamp-date">${pad2(now.getDate())}</div>
              <div class="stamp-meta">
                <strong>${greetingText}，本机同学</strong>
                <span>${padMonthEnglish(now)} · ${WEEKDAY_NAMES[isoWeekday(now) - 1]}</span>
                <span>${icon('i-sparkle')} ${getSemesterInfo(now).season}</span>
              </div>
            </div>
          `
        })}
        <div class="today-layout">
          <div class="today-main">
            ${alertMarkup}
            <section class="panel action-board" aria-labelledby="today-actions-title">
              <div class="action-board-head">
                <div class="action-title-group">
                  <h2 id="today-actions-title">今日核心行动</h2>
                  <span class="count-tag">${activeCount}</span>
                </div>
                <div class="action-board-meta">
                  <span class="daily-cap"><span class="action-cap-label">今日上限</span><span class="cap-dots">${renderCapDots(totalPlanToday, state.profile.dailyLimit)}</span></span>
                  <span class="divider"></span>
                  <span>已收工 <strong>${today.completedToday.length}</strong></span>
                  <span class="divider"></span>
                  <span>完成标准已加入每一步</span>
                </div>
              </div>
              ${actionListMarkup}
              ${completedSection}
            </section>
            <div class="tip-banner">
              <div class="tip-icon">${icon('i-sparkle')}</div>
              <div class="tip-copy">
                <strong>${getCoachingTitle({ allOverdue, pressure, today })}</strong>
                ${getCoachingCopy({ allOverdue, pressure, today, completedMinutes, nextDl })}
              </div>
              <button class="text-button" type="button" data-view="week">看完整一周 ${icon('i-arrow')}</button>
            </div>
          </div>
          <aside class="today-side">
            <section class="pressure-card" aria-labelledby="pressure-title">
              <div class="pressure-card-head">
                <div>
                  <h3 id="pressure-title">今日压力指数</h3>
                  <p>综合任务量、数量与认知负荷</p>
                </div>
                ${renderPressureBadge(pressure.level, RISK_META[pressure.level].label)}
              </div>
              <div class="pressure-score-row">
                <div class="score-ring" style="--score:${pressure.score};--ring:${ringColor}">
                  <div class="score-ring-inner"><strong>${pressure.score}</strong><span>/100</span></div>
                </div>
                <div class="pressure-score-copy">
                  <strong>${pressure.level === 'danger' ? '今天排得有点满' : pressure.level === 'tense' ? '还能走，但需要留白' : pressure.count ? '节奏刚刚好' : '今天很轻'}</strong>
                  <p>${pressure.count ? `计划投入 ${formatDuration(pressure.duration)}，你的舒适承载约 ${formatDuration(pressure.capacityMinutes)}。` : '没有排期，给大脑留出一段完整的恢复时间。'}</p>
                </div>
              </div>
              <div class="load-rows">
                ${pressureRows.map((row) => `
                  <div class="load-row ${row.rowClass}">
                    <span>${row.key}</span>
                    <div class="load-track"><i style="width:${clamp((row.value / Math.max(1, row.max)) * 100, 3, 100)}%"></i></div>
                    <b>${row.display}</b>
                  </div>
                `).join('')}
              </div>
              <div class="pressure-tip">${icon('i-info')}<span>${getPressureAdvice(pressure)}</span></div>
              <button class="btn btn-quiet btn-sm" type="button" data-view="radar">查看风险雷达 ${icon('i-arrow')}</button>
            </section>

            <section class="panel deadline-panel" aria-labelledby="deadline-title">
              <div class="panel-heading">
                <h3 id="deadline-title">最近的 DDL</h3>
                <button class="text-button" type="button" data-view="radar">全部 ${icon('i-arrow')}</button>
              </div>
              <div class="deadline-list">
                ${renderDeadlineList()}
              </div>
            </section>

            <button class="demo-card" type="button" data-action="demo-guide">
              ${icon('i-play')}
              <span><strong>第一次来？用 60 秒走一遍</strong><small>录入 → 排期 → 模拟逾期 → 急救 → 复盘</small></span>
              ${icon('i-arrow')}
            </button>
          </aside>
        </div>
      </section>
    `;
  }

  function renderCapDots(count, limit) {
    const safeLimit = clamp(Number(limit) || 4, 1, 8);
    const totalDots = Math.max(safeLimit, Math.min(8, count));
    return Array.from({ length: totalDots }, (_, index) => {
      if (index >= safeLimit) return '<i class="over"></i>';
      return `<i class="${index < count ? 'filled' : ''}"></i>`;
    }).join('');
  }

  function renderTodayAlert({ allOverdue, pressure, activeCount }) {
    if (allOverdue.length) {
      const first = allOverdue[0];
      return `
        <div class="mini-alert">
          <div class="mini-alert-icon">${icon('i-alert')}</div>
          <div class="mini-alert-copy">
            <strong>${allOverdue.length} 个步骤已逾期，前置依赖可能连锁顺延</strong>
            「${esc(first.subtask.name)}」原计划已过，先让系统重排，而不是硬扛旧计划。
          </div>
          <button class="btn btn-danger btn-sm" type="button" data-action="rescue">${icon('i-siren')} 启动急救</button>
        </div>
      `;
    }
    if (state.meta.lastCascade && Date.now() - new Date(state.meta.lastCascade.at).getTime() < 12 * 60 * 60 * 1000) {
      return `
        <div class="mini-alert info">
          <div class="mini-alert-icon">${icon('i-layers')}</div>
          <div class="mini-alert-copy">
            <strong>已自动顺延 ${state.meta.lastCascade.count} 个下游步骤</strong>
            ${esc(state.meta.lastCascade.fromName || '前置任务')} 逾期后，依赖它的后续安排已经被整体推后。
          </div>
          <button class="btn btn-outline btn-sm" type="button" data-view="radar">查看风险</button>
        </div>
      `;
    }
    if (pressure.level === 'danger' && activeCount) {
      return `
        <div class="mini-alert warn">
          <div class="mini-alert-icon">${icon('i-radar')}</div>
          <div class="mini-alert-copy">
            <strong>今天的安排已经超过你的高效承载</strong>
            ${pressure.count} 个行动、${formatDuration(pressure.duration)} 投入。先做减法，再谈自律。
          </div>
          <button class="btn btn-outline btn-sm" type="button" data-view="radar">选择减压方案</button>
        </div>
      `;
    }
    return '';
  }

  function getCoachingTitle({ allOverdue, pressure, today }) {
    if (allOverdue.length) return '先处理会先爆炸的那一个';
    if (pressure.level === 'danger') return '今天要的不是做更多';
    if (today.completedToday.length && !today.active.length) return '收工不是偷懒，是节奏的一部分';
    if (today.active.length) return '一个反拖延的小提示';
    return '留白也在计划里';
  }

  function getCoachingCopy({ allOverdue, pressure, today, completedMinutes, nextDl }) {
    if (allOverdue.length) {
      return '急救不是把每一项都塞进今天。它会优先保证 <em>DDL 最近的高代价步骤</em>，必要时主动后置低优先级任务。';
    }
    if (pressure.level === 'danger') {
      return `当压力指数进入红色，继续加时只会降低单位时间产出。试试把最不重要的那一步后置，或把它再拆小。`;
    }
    if (today.active.length) {
      const first = today.active[0]?.subtask;
      return `不要从“做完整个任务”开始，只承诺 <em>${first ? esc(first.start || '下一段') : '下一段'} 的 ${first ? first.estimated : 25} 分钟</em>。完成一个可交付的小块，比在焦虑里反复打开文件有用。`;
    }
    if (today.completedToday.length) {
      return `今天已投入 ${formatDuration(completedMinutes)}。${nextDl ? `下一个 DDL 是《${esc(nextDl.name)}》，${dueDayLabel(nextDl.deadline)}。` : ''}`;
    }
    return '没有安排时，选择散步、补充睡眠或做一件完全与成绩无关的事。恢复也是学习系统的一部分。';
  }

  /* ======================================================================
     5.3 DDL 风险雷达
     ====================================================================== */
  function sortTasksByRisk(tasks = state.tasks) {
    const weight = { danger: 3, tense: 2, safe: 1 };
    return [...tasks]
      .filter((task) => task.status !== 'done')
      .sort((a, b) => {
        const levelDiff = (weight[b.risk?.level] || 0) - (weight[a.risk?.level] || 0);
        if (levelDiff) return levelDiff;
        const scoreDiff = (b.risk?.score || 0) - (a.risk?.score || 0);
        if (scoreDiff) return scoreDiff;
        return new Date(a.deadline) - new Date(b.deadline);
      });
  }

  function getCriticalTask() {
    return sortTasksByRisk()[0] || null;
  }

  function getPotentialDeferCandidate(dayPressure) {
    const pending = dayPressure.items.filter(({ subtask }) => subtask.status !== 'done');
    const now = new Date();
    const tasksOnDay = new Map();
    pending.forEach(({ task, subtask }) => {
      if (!tasksOnDay.has(task.id)) tasksOnDay.set(task.id, { task, items: [] });
      tasksOnDay.get(task.id).items.push(subtask);
    });
    const candidates = Array.from(tasksOnDay.values()).filter((entry) => {
      const hoursToDeadline = (new Date(entry.task.deadline).getTime() - now.getTime()) / 3600000;
      return entry.task.priority !== 'high' && !entry.task.deferred && hoursToDeadline > 36;
    });
    return candidates.sort((a, b) => {
      const priorityRank = { low: 0, medium: 1, high: 2 };
      return (priorityRank[a.task.priority] || 1) - (priorityRank[b.task.priority] || 1)
        || new Date(b.task.deadline) - new Date(a.task.deadline);
    })[0] || null;
  }

  function getPotentialSplitCandidate(dayPressure) {
    return dayPressure.items
      .filter(({ subtask }) => subtask.status !== 'done' && subtask.estimated >= 30)
      .sort((a, b) => b.subtask.estimated - a.subtask.estimated)[0] || null;
  }

  function renderRadarView() {
    const now = new Date();
    const counts = getRiskCounts();
    const riskTasks = sortTasksByRisk();
    const days = getNextSevenDays(now);
    const peak = getPeakDay(days);
    let selectedKey = ui.pressureDay;
    if (!selectedKey || !days.some((day) => day.key === selectedKey)) {
      selectedKey = peak?.key || dateKey(now);
      ui.pressureDay = selectedKey;
    }
    const selectedDay = days.find((day) => day.key === selectedKey) || days[0];
    const selectedPressure = selectedDay?.pressure || getDayPressure(now, { now });
    const total = Math.max(1, counts.total);
    const criticalTask = getCriticalTask();
    const hasDanger = counts.danger > 0;
    const dangerTasks = riskTasks.filter((task) => task.risk.level === 'danger');
    const selectedDate = parseDateKey(selectedKey);
    const overloadVisible = selectedPressure.score >= 55 && selectedPressure.count > 0;
    const deferCandidate = getPotentialDeferCandidate(selectedPressure);
    const splitCandidate = getPotentialSplitCandidate(selectedPressure);
    const generatedAt = state.plan.generatedAt ? new Date(state.plan.generatedAt) : now;

    return `
      <section class="view page radar-page">
        ${renderPageHeading({
          eyebrow: `${formatDateCN(now, true)} · 未来 7 天扫描`,
          title: `提前看见，<br><em>才不会在最后一晚爆炸。</em>`,
          subtitle: '雷达不是用来制造焦虑的。它只回答一个问题：现在最值得先处理哪一步，以及哪里需要留一点余量。',
          chips: [
            renderChip(`<strong>${counts.danger}</strong> 项危险`, 'i-siren', counts.danger ? 'is-accent' : ''),
            renderChip(`<strong>${counts.tense}</strong> 项紧张`, 'i-alert'),
            renderChip(`<strong>${riskTasks.length}</strong> 项进行中`, 'i-radar'),
            renderChip(`周均 <strong>${Math.round(sum(days.map((day) => day.pressure.score)) / days.length)}</strong> · 峰值 <strong>${peak?.pressure.score || 0}</strong>`, 'i-chart')
          ],
          actions: `
            <button class="btn btn-outline btn-sm" type="button" data-view="config">${icon('i-sliders')} 调整节奏</button>
            <button class="btn btn-dark btn-sm" type="button" data-action="rescue" ${hasDanger ? '' : 'disabled'}>${icon('i-siren')} 急救重排</button>
          `
        })}

        <div class="radar-top-grid">
          <section class="panel risk-overview">
            <div class="panel-heading">
              <div>
                <span class="eyebrow-sm">RISK OVERVIEW</span>
                <h2>风险总览</h2>
                <p>综合 DDL 距离、进度、负荷与缓冲计算</p>
              </div>
              <span class="badge neutral">${icon('i-radar')} ${riskTasks.length ? '持续监测中' : '暂无进行中任务'}</span>
            </div>
            <div class="risk-overview-body">
              <div class="risk-total">
                <strong>${counts.danger}<em>/ ${riskTasks.length}</em></strong>
                <span>项任务处于危险区</span>
                <div class="risk-total-sub">
                  <span class="status-dot danger"></span>
                  ${dangerTasks.length ? `最近一项：${dueDayLabel(dangerTasks[0].deadline, now)}` : '当前没有红色任务'}
                </div>
              </div>
              <div class="risk-bars">
                ${riskTasks.length
                  ? riskTasks.map((task) => `
                    <button class="risk-bar-row level-${task.risk.level}" type="button" data-action="task-detail" data-task-id="${esc(task.id)}">
                      <span class="risk-bar-label">
                        <span>${esc(task.name)}</span>
                        <b>${task.risk.score}</b>
                      </span>
                      <span class="risk-track"><i style="width:${Math.max(5, task.risk.score)}%"></i></span>
                    </button>
                  `).join('')
                  : `<div class="empty-state" style="padding:20px 0"><p>录入第一个任务后，风险会出现在这里。</p></div>`
                }
              </div>
            </div>
          </section>

          <section class="panel pressure-chart-panel">
            <div class="panel-heading">
              <div>
                <span class="eyebrow-sm">PRESSURE FORECAST</span>
                <h2>未来 7 天压力</h2>
                <p>点击柱形切换下方减压对象</p>
              </div>
              ${renderPressureBadge(selectedPressure.level, `${selectedPressure.score} / 100`)}
            </div>
            <div class="pressure-chart">
              ${days.map(({ key, date, pressure }) => {
                const selected = key === selectedKey;
                return `
                  <button class="pressure-col level-${pressure.level} ${selected ? 'is-selected' : ''} ${pressure.count ? '' : 'is-empty'}" type="button"
                    data-action="set-pressure-day" data-date="${key}"
                    title="${formatDateCN(date, true)} · ${pressure.count} 项 · 压力 ${pressure.score}"
                    aria-label="${formatDateCN(date, true)}，压力 ${pressure.score}">
                    <span class="bar-wrap"><i style="--h:${Math.max(4, pressure.score)}%"></i></span>
                    <b>${WEEKDAY_SHORT[isoWeekday(date) - 1]}</b>
                    <small>${selected ? pressure.score : formatDateShort(date)}</small>
                  </button>
                `;
              }).join('')}
            </div>
            <div class="pressure-chart-foot">
              <span><span class="status-dot ${selectedPressure.level}"></span>${formatDateCN(selectedDate, true)} · ${selectedPressure.count} 项 / ${formatDuration(selectedPressure.duration)}</span>
              <strong>${selectedPressure.level === 'danger' ? '优先减压' : selectedPressure.level === 'tense' ? '需要留白' : '尚有空间'}</strong>
            </div>
          </section>
        </div>

        ${renderRescueBanner({ criticalTask, dangerTasks, counts, now })}

        <div class="section-marker">
          <div>
            <h2>逐项风险</h2>
            <p>从最可能先爆炸的那一项开始处理</p>
          </div>
          <span class="count-tag">${riskTasks.length}</span>
        </div>

        ${riskTasks.length
          ? `<div class="risk-grid">${riskTasks.map((task) => renderRiskCard(task, now)).join('')}</div>`
          : `<div class="panel empty-state">
              <div class="empty-icon">${icon('i-radar')}</div>
              <h3>雷达上还没有任务</h3>
              <p>先录入一个带截止时间的作业，系统会拆解并自动评估风险。</p>
              <button class="btn btn-dark btn-sm" type="button" data-action="new-task">${icon('i-plus')} 录入任务</button>
            </div>`
        }

        ${overloadVisible ? renderOverloadPanel({
          selectedPressure,
          selectedDate,
          deferCandidate,
          splitCandidate
        }) : renderHealthyPressurePanel({ selectedPressure, selectedDate })}

        <div class="radar-footer">
          <span>风险由本地规则实时计算 · 计划生成于 ${formatDateTimeShort(generatedAt)}</span>
          <button class="text-button" type="button" data-view="week">去周计划里看时间落点 ${icon('i-arrow')}</button>
        </div>
      </section>
    `;
  }

  function renderRiskCard(task, now) {
    const risk = task.risk || { level: 'safe', score: 0, notes: [] };
    const progress = getTaskProgress(task);
    const pendingItems = task.subtasks.filter((subtask) => subtask.status !== 'done');
    const dueTone = getTaskDeadlineClass(task.deadline);
    const bufferReserved = risk.bufferReserved || 0;
    const remaining = sum(pendingItems.map((subtask) => subtask.estimated));
    return `
      <article class="risk-card level-${risk.level}" data-task-card="${esc(task.id)}">
        <div class="risk-card-head">
          ${renderTaskRiskLevel(risk.level)}
          <span class="due-chip ${dueTone === 'danger' ? 'urgent' : ''}">${dueDayLabel(task.deadline, now)}</span>
        </div>
        <h3>${esc(task.name)}</h3>
        <p class="risk-course">
          <span>${esc(task.course)}</span><span class="sep">·</span>
          <span>${task.weight ? `成绩占比 ${task.weight}%` : '未填写占比'}</span><span class="sep">·</span>
          <span>${PRIORITY_META[task.priority]?.label || '中优先级'}</span>
        </p>
        <div class="risk-meter-row">
          ${progressBar(risk.score, risk.level === 'danger' ? 'danger' : risk.level === 'tense' ? 'tense' : 'safe')}
          <span>风险 ${risk.score}<br>进度 ${Math.round(progress.ratio * 100)}%</span>
        </div>
        <div class="risk-stats">
          <div class="risk-stat">
            <strong>${progress.done}<small> / ${progress.total}</small></strong>
            <span>已完成步骤</span>
          </div>
          <div class="risk-stat">
            <strong>${formatDurationShort(remaining)}</strong>
            <span>剩余预计投入</span>
          </div>
          <div class="risk-stat">
            <strong>${bufferReserved}<small> min</small></strong>
            <span>已预留返工缓冲</span>
          </div>
        </div>
        <ul class="risk-notes">
          ${(risk.notes && risk.notes.length ? risk.notes : ['当前没有额外风险备注。']).map((note) => `
            <li>${icon(risk.level === 'safe' ? 'i-check' : risk.level === 'danger' ? 'i-alert' : 'i-info')}<span>${esc(note)}</span></li>
          `).join('')}
        </ul>
        <div class="risk-card-actions">
          <button class="btn btn-dark btn-sm" type="button" data-action="task-detail" data-task-id="${esc(task.id)}">${icon('i-layers')} 查看拆解</button>
          <button class="btn btn-outline btn-sm" type="button" data-action="compare" data-task-id="${esc(task.id)}">${icon('i-grid')} 双方案对比</button>
        </div>
      </article>
    `;
  }

  function renderRescueBanner({ criticalTask, dangerTasks, counts, now }) {
    if (!criticalTask) {
      return `
        <section class="rescue-banner">
          <div class="rescue-icon">${icon('i-check')}</div>
          <div class="rescue-copy">
            <span class="eyebrow-sm">RHYTHM CHECK</span>
            <h2>目前没有要爆炸的任务。</h2>
            <p>雷达是干净的，但空档不等于浪费。把节奏保持住，比临时增加任务更重要。</p>
            <div class="rescue-metrics">
              <span class="rescue-metric"><strong>${counts.safe}</strong> 项安全</span>
              <span class="rescue-metric"><strong>${counts.tense}</strong> 项紧张</span>
              <span class="rescue-metric"><strong>${counts.danger}</strong> 项危险</span>
            </div>
          </div>
          <div class="rescue-actions">
            <button class="btn btn-accent btn-sm" type="button" data-action="new-task">录入新任务</button>
            <button class="btn btn-quiet btn-sm" type="button" data-view="week">查看周计划</button>
          </div>
        </section>
      `;
    }

    const isDanger = criticalTask.risk.level === 'danger';
    const risk = criticalTask.risk;
    const pendingCount = criticalTask.subtasks.filter((subtask) => subtask.status !== 'done').length;
    const nextOverdue = criticalTask.subtasks
      .filter((subtask) => subtask.status !== 'done' && subtaskEnd(subtask) && subtaskEnd(subtask) < now)
      .sort((a, b) => subtaskEnd(a) - subtaskEnd(b))[0];
    const headline = isDanger
      ? '别把它留到最后一晚。现在重排，还来得及。'
      : counts.tense
        ? '目前还能稳住，但留白正在变少。'
        : '提前一步，比最后一晚的通宵更划算。';
    const description = isDanger
      ? `《${criticalTask.name}》是当前最需要优先处理的任务。${nextOverdue ? `「${nextOverdue.name}」已经错过原计划时段。` : '按当前节奏，留给你返工的空间不够。'}急救会优先保住 DDL 最近的高代价步骤，而不是把所有事情都塞进今天。`
      : `《${criticalTask.name}》已进入紧张区。现在调整还不需要牺牲睡眠，只要提前一段专注时间，就能把风险拉回安全。`;
    return `
      <section class="rescue-banner ${isDanger ? 'has-danger' : ''}">
        <div class="rescue-icon">${icon(isDanger ? 'i-siren' : 'i-radar')}</div>
        <div class="rescue-copy">
          <span class="eyebrow-sm">${isDanger ? 'SMART RESCUE · 建议立即处理' : 'EARLY WARNING · 提前处理'}</span>
          <h2>${esc(headline)}</h2>
          <p>${esc(description)}</p>
          <div class="rescue-metrics">
            <span class="rescue-metric">${icon('i-clock')} 还剩 <strong>${Math.max(0, risk.daysLeft)} 天</strong></span>
            <span class="rescue-metric">${icon('i-layers')} 待完成 <strong>${pendingCount} 步</strong></span>
            <span class="rescue-metric">${icon('i-target')} 预计还需 <strong>${formatDurationShort(risk.remainingMinutes)}</strong></span>
            ${risk.overdueCount ? `<span class="rescue-metric">${icon('i-alert')} 已逾期 <strong>${risk.overdueCount} 步</strong></span>` : ''}
          </div>
        </div>
        <div class="rescue-actions">
          <button class="btn ${isDanger ? 'btn-danger' : 'btn-accent'} btn-sm" type="button" data-action="rescue">${icon('i-siren')} 急救重排</button>
          <button class="btn btn-quiet btn-sm" type="button" data-action="compare" data-task-id="${esc(criticalTask.id)}">先看双方案</button>
        </div>
      </section>
    `;
  }

  function renderOverloadPanel({ selectedPressure, selectedDate, deferCandidate, splitCandidate }) {
    const score = selectedPressure.score;
    const filledSegments = Math.round(score / 10);
    const deferMinutes = deferCandidate
      ? sum(deferCandidate.items.map((subtask) => subtask.estimated))
      : 0;
    const splitMinutes = splitCandidate?.subtask.estimated || 0;
    const firstHalf = Math.max(15, roundTo(splitMinutes / 2, 5));
    const secondHalf = Math.max(10, splitMinutes - firstHalf);
    return `
      <section class="overload-panel" aria-labelledby="overload-title">
        <div class="overload-head">
          <div class="overload-title">
            <div class="overload-icon">${icon('i-alert')}</div>
            <div>
              <h2 id="overload-title">${WEEKDAY_NAMES[isoWeekday(selectedDate) - 1]}是本周的压力峰值</h2>
              <p>${formatDateCN(selectedDate, true)}安排了 ${selectedPressure.count} 个步骤，其中 ${selectedPressure.high} 个高认知、${selectedPressure.medium} 个中认知。别硬扛，先选一套减法。</p>
            </div>
          </div>
          <div class="overload-score"><strong>${score}</strong><span class="pressure-badge tense">${selectedPressure.level === 'danger' ? '过载' : '偏紧'}</span></div>
        </div>
        <div class="overload-pressure-line" aria-hidden="true">
          ${Array.from({ length: 10 }, (_, index) => `<i class="${index < filledSegments ? (score >= 80 ? 'danger' : 'on') : ''}"></i>`).join('')}
        </div>
        <div class="overload-options">
          <div class="pressure-option">
            <div class="option-label"><span class="option-index">A</span><span>减法 · 更安全</span></div>
            <h3>后置低优先级任务</h3>
            <p>${deferCandidate
              ? `把《${esc(deferCandidate.task.name)}》的 ${deferCandidate.items.length} 个待办步骤整体移出高负荷日，优先保证更紧急的深度任务。`
              : '当前峰值日没有可安全后置的低/中优先级任务。可以先尝试拆分，或手动调整课表与每日上限。'}</p>
            <div class="option-effect">
              ${deferCandidate
                ? `<span class="badge safe">释放约 ${deferMinutes} 分钟</span><span class="badge neutral">${deferCandidate.items.length} 个步骤后置</span>`
                : '<span class="badge tense">暂无合适对象</span>'}
            </div>
            <button class="btn btn-outline btn-sm" type="button" data-action="pressure-defer" data-date="${selectedPressure.date}" ${deferCandidate ? '' : 'disabled'}>
              一键应用方案 A ${icon('i-arrow')}
            </button>
            <div class="option-foot">不会删除任务，之后仍可重新排入</div>
          </div>
          <div class="pressure-option">
            <div class="option-label"><span class="option-index">B</span><span>降低启动门槛</span></div>
            <h3>进一步拆分子任务</h3>
            <p>${splitCandidate
              ? `把「${esc(splitCandidate.subtask.name)}」拆成 ${firstHalf} + ${secondHalf} 分钟两个可启动小块，并把后半段移出峰值日。`
              : '当前峰值日没有长度 ≥ 30 分钟的可拆步骤，换一天或先完成一小步试试。'}</p>
            <div class="option-effect">
              ${splitCandidate
                ? `<span class="badge deep">${firstHalf} + ${secondHalf} 分钟</span><span class="badge neutral">新增 1 个可启动动作</span>`
                : '<span class="badge tense">暂无合适对象</span>'}
            </div>
            <button class="btn btn-outline btn-sm" type="button" data-action="pressure-split" data-date="${selectedPressure.date}" data-task-id="${splitCandidate ? esc(splitCandidate.task.id) : ''}" data-subtask-id="${splitCandidate ? esc(splitCandidate.subtask.id) : ''}" ${splitCandidate ? '' : 'disabled'}>
              一键应用方案 B ${icon('i-arrow')}
            </button>
            <div class="option-foot">拆分后会保留前置依赖与完成标准</div>
          </div>
        </div>
      </section>
    `;
  }

  function renderHealthyPressurePanel({ selectedPressure, selectedDate }) {
    return `
      <section class="overload-panel">
        <div class="overload-head">
          <div class="overload-title">
            <div class="overload-icon" style="color:var(--safe);background:var(--safe-bg);border-color:var(--safe-line)">${icon('i-check')}</div>
            <div>
              <h2>${WEEKDAY_NAMES[isoWeekday(selectedDate) - 1]}的压力在安全区</h2>
              <p>${formatDateCN(selectedDate, true)}安排了 ${selectedPressure.count} 个步骤，压力指数 ${selectedPressure.score}/100。不需要额外减法。</p>
            </div>
          </div>
          <div class="overload-score"><strong style="color:var(--safe)">${selectedPressure.score}</strong><span class="pressure-badge safe">安全</span></div>
        </div>
        <div class="overload-pressure-line" aria-hidden="true">
          ${Array.from({ length: 10 }, (_, index) => `<i class="${index < Math.max(1, Math.round(selectedPressure.score / 10)) ? 'on' : ''}"></i>`).join('')}
        </div>
      </section>
    `;
  }

  function renderDeadlineList() {
    const deadlines = getNextDeadlines(3);
    if (!deadlines.length) {
      return `<div class="empty-state" style="padding:24px 8px 12px"><p>还没有待截止任务。</p></div>`;
    }
    return deadlines.map((task) => {
      const days = daysLeft(task.deadline, new Date());
      const tone = days < 0 ? 'danger' : days <= 2 ? 'danger' : days <= 4 ? 'warn' : '';
      const progress = getTaskProgress(task);
      const label = days < 0 ? '逾期' : days === 0 ? '今天' : `还剩 ${days} 天`;
      return `
        <button class="deadline-row" type="button" data-action="task-detail" data-task-id="${esc(task.id)}">
          <span class="day-badge ${tone ? `is-${tone}` : ''}">
            <strong>${days < 0 ? Math.abs(days) : days}</strong><span>${days < 0 ? '天前' : '天后'}</span>
          </span>
          <span class="deadline-copy">
            <span class="deadline-title">${esc(task.name)}</span>
            <small>${esc(task.course)} <span class="dot-sep">·</span> ${label}<span class="dot-sep">·</span>进度 ${Math.round(progress.ratio * 100)}%</small>
          </span>
          ${renderRiskDot(task.risk.level)}
          ${icon('i-arrow')}
        </button>
      `;
    }).join('');
  }

  /* ======================================================================
     5.4 周计划
     ====================================================================== */
  function getDisplayedWeekStart(offset = ui.weekOffset) {
    return addDays(startOfWeek(new Date()), offset * 7);
  }

  function timeToWeekTop(time) {
    const minutes = minutesFromHHMM(time);
    if (minutes == null) return BASE_START;
    return ((clamp(minutes, BASE_START, BASE_END) - BASE_START) / 60) * HOUR_HEIGHT;
  }

  function renderWeekEvent({ task, subtask }, now) {
    if (!subtask.planDate || !subtask.start || !subtask.end) return '';
    const startMin = minutesFromHHMM(subtask.start);
    const endMin = minutesFromHHMM(subtask.end);
    if (startMin == null || endMin == null) return '';
    const top = ((clamp(startMin, BASE_START, BASE_END) - BASE_START) / 60) * HOUR_HEIGHT;
    const height = Math.max(22, ((clamp(endMin, BASE_START, BASE_END) - clamp(startMin, BASE_START, BASE_END)) / 60) * HOUR_HEIGHT - 2);
    const isDone = subtask.status === 'done';
    const planEnd = subtaskEnd(subtask);
    const isOverdue = planEnd && planEnd < now && !isDone;
    const shortClass = height < 35 ? 'short' : '';
    return `
      <button class="week-event ${subtask.timeType === 'fragment' ? 'type-fragment' : ''} ${isDone ? 'is-done' : ''} ${isOverdue ? 'is-overdue' : ''} ${shortClass}"
        type="button" style="top:${top}px;height:${height}px"
        data-action="task-detail" data-task-id="${esc(task.id)}"
        title="${esc(subtask.start)}–${esc(subtask.end)} · ${esc(subtask.name)} · ${esc(task.name)}">
        <span class="event-time">${icon('i-clock')}${esc(subtask.start)}–${esc(subtask.end)}</span>
        <span class="event-title">${isDone ? '✓ ' : ''}${esc(subtask.name)}</span>
        ${height >= 43 ? `<span class="event-meta">${subtask.timeType === 'deep' ? '深度专注' : '碎片时间'} · ${formatDurationShort(subtask.estimated)}${isOverdue ? ' · 已逾期' : ''}</span>` : ''}
      </button>
    `;
  }

  function renderWeekView() {
    const now = new Date();
    const weekStart = getDisplayedWeekStart();
    const weekEnd = addDays(weekStart, 6);
    const weekStats = getWeekDailyStats(weekStart);
    const dayDates = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
    const pressures = dayDates.map((date) => getDayPressure(date, { now }));
    const totalScheduledMinutes = sum(weekStats.all.map(({ subtask }) => subtask.estimated));
    const deepMinutes = sum(weekStats.all.filter(({ subtask }) => subtask.timeType === 'deep').map(({ subtask }) => subtask.estimated));
    const fragMinutes = totalScheduledMinutes - deepMinutes;
    const completedCount = weekStats.completed.length;
    const weekBuffers = (state.plan.buffers || []).filter((buffer) => buffer.date >= dateKey(weekStart) && buffer.date <= dateKey(weekEnd));
    const bufferMinutes = sum(weekBuffers.map((buffer) => buffer.minutes || 0));
    const peakIndex = pressures.reduce((best, item, index) => item.score > (pressures[best]?.score || 0) ? index : best, 0);
    const peak = pressures[peakIndex];
    const unscheduled = getAllSubtasks().filter(({ subtask }) => subtask.status !== 'done' && (!subtask.planDate || !subtask.start || !subtask.end));
    const deferredTasks = state.tasks.filter((task) => task.status !== 'done' && task.deferred);
    const weekNumber = getWeekNumberLabel(weekStart);
    const isCurrentWeek = ui.weekOffset === 0;
    const daySegments = dayDates.map((date, index) => {
      const key = dateKey(date);
      const pressure = pressures[index];
      const isToday = key === dateKey(now);
      const dayItems = getAllSubtasks().filter(({ subtask }) => subtask.planDate === key);
      const sortedItems = [...dayItems].sort((a, b) => (minutesFromHHMM(a.subtask.start) || 0) - (minutesFromHHMM(b.subtask.start) || 0));
      const unavailable = getUnavailableBlocksForDate(date, state.profile);
      const highWindows = getHighWindowsForDate(date, state.profile);
      const dayBuffers = weekBuffers.filter((buffer) => buffer.date === key);
      const nowTop = isToday && minutesOfDay(now) >= BASE_START && minutesOfDay(now) <= BASE_END
        ? ((minutesOfDay(now) - BASE_START) / 60) * HOUR_HEIGHT
        : null;

      const unavailableMarkup = unavailable.map((item) => {
        const top = ((clamp(item.startMin, BASE_START, BASE_END) - BASE_START) / 60) * HOUR_HEIGHT;
        const height = Math.max(14, ((clamp(item.endMin, BASE_START, BASE_END) - clamp(item.startMin, BASE_START, BASE_END)) / 60) * HOUR_HEIGHT - 2);
        return `
          <div class="unavailable-block" style="top:${top}px;height:${height}px" title="${esc(item.label)} · ${esc(item.start)}–${esc(item.end)}">
            <strong>${esc(item.label)}</strong>
            ${height > 28 ? `<span>${esc(item.start)}–${esc(item.end)}</span>` : ''}
          </div>
        `;
      }).join('');

      const energyMarkup = highWindows.map((window, windowIndex) => {
        const top = ((window.start - BASE_START) / 60) * HOUR_HEIGHT;
        const height = ((window.end - window.start) / 60) * HOUR_HEIGHT;
        return `<div class="energy-overlay" style="top:${top}px;height:${height}px" aria-hidden="true">${windowIndex === 0 && height > 28 ? '<span>高效时段</span>' : ''}</div>`;
      }).join('');

      return {
        key,
        date,
        isToday,
        pressure,
        sortedItems,
        unavailableMarkup,
        energyMarkup,
        dayBuffers,
        nowTop,
        isWeekend: isoWeekday(date) >= 6
      };
    });

    const headMarkup = daySegments.map(({ date, isToday, pressure }) => `
      <div class="week-day-head level-${pressure.level} ${isToday ? 'is-today' : ''}">
        <div class="week-day-name"><strong>${WEEKDAY_NAMES[isoWeekday(date) - 1]}</strong><span>${formatDateShort(date)}</span></div>
        <div class="week-day-meta">
          <span>${pressure.count ? `${pressure.count} 项` : '无排期'}</span>
          <span class="dot-sep">·</span>
          <span>${pressure.count ? formatDurationShort(pressure.duration) : '留白'}</span>
          <span class="mini-pressure level-${pressure.level}"><i></i>${pressure.score}</span>
        </div>
        <div class="week-day-load"><i style="width:${Math.max(0, Math.min(100, pressure.score))}%"></i></div>
      </div>
    `).join('');

    const bodyMarkup = daySegments.map((day) => `
      <div class="week-track ${day.isToday ? 'is-today' : ''} ${day.isWeekend ? 'is-weekend' : ''}" data-day="${day.key}">
        ${day.energyMarkup}
        ${day.unavailableMarkup}
        ${day.dayBuffers.map((buffer) => {
          const top = timeToWeekTop(buffer.start);
          const endMin = minutesFromHHMM(buffer.end);
          const startMin = minutesFromHHMM(buffer.start);
          const height = Math.max(11, (((endMin || 0) - (startMin || 0)) / 60) * HOUR_HEIGHT - 2);
          return `<div class="week-buffer" style="top:${top}px;height:${height}px" title="为 ${formatDurationShort(buffer.minutes)} 的返工缓冲预留"><span>缓冲</span></div>`;
        }).join('')}
        ${day.sortedItems.length
          ? day.sortedItems.map((item) => renderWeekEvent(item, now)).join('')
          : `<span class="week-empty-note">${day.isToday ? '今天留给节奏' : '可排入碎片任务'}</span>`
        }
        ${day.nowTop != null ? `<div class="now-line" style="top:${day.nowTop}px"><span>NOW</span></div>` : ''}
      </div>
    `).join('');

    const axisMarkup = Array.from({ length: 16 }, (_, index) => {
      const hour = 8 + index;
      const top = index * 50;
      return `<span class="week-axis-label" style="top:${top}px">${pad2(hour)}:00</span>`;
    }).join('');

    return `
      <section class="view page week-page">
        ${renderPageHeading({
          eyebrow: `${weekNumber} · ${isCurrentWeek ? '本周' : '计划查看'}`,
          title: `把这一周，<br><em>拆成能走完的小段。</em>`,
          subtitle: '深度任务放进完整的高效时段，碎片任务填进课间与饭后。已录入的课程和固定事项不会被任务占用，冲突会自动绕开。',
          chips: [
            renderChip(`<strong>${weekStats.all.length}</strong> 个时间块`, 'i-grid', 'is-accent'),
            renderChip(`深度 <strong>${formatDurationShort(deepMinutes)}</strong>`, 'i-target'),
            renderChip(`碎片 <strong>${formatDurationShort(fragMinutes)}</strong>`, 'i-layers'),
            renderChip(`缓冲 <strong>${formatDurationShort(bufferMinutes)}</strong>`, 'i-flag')
          ],
          actions: `
            <div class="week-toolbar">
              <button class="week-arrow" type="button" data-action="week-prev" aria-label="上一周">${icon('i-arrow-left')}</button>
              <span class="week-range-pill">${icon('i-calendar')} ${formatDateRange(weekStart, weekEnd)}</span>
              <button class="week-arrow" type="button" data-action="week-next" aria-label="下一周">${icon('i-chevron')}</button>
              ${isCurrentWeek ? '' : `<button class="btn btn-outline btn-sm" type="button" data-action="week-today">回到本周</button>`}
            </div>
          `
        })}

        <div class="week-summary">
          <div class="week-stat">
            <div class="week-stat-icon accent">${icon('i-calendar')}</div>
            <div class="week-stat-copy"><span>本周已排</span><strong>${formatDurationShort(totalScheduledMinutes)} <small>${weekStats.all.length} 个时间块</small></strong></div>
          </div>
          <div class="week-stat">
            <div class="week-stat-icon deep">${icon('i-target')}</div>
            <div class="week-stat-copy"><span>深度 / 碎片</span><strong>${formatDurationShort(deepMinutes)} <small>/ ${formatDurationShort(fragMinutes)}</small></strong></div>
          </div>
          <div class="week-stat">
            <div class="week-stat-icon frag">${icon('i-flag')}</div>
            <div class="week-stat-copy"><span>返工缓冲</span><strong>${formatDurationShort(bufferMinutes)} <small>已预留</small></strong></div>
          </div>
          <div class="week-stat">
            <div class="week-stat-icon" style="color:${riskToneColor(peak.level)};background:${peak.level === 'danger' ? 'var(--danger-bg)' : peak.level === 'tense' ? 'var(--warn-bg)' : 'var(--safe-bg)'}">${icon('i-radar')}</div>
            <div class="week-stat-copy"><span>压力峰值</span><strong>${WEEKDAY_NAMES[isoWeekday(peak.date) - 1]} <small>${peak.score}/100 · 已完成 ${completedCount}</small></strong></div>
          </div>
        </div>

        <section class="week-panel" aria-label="周计划日历">
          <div class="week-panel-head">
            <div class="week-panel-title">
              <h2>时间块地图</h2>
              <span>08:00 – 23:00</span>
            </div>
            <div class="week-legend">
              <span class="legend-item"><i class="legend-swatch"></i>深度任务</span>
              <span class="legend-item"><i class="legend-swatch frag"></i>碎片任务</span>
              <span class="legend-item"><i class="legend-swatch course"></i>课程 / 不可用</span>
              <span class="legend-item"><i class="legend-swatch energy"></i>高效时段</span>
              <span class="legend-item"><i class="legend-swatch buffer"></i>返工缓冲</span>
            </div>
          </div>
          <div class="week-mobile-hint">${icon('i-info')} 左右滑动查看完整一周，点任务块可看拆解。</div>
          <div class="week-scroll">
            <div class="week-canvas">
              <div class="week-head">
                <div class="week-head-gutter"></div>
                ${headMarkup}
              </div>
              <div class="week-body">
                <div class="week-axis">${axisMarkup}</div>
                ${bodyMarkup}
              </div>
            </div>
          </div>
          <div class="week-footer">
            <div class="week-footer-copy">
              <span>${completedCount} 个步骤已完成</span>
              <span>·</span>
              <span>排期时已避开 ${sum(dayDates.map((date) => getUnavailableBlocksForDate(date, state.profile).length))} 段固定事项</span>
              <span>·</span>
              <span>点击任务块查看拆解</span>
            </div>
            <button class="text-button" type="button" data-action="demo-guide">${icon('i-play')} 查看演示路线</button>
          </div>
        </section>

        ${(unscheduled.length || deferredTasks.length) ? `
          <section class="panel backlog-panel">
            <div class="panel-heading">
              <div>
                <h3>暂时没有排入的步骤</h3>
                <p>${deferredTasks.length ? `${deferredTasks.length} 个任务被手动后置。` : ''}这些步骤需要在 DDL 前找到新的时间块。</p>
              </div>
              <button class="btn btn-outline btn-sm" type="button" data-view="config">调整节奏并重排</button>
            </div>
            <div class="backlog-list">
              ${unscheduled.slice(0, 6).map(({ task, subtask }) => `
                <div class="backlog-item">
                  ${icon('i-alert')}
                  <div class="backlog-copy">
                    <strong>${esc(subtask.name)}</strong>
                    <span>${esc(task.course)} · ${formatDurationShort(subtask.estimated)}${task.deferred ? ' · 已后置' : ''}</span>
                  </div>
                  <button class="btn btn-soft" type="button" data-action="task-detail" data-task-id="${esc(task.id)}">处理</button>
                </div>
              `).join('')}
              ${unscheduled.length > 6 ? `<div class="backlog-item"><span class="backlog-copy"><strong>还有 ${unscheduled.length - 6} 个步骤</strong><span>先处理最靠近 DDL 的即可</span></span></div>` : ''}
            </div>
          </section>
        ` : `
          <section class="panel" style="margin-top:17px;padding:15px 18px;display:flex;align-items:center;gap:10px;color:var(--muted);font-size:10px">
            ${icon('i-check')}
            <span>所有待办步骤都已经拥有一个合法时间块。深度任务在高效时段，碎片任务填在空隙里，课程冲突为 0。</span>
          </section>
        `}
      </section>
    `;
  }

  /* ======================================================================
     5.5 个人节奏配置
     ====================================================================== */
  function getCoursePriority(name) {
    return clamp(safeNumber(state.profile.coursePriority?.[name], 3), 1, 5);
  }

  function ensureCoursePriority(name) {
    if (!name) return;
    if (!state.profile.coursePriority) state.profile.coursePriority = {};
    if (!state.profile.coursePriority[name]) state.profile.coursePriority[name] = 3;
  }

  function renderAvailabilityRows() {
    const profile = state.profile;
    if (!profile.unavailable.length) {
      return `<div class="empty-state" style="padding:24px 10px"><p>还没有录入不可用时间。加上课程和固定事项，排期才能避开它们。</p></div>`;
    }
    return profile.unavailable.map((item) => {
      const isCourse = item.type === 'course';
      return `
        <div class="availability-row" data-availability-id="${esc(item.id)}">
          <span class="course-swatch" style="--swatch:${isCourse ? courseColor(item.label) : '#b9b7aa'}"></span>
          <input class="input avail-name" type="text" value="${esc(item.label)}" aria-label="不可用事项名称"
            data-config="availability" data-id="${esc(item.id)}" data-field="label" placeholder="课程或事项名称">
          <select class="select avail-day" aria-label="星期" data-config="availability" data-id="${esc(item.id)}" data-field="day">
            ${WEEKDAY_NAMES.map((dayName, index) => `<option value="${index + 1}" ${Number(item.day) === index + 1 ? 'selected' : ''}>${dayName}</option>`).join('')}
          </select>
          <input class="input avail-start" type="time" step="300" value="${esc(item.start)}" aria-label="开始时间"
            data-config="availability" data-id="${esc(item.id)}" data-field="start">
          <input class="input avail-end" type="time" step="300" value="${esc(item.end)}" aria-label="结束时间"
            data-config="availability" data-id="${esc(item.id)}" data-field="end">
          <select class="select avail-type" aria-label="类型" data-config="availability" data-id="${esc(item.id)}" data-field="type">
            <option value="course" ${isCourse ? 'selected' : ''}>课程</option>
            <option value="fixed" ${!isCourse ? 'selected' : ''}>固定事项</option>
          </select>
          <button class="icon-btn" type="button" data-action="remove-availability" data-id="${esc(item.id)}" aria-label="删除这条不可用时间" title="删除">${icon('i-trash')}</button>
        </div>
      `;
    }).join('');
  }

  function renderEnergyRows() {
    const profile = state.profile;
    if (!profile.highEnergy.length) {
      return `<div class="empty-state" style="padding:24px 10px"><p>还没有设置高效时段。没有它们，深度任务会退回普通空闲时间排期。</p></div>`;
    }
    return profile.highEnergy.map((item) => `
      <div class="energy-row" data-energy-id="${esc(item.id)}">
        <div class="energy-row-head">
          <input class="input" type="text" value="${esc(item.label)}" aria-label="高效时段名称"
            data-config="energy" data-id="${esc(item.id)}" data-field="label" placeholder="例如：上午深度区">
          <button class="icon-btn" type="button" data-action="remove-energy" data-id="${esc(item.id)}" aria-label="删除这个高效时段" title="删除">${icon('i-trash')}</button>
        </div>
        <div class="energy-config">
          <div class="day-toggles" role="group" aria-label="生效星期">
            ${WEEKDAY_SHORT.map((day, index) => {
              const dayValue = index + 1;
              return `<button class="day-toggle ${item.days.includes(dayValue) ? 'is-on' : ''}" type="button"
                data-action="toggle-energy-day" data-id="${esc(item.id)}" data-day="${dayValue}"
                aria-pressed="${item.days.includes(dayValue)}" aria-label="周${day}">${day}</button>`;
            }).join('')}
          </div>
          <div class="energy-time-range">
            <input class="input" type="time" step="300" value="${esc(item.start)}" aria-label="高效时段开始时间"
              data-config="energy" data-id="${esc(item.id)}" data-field="start">
            <span>–</span>
            <input class="input" type="time" step="300" value="${esc(item.end)}" aria-label="高效时段结束时间"
              data-config="energy" data-id="${esc(item.id)}" data-field="end">
          </div>
        </div>
      </div>
    `).join('');
  }

  function renderCoursePriorityRows() {
    const courses = getCourseList();
    if (!courses.length) {
      return `<div class="empty-state" style="padding:20px 8px"><p>先在课表中添加课程，或录入带课程的任务。</p></div>`;
    }
    return courses.map((course) => {
      const value = getCoursePriority(course);
      return `
        <div class="priority-row">
          <div class="priority-name"><span class="course-swatch" style="--swatch:${courseColor(course)}"></span><span>${esc(course)}</span></div>
          <div class="priority-scale" role="group" aria-label="${esc(course)}的课程优先级">
            ${[1, 2, 3, 4, 5].map((score) => `
              <button class="priority-dot ${score <= value ? 'is-on' : ''}" type="button"
                data-action="set-course-priority" data-course="${esc(course)}" data-value="${score}"
                aria-label="${score} 级优先级" aria-pressed="${score === value}" title="${score} 级"></button>
            `).join('')}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderConfigView() {
    const now = new Date();
    const profile = state.profile;
    const style = profile.style === 'sprint' ? 'sprint' : 'early';
    const dirty = Boolean(state.meta.configDirty);
    const lastGenerated = state.plan.generatedAt ? new Date(state.plan.generatedAt) : null;
    const unscheduled = getAllSubtasks().filter(({ subtask }) => subtask.status !== 'done' && !subtask.planDate).length;
    const focus = clamp(safeNumber(profile.focusMinutes, 50), 25, 90);
    const limit = clamp(safeNumber(profile.dailyLimit, 4), 1, 8);
    const buffer = clamp(safeNumber(profile.bufferMinutes, 35), 0, 120);
    return `
      <section class="view page config-page">
        ${renderPageHeading({
          eyebrow: `${formatDateCN(now, true)} · 节奏校准`,
          title: `计划不该要求你，<br><em>像机器一样运转。</em>`,
          subtitle: '把课表、高效时段和真实专注力告诉系统。它会把深度任务放进对的时间，给返工留出余量，并在压力过高时先做减法。',
          chips: [
            renderChip(`单次专注 <strong>${focus} 分钟</strong>`, 'i-clock'),
            renderChip(`每日上限 <strong>${limit} 项</strong>`, 'i-target'),
            renderChip(`返工缓冲 <strong>${buffer} 分钟</strong>`, 'i-flag'),
            renderChip(style === 'early' ? '提前完成型' : 'DDL 冲刺型', 'i-sparkle', 'is-accent')
          ],
          actions: `<button class="btn btn-outline btn-sm" type="button" data-view="week">${icon('i-calendar')} 查看当前周计划</button>`
        })}

        <div class="config-layout">
          <div class="config-main">
            <section class="panel config-section">
              <div class="panel-heading">
                <div>
                  <h2>${icon('i-calendar')} 课表与不可用时间</h2>
                  <p class="config-helper">这些时间段永远不会被排入任务。课程会参与优先级计算，固定事项只用于避让。</p>
                </div>
                <span class="badge neutral">${profile.unavailable.length} 段</span>
              </div>
              <div class="availability-head">
                <span></span><span>课程 / 事项</span><span>星期</span><span>开始</span><span>结束</span><span>类型</span><span></span>
              </div>
              <div class="availability-list">
                ${renderAvailabilityRows()}
              </div>
              <button class="add-row-btn" type="button" data-action="add-availability">${icon('i-plus')} 添加一段不可用时间</button>
            </section>

            <section class="panel config-section">
              <div class="panel-heading">
                <div>
                  <h2>${icon('i-sparkle')} 高效学习时段</h2>
                  <p class="config-helper">高认知任务优先进入这些窗口；没有可用窗口时，系统会退到普通时段并在雷达里提醒你。</p>
                </div>
                <span class="badge lime">${profile.highEnergy.length} 组窗口</span>
              </div>
              <div class="energy-list">
                ${renderEnergyRows()}
              </div>
              <button class="add-row-btn" type="button" data-action="add-energy">${icon('i-plus')} 添加高效时段</button>
            </section>
          </div>

          <aside class="config-side">
            <section class="panel config-section">
              <div class="panel-heading">
                <div>
                  <h2>${icon('i-sliders')} 专注节奏</h2>
                  <p class="config-helper">没有标准答案，只要接近你真实的工作方式。</p>
                </div>
              </div>
              <div class="config-field">
                <div class="config-label-row"><label>学习风格</label><span>影响启动时间和缓冲策略</span></div>
                <div class="style-options">
                  <label class="style-option ${style === 'early' ? 'is-selected' : ''}">
                    <input type="radio" name="learning-style" value="early" ${style === 'early' ? 'checked' : ''} data-profile-style>
                    <span class="style-check">${icon('i-check')}</span>
                    <span class="style-option-top"><span class="style-icon">${icon('i-sun')}</span><strong>提前完成型</strong></span>
                    <small>尽早开始，分波推进，给修改和意外留出缓冲。</small>
                  </label>
                  <label class="style-option ${style === 'sprint' ? 'is-selected' : ''}">
                    <input type="radio" name="learning-style" value="sprint" ${style === 'sprint' ? 'checked' : ''} data-profile-style>
                    <span class="style-check">${icon('i-check')}</span>
                    <span class="style-option-top"><span class="style-icon">${icon('i-moon')}</span><strong>DDL 冲刺型</strong></span>
                    <small>临近截止再集中启动，接受更高波动，需要更严格的取舍。</small>
                  </label>
                </div>
              </div>

              <div class="config-field">
                <div class="config-label-row">
                  <label for="focus-range">单次专注时长</label>
                  <output class="output-badge" id="focus-output">${focus} 分钟</output>
                </div>
                <input class="range-input" id="focus-range" type="range" min="25" max="90" step="5" value="${focus}"
                  data-config="profile" data-field="focusMinutes">
                <div class="range-labels"><span>25 分钟</span><span>50 分钟</span><span>90 分钟</span></div>
              </div>

              <div class="config-field">
                <div class="config-label-row"><label>每日任务上限</label><span>到达上限后不再塞入新块</span></div>
                <div class="stepper-row">
                  <div class="stepper">
                    <button type="button" data-action="step-limit" data-delta="-1" aria-label="减少每日任务上限">−</button>
                    <strong id="limit-output">${limit}</strong>
                    <button type="button" data-action="step-limit" data-delta="1" aria-label="增加每日任务上限">+</button>
                  </div>
                  <span style="color:var(--muted);font-size:9px">项 / 天</span>
                </div>
              </div>

              <div class="config-field">
                <div class="config-label-row">
                  <label for="buffer-range">高返工缓冲时间</label>
                  <output class="output-badge" id="buffer-output">${buffer} 分钟</output>
                </div>
                <input class="range-input" id="buffer-range" type="range" min="0" max="120" step="5" value="${buffer}"
                  data-config="profile" data-field="bufferMinutes">
                <div class="range-labels"><span>不留缓冲</span><span>35 分钟</span><span>120 分钟</span></div>
              </div>
            </section>

            <section class="panel config-section">
              <div class="panel-heading">
                <div>
                  <h2>${icon('i-book')} 课程优先级</h2>
                  <p class="config-helper">1 最低，5 最高。同一截止日竞争时间时，高优先级课程会先获得排期。</p>
                </div>
              </div>
              <div class="priority-list">
                ${renderCoursePriorityRows()}
              </div>
              <div class="priority-labels"><span>低</span><span>课程权重</span><span>高</span></div>
            </section>

            <section class="panel config-section">
              <div class="panel-heading">
                <div>
                  <h2>${icon('i-lock')} 数据与演示</h2>
                  <p class="config-helper">所有内容只保存在这个浏览器。清理浏览器站点数据会一并移除。</p>
                </div>
              </div>
              <div class="data-note">${icon('i-info')}<span>当前版本为纯前端演示，复盘建议由本地规则生成，不发起任何网络请求。</span></div>
              <div class="data-actions">
                <button class="btn btn-soft btn-sm" type="button" data-action="demo-guide">${icon('i-play')} 演示导览</button>
                <button class="btn btn-danger-soft btn-sm" type="button" data-action="reset-demo">${icon('i-trash')} 重置示例数据</button>
              </div>
            </section>
          </aside>
        </div>

        <div class="config-savebar" id="config-savebar">
          <div class="save-status ${dirty ? 'is-dirty' : ''}" id="save-status">
            <span class="status-dot"></span>
            <div>
              <strong id="save-title">${dirty ? '配置已修改，计划等待重排' : '配置与当前计划同步'}</strong>
              <small id="save-note">${dirty
                ? (unscheduled ? `当前有 ${unscheduled} 个步骤没有排入；重排后会自动修正时间块。` : '点击「保存并重新生成计划」，让新节奏立即生效。')
                : (lastGenerated ? `上次生成于 ${formatDateTimeShort(lastGenerated)} · 数据自动保存在本机` : '数据自动保存在本机')}
              </small>
            </div>
          </div>
          <div class="save-actions">
            <button class="btn btn-quiet btn-sm" type="button" data-view="week">先看看当前计划</button>
            <button class="btn btn-accent btn-sm" type="button" data-action="regenerate-plan">${icon('i-sparkle')} 保存并重新生成计划</button>
          </div>
        </div>
      </section>
    `;
  }

  /* ======================================================================
     5.6 周复盘
     ====================================================================== */
  function renderReviewView() {
    const now = new Date();
    const currentWeekStart = startOfWeek(now);
    const weekStart = addDays(currentWeekStart, ui.reviewOffset * 7);
    const weekEnd = addDays(weekStart, 6);
    const data = getReviewData(weekStart, now);
    const isCurrentWeek = ui.reviewOffset === 0;
    const completedLabel = `${data.completedCount}/${data.totalPlanned}`;
    const headline = !data.totalPlanned
      ? '这一周，<em>还没有足够的数据。</em>'
      : data.completionRate >= 80
        ? '这周的你，<em>稳得很。</em>'
        : data.completionRate >= 55
          ? '你在路上，<em>但可以更轻一点。</em>'
          : '不完美的一周，<em>也留下了线索。</em>';
    const biggestOverrun = data.byType[0];
    const maxPlanned = Math.max(1, ...data.week.daily.map((day) => day.planned));
    const summaryText = !data.totalPlanned
      ? '没有计划步骤被排进这一周。先从一个可执行的小任务开始，复盘才会有意义。'
      : `本周完成 ${data.completedCount}/${data.totalPlanned} 个计划步骤，${data.onTimeRate}% 的已完成步骤在原计划内收工。${biggestOverrun && biggestOverrun.ratio > 1.08 ? `其中${TYPE_META[biggestOverrun.type]?.label || '某类任务'}平均超出预估 ${Math.round((biggestOverrun.ratio - 1) * 100)}%。` : '预估与实际投入整体接近，说明你对自己的节奏越来越有数。'}`;
    const recentCompleted = [...data.week.completed]
      .sort((a, b) => new Date(b.subtask.completedAt || 0) - new Date(a.subtask.completedAt || 0))
      .slice(0, 6);

    return `
      <section class="view page review-page">
        ${renderPageHeading({
          eyebrow: `${formatDateCN(weekStart, true)} – ${formatDateCN(weekEnd, false)} · 每周复盘`,
          title: `这一周，<br><em>不只看完成了多少。</em>`,
          subtitle: '复盘不是给自己打分。它只负责找出：你在哪里低估了时间、哪种节奏让你更容易拖延，以及下周该减少什么。',
          chips: [
            renderChip(`完成率 <strong>${data.completionRate}%</strong>`, 'i-chart', data.completionRate >= 70 ? 'is-accent' : ''),
            renderChip(`深度投入 <strong>${formatDurationShort(data.focusMinutes)}</strong>`, 'i-target'),
            renderChip(`按时收工 <strong>${data.onTimeRate}%</strong>`, 'i-check'),
            renderChip(`逾期 <strong>${data.overdue.length}</strong> 步`, 'i-alert')
          ],
          actions: `
            <div class="week-toolbar review-week-nav">
              <button class="week-arrow" type="button" data-action="review-prev" aria-label="上一周复盘">${icon('i-arrow-left')}</button>
              <span class="week-range-pill">${icon('i-calendar')} ${formatDateRange(weekStart, weekEnd)} ${isCurrentWeek ? '· 本周' : ''}</span>
              <button class="week-arrow" type="button" data-action="review-next" aria-label="下一周复盘" ${ui.reviewOffset >= 0 ? 'disabled' : ''}>${icon('i-chevron')}</button>
              ${isCurrentWeek ? '' : `<button class="btn btn-outline btn-sm" type="button" data-action="review-today">回到本周</button>`}
            </div>
          `
        })}

        <div class="review-stats">
          <div class="review-stat primary">
            <div class="review-stat-label">${icon('i-target')} 本周计划完成率</div>
            <div class="review-stat-main">
              <div class="review-stat-num">${data.completionRate}<small>%</small></div>
              <div class="review-ring" style="--pct:${data.completionRate}"><span>${completedLabel}</span></div>
            </div>
            <div class="review-stat-sub">${data.totalPlanned ? `完成 ${data.completedCount} / ${data.totalPlanned} 个步骤` : '本周还没有排期'}</div>
          </div>
          <div class="review-stat">
            <div class="review-stat-label">${icon('i-clock')} 深度专注投入</div>
            <div class="review-stat-main"><div class="review-stat-num">${formatDurationShort(data.focusMinutes).replace(' ', '')}</div></div>
            <div class="review-stat-sub"><span class="up">↑ ${data.week.completed.filter(({ subtask }) => subtask.timeType === 'deep').length} 个</span> 深度步骤完成</div>
          </div>
          <div class="review-stat">
            <div class="review-stat-label">${icon('i-check')} 按时收工率</div>
            <div class="review-stat-main"><div class="review-stat-num">${data.onTimeRate}<small>%</small></div></div>
            <div class="review-stat-sub">${data.completedCount ? `${data.completedOnTime} 个步骤在计划内完成` : '完成第一个步骤后开始统计'}</div>
          </div>
          <div class="review-stat">
            <div class="review-stat-label">${icon('i-alert')} 逾期与偏差</div>
            <div class="review-stat-main"><div class="review-stat-num">${data.overdue.length}<small>步</small></div></div>
            <div class="review-stat-sub">${data.overdueTasks.length ? `${data.overdueTasks.length} 个任务已过截止时间` : '没有整项任务逾期，保持'}</div>
          </div>
        </div>

        <div class="review-main-grid">
          <div class="review-main-col">
            <section class="panel review-panel">
              <div class="panel-heading">
                <div>
                  <span class="eyebrow-sm">DAILY RHYTHM</span>
                  <h2>每天完成了多少</h2>
                  <p>灰色是计划块，绿色是实际收工。不要只看空柱，也看它们之间的间距。</p>
                </div>
                <span class="badge ${data.completionRate >= 70 ? 'safe' : data.completionRate >= 45 ? 'tense' : 'danger'}">${data.completionRate >= 70 ? '节奏稳定' : data.completionRate >= 45 ? '需要减负' : '颗粒度偏大'}</span>
              </div>
              <div class="completion-chart">
                ${data.week.daily.map((day, index) => {
                  const doneH = day.done ? Math.max(6, (day.done / maxPlanned) * 100) : 2;
                  const planH = day.planned ? Math.max(6, (day.planned / maxPlanned) * 100) : 2;
                  const isToday = dateKey(day.date) === dateKey(now);
                  return `
                    <div class="completion-day ${isToday ? 'is-today' : ''}" title="${formatDateCN(day.date, true)}：计划 ${day.planned}，完成 ${day.done}">
                      <div class="completion-bars">
                        <i class="planned" style="height:${planH}%"></i>
                        <i class="done" style="height:${doneH}%"></i>
                      </div>
                      <span>${WEEKDAY_SHORT[index]} ${formatDateShort(day.date)}</span>
                    </div>
                  `;
                }).join('')}
              </div>
              <div class="chart-legend">
                <span><i class="planned"></i>计划步骤</span>
                <span><i class="done"></i>已完成</span>
                <span style="margin-left:auto">共 ${data.totalPlanned} 个计划块 · ${data.completedCount} 个已完成</span>
              </div>
            </section>

            <section class="panel review-panel">
              <div class="panel-heading">
                <div>
                  <span class="eyebrow-sm">EFFORT CALIBRATION</span>
                  <h2>哪些任务被低估了</h2>
                  <p>根据完成确认时记录的实际用时，校准你的预估习惯。</p>
                </div>
                ${data.byType.length ? `<span class="badge ${data.overallRatio > 1.15 ? 'danger' : data.overallRatio > 1.02 ? 'tense' : 'safe'}">整体 ${data.overallRatio >= 1 ? '+' : ''}${Math.round((data.overallRatio - 1) * 100)}%</span>` : '<span class="badge neutral">等待耗时反馈</span>'}
              </div>
              ${data.byType.length ? `
                <div class="time-profile">
                  ${data.byType.map((entry) => {
                    const over = entry.ratio > 1.15;
                    const mild = entry.ratio > 1.02 && !over;
                    return `
                      <div class="time-profile-row ${over ? 'is-over' : mild ? 'is-mild' : ''}">
                        <div class="time-profile-type">
                          <strong>${TYPE_META[entry.type]?.label || '其他任务'}</strong>
                          <span>${entry.count} 个已完成步骤</span>
                        </div>
                        <div class="time-profile-bar"><i style="width:${clamp((entry.ratio / 1.8) * 100, 8, 100)}%"></i></div>
                        <div class="time-profile-ratio">
                          ${entry.ratio >= 1 ? '+' : ''}${Math.round((entry.ratio - 1) * 100)}%
                          <small>预估 ${formatDurationShort(entry.estimated)} / 实际 ${formatDurationShort(entry.actual)}</small>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
                <div class="data-note" style="margin-top:14px">${icon('i-info')}<span>正数代表实际用时超过预估。下次录入同类任务时，先把核心产出步骤的时长上调 10–20%。</span></div>
              ` : `
                <div class="empty-state" style="padding:28px 18px">
                  <div class="empty-icon">${icon('i-clock')}</div>
                  <h3>还没有足够的耗时数据</h3>
                  <p>在今日救援里勾选完成时，记录一下实际投入，下一周就能看到自己的耗时画像。</p>
                </div>
              `}
            </section>

            <section class="panel review-panel">
              <div class="panel-heading">
                <div>
                  <span class="eyebrow-sm">SHIPPED THIS WEEK</span>
                  <h2>本周收工记录</h2>
                  <p>这些不是“理所应当”，而是你真实投入过的证据。</p>
                </div>
                <span class="badge safe">${data.completedCount} 个步骤</span>
              </div>
              ${recentCompleted.length ? `
                <div class="completion-detail-list">
                  ${recentCompleted.map(({ task, subtask }) => `
                    <div class="completion-detail">
                      <span class="check-bubble">${icon('i-check')}</span>
                      <div class="completion-detail-copy">
                        <strong>${esc(subtask.name)}</strong>
                        <span>${esc(task.name)} · ${formatDateCN(new Date(subtask.completedAt || Date.now()), true)}</span>
                      </div>
                      <span>${formatDurationShort(subtask.actualMinutes || subtask.estimated)}</span>
                    </div>
                  `).join('')}
                </div>
              ` : `
                <div class="empty-state" style="padding:27px 18px"><p>这一周还没有完成记录。今天完成一个小块，下周的复盘就会多一条证据。</p></div>
              `}
            </section>
          </div>

          <aside class="review-side-col">
            <section class="ai-review-card">
              <div class="ai-head">
                <span>${icon('i-sparkle')} LOCAL REVIEW ENGINE</span>
              </div>
              <h2>${headline}</h2>
              <p class="ai-summary">${esc(summaryText)}</p>
              <div class="ai-suggestion-list">
                ${data.suggestions.map((suggestion, index) => `
                  <div class="ai-suggestion">
                    <span>${pad2(index + 1)}</span>
                    <p><strong>${esc(suggestion.title)}</strong>${esc(suggestion.text)}</p>
                  </div>
                `).join('')}
              </div>
              <div class="ai-foot">
                <small>由本地规则生成 · 只读取这个浏览器里的学习记录</small>
                <button class="btn btn-sm" type="button" data-view="config">按建议调整节奏 ${icon('i-arrow')}</button>
              </div>
            </section>

            <section class="panel review-panel">
              <div class="panel-heading" style="margin-bottom:12px">
                <div>
                  <h2 style="font-size:14px">逾期与欠账</h2>
                  <p>超过计划时段、尚未完成的步骤</p>
                </div>
                <span class="badge ${data.overdue.length ? 'danger' : 'safe'}">${data.overdue.length || '0'}</span>
              </div>
              ${data.overdue.length ? `
                <div class="overdue-list">
                  ${data.overdue.slice(0, 4).map(({ task, subtask }) => `
                    <button class="overdue-item" type="button" data-action="task-detail" data-task-id="${esc(task.id)}">
                      ${icon('i-alert')}
                      <span class="overdue-copy">
                        <strong>${esc(subtask.name)}</strong>
                        <span>${esc(task.course)} · ${subtask.planDate ? `${formatDateShort(parseDateKey(subtask.planDate))} 原计划` : '尚未排期'}</span>
                      </span>
                      ${icon('i-arrow')}
                    </button>
                  `).join('')}
                </div>
              ` : `
                <div class="overdue-empty">${icon('i-check')} 本周没有逾期步骤，节奏在轨道上。</div>
              `}
              ${data.overdueTasks.length ? `<div class="data-note">${icon('i-info')}<span>${data.overdueTasks.length} 个任务已经超过整体截止时间，建议回风险雷达逐项确认。</span></div>` : ''}
            </section>

            <section class="panel review-panel">
              <div class="panel-heading" style="margin-bottom:12px">
                <div>
                  <h2 style="font-size:14px">下周只改一件事</h2>
                  <p>别一次改所有习惯</p>
                </div>
              </div>
              <div class="data-note" style="margin-top:0">${icon('i-sparkle')}<span>${getSingleNextWeekChange(data)}</span></div>
              <button class="btn btn-dark btn-sm" style="width:100%;margin-top:12px" type="button" data-view="config">${icon('i-sliders')} 去调整节奏</button>
            </section>
          </aside>
        </div>
      </section>
    `;
  }

  function getSingleNextWeekChange(data) {
    if (data.overdue.length) return '把最容易逾期的步骤固定到一个具体时间块，并提前一晚留出 20 分钟启动。';
    if (data.byType[0] && data.byType[0].ratio > 1.12) {
      return `下次为${TYPE_META[data.byType[0].type]?.label || '同类任务'}的预估时间主动加 15 分钟，不要用乐观估计惩罚自己。`;
    }
    if (data.completionRate < 60) return '把每天的任务上限下调 1 项。完成得少一点，但让完成真正发生。';
    return '给下周留一个完全空的晚上，不作为奖励，而是学习系统的一部分。';
  }

  /* ======================================================================
     6. 弹窗、Toast 与表单流程
     ====================================================================== */
  let modalContext = null;
  let modalToken = 0;
  let lastModalFocus = null;

  function toast(message, type = 'info', duration = 4200) {
    const root = $('#toast-root');
    if (!root) return;
    const iconName = type === 'success' ? 'i-check' : type === 'danger' ? 'i-alert' : type === 'warn' ? 'i-info' : 'i-sparkle';
    const node = document.createElement('div');
    node.className = `toast ${type}`;
    node.innerHTML = `${icon(iconName)}<span>${esc(message)}</span>`;
    root.appendChild(node);
    while (root.children.length > 4) root.firstElementChild.remove();
    const timer = window.setTimeout(() => {
      node.classList.add('is-leaving');
      window.setTimeout(() => node.remove(), 260);
    }, duration);
    node.addEventListener('click', () => {
      window.clearTimeout(timer);
      node.remove();
    });
  }

  function openModal({ title = '', eyebrow = '', subtitle = '', content = '', footer = '', size = '', onMount = null, payload = {} }) {
    const root = $('#modal-root');
    if (!root) return;
    if (!ui.modalOpen) lastModalFocus = document.activeElement;
    modalToken += 1;
    const token = modalToken;
    modalContext = { payload, token };
    root.innerHTML = `
      <div class="modal-overlay" data-modal-overlay>
        <div class="modal ${size}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div class="modal-header">
            <div class="modal-header-copy">
              ${eyebrow ? `<div class="modal-eyebrow">${eyebrow}</div>` : ''}
              <h2 id="modal-title">${title}</h2>
              ${subtitle ? `<p>${subtitle}</p>` : ''}
            </div>
            <button class="modal-close" type="button" data-action="close-modal" aria-label="关闭弹窗" title="关闭">${icon('i-x')}</button>
          </div>
          <div class="modal-body">${content}</div>
          ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
        </div>
      </div>
    `;
    document.body.classList.add('modal-open');
    ui.modalOpen = true;
    const overlay = $('.modal-overlay', root);
    window.requestAnimationFrame(() => {
      if (token === modalToken) overlay.classList.add('is-open');
    });
    if (typeof onMount === 'function') onMount(modalContext);
    window.setTimeout(() => {
      if (token !== modalToken) return;
      const target = $('[autofocus]', root) || $('#modal-title', root) || $('.modal-close', root);
      if (target) {
        try { target.focus({ preventScroll: true }); } catch (error) { target.focus(); }
      }
    }, 40);
  }

  function closeModal() {
    if (!ui.modalOpen) return;
    modalToken += 1;
    const token = modalToken;
    const root = $('#modal-root');
    const overlay = root ? $('.modal-overlay', root) : null;
    if (overlay) overlay.classList.remove('is-open');
    ui.modalOpen = false;
    modalContext = null;
    window.setTimeout(() => {
      if (token !== modalToken) return;
      if (root) root.innerHTML = '';
      document.body.classList.remove('modal-open');
      if (lastModalFocus && typeof lastModalFocus.focus === 'function' && lastModalFocus.isConnected) {
        try { lastModalFocus.focus({ preventScroll: true }); } catch (error) { /* ignore */ }
      }
    }, 190);
  }

  function handleModalKeyboard(event) {
    if (!ui.modalOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal();
      return;
    }
    if (event.key !== 'Tab') return;
    const root = $('#modal-root');
    if (!root) return;
    const focusable = $$('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', root)
      .filter((node) => node.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function toDatetimeLocalValue(date) {
    const d = new Date(date);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function openTaskForm() {
    const now = new Date();
    const defaultDeadline = addDays(now, 2);
    defaultDeadline.setHours(23, 59, 0, 0);
    const courses = getCourseList();
    const defaultCourse = courses[0] || '综合任务';
    const typeOptions = Object.entries(TYPE_META)
      .map(([value, meta]) => `<option value="${value}" ${value === 'general' ? 'selected' : ''}>${meta.label}</option>`)
      .join('');

    openModal({
      eyebrow: 'NEW TASK · 拆解 → 排期 → 留缓冲',
      title: '把一个 DDL 放进来。',
      subtitle: '系统会优先拆成"能开始"的步骤，再根据课表和高效时段安排时间。不需要一次想清楚所有内容。',
      content: `
        <form id="task-form" class="task-form" novalidate>
          <div class="form-grid">
            <div class="field-group span-2">
              <label class="form-label" for="task-name">任务名称 <span class="required">*</span></label>
              <input class="input" id="task-name" name="name" type="text" required autofocus
                placeholder="例如：传播学概论 · 期末课程论文" autocomplete="off">
              <div class="type-hint" id="type-hint">开始输入后，系统会自动识别任务类型。</div>
            </div>

            <div class="field-group">
              <label class="form-label" for="task-course">所属课程</label>
              <input class="input" id="task-course" name="course" type="text" list="course-options"
                value="${esc(defaultCourse)}" placeholder="课程 / 项目名">
              <datalist id="course-options">${courses.map((course) => `<option value="${esc(course)}"></option>`).join('')}</datalist>
            </div>

            <div class="field-group">
              <label class="form-label" for="task-priority">优先级 <span class="required">*</span></label>
              <div class="segmented" role="group" aria-label="任务优先级">
                <label><input type="radio" name="priority" value="high"><span data-tone="high">高</span></label>
                <label><input type="radio" name="priority" value="medium" checked><span data-tone="medium">中</span></label>
                <label><input type="radio" name="priority" value="low"><span data-tone="low">低</span></label>
              </div>
            </div>

            <div class="field-group">
              <label class="form-label" for="task-deadline">截止时间 <span class="required">*</span></label>
              <input class="input" id="task-deadline" name="deadline" type="datetime-local" required
                min="${toDatetimeLocalValue(addMinutes(now, 30))}" value="${toDatetimeLocalValue(defaultDeadline)}">
            </div>

            <div class="field-group">
              <label class="form-label" for="task-weight">成绩占比 <span class="optional">可选</span></label>
              <div class="input-with-suffix">
                <input class="input" id="task-weight" name="weight" type="number" min="0" max="100" step="1" value="20" placeholder="例如 30">
                <span class="input-suffix">%</span>
              </div>
            </div>

            <div class="field-group">
              <label class="form-label" for="task-type">拆解模板</label>
              <select class="select" id="task-type" name="type">${typeOptions}</select>
            </div>

            <div class="field-group">
              <label class="form-label" for="task-deliverable">交付物 <span class="required">*</span></label>
              <input class="input" id="task-deliverable" name="deliverable" type="text" required
                placeholder="例如：3000 字论文 + 参考文献 PDF">
            </div>

            <div class="field-group span-2">
              <label class="form-label" for="task-description">作业要求原文 <span class="optional">可直接粘贴</span></label>
              <textarea class="textarea" id="task-description" name="description" rows="4"
                placeholder="把老师给的作业要求、评分标准、提交格式粘贴进来。拆解会保留这些上下文。"></textarea>
            </div>
          </div>

          <div class="decompose-preview" id="decompose-preview">
            ${icon('i-sparkle')}
            <p><strong>通用任务模板</strong>，预计 5 步 · 约 2 小时 15 分钟。生成后会自动建立前置依赖，并寻找可用时间块。</p>
          </div>

          <div class="form-footer">
            <span class="form-side-note">提交后会立即重新计算所有待办的时间块；已完成记录不会被打扰。</span>
            <button class="btn btn-soft btn-sm" type="button" data-action="close-modal">先不录入</button>
            <button class="btn btn-dark btn-sm" type="submit">${icon('i-sparkle')} 生成拆解并排期</button>
          </div>
        </form>
      `,
      size: '',
      onMount: () => {
        const form = $('#task-form');
        if (!form) return;
        const nameInput = $('#task-name', form);
        const courseInput = $('#task-course', form);
        const deadlineInput = $('#task-deadline', form);
        const deliverableInput = $('#task-deliverable', form);
        const descInput = $('#task-description', form);
        const typeSelect = $('#task-type', form);
        const preview = $('#decompose-preview', form);
        const hint = $('#type-hint', form);
        let manualType = false;

        const updateTypeHint = (type, detected) => {
          if (!hint) return;
          hint.innerHTML = `${detected ? '自动识别为' : '当前模板'} <span class="badge ${type === 'paper' ? 'deep' : type === 'presentation' ? 'tense' : type === 'code' ? 'deep' : 'neutral'}">${TYPE_META[type]?.label || '通用任务'}</span>${detected ? '，可在下方手动修改' : '。'}`;
        };

        const updatePreview = () => {
          const type = typeSelect.value;
          const steps = TASK_TEMPLATES[type] || TASK_TEMPLATES.general;
          const scale = clamp((state.profile.focusMinutes || 50) / 50, .6, 1.2);
          const total = sum(steps.map((step) => Math.max(15, roundTo(step.minutes * scale, 5))));
          const deep = steps.filter((step) => step.timeType === 'deep').length;
          preview.innerHTML = `${icon('i-sparkle')}<p><strong>${TYPE_META[type]?.label || '通用任务'}模板</strong>，预计 ${steps.length} 步 · 约 ${formatDuration(total)}；其中 ${deep} 个深度步骤。系统会自动加入前置依赖与返工缓冲。</p>`;
          updateTypeHint(type, !manualType);
        };

        const inferType = () => {
          if (manualType) return;
          const detected = detectTaskType(nameInput.value, descInput.value);
          typeSelect.value = detected;
          updatePreview();
        };

        nameInput.addEventListener('input', inferType);
        descInput.addEventListener('input', inferType);
        typeSelect.addEventListener('change', () => {
          manualType = true;
          updatePreview();
        });

        const refreshAutoType = () => {
          if (!nameInput.value.trim()) return;
          if (!manualType) inferType();
        };
        nameInput.addEventListener('blur', refreshAutoType);
        updatePreview();

        form.addEventListener('submit', (event) => {
          event.preventDefault();
          const name = nameInput.value.trim();
          const deliverable = deliverableInput.value.trim();
          const course = courseInput.value.trim() || '综合任务';
          const deadline = deadlineInput.value ? new Date(deadlineInput.value) : null;
          const selectedPriority = form.querySelector('input[name="priority"]:checked')?.value || 'medium';
          const weight = safeNumber($('#task-weight', form)?.value, 0);
          let invalid = false;

          if (!name) {
            nameInput.setAttribute('aria-invalid', 'true');
            invalid = true;
          } else nameInput.removeAttribute('aria-invalid');
          if (!deliverable) {
            deliverableInput.setAttribute('aria-invalid', 'true');
            invalid = true;
          } else deliverableInput.removeAttribute('aria-invalid');
          if (!deadline || deadline.getTime() <= Date.now() + 5 * 60000) {
            deadlineInput.setAttribute('aria-invalid', 'true');
            invalid = true;
          } else deadlineInput.removeAttribute('aria-invalid');

          if (invalid) {
            toast('请补全任务名称、交付物，并把截止时间设在未来。', 'warn');
            return;
          }

          ensureCoursePriority(course);
          const task = makeTask({
            name,
            course,
            deadline,
            deliverable,
            weight,
            priority: selectedPriority,
            type: typeSelect.value,
            description: descInput.value.trim(),
            profile: state.profile
          });
          state.tasks.push(task);

          const result = computeSchedule({
            tasks: state.tasks,
            profile: state.profile,
            now: new Date(),
            options: { source: 'new-task' }
          });
          applyScheduleResultToState(state, result, { onlyTaskIds: state.tasks.map((item) => item.id) });
          recomputeState(state);
          saveState();
          closeModal();
          navigate('radar');
          const scheduledCount = task.subtasks.filter((subtask) => subtask.planDate).length;
          toast(`已拆成 ${task.subtasks.length} 步，其中 ${scheduledCount} 步找到时间块。`, 'success');
        });
      }
    });
  }

  function openCompleteDialog(taskId, subtaskId, options = {}) {
    const task = findTask(taskId);
    const subtask = findSubtask(taskId, subtaskId);
    if (!task || !subtask || subtask.status === 'done') return;
    const estimate = Math.max(5, Math.round(subtask.estimated || 5));
    const quickRatios = [
      { ratio: .75, label: '比预估少', tone: '很快' },
      { ratio: 1, label: '基本符合', tone: '按计划' },
      { ratio: 1.5, label: '多花一半', tone: '偏慢' },
      { ratio: 2, label: '花了两倍', tone: '低估了' }
    ].map((option) => ({ ...option, minutes: Math.max(5, roundTo(estimate * option.ratio, 5)) }));
    let actual = estimate;

    openModal({
      eyebrow: 'CHECK OUT · 记录真实投入',
      title: '这一步，收工了吗？',
      size: 'modal-narrow',
      content: `
        <div class="complete-hero">
          <div class="complete-icon">${icon('i-check')}</div>
          <h3>${esc(subtask.name)}</h3>
          <p>${esc(task.name)} · 预计 ${formatDuration(estimate)}。记录真实用时，周复盘才能帮你校准预估。</p>
        </div>
        <div class="time-feedback-box">
          <div class="config-label-row">
            <label class="config-label">实际投入了多久？</label>
            <span>不必精确，选一个接近的</span>
          </div>
          <div class="quick-time-grid" id="quick-time-grid">
            ${quickRatios.map((option, index) => `
              <button class="quick-time ${index === 1 ? 'is-selected' : ''}" type="button" data-minutes="${option.minutes}" aria-pressed="${index === 1}">
                ${option.label}<small>${formatDurationShort(option.minutes)}</small>
              </button>
            `).join('')}
          </div>
          <div class="exact-time-row">
            <label for="actual-minutes">或填写准确值</label>
            <input class="input" id="actual-minutes" type="number" min="1" max="600" step="1" value="${estimate}">
            <span>分钟</span>
          </div>
          <div class="complete-dialog-note">${icon('i-info')} 这个数字只用于本地复盘，不会上传，也不会计算成绩。</div>
        </div>
      `,
      footer: `
        <span class="modal-foot-note">下一步会根据剩余时间继续留在原计划中</span>
        <button class="btn btn-soft btn-sm" type="button" data-action="close-modal">取消</button>
        <button class="btn btn-dark btn-sm" type="button" id="confirm-complete">${icon('i-check')} 确认收工</button>
      `,
      onMount: () => {
        const grid = $('#quick-time-grid');
        const input = $('#actual-minutes');
        if (grid) {
          grid.addEventListener('click', (event) => {
            const button = event.target.closest('[data-minutes]');
            if (!button) return;
            actual = clamp(safeNumber(button.dataset.minutes, estimate), 1, 600);
            $$('.quick-time', grid).forEach((item) => {
              item.classList.toggle('is-selected', item === button);
              item.setAttribute('aria-pressed', item === button ? 'true' : 'false');
            });
            if (input) input.value = actual;
          });
        }
        if (input) {
          input.addEventListener('input', () => {
            actual = clamp(safeNumber(input.value, estimate), 1, 600);
            $$('.quick-time', grid).forEach((item) => {
              item.classList.toggle('is-selected', Number(item.dataset.minutes) === actual);
            });
          });
        }
        const confirm = $('#confirm-complete');
        if (confirm) {
          confirm.addEventListener('click', () => {
            const finalActual = clamp(safeNumber(input?.value, actual), 1, 600);
            completeSubtask(taskId, subtaskId, finalActual, { reopenDetail: Boolean(options.reopenDetail) });
          });
        }
      }
    });
  }

  function completeSubtask(taskId, subtaskId, actualMinutes, options = {}) {
    const task = findTask(taskId);
    const subtask = findSubtask(taskId, subtaskId);
    if (!task || !subtask) return;
    subtask.status = 'done';
    subtask.completedAt = new Date().toISOString();
    subtask.actualMinutes = clamp(safeNumber(actualMinutes, subtask.estimated), 1, 600);
    const allDone = task.subtasks.every((item) => item.status === 'done');
    if (allDone) {
      task.status = 'done';
      task.deferred = false;
    } else {
      task.status = 'active';
    }
    recomputeState(state);
    saveState();
    closeModal();
    renderApp();
    if (allDone) {
      toast(`「${task.name}」全部完成，正式收工。`, 'success');
    } else if (subtask.actualMinutes > subtask.estimated * 1.15) {
      toast(`已记录 ${formatDuration(subtask.actualMinutes)}。这次低估会被写进下周复盘。`, 'success');
    } else {
      toast(`完成「${subtask.name}」，收工记录已保存。`, 'success');
    }
    if (options.reopenDetail) {
      window.setTimeout(() => openTaskDetail(taskId), 220);
    }
  }

  function uncompleteSubtask(taskId, subtaskId) {
    const task = findTask(taskId);
    const subtask = findSubtask(taskId, subtaskId);
    if (!task || !subtask) return;
    subtask.status = 'todo';
    subtask.completedAt = null;
    subtask.actualMinutes = null;
    task.status = 'active';
    recomputeState(state);
    saveState();
    renderApp();
    toast('已撤销完成，这一步重新回到行动清单。', 'info');
  }

  function cycleSubtaskStatus(taskId, subtaskId) {
    const subtask = findSubtask(taskId, subtaskId);
    if (!subtask) return;
    if (subtask.status === 'todo') {
      subtask.status = 'doing';
      recomputeState(state);
      saveState();
      renderApp();
      toast('已开始专注，先做 10 分钟也算启动。', 'info');
    } else if (subtask.status === 'doing') {
      openCompleteDialog(taskId, subtaskId);
    } else {
      uncompleteSubtask(taskId, subtaskId);
    }
  }

  function openTaskDetail(taskId, options = {}) {
    const task = findTask(taskId);
    if (!task) {
      toast('这个任务已经被删除了。', 'warn');
      return;
    }
    const risk = task.risk || { level: 'safe', score: 0, notes: [] };
    const progress = getTaskProgress(task);
    const type = TYPE_META[task.type] || TYPE_META.general;
    const pending = task.subtasks.filter((subtask) => subtask.status !== 'done');
    const riskColor = riskToneColor(risk.level);
    const content = `
      <div class="detail-top">
        <div class="detail-chips">
          ${riskBadge(risk.level, `${risk.score}/100`)}
          ${priorityPill(task.priority)}
          <span class="badge deep">${type.label}</span>
          <span class="badge neutral">${task.weight ? `成绩占比 ${task.weight}%` : '成绩占比未填'}</span>
          ${risk.overdueCount ? `<span class="badge danger">${risk.overdueCount} 步逾期</span>` : ''}
        </div>
        <div class="detail-meta-grid">
          <div class="detail-meta"><span>截止时间</span><strong title="${esc(formatDeadlineExact(task.deadline))}">${formatDeadlineExact(task.deadline)}</strong></div>
          <div class="detail-meta"><span>成绩占比</span><strong class="num">${task.weight || 0}<small style="font-size:8px">%</small></strong></div>
          <div class="detail-meta"><span>优先级</span><strong>${PRIORITY_META[task.priority]?.label || '中优先级'}</strong></div>
          <div class="detail-meta"><span>剩余步骤</span><strong class="num">${pending.length}<small style="font-size:8px"> / ${task.subtasks.length}</small></strong></div>
        </div>
        <div class="detail-deliverable">
          <span>DELIVERABLE · 交付物</span>
          <p>${esc(task.deliverable || '还没有填写交付物。可以在原始要求里找到最终提交格式。')}</p>
        </div>
        <div>
          <div class="config-label-row" style="margin-bottom:6px"><span class="config-label">步骤进度</span><span>${progress.done}/${progress.total} 完成</span></div>
          ${progressBar(progress.ratio * 100, risk.level === 'danger' ? 'danger' : risk.level === 'tense' ? 'tense' : 'safe')}
        </div>
        ${task.originalDescription ? `
          <div>
            <div class="config-label-row" style="margin-bottom:6px"><span class="config-label">作业原始要求</span><span>粘贴内容</span></div>
            <div class="detail-description">${esc(task.originalDescription)}</div>
          </div>
        ` : ''}
        <div>
          <div class="detail-section-title">
            <h3>拆解步骤与依赖</h3>
            <span>勾选即可完成并记录真实用时</span>
          </div>
          <div class="detail-task-list">
            ${task.subtasks.map((subtask, index) => {
              const deps = getSubtaskDependencies(task, subtask);
              const planTime = subtask.planDate
                ? `${formatDateShort(parseDateKey(subtask.planDate))} ${subtask.start}–${subtask.end}`
                : '待排期';
              return `
                <div class="detail-subtask ${subtask.status === 'done' ? 'is-done' : subtask.status === 'doing' ? 'is-doing' : ''}">
                  <button class="detail-subtask-check" type="button" data-action="detail-complete"
                    data-task-id="${esc(task.id)}" data-subtask-id="${esc(subtask.id)}"
                    aria-label="${subtask.status === 'done' ? '撤销完成' : '标记完成'}：${esc(subtask.name)}">
                    ${icon('i-check')}
                  </button>
                  <div class="detail-subtask-copy">
                    <h4><span style="color:var(--muted);font-family:var(--numeric);font-size:8px;margin-right:4px">${pad2(index + 1)}</span>${esc(subtask.name)}</h4>
                    <div class="detail-subtask-meta">
                      ${typeBadge(subtask.timeType, false)}
                      <span>${COGNITIVE_META[subtask.cognitive]?.label || ''}</span>
                      <span>·</span>
                      <span>${REWORK_META[subtask.rework]?.label || ''}</span>
                      <span>·</span>
                      <span>${formatDurationShort(subtask.estimated)}</span>
                      ${subtask.planDate ? `<span>·</span><span>${esc(planTime)}</span>` : '<span>·</span><span style="color:var(--warn)">待排期</span>'}
                      ${subtask.offPeak ? '<span class="badge tense" style="min-height:16px;font-size:7px">非高效</span>' : ''}
                    </div>
                    <div class="detail-subtask-criteria"><b>完成标准：</b>${esc(subtask.completionCriteria)}</div>
                    ${deps.length ? `<div class="detail-subtask-deps">前置：${deps.map((dep) => esc(dep.name)).join('、')}</div>` : ''}
                    ${subtask.actualMinutes ? `<div class="detail-subtask-deps" style="color:var(--muted)">实际用时：${formatDuration(subtask.actualMinutes)}</div>` : ''}
                  </div>
                  <div class="detail-subtask-state">
                    <span>${subtask.status === 'done' ? '已收工' : subtask.planDate || '未排'}</span>
                    <span class="status-pill ${subtask.status}">${statusLabel(subtask.status)}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
      <div class="detail-footer-actions">
        <button class="btn btn-outline btn-sm" type="button" data-action="compare" data-task-id="${esc(task.id)}">${icon('i-grid')} 双方案对比</button>
        <button class="btn btn-soft btn-sm" type="button" data-view="week">${icon('i-calendar')} 周计划</button>
        ${task.deferred ? `<button class="btn btn-dark btn-sm" type="button" data-action="restore-deferred" data-task-id="${esc(task.id)}">${icon('i-sparkle')} 重新排入计划</button>` : ''}
        <button class="btn btn-danger-soft btn-sm" type="button" data-action="delete-task" data-task-id="${esc(task.id)}">${icon('i-trash')} 删除任务</button>
      </div>
    `;

    openModal({
      eyebrow: `${esc(task.course)} · ${type.label}`,
      title: esc(task.name),
      subtitle: `${dueDayLabel(task.deadline)} · ${formatDeadlineExact(task.deadline)} · 风险 ${risk.score}/100`,
      content,
      size: 'modal-wide',
      payload: { taskId }
    });
  }

  function restoreDeferredTask(taskId) {
    const task = findTask(taskId);
    if (!task) return;
    task.deferred = false;
    const result = computeSchedule({
      tasks: state.tasks,
      profile: state.profile,
      now: new Date(),
      options: { source: 'restore-deferred' }
    });
    applyScheduleResultToState(state, result, { onlyTaskIds: state.tasks.map((item) => item.id) });
    recomputeState(state);
    saveState();
    closeModal();
    renderApp();
    const scheduled = task.subtasks.filter((subtask) => subtask.status !== 'done' && subtask.planDate).length;
    toast(`已重新排入《${task.name}》：${scheduled} 个步骤找到时间块。`, 'success');
  }

  function deleteTask(taskId) {
    const task = findTask(taskId);
    if (!task) return;
    const confirmed = window.confirm(`确定删除「${task.name}」吗？该任务的所有拆解步骤也会删除，且无法恢复。`);
    if (!confirmed) return;
    state.tasks = state.tasks.filter((item) => item.id !== taskId);
    state.plan.buffers = (state.plan.buffers || []).filter((buffer) => buffer.taskId !== taskId);
    recomputeState(state);
    saveState();
    closeModal();
    renderApp();
    toast('任务已删除。', 'info');
  }

  /* ---------- 双方案对比 ---------- */
  function computeTaskVariant(task, mode) {
    const now = new Date();
    const isEarly = mode === 'early';
    const extraBusy = buildExtraBusyFromState(task.id);
    const daysToDeadline = Math.max(1, diffDays(now, new Date(task.deadline)));
    const sprintLeadDays = Math.max(1, Math.min(3, Math.floor(daysToDeadline / 2)));
    const result = computeSchedule({
      tasks: state.tasks,
      profile: state.profile,
      now,
      options: {
        onlyTaskId: task.id,
        includeDeferred: true,
        extraBusy,
        startMode: isEarly ? 'early' : 'sprint',
        variant: mode,
        sprintLeadDays: isEarly ? null : sprintLeadDays,
        bufferScale: isEarly ? 1 : 0.35,
        dailyLimit: isEarly ? state.profile.dailyLimit : state.profile.dailyLimit + 2,
        source: 'comparison'
      }
    });
    const pending = task.subtasks.filter((subtask) => subtask.status !== 'done');
    const assignmentItems = pending
      .map((subtask) => ({ subtask, assignment: result.assignments.get(subtask.id) }))
      .filter((item) => item.assignment)
      .sort((a, b) => `${a.assignment.date}T${a.assignment.start}`.localeCompare(`${b.assignment.date}T${b.assignment.start}`));
    const unplanned = pending.filter((subtask) => !result.assignments.has(subtask.id));
    const latest = assignmentItems.reduce((latestEnd, item) => {
      const end = combineDateAndTime(parseDateKey(item.assignment.date), item.assignment.end);
      return end && (!latestEnd || end > latestEnd) ? end : latestEnd;
    }, null);
    const earliest = assignmentItems[0]
      ? combineDateAndTime(parseDateKey(assignmentItems[0].assignment.date), assignmentItems[0].assignment.start)
      : null;
    const offPeakCount = assignmentItems.filter((item) => item.assignment.offPeak).length;
    const stackedCount = assignmentItems.filter((item) => item.assignment.stacked).length;
    const bufferMinutes = sum(result.buffers.filter((buffer) => buffer.taskId === task.id).map((buffer) => buffer.minutes || 0));
    const deadline = new Date(task.deadline);
    const late = latest ? latest > deadline : false;
    const level = late || unplanned.length ? 'danger' : (latest && deadline - latest < 24 * 60 * 60 * 1000) || offPeakCount ? 'tense' : 'safe';
    const notes = [];
    if (unplanned.length) {
      notes.push(`有 ${unplanned.length} 个步骤在当前排期下找不到 DDL 前的时间块，选中它有无法完成的风险。`);
    } else if (late) {
      notes.push('按此方案会晚于截止时间收尾，不建议采用。');
    } else if (isEarly) {
      notes.push(`最晚于 ${formatDateCN(latest, true)} ${latest ? pad2(latest.getHours()) + ':' + pad2(latest.getMinutes()) : ''} 收尾，留出 ${formatDurationShort((deadline - latest) / 60000)} 缓冲。`);
    } else {
      notes.push(`启动被推迟到 ${formatDateCN(earliest, true)}，最后阶段集中完成，留给意外的空间更小。`);
    }
    if (offPeakCount) notes.push(`有 ${offPeakCount} 个深度步骤会被挤到普通时段，启动阻力更高。`);
    if (stackedCount) notes.push(`有 ${stackedCount} 个高认知步骤会与其他高负荷同天叠放。`);
    if (!bufferMinutes && pending.some((subtask) => subtask.rework === 'high')) notes.push('没有可预留的返工缓冲，任何一次返工都会直接挤压提交时间。');
    return {
      mode,
      isEarly,
      result,
      assignmentItems,
      unplanned,
      latest,
      earliest,
      offPeakCount,
      stackedCount,
      bufferMinutes,
      level,
      notes,
      totalMinutes: sum(assignmentItems.map((item) => item.subtask.estimated)),
      label: isEarly ? '提前完成' : 'DDL 冲刺',
      description: isEarly
        ? '从下一个可用窗口开始分波推进，给修改、意外和睡眠留余量。'
        : '把启动压到 DDL 附近，用更高密度换取前期的自由，容错更低。'
    };
  }

  function renderVariantSchedule(variant) {
    if (!variant.assignmentItems.length) {
      return '<div class="compare-empty">当前没有可用时间块，无法生成这一套计划。</div>';
    }
    const byDay = groupBy(variant.assignmentItems, ({ assignment }) => assignment.date);
    return Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, items]) => `
        <div class="compare-day">
          <div class="compare-day-label">${formatDateCN(parseDateKey(date), true)}</div>
          ${items.map(({ subtask, assignment }) => `
            <div class="compare-item">
              <span class="type-dot ${subtask.timeType === 'fragment' ? 'frag' : ''}"></span>
              <span>${esc(subtask.name)}</span>
              <time>${esc(assignment.start)}–${esc(assignment.end)}</time>
            </div>
          `).join('')}
        </div>
      `).join('');
  }

  function openCompareModal(taskId) {
    const task = findTask(taskId);
    if (!task) {
      toast('任务不存在。', 'warn');
      return;
    }
    if (task.subtasks.every((subtask) => subtask.status === 'done')) {
      toast('这个任务已经全部完成，不需要再比较方案。', 'info');
      return;
    }
    const early = computeTaskVariant(task, 'early');
    const sprint = computeTaskVariant(task, 'sprint');
    const variants = { early, sprint };
    const renderColumn = (variant) => {
      const startLabel = variant.earliest
        ? `${formatDateShort(variant.earliest)} ${pad2(variant.earliest.getHours())}:${pad2(variant.earliest.getMinutes())}`
        : '无法启动';
      const finishLabel = variant.latest
        ? `${formatDateShort(variant.latest)} ${pad2(variant.latest.getHours())}:${pad2(variant.latest.getMinutes())}`
        : '排不进 DDL';
      return `
        <article class="compare-plan ${variant.isEarly ? 'is-early' : 'is-sprint'}">
          <div class="compare-head">
            <div class="compare-label">
              <span>${icon(variant.isEarly ? 'i-sun' : 'i-moon')} PLAN ${variant.isEarly ? 'A' : 'B'} · ${variant.isEarly ? 'EARLY' : 'SPRINT'}</span>
              ${riskBadge(variant.level)}
            </div>
            <h3>${variant.label}</h3>
            <p>${variant.description}</p>
          </div>
          <div class="compare-metrics">
            <div class="compare-metric"><span>开始</span><strong>${startLabel}</strong></div>
            <div class="compare-metric"><span>最晚收尾</span><strong>${finishLabel}</strong></div>
            <div class="compare-metric"><span>返工缓冲</span><strong>${formatDurationShort(variant.bufferMinutes)}</strong></div>
          </div>
          <div class="compare-risk ${variant.level === 'danger' ? 'is-danger' : variant.level === 'tense' ? 'is-tense' : ''}">
            ${icon(variant.level === 'safe' ? 'i-check' : 'i-alert')}
            <span>${esc(variant.notes[0])}</span>
          </div>
          <div class="compare-schedule">
            ${renderVariantSchedule(variant)}
            ${variant.notes.slice(1).map((note) => `<div class="data-note" style="margin-top:7px">${icon('i-info')}<span>${esc(note)}</span></div>`).join('')}
            ${variant.unplanned.length ? `
              <div class="compare-empty" style="color:var(--danger)">无法排入：${variant.unplanned.slice(0, 3).map((subtask) => esc(subtask.name)).join('、')}${variant.unplanned.length > 3 ? ' 等' : ''}</div>
            ` : ''}
          </div>
          <div class="compare-foot">
            <button class="btn ${variant.isEarly ? 'btn-dark' : 'btn-outline'} btn-sm" type="button"
              data-action="apply-variant" data-variant="${variant.mode}" data-task-id="${esc(task.id)}">
              采用这套方案 ${icon('i-arrow')}
            </button>
          </div>
        </article>
      `;
    };

    openModal({
      eyebrow: 'PLAN COMPARE · 同一任务，两种未来',
      title: '把同一份作业，放进两种不同的未来。',
      subtitle: '两套方案都遵守课表、不可用时间与依赖关系。区别是：你把不确定性和返工缓冲放在哪里。',
      content: `
        <div class="compare-intro">
          <p>两套计划都已避开你现有的其他任务。采用后只会重排《${esc(task.name)}》，不会动其他任务的安排。</p>
          <span class="badge ${early.level === 'safe' ? 'safe' : early.level === 'tense' ? 'tense' : 'danger'}">提前方案：${RISK_META[early.level].label} / 冲刺方案：${RISK_META[sprint.level].label}</span>
        </div>
        <div class="compare-grid">
          ${renderColumn(early)}
          ${renderColumn(sprint)}
        </div>
      `,
      footer: `
        <span class="modal-foot-note">示例：提前方案通常缓冲更足；冲刺方案会把不确定性留到最后一晚。</span>
        <button class="btn btn-soft btn-sm" type="button" data-action="close-modal">先不切换</button>
      `,
      size: 'modal-wide',
      payload: { variants, taskId: task.id }
    });
  }

  function applyTaskVariant(taskId, mode) {
    const task = findTask(taskId);
    const variant = modalContext?.payload?.variants?.[mode];
    if (!task || !variant) {
      toast('方案已失效，请重新对比一次。', 'warn');
      return;
    }
    applyScheduleResultToState(state, variant.result, { onlyTaskIds: [task.id] });
    task.deferred = false;
    recomputeState(state);
    saveState();
    closeModal();
    renderApp();
    toast(`已采用「${variant.label}」方案，${task.subtasks.filter((subtask) => subtask.status !== 'done' && subtask.planDate).length} 个步骤重新落位。`, variant.level === 'danger' ? 'warn' : 'success');
  }

  /* ---------- 急救重排 ---------- */
  function deepClone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function getAllPendingWithoutPlan(tasks = state.tasks) {
    return getAllSubtasks(tasks).filter(({ subtask }) => subtask.status !== 'done' && !subtask.planDate);
  }

  function getAllOverduePending(tasks = state.tasks, now = new Date()) {
    return getAllSubtasks(tasks).filter(({ subtask }) => {
      const end = subtaskEnd(subtask);
      return subtask.status !== 'done' && end && end < now;
    });
  }

  function getPeakForTasks(tasks, now = new Date()) {
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = addDays(startOfDay(now), index);
      const pressure = getDayPressure(date, { tasks, now });
      return { date, key: dateKey(date), pressure };
    });
    return getPeakDay(days);
  }

  function buildRescueDraft() {
    const now = new Date();
    const beforeRed = getRiskCounts().danger;
    const beforeOverdue = getAllOverduePending(state.tasks, now).length;
    const beforeUnscheduled = getAllPendingWithoutPlan().length;
    const beforePeak = getPeakForTasks(state.tasks, now);
    const allPending = state.tasks.flatMap((task) => task.subtasks.filter((subtask) => subtask.status !== 'done'));
    const baseLimit = clamp(state.profile.dailyLimit, 1, 8);

    /*
     * 依次尝试“不额外加量 → 加 1 项 → 加 2 项”的承载上限。
     * 优先选择能让最多步骤落位的方案；承载相同时选择压力更低的方案，
     * 避免急救反而把一整天塞得更满。
     */
    const attempts = [0, 1, 2].map((extra) => {
      const limit = clamp(baseLimit + extra, 1, 8);
      const result = computeSchedule({
        tasks: state.tasks,
        profile: state.profile,
        now,
        options: {
          aggressive: true,
          includeDeferred: true,
          balanceDays: true,
          source: 'rescue',
          bufferScale: extra === 0 ? 0.6 : 0.45,
          dailyLimit: limit,
          startMode: 'early'
        }
      });
      const draftState = {
        version: state.version,
        profile: state.profile,
        tasks: deepClone(state.tasks),
        plan: { buffers: deepClone(state.plan.buffers || []), generatedAt: now.toISOString() },
        meta: deepClone(state.meta || {})
      };
      applyScheduleResultToState(draftState, result, { onlyTaskIds: draftState.tasks.map((task) => task.id) });
      recomputeState(draftState, now);
      const afterCounts = getRiskCounts(draftState.tasks);
      const unscheduled = getAllPendingWithoutPlan(draftState.tasks).length;
      const peak = getPeakForTasks(draftState.tasks, now);
      const assignedItems = Array.from(result.assignments.values());
      return {
        extra,
        limit,
        result,
        draftState,
        unscheduled,
        peakScore: peak?.pressure.score || 0,
        afterCounts,
        assignedItems
      };
    });

    const feasible = attempts.filter((attempt) => attempt.unscheduled === 0);
    const chosen = (feasible.length ? feasible : [...attempts].sort((a, b) => a.unscheduled - b.unscheduled || a.peakScore - b.peakScore || a.extra - b.extra))[0];
    const { result, draftState, unscheduled: afterUnscheduled } = chosen;
    const afterPeak = getPeakForTasks(draftState.tasks, now);
    const assignedItems = chosen.assignedItems;
    const lateNightCount = assignedItems.filter((assignment) => assignment.startMin >= 21 * 60).length;
    const stackedCount = assignedItems.filter((assignment) => assignment.stacked).length;
    const offPeakCount = assignedItems.filter((assignment) => assignment.offPeak).length;
    const bufferAfter = sum((result.buffers || []).map((buffer) => buffer.minutes || 0));
    const beforeBuffer = sum((state.plan.buffers || []).map((buffer) => buffer.minutes || 0));
    const unplannedNames = draftState.tasks
      .flatMap((task) => task.subtasks.filter((subtask) => subtask.status !== 'done' && (!subtask.planDate || !subtask.start || !subtask.end)).map((subtask) => subtask.name));

    const tradeoffs = [];
    tradeoffs.push(`把高返工步骤的返工缓冲从约 ${formatDurationShort(beforeBuffer)} 压缩到 ${formatDurationShort(bufferAfter)}，换取更紧凑的时间线。`);
    if (chosen.limit > baseLimit) {
      tradeoffs.push(`急救期间每日任务上限从 ${baseLimit} 项临时提高到 ${chosen.limit} 项，优先保证 DDL 最近的任务。`);
    } else {
      tradeoffs.push(`保持每日 ${baseLimit} 项的任务上限，不通过硬塞任务来解决；压力主要靠重排时段和压缩缓冲释放。`);
    }
    if (lateNightCount) tradeoffs.push(`启用 ${lateNightCount} 个 21:00 后的补位时段。这部分会占用休息时间，只能短期使用。`);
    if (stackedCount) tradeoffs.push(`允许 ${stackedCount} 个高认知步骤与其他高负荷同天叠放，认知切换成本会升高。`);
    if (offPeakCount) tradeoffs.push(`有 ${offPeakCount} 个深度步骤只能放进普通时段，完成速度可能低于你的平均水准。`);
    if (afterUnscheduled) {
      tradeoffs.push(`仍有 ${afterUnscheduled} 个步骤排不进 DDL：${unplannedNames.slice(0, 3).join('、')}${unplannedNames.length > 3 ? ' 等' : ''}。建议与老师沟通延期，或把交付范围降到最低可交版本。`);
    } else {
      tradeoffs.push(`全部 ${allPending.length} 个待办步骤都能在 DDL 前找到时间块；代价是接下来几天没有多余留白。`);
    }
    if (!afterUnscheduled) tradeoffs.push('不会自动删除任务、修改截止时间或改成绩占比；它只重排剩余步骤。');

    return {
      now,
      result,
      afterState: draftState,
      dailyLimitUsed: chosen.limit,
      before: { red: beforeRed, issue: beforeOverdue + beforeUnscheduled, overdue: beforeOverdue, unscheduled: beforeUnscheduled, peak: beforePeak?.pressure.score || 0 },
      after: { red: chosen.afterCounts.danger, unscheduled: afterUnscheduled, peak: afterPeak?.pressure.score || 0 },
      tradeoffs,
      allPending,
      unplannedNames
    };
  }

  function openRescueModal() {
    const activeTasks = state.tasks.filter((task) => task.status !== 'done');
    if (!activeTasks.length) {
      toast('当前没有进行中的任务，暂时不需要急救。', 'info');
      return;
    }
    const draft = buildRescueDraft();
    const critical = getCriticalTask();
    const footerLabel = draft.after.unscheduled ? '应用折中方案' : '应用急救方案';
    openModal({
      eyebrow: 'SMART RESCUE · 重新铺剩余的路',
      title: '不把任务标红，直接把剩下的路重新排好。',
      subtitle: '急救会优先保住 DDL 最近、返工代价最高的步骤；必要时压缩缓冲、启用晚间补位，或明确告诉你哪些步骤真的需要取舍。',
      size: 'modal-wide',
      content: `
        <div class="rescue-modal-hero">
          <div class="rescue-icon">${icon('i-siren')}</div>
          <div>
            <h3>${critical ? `最优先处理：《${esc(critical.name)}》` : '当前还有可以重新安排的任务'}</h3>
            <p>先用剩余可用时间重新计算一次，而不是继续在旧计划上焦虑。完成后会得到一套能直接执行的新时间块。</p>
          </div>
        </div>
        <div class="rescue-before-after">
          <div class="rescue-side">
            <span>当前状态</span>
            <strong>${draft.before.red} 红 / ${draft.before.issue} 待修</strong>
            <small>逾期 ${draft.before.overdue} 步 · 无排期 ${draft.before.unscheduled} 步 · 峰值压力 ${draft.before.peak}</small>
          </div>
          <div class="rescue-arrow">${icon('i-arrow')}</div>
          <div class="rescue-side rescue-after">
            <span>急救后预计</span>
            <strong>${draft.after.red} 红 / ${draft.after.unscheduled} 无排期</strong>
            <small>峰值压力 ${draft.after.peak} · 所有时间块都会避开课表</small>
          </div>
        </div>
        <div class="tradeoff-title">${icon('i-info')} 这次重排的真实取舍</div>
        <ul class="tradeoff-list">
          ${draft.tradeoffs.map((item, index) => `<li data-index="${index + 1}">${esc(item)}</li>`).join('')}
        </ul>
        ${draft.after.unscheduled ? `<div class="rescue-options-note">${icon('i-alert')}<span>如果仍然排不进，说明剩余时间已经不够覆盖全部任务。真正的解法是缩减交付范围、申请延期，或接受某一项只做到“及格版本”。</span></div>` : `<div class="rescue-options-note">${icon('i-check')}<span>这套方案只是帮你重新排序和分配时间，不会替你完成内容。确认后，从急救后的第一个 25 分钟开始。</span></div>`}
      `,
      footer: `
        <span class="modal-foot-note">急救后仍可在周计划里逐块调整；没有任务会被删除。</span>
        <button class="btn btn-soft btn-sm" type="button" data-action="close-modal">再想想</button>
        <button class="btn btn-danger btn-sm" type="button" id="apply-rescue">${icon('i-siren')} ${footerLabel}</button>
      `,
      onMount: () => {
        const button = $('#apply-rescue');
        if (button) button.addEventListener('click', () => applyRescueDraft(draft));
      }
    });
  }

  function applyRescueDraft(draft) {
    if (!draft) return;
    state.tasks.forEach((task) => {
      if (task.status !== 'done') task.deferred = false;
    });
    applyScheduleResultToState(state, draft.result, { onlyTaskIds: state.tasks.map((task) => task.id) });
    state.meta.lastRescue = {
      at: new Date().toISOString(),
      afterRed: draft.after.red,
      afterUnscheduled: draft.after.unscheduled,
      before: draft.before,
      after: draft.after
    };
    recomputeState(state);
    saveState();
    closeModal();
    renderApp();
    if (draft.after.unscheduled) {
      toast(`急救方案已应用，但仍有 ${draft.after.unscheduled} 个步骤排不进 DDL，需要做取舍。`, 'warn', 6000);
    } else {
      toast(`急救完成：${draft.allPending.length} 个步骤重新落位，峰值压力 ${draft.before.peak} → ${draft.after.peak}。`, 'success', 5200);
    }
  }

  /* ---------- 压力备选方案 ---------- */
  function applyPressureDefer(dateKeyValue) {
    const now = new Date();
    const pressure = getDayPressure(dateKeyValue, { now });
    const candidate = getPotentialDeferCandidate(pressure);
    if (!candidate) {
      toast('这个日期没有可安全后置的低优先级任务，可以试试拆分子任务。', 'warn');
      return;
    }
    const beforeScore = pressure.score;
    candidate.task.deferred = true;
    // 只撤下这个低优先级任务，不立刻用其他任务填满释放出来的时间。
    // 减压需要真正留白，否则系统又会把同一块时间排满。
    candidate.task.subtasks.forEach((subtask) => {
      if (subtask.status === 'done' || !subtask.planDate) return;
      subtask.planDate = null;
      subtask.start = null;
      subtask.end = null;
      subtask.offPeak = false;
      subtask.stacked = false;
    });
    state.plan.buffers = (state.plan.buffers || []).filter((buffer) => buffer.taskId !== candidate.task.id);
    state.plan.generatedAt = new Date().toISOString();
    recomputeState(state);
    saveState();
    renderApp();
    const afterScore = getDayPressure(dateKeyValue, { now }).score;
    toast(`已后置《${candidate.task.name}》，当日压力 ${beforeScore} → ${afterScore}。释放出的时间保持留白，任务没有删除。`, 'success', 5200);
  }

  function applyPressureSplit(taskId, subtaskId, dateKeyValue) {
    const task = findTask(taskId);
    const subtask = findSubtask(taskId, subtaskId);
    if (!task || !subtask) {
      toast('要拆分的步骤已经不存在了。', 'warn');
      return;
    }
    if (subtask.estimated < 30) {
      toast('这个步骤已经足够小，不需要继续拆分。', 'info');
      return;
    }
    const now = new Date();
    const beforeScore = getDayPressure(dateKeyValue, { now }).score;
    const originalMinutes = subtask.estimated;
    const firstHalf = Math.max(15, roundTo(originalMinutes / 2, 5));
    const secondHalf = Math.max(10, originalMinutes - firstHalf);
    const baseName = subtask.name;
    subtask.name = `${baseName}（前半）`;
    subtask.estimated = firstHalf;
    subtask.completionCriteria = `${subtask.completionCriteria} 先完成前半段，确保可以独立检查。`;
    const newSubtask = {
      id: uid('split'),
      taskId: task.id,
      name: `${baseName}（后半）`,
      stage: subtask.stage,
      order: subtask.order + 0.5,
      dependIds: [subtask.id],
      cognitive: subtask.cognitive,
      rework: subtask.rework,
      estimated: secondHalf,
      timeType: subtask.timeType,
      planDate: null,
      start: null,
      end: null,
      completionCriteria: `${subtask.completionCriteria} 完成后检查与前半段的衔接。`,
      status: 'todo',
      completedAt: null,
      actualMinutes: null,
      offPeak: false,
      stacked: false,
      deferred: false
    };
    // 原来依赖这一大步的后续步骤，改为依赖新的后半段。
    task.subtasks.forEach((item) => {
      if ((item.dependIds || []).includes(subtask.id) && item.id !== newSubtask.id) {
        item.dependIds = item.dependIds.map((depId) => depId === subtask.id ? newSubtask.id : depId);
      }
    });
    task.subtasks.push(newSubtask);
    task.subtasks.sort((a, b) => a.order - b.order);
    task.deferred = false;

    const minNextDate = dateKey(addDays(parseDateKey(dateKeyValue), 1));
    const extraBusy = buildExtraBusyFromState(task.id);
    const result = computeSchedule({
      tasks: state.tasks,
      profile: state.profile,
      now,
      options: {
        onlyTaskId: task.id,
        includeDeferred: true,
        extraBusy,
        startMode: 'early',
        bufferScale: 1,
        minDateBySubtask: { [newSubtask.id]: minNextDate },
        source: 'pressure-split'
      }
    });
    applyScheduleResultToState(state, result, { onlyTaskIds: [task.id] });
    recomputeState(state);
    saveState();
    renderApp();
    const afterScore = getDayPressure(dateKeyValue, { now }).score;
    toast(`已拆成 ${firstHalf} + ${secondHalf} 分钟，后半段最早排到明天。当日压力 ${beforeScore} → ${afterScore}。`, 'success', 5200);
  }

  /* ---------- 演示：模拟进度落后 ---------- */
  function getOverdueSignature(now = new Date()) {
    return getAllSubtasks()
      .filter(({ subtask }) => {
        const end = subtaskEnd(subtask);
        return subtask.status !== 'done' && end && end < now;
      })
      .map(({ subtask }) => subtask.id)
      .sort()
      .join('|');
  }

  /**
   * 打开应用时自动检测“前置已逾期”的情况：
   * 一旦上游步骤错过计划时间，下游依赖步骤会立即重排，而不是等用户手动刷新。
   * 同样的逾期集合只自动处理一次，之后交由用户决定是否急救。
   */
  function autoCascadeDetectedOverdue() {
    const now = new Date();
    const overdueCandidates = getAllSubtasks()
      .filter(({ task, subtask }) => {
        const end = subtaskEnd(subtask);
        if (subtask.status === 'done' || !end || end >= now) return false;
        const descendants = getDescendantIds(task, subtask.id);
        return descendants.size > 0 && Array.from(descendants).some((id) => {
          const child = task.subtasks.find((item) => item.id === id);
          return child && child.status !== 'done';
        });
      })
      .sort((a, b) => subtaskEnd(a.subtask) - subtaskEnd(b.subtask));
    if (!overdueCandidates.length) return false;
    const signature = getOverdueSignature(now);
    if (!signature || state.meta.lastAutoCascadeSignature === signature) return false;
    const { task, subtask } = overdueCandidates[0];
    const descendantIds = Array.from(getDescendantIds(task, subtask.id));
    const before = new Map();
    const cascadeMinDates = {};
    descendantIds.forEach((id) => {
      const child = task.subtasks.find((item) => item.id === id);
      if (!child) return;
      before.set(id, child.planDate);
      if (child.planDate) {
        // 保守地让下游至少顺延一天，而不是继续相信已经失效的旧节奏。
        cascadeMinDates[id] = dateKey(addDays(parseDateKey(child.planDate) || startOfDay(now), 1));
      }
    });
    const result = computeSchedule({
      tasks: state.tasks,
      profile: state.profile,
      now,
      options: {
        fixedSubtaskIds: [subtask.id],
        startMode: state.profile.style,
        bufferScale: 1,
        minDateBySubtask: cascadeMinDates,
        source: 'auto-overdue-cascade'
      }
    });
    applyScheduleResultToState(state, result, {
      onlyTaskIds: state.tasks.map((item) => item.id),
      preserveSubtaskIds: [subtask.id]
    });
    let count = 0;
    descendantIds.forEach((id) => {
      const child = task.subtasks.find((item) => item.id === id);
      if (child && child.planDate !== before.get(id)) count += 1;
    });
    state.meta.lastCascade = {
      at: now.toISOString(),
      count,
      fromName: subtask.name,
      taskName: task.name,
      oldPlan: before.get(descendantIds[0]) || null,
      automatic: true
    };
    state.meta.lastAutoCascadeSignature = signature;
    recomputeState(state, now);
    saveState();
    return count;
  }

  function chooseOverdueCandidate() {
    const now = new Date();
    const candidates = getAllSubtasks()
      .filter(({ task, subtask }) => {
        if (task.status === 'done' || subtask.status === 'done') return false;
        if (!subtask.planDate) return false;
        return getDescendantIds(task, subtask.id).size > 0;
      })
      .map(({ task, subtask }) => ({
        task,
        subtask,
        riskRank: task.risk?.level === 'danger' ? 0 : task.risk?.level === 'tense' ? 1 : 2,
        days: daysLeft(task.deadline, now),
        planStart: subtaskStart(subtask) || now
      }))
      .filter((entry) => new Date(entry.task.deadline) > now);
    candidates.sort((a, b) => a.riskRank - b.riskRank || a.days - b.days || a.planStart - b.planStart);
    return candidates[0] || null;
  }

  function simulateOverdue() {
    const now = new Date();
    const candidate = chooseOverdueCandidate();
    if (!candidate) {
      toast('当前没有可模拟逾期且存在下游依赖的步骤。先录入一个含拆解的任务吧。', 'warn');
      return;
    }
    const { task, subtask } = candidate;
    const oldPlan = subtask.planDate;
    const descendantIds = Array.from(getDescendantIds(task, subtask.id));
    const before = new Map();
    const cascadeMinDates = {};
    descendantIds.forEach((id) => {
      const item = task.subtasks.find((entry) => entry.id === id);
      if (!item) return;
      before.set(id, item.planDate);
      if (item.planDate) {
        cascadeMinDates[id] = dateKey(addDays(parseDateKey(item.planDate) || startOfDay(now), 1));
      }
    });

    const yesterday = addDays(startOfDay(now), -1);
    subtask.planDate = dateKey(yesterday);
    subtask.start = '20:10';
    subtask.end = hhmmFromMinutes(Math.min(BASE_END, 20 * 60 + 10 + subtask.estimated));
    subtask.status = 'doing';
    task.status = 'active';

    const result = computeSchedule({
      tasks: state.tasks,
      profile: state.profile,
      now,
      options: {
        fixedSubtaskIds: [subtask.id],
        startMode: state.profile.style,
        bufferScale: 1,
        minDateBySubtask: cascadeMinDates,
        source: 'overdue-cascade'
      }
    });
    applyScheduleResultToState(state, result, {
      onlyTaskIds: state.tasks.map((item) => item.id),
      preserveSubtaskIds: [subtask.id]
    });
    let cascadeCount = 0;
    descendantIds.forEach((id) => {
      const item = task.subtasks.find((entry) => entry.id === id);
      if (item && item.planDate !== before.get(id)) cascadeCount += 1;
    });
    // 被模拟的逾期步骤必须保持在过去，让急救界面有真实的处理对象。
    subtask.planDate = dateKey(yesterday);
    subtask.start = '20:10';
    subtask.end = hhmmFromMinutes(Math.min(BASE_END, 20 * 60 + 10 + subtask.estimated));

    state.meta.lastCascade = {
      at: now.toISOString(),
      count: cascadeCount,
      fromName: `${subtask.name}`,
      taskName: task.name,
      oldPlan
    };
    state.meta.lastAutoCascadeSignature = getOverdueSignature(now);
    recomputeState(state, now);
    saveState();
    closeModal();
    ui.pressureDay = null;
    navigate('radar');
    toast(`已模拟逾期：「${subtask.name}」。${cascadeCount} 个下游步骤已自动顺延。`, 'warn', 5800);
  }

  function openDemoGuide() {
    openModal({
      eyebrow: 'DEMO · 5 STEPS',
      title: '用一分钟，走完整个救援链路。',
      subtitle: '示例里已经放好课表、3 个任务和拆解步骤。按下面的顺序点，就能看到系统如何从风险走向可执行方案。',
      content: `
        <div class="demo-intro">
          ${icon('i-sparkle')}
          <div>
            <strong>这不是静态看板，所有按钮都会改写本地计划。</strong>
            <p>每次操作都会自动保存。想重新开始，可以在「节奏配置 → 数据与演示」里重置示例。</p>
          </div>
        </div>
        <div class="demo-steps">
          <div class="demo-step">
            <span class="demo-step-num">01</span>
            <div class="demo-step-copy">
              <h3>录入任务，自动拆解与排期</h3>
              <p>填写名称、DDL、交付物和作业要求，系统会生成带依赖和完成标准的子步骤，并塞进可用时间块。</p>
            </div>
            <button class="btn btn-soft" type="button" data-action="new-task">去录入</button>
          </div>
          <div class="demo-step">
            <span class="demo-step-num">02</span>
            <div class="demo-step-copy">
              <h3>看见 DDL 风险与扎堆情况</h3>
              <p>雷达会指出缓冲不足、低效时段错配、高负荷叠放和 DDL 扎堆。这里也有双方案对比。</p>
            </div>
            <button class="btn btn-soft" type="button" data-view="radar">去雷达</button>
          </div>
          <div class="demo-step">
            <span class="demo-step-num">03</span>
            <div class="demo-step-copy">
              <h3>模拟一次进度落后</h3>
              <p>把一个已排步骤变成“昨天该做却没做”，观察下游步骤如何自动连锁顺延。</p>
            </div>
            <button class="btn btn-soft" type="button" data-action="simulate-overdue">模拟逾期</button>
          </div>
          <div class="demo-step">
            <span class="demo-step-num">04</span>
            <div class="demo-step-copy">
              <h3>运行急救重排</h3>
              <p>系统会重新分配剩余时间，并说明要压缩哪些缓冲、启用哪些补位时段，必要时告诉你该舍弃什么。</p>
            </div>
            <button class="btn btn-soft" type="button" data-action="rescue">急救重排</button>
          </div>
          <div class="demo-step">
            <span class="demo-step-num">05</span>
            <div class="demo-step-copy">
              <h3>周复盘，把经验留在下一周</h3>
              <p>看完成率、按时收工率和你最容易低估耗时的任务类型，并获得本地规则生成的改进建议。</p>
            </div>
            <button class="btn btn-soft" type="button" data-view="review">查看复盘</button>
          </div>
        </div>
        <div class="demo-tip">${icon('i-info')} 小提示：先完成一个今日行动，再打开复盘，耗时画像会多一条真实记录。</div>
      `,
      footer: `
        <span class="modal-foot-note">示例数据只存在本机浏览器，不会上传。</span>
        <button class="btn btn-soft btn-sm" type="button" data-action="close-modal">关闭导览</button>
        <button class="btn btn-dark btn-sm" type="button" data-action="new-task">${icon('i-plus')} 开始录入任务</button>
      `,
      size: 'modal-narrow',
      payload: { guide: true }
    });
  }

  /* ======================================================================
     7. 配置编辑与全局交互
     ====================================================================== */
  function markConfigDirty() {
    state.meta.configDirty = true;
    saveState();
    updateConfigDirtyUI();
    updateChrome();
  }

  function updateConfigDirtyUI() {
    const status = $('#save-status');
    if (!status) return;
    status.classList.toggle('is-dirty', Boolean(state.meta.configDirty));
    const title = $('#save-title');
    const note = $('#save-note');
    const unscheduled = getAllSubtasks().filter(({ subtask }) => subtask.status !== 'done' && !subtask.planDate).length;
    if (state.meta.configDirty) {
      if (title) title.textContent = '配置已修改，计划等待重排';
      if (note) {
        note.textContent = unscheduled
          ? `当前有 ${unscheduled} 个步骤没有排入；重排后会自动修正时间块。`
          : '点击「保存并重新生成计划」，让新节奏立即生效。';
      }
    } else if (title && note) {
      title.textContent = '配置与当前计划同步';
      const generated = state.plan.generatedAt ? new Date(state.plan.generatedAt) : new Date();
      note.textContent = `上次生成于 ${formatDateTimeShort(generated)} · 数据自动保存在本机`;
    }
  }

  function findAvailability(id) {
    return state.profile.unavailable.find((item) => item.id === id);
  }

  function findEnergy(id) {
    return state.profile.highEnergy.find((item) => item.id === id);
  }

  function validateTimePair(item) {
    const start = minutesFromHHMM(item.start);
    const end = minutesFromHHMM(item.end);
    return start != null && end != null && end > start;
  }

  function validateProfileSettings() {
    let firstInvalid = null;
    state.profile.unavailable.forEach((item) => {
      const row = $$('[data-availability-id]').find((node) => node.dataset.availabilityId === item.id);
      if (!row) return;
      const valid = validateTimePair(item) && String(item.label || '').trim().length > 0;
      const startInput = $('[data-field="start"]', row);
      const endInput = $('[data-field="end"]', row);
      const nameInput = $('[data-field="label"]', row);
      [startInput, endInput, nameInput].forEach((input) => {
        if (!input) return;
        input.setAttribute('aria-invalid', valid ? 'false' : 'true');
        if (!valid && !firstInvalid) firstInvalid = input;
      });
    });
    state.profile.highEnergy.forEach((item) => {
      const row = $$('[data-energy-id]').find((node) => node.dataset.energyId === item.id);
      if (!row) return;
      const valid = validateTimePair(item);
      const startInput = $('[data-field="start"]', row);
      const endInput = $('[data-field="end"]', row);
      [startInput, endInput].forEach((input) => {
        if (!input) return;
        input.setAttribute('aria-invalid', valid ? 'false' : 'true');
        if (!valid && !firstInvalid) firstInvalid = input;
      });
    });
    if (firstInvalid) {
      firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
      try { firstInvalid.focus({ preventScroll: true }); } catch (error) { firstInvalid.focus(); }
      toast('有课程或高效时段的时间范围不正确。请让结束时间晚于开始时间，并补全名称。', 'warn', 5200);
      return false;
    }
    state.profile.focusMinutes = clamp(safeNumber(state.profile.focusMinutes, 50), 25, 90);
    state.profile.dailyLimit = clamp(safeNumber(state.profile.dailyLimit, 4), 1, 8);
    state.profile.bufferMinutes = clamp(safeNumber(state.profile.bufferMinutes, 35), 0, 120);
    pruneCoursePriorities();
    return true;
  }

  function pruneCoursePriorities() {
    const validCourses = new Set();
    state.profile.unavailable.filter((item) => item.type === 'course').forEach((item) => {
      if (item.label) validCourses.add(item.label.trim());
    });
    state.tasks.forEach((task) => {
      if (task.course) validCourses.add(task.course.trim());
    });
    Object.keys(state.profile.coursePriority || {}).forEach((course) => {
      if (!validCourses.has(course)) delete state.profile.coursePriority[course];
    });
    state.profile.unavailable.forEach((item) => {
      if (item.type === 'course' && item.label) ensureCoursePriority(item.label.trim());
    });
  }

  function handleConfigField(target) {
    if (!target || !target.matches('[data-config]')) return;
    const type = target.dataset.config;
    const field = target.dataset.field;
    const id = target.dataset.id;
    if (type === 'availability') {
      const item = findAvailability(id);
      if (!item) return;
      if (field === 'day') item.day = Number(target.value);
      else if (field === 'label') {
        item.label = target.value;
        if (item.type === 'course' && item.label.trim()) ensureCoursePriority(item.label.trim());
      } else if (field === 'type') {
        item.type = target.value === 'fixed' ? 'fixed' : 'course';
        if (item.type === 'course' && item.label.trim()) ensureCoursePriority(item.label.trim());
      } else if (field === 'start' || field === 'end') {
        item[field] = target.value;
      }
      const row = target.closest('[data-availability-id]');
      if (row) {
        const valid = validateTimePair(item) && item.label.trim();
        const startInput = $('[data-field="start"]', row);
        const endInput = $('[data-field="end"]', row);
        [startInput, endInput].forEach((input) => {
          if (input) input.setAttribute('aria-invalid', valid ? 'false' : 'true');
        });
        const swatch = $('.course-swatch', row);
        if (swatch) swatch.style.setProperty('--swatch', item.type === 'course' ? courseColor(item.label) : '#b9b7aa');
      }
    } else if (type === 'energy') {
      const item = findEnergy(id);
      if (!item) return;
      if (field === 'label') item.label = target.value;
      else if (field === 'start' || field === 'end') item[field] = target.value;
      const row = target.closest('[data-energy-id]');
      if (row) {
        const valid = validateTimePair(item);
        const startInput = $('[data-field="start"]', row);
        const endInput = $('[data-field="end"]', row);
        [startInput, endInput].forEach((input) => {
          if (input) input.setAttribute('aria-invalid', valid ? 'false' : 'true');
        });
      }
    } else if (type === 'profile') {
      if (field === 'focusMinutes') {
        state.profile.focusMinutes = clamp(safeNumber(target.value, 50), 25, 90);
        const output = $('#focus-output');
        if (output) output.textContent = `${state.profile.focusMinutes} 分钟`;
      } else if (field === 'bufferMinutes') {
        state.profile.bufferMinutes = clamp(safeNumber(target.value, 35), 0, 120);
        const output = $('#buffer-output');
        if (output) output.textContent = `${state.profile.bufferMinutes} 分钟`;
      }
    }
    markConfigDirty();
  }

  function handleStyleChange(target) {
    if (!target || !target.matches('[data-profile-style]')) return;
    state.profile.style = target.value === 'sprint' ? 'sprint' : 'early';
    $$('.style-option').forEach((option) => {
      const input = $('input', option);
      option.classList.toggle('is-selected', Boolean(input && input.checked));
    });
    markConfigDirty();
  }

  function regenerateFromConfig() {
    if (!validateProfileSettings()) return;
    const result = regenerateAllPlans({ source: 'config-regenerate' });
    state.meta.configDirty = false;
    saveState();
    navigate('week');
    const scheduled = result.assignments.size;
    const failures = result.failures.length;
    if (failures) {
      toast(`计划已重排：${scheduled} 个步骤已落位，${failures} 个步骤需要手动处理。`, 'warn', 5800);
    } else {
      toast(`计划已按新节奏重排：${scheduled} 个步骤全部找到时间块。`, 'success');
    }
  }

  function addAvailabilityRow() {
    const defaultDay = isoWeekday(new Date());
    const newItem = {
      id: uid('unavailable'),
      label: '新课程',
      type: 'course',
      day: defaultDay,
      start: '16:00',
      end: '17:40'
    };
    state.profile.unavailable.push(newItem);
    ensureCoursePriority('新课程');
    markConfigDirty();
    renderApp();
    window.requestAnimationFrame(() => {
      const row = $$('[data-availability-id]').find((node) => node.dataset.availabilityId === newItem.id);
      const input = row ? $('[data-field="label"]', row) : null;
      if (input) input.select();
    });
  }

  function removeAvailabilityRow(id) {
    state.profile.unavailable = state.profile.unavailable.filter((item) => item.id !== id);
    markConfigDirty();
    renderApp();
    toast('已移除这段不可用时间。', 'info');
  }

  function addEnergyRow() {
    const newItem = {
      id: uid('energy'),
      label: '新的高效时段',
      days: [1, 2, 3, 4, 5],
      start: '19:30',
      end: '21:30'
    };
    state.profile.highEnergy.push(newItem);
    markConfigDirty();
    renderApp();
    window.requestAnimationFrame(() => {
      const row = $$('[data-energy-id]').find((node) => node.dataset.energyId === newItem.id);
      const input = row ? $('[data-field="label"]', row) : null;
      if (input) input.select();
    });
  }

  function removeEnergyRow(id) {
    state.profile.highEnergy = state.profile.highEnergy.filter((item) => item.id !== id);
    markConfigDirty();
    renderApp();
    toast('已移除这个高效时段。', 'info');
  }

  function toggleEnergyDay(id, day) {
    const item = findEnergy(id);
    if (!item) return;
    const value = Number(day);
    if (!Array.isArray(item.days)) item.days = [];
    if (item.days.includes(value)) item.days = item.days.filter((entry) => entry !== value);
    else item.days.push(value);
    item.days.sort((a, b) => a - b);
    const row = $$('[data-energy-id]').find((node) => node.dataset.energyId === id);
    if (row) {
      const button = $$('[data-day]', row).find((node) => Number(node.dataset.day) === value);
      if (button) {
        const active = item.days.includes(value);
        button.classList.toggle('is-on', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    }
    markConfigDirty();
  }

  function adjustDailyLimit(delta) {
    state.profile.dailyLimit = clamp(safeNumber(state.profile.dailyLimit, 4) + delta, 1, 8);
    const output = $('#limit-output');
    if (output) output.textContent = state.profile.dailyLimit;
    markConfigDirty();
  }

  function setCoursePriority(course, value) {
    if (!course) return;
    state.profile.coursePriority[course] = clamp(Number(value) || 3, 1, 5);
    const row = $$('.priority-row').find((node) => {
      const btn = $('[data-action="set-course-priority"]', node);
      return btn && btn.dataset.course === course;
    });
    if (row) {
      $$('.priority-dot', row).forEach((button) => {
        const dotValue = Number(button.dataset.value);
        button.classList.toggle('is-on', dotValue <= state.profile.coursePriority[course]);
        button.setAttribute('aria-pressed', dotValue === state.profile.coursePriority[course] ? 'true' : 'false');
      });
    }
    markConfigDirty();
  }

  function handleDocumentClick(event) {
    const overlay = event.target.closest('[data-modal-overlay]');
    if (overlay && event.target === overlay) {
      closeModal();
      return;
    }
    const actionElement = event.target.closest('[data-action]');
    if (actionElement) {
      handleAction(actionElement, event);
      return;
    }
    const viewElement = event.target.closest('[data-view]');
    if (viewElement) {
      event.preventDefault();
      navigate(viewElement.dataset.view);
    }
  }

  function handleAction(element, event) {
    const action = element.dataset.action;
    if (!action) return;
    if (action !== 'apply-rescue') event.preventDefault();

    switch (action) {
      case 'new-task':
        openTaskForm();
        break;
      case 'demo-guide':
        openDemoGuide();
        break;
      case 'close-modal':
        closeModal();
        break;
      case 'rescue':
        openRescueModal();
        break;
      case 'task-detail': {
        const taskId = element.dataset.taskId;
        if (taskId) openTaskDetail(taskId);
        break;
      }
      case 'compare': {
        const taskId = element.dataset.taskId;
        if (taskId) openCompareModal(taskId);
        break;
      }
      case 'apply-variant':
        applyTaskVariant(element.dataset.taskId, element.dataset.variant);
        break;
      case 'delete-task':
        deleteTask(element.dataset.taskId);
        break;
      case 'restore-deferred':
        restoreDeferredTask(element.dataset.taskId);
        break;
      case 'complete-subtask': {
        const taskId = element.dataset.taskId;
        const subtaskId = element.dataset.subtaskId;
        const subtask = findSubtask(taskId, subtaskId);
        if (!subtask) return;
        if (subtask.status === 'done') uncompleteSubtask(taskId, subtaskId);
        else openCompleteDialog(taskId, subtaskId);
        break;
      }
      case 'detail-complete': {
        const taskId = element.dataset.taskId;
        const subtaskId = element.dataset.subtaskId;
        const subtask = findSubtask(taskId, subtaskId);
        if (!subtask) return;
        if (subtask.status === 'done') {
          closeModal();
          window.setTimeout(() => {
            uncompleteSubtask(taskId, subtaskId);
            openTaskDetail(taskId);
          }, 200);
        } else {
          openCompleteDialog(taskId, subtaskId, { reopenDetail: true });
        }
        break;
      }
      case 'cycle-status':
        cycleSubtaskStatus(element.dataset.taskId, element.dataset.subtaskId);
        break;
      case 'toggle-completed':
        ui.showCompleted = !ui.showCompleted;
        renderApp();
        break;
      case 'set-pressure-day':
        ui.pressureDay = element.dataset.date;
        renderApp();
        break;
      case 'week-prev':
        ui.weekOffset = clamp(ui.weekOffset - 1, -12, 12);
        renderApp();
        break;
      case 'week-next':
        ui.weekOffset = clamp(ui.weekOffset + 1, -12, 12);
        renderApp();
        break;
      case 'week-today':
        ui.weekOffset = 0;
        renderApp();
        break;
      case 'review-prev':
        ui.reviewOffset = Math.max(-8, ui.reviewOffset - 1);
        renderApp();
        break;
      case 'review-next':
        ui.reviewOffset = Math.min(0, ui.reviewOffset + 1);
        renderApp();
        break;
      case 'review-today':
        ui.reviewOffset = 0;
        renderApp();
        break;
      case 'pressure-defer':
        applyPressureDefer(element.dataset.date);
        break;
      case 'pressure-split':
        applyPressureSplit(element.dataset.taskId, element.dataset.subtaskId, element.dataset.date);
        break;
      case 'simulate-overdue':
        simulateOverdue();
        break;
      case 'add-availability':
        addAvailabilityRow();
        break;
      case 'remove-availability':
        removeAvailabilityRow(element.dataset.id);
        break;
      case 'add-energy':
        addEnergyRow();
        break;
      case 'remove-energy':
        removeEnergyRow(element.dataset.id);
        break;
      case 'toggle-energy-day':
        toggleEnergyDay(element.dataset.id, element.dataset.day);
        break;
      case 'step-limit':
        adjustDailyLimit(Number(element.dataset.delta) || 0);
        break;
      case 'set-course-priority':
        setCoursePriority(element.dataset.course, element.dataset.value);
        break;
      case 'regenerate-plan':
        regenerateFromConfig();
        break;
      case 'reset-demo':
        if (window.confirm('重置后当前所有任务、完成记录和节奏配置都会被覆盖为示例数据。确定继续吗？')) {
          resetDemoData();
        }
        break;
      default:
        break;
    }
  }

  function bindGlobalEvents() {
    document.addEventListener('click', handleDocumentClick);
    document.addEventListener('keydown', handleModalKeyboard);
    document.addEventListener('input', (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.matches('[data-config]')) handleConfigField(target);
    });
    document.addEventListener('change', (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.matches('[data-profile-style]')) {
        handleStyleChange(target);
        return;
      }
      if (target.matches('[data-config]')) handleConfigField(target);
    });
    window.addEventListener('hashchange', () => {
      const nextView = resolveInitialView();
      if (nextView !== ui.view) {
        ui.view = nextView;
        if (ui.modalOpen) closeModal();
        renderApp({ scrollTop: true });
      }
    });
  }

  function ensureStateShape(targetState) {
    if (!targetState.profile) targetState.profile = makeDefaultProfile();
    const defaults = makeDefaultProfile();
    targetState.profile.unavailable = Array.isArray(targetState.profile.unavailable) ? targetState.profile.unavailable : defaults.unavailable;
    targetState.profile.highEnergy = Array.isArray(targetState.profile.highEnergy) ? targetState.profile.highEnergy : defaults.highEnergy;
    targetState.profile.focusMinutes = clamp(safeNumber(targetState.profile.focusMinutes, 50), 25, 90);
    targetState.profile.dailyLimit = clamp(safeNumber(targetState.profile.dailyLimit, 4), 1, 8);
    targetState.profile.bufferMinutes = clamp(safeNumber(targetState.profile.bufferMinutes, 35), 0, 120);
    targetState.profile.style = targetState.profile.style === 'sprint' ? 'sprint' : 'early';
    if (!targetState.profile.coursePriority || typeof targetState.profile.coursePriority !== 'object') {
      targetState.profile.coursePriority = {};
    }
    if (!targetState.profile.unavailable.length) targetState.profile.unavailable = defaults.unavailable;
    if (!Array.isArray(targetState.tasks)) targetState.tasks = [];
    if (!targetState.plan) targetState.plan = { generatedAt: new Date().toISOString(), buffers: [] };
    if (!Array.isArray(targetState.plan.buffers)) targetState.plan.buffers = [];
    if (!targetState.meta) targetState.meta = {};
    if (typeof targetState.meta.configDirty !== 'boolean') targetState.meta.configDirty = false;
    targetState.tasks.forEach((task) => {
      if (!task.risk) task.risk = { level: 'safe', score: 0, notes: [] };
      if (!Array.isArray(task.subtasks)) task.subtasks = [];
      if (!task.createdAt) task.createdAt = new Date().toISOString();
      if (typeof task.deferred !== 'boolean') task.deferred = false;
      if (!task.type) task.type = detectTaskType(task.name, task.originalDescription || '');
      task.subtasks.forEach((subtask, index) => {
        if (!subtask.id) subtask.id = `${task.id}_s${index + 1}`;
        if (!Array.isArray(subtask.dependIds)) subtask.dependIds = [];
        if (!subtask.status) subtask.status = 'todo';
        if (!subtask.timeType) subtask.timeType = subtask.cognitive === 'low' ? 'fragment' : 'deep';
        if (!subtask.stage) subtask.stage = '推进';
        if (!Number.isFinite(Number(subtask.order))) subtask.order = index;
        if (!subtask.completionCriteria) subtask.completionCriteria = '完成这一小步，并检查是否满足任务要求。';
      });
    });
    return targetState;
  }

  function init() {
    const stored = loadState();
    let autoCascaded = false;
    if (stored) {
      state = ensureStateShape(stored);
      recomputeState(state);
      autoCascaded = autoCascadeDetectedOverdue();
      saveState();
    } else {
      state = createSeedState();
      autoCascaded = autoCascadeDetectedOverdue();
      saveState();
    }
    ui.view = resolveInitialView();
    bindGlobalEvents();
    if (!window.location.hash) {
      try { window.history.replaceState(null, '', '#today'); } catch (error) { /* ignore */ }
    }
    renderApp({ scrollTop: false });
    updateChrome();
    if (autoCascaded) {
      window.setTimeout(() => {
        toast(`检测到前置步骤逾期，${autoCascaded} 个下游步骤已自动顺延。建议启动急救重排。`, 'warn', 6500);
      }, 450);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
