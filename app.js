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
   * 模板全部在本地展开，不依赖后端或模型。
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
      displayName: '林同学',
      major: '新闻传播学',
      hiddenCourses: [],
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

  /* ======================================================================
     2.1 行为历史：种子数据、实时记录与目标样本
     ====================================================================== */
  const BEHAVIOR_PERIODS = [
    { key: 'dawn', label: '清晨', short: '清晨', start: 0, end: 9 * 60 },
    { key: 'morning', label: '上午', short: '上午', start: 9 * 60, end: 12 * 60 },
    { key: 'noon', label: '午间', short: '午间', start: 12 * 60, end: 14 * 60 },
    { key: 'afternoon', label: '下午', short: '下午', start: 14 * 60, end: 18 * 60 },
    { key: 'evening', label: '晚间', short: '晚间', start: 18 * 60, end: 21 * 60 },
    { key: 'night', label: '深夜', short: '深夜', start: 21 * 60, end: 24 * 60 }
  ];

  const BEHAVIOR_ARCHIVE_SPECS = [
    { w: -8, d: 1, start: '20:00', type: 'paper', name: '传播学概论 · 读书报告', course: '传播学概论', estimate: 80, actual: 112, pressure: 58, late: false, lateDays: 0 },
    { w: -8, d: 3, start: '14:00', type: 'presentation', name: '大学英语 · 主题展示', course: '大学英语', estimate: 55, actual: 58, pressure: 49, late: false, lateDays: 0 },
    { w: -7, d: 1, start: '21:10', type: 'paper', name: '媒介与社会 · 文献综述', course: '媒介与社会', estimate: 95, actual: 144, pressure: 72, late: true, lateDays: 1 },
    { w: -7, d: 3, start: '09:00', type: 'exam', name: '社会调查方法 · 单元复习', course: '社会调查方法', estimate: 80, actual: 84, pressure: 61, late: false, lateDays: 0 },
    { w: -7, d: 5, start: '22:00', type: 'code', name: '数据分析 · 课堂练习', course: '数据分析基础', estimate: 60, actual: 82, pressure: 67, late: true, lateDays: 1 },
    { w: -6, d: 1, start: '20:30', type: 'paper', name: '传播学概论 · 小组报告', course: '传播学概论', estimate: 110, actual: 167, pressure: 82, late: true, lateDays: 2 },
    { w: -6, d: 3, start: '21:30', type: 'code', name: '编程基础 · 课程小项目', course: '编程基础', estimate: 120, actual: 158, pressure: 78, late: true, lateDays: 1 },
    { w: -6, d: 5, start: '14:00', type: 'presentation', name: '大学英语 · 小组 Pre', course: '大学英语', estimate: 50, actual: 54, pressure: 73, late: false, lateDays: 0 },
    { w: -6, d: 6, start: '10:00', type: 'general', name: '社团 · 活动复盘', course: '学生工作', estimate: 40, actual: 50, pressure: 70, late: false, lateDays: 0 },
    { w: -5, d: 2, start: '19:30', type: 'paper', name: '社会调查方法 · 访谈记录', course: '社会调查方法', estimate: 70, actual: 78, pressure: 51, late: false, lateDays: 0 },
    { w: -5, d: 4, start: '09:00', type: 'exam', name: '数据分析 · 周测复习', course: '数据分析基础', estimate: 65, actual: 69, pressure: 47, late: false, lateDays: 0 },
    { w: -4, d: 1, start: '21:00', type: 'paper', name: '媒介与社会 · 影评作业', course: '媒介与社会', estimate: 80, actual: 118, pressure: 64, late: true, lateDays: 1 },
    { w: -4, d: 3, start: '10:00', type: 'code', name: '数据分析 · 爬虫练习', course: '数据分析基础', estimate: 90, actual: 108, pressure: 59, late: false, lateDays: 0 },
    { w: -4, d: 5, start: '20:00', type: 'general', name: '学生会 · 推文排版', course: '学生工作', estimate: 45, actual: 48, pressure: 57, late: false, lateDays: 0 },
    { w: -3, d: 1, start: '21:30', type: 'paper', name: '传播学概论 · 期中课程论文', course: '传播学概论', estimate: 150, actual: 214, pressure: 86, late: true, lateDays: 2 },
    { w: -3, d: 2, start: '14:00', type: 'exam', name: '社会调查方法 · 期中复习', course: '社会调查方法', estimate: 110, actual: 119, pressure: 80, late: false, lateDays: 0 },
    { w: -3, d: 4, start: '22:00', type: 'code', name: '编程基础 · 函数作业', course: '编程基础', estimate: 70, actual: 96, pressure: 74, late: true, lateDays: 1 },
    { w: -3, d: 6, start: '15:00', type: 'presentation', name: '大学英语 · 新闻播报', course: '大学英语', estimate: 45, actual: 52, pressure: 69, late: false, lateDays: 0 },
    { w: -2, d: 2, start: '20:00', type: 'paper', name: '社会调查方法 · 数据报告', course: '社会调查方法', estimate: 100, actual: 135, pressure: 67, late: true, lateDays: 1 },
    { w: -2, d: 4, start: '09:00', type: 'exam', name: '媒介与社会 · 概念复习', course: '媒介与社会', estimate: 60, actual: 61, pressure: 63, late: false, lateDays: 0 },
    { w: -2, d: 6, start: '14:00', type: 'general', name: '课程项目 · 组会准备', course: '综合任务', estimate: 35, actual: 40, pressure: 58, late: false, lateDays: 0 },
    { w: -1, d: 1, start: '21:00', type: 'paper', name: '传播学概论 · 课堂反思', course: '传播学概论', estimate: 55, actual: 79, pressure: 76, late: true, lateDays: 1 },
    { w: -1, d: 3, start: '16:00', type: 'presentation', name: '社会调查方法 · 汇报彩排', course: '社会调查方法', estimate: 40, actual: 42, pressure: 64, late: false, lateDays: 0 },
    { w: -1, d: 5, start: '20:30', type: 'code', name: '编程基础 · 页面作业', course: '编程基础', estimate: 95, actual: 119, pressure: 70, late: false, lateDays: 0 }
  ];

  function getBehaviorWeekKey(dateLike) {
    const date = dateLike instanceof Date ? dateLike : new Date(dateLike);
    if (Number.isNaN(date.getTime())) return dateKey(startOfWeek(new Date()));
    return dateKey(startOfWeek(date));
  }

  function getBehaviorPeriod(start) {
    const minutes = minutesFromHHMM(start);
    if (minutes == null) return BEHAVIOR_PERIODS[3];
    return BEHAVIOR_PERIODS.find((period) => minutes >= period.start && minutes < period.end) || BEHAVIOR_PERIODS[5];
  }

  function makeBehaviorRecord(record) {
    const estimateMinutes = Math.max(1, Math.round(safeNumber(record.estimateMinutes, record.estimated || 0)));
    const actualMinutes = Math.max(1, Math.round(safeNumber(record.actualMinutes, record.actual || estimateMinutes)));
    const plannedDate = record.plannedDate || dateKey(record.completedAt ? new Date(record.completedAt) : new Date());
    const plannedStart = record.plannedStart || '09:00';
    const startMinutes = minutesFromHHMM(plannedStart) || 9 * 60;
    const plannedEnd = record.plannedEnd || hhmmFromMinutes(Math.min(23 * 60 + 55, startMinutes + estimateMinutes));
    const completedAt = record.completedAt || combineDateAndMinutes(parseDateKey(plannedDate) || new Date(), startMinutes + actualMinutes).toISOString();
    return {
      id: record.id || uid('behavior'),
      source: record.source || 'app',
      taskId: record.taskId || null,
      subtaskId: record.subtaskId || null,
      taskName: record.taskName || '未命名任务',
      subtaskName: record.subtaskName || '',
      course: record.course || '综合任务',
      taskType: TYPE_META[record.taskType] ? record.taskType : detectTaskType(record.taskName || '', record.subtaskName || ''),
      priority: record.priority || 'medium',
      estimateMinutes,
      actualMinutes,
      plannedDate,
      plannedStart,
      plannedEnd,
      completedAt,
      wasOverdue: record.wasOverdue === true || record.overdue === true || record.late === true,
      pressureScore: record.pressureScore == null ? null : clamp(Number(record.pressureScore) || 0, 0, 100),
      periodKey: getBehaviorPeriod(plannedStart).key,
      weekKey: record.weekKey || getBehaviorWeekKey(plannedDate),
      createdAt: record.createdAt || new Date().toISOString()
    };
  }

  function buildArchiveBehaviorLog(now) {
    const currentWeek = startOfWeek(now);
    return BEHAVIOR_ARCHIVE_SPECS.map((spec, index) => {
      const plannedDate = addDays(currentWeek, spec.w * 7 + (spec.d - 1));
      const startMinutes = minutesFromHHMM(spec.start) || 14 * 60;
      const plannedEnd = hhmmFromMinutes(Math.min(23 * 60 + 55, startMinutes + spec.estimate));
      let completedDate;
      if (spec.late) {
        completedDate = addDays(plannedDate, spec.lateDays || 1);
        completedDate.setHours(23, 10 + (index % 4) * 5, 0, 0);
      } else {
        completedDate = combineDateAndMinutes(plannedDate, Math.min(23 * 60 + 40, startMinutes + spec.actual));
      }
      if (completedDate > now) {
        completedDate = new Date(now.getTime() - (index + 1) * 4 * 60 * 1000);
      }
      return makeBehaviorRecord({
        id: `behavior-archive-${Math.abs(spec.w)}-${index + 1}`,
        source: 'seed-archive',
        taskName: spec.name,
        subtaskName: '历史任务记录',
        course: spec.course,
        taskType: spec.type,
        priority: index % 4 === 0 ? 'high' : 'medium',
        estimateMinutes: spec.estimate,
        actualMinutes: spec.actual,
        plannedDate: dateKey(plannedDate),
        plannedStart: spec.start,
        plannedEnd,
        completedAt: completedDate.toISOString(),
        wasOverdue: spec.late,
        pressureScore: spec.pressure,
        weekKey: dateKey(startOfWeek(plannedDate)),
        createdAt: completedDate.toISOString()
      });
    });
  }

  function buildCurrentBehaviorLog(tasks, now) {
    const records = [];
    tasks.forEach((task) => {
      task.subtasks.filter((subtask) => subtask.status === 'done').forEach((subtask) => {
        const plannedEnd = subtaskEnd(subtask);
        const completedAt = subtask.completedAt ? new Date(subtask.completedAt) : plannedEnd || now;
        const wasOverdue = Boolean(plannedEnd && completedAt > plannedEnd);
        records.push(makeBehaviorRecord({
          id: `behavior-task-${task.id}-${subtask.id}`,
          source: 'seed-current',
          taskId: task.id,
          subtaskId: subtask.id,
          taskName: task.name,
          subtaskName: subtask.name,
          course: task.course,
          taskType: task.type,
          priority: task.priority,
          estimateMinutes: subtask.estimated,
          actualMinutes: subtask.actualMinutes || subtask.estimated,
          plannedDate: subtask.planDate || dateKey(completedAt),
          plannedStart: subtask.start || '09:00',
          plannedEnd: subtask.end || null,
          completedAt: completedAt.toISOString(),
          wasOverdue,
          pressureScore: null,
          weekKey: getBehaviorWeekKey(subtask.planDate || completedAt),
          createdAt: completedAt.toISOString()
        }));
      });
    });
    return records;
  }

  function recordCompletionBehavior(task, subtask, actualMinutes) {
    if (!state || !task || !subtask) return;
    const plannedEnd = subtaskEnd(subtask);
    const completedAt = subtask.completedAt ? new Date(subtask.completedAt) : new Date();
    const plannedDate = subtask.planDate || dateKey(completedAt);
    let pressure = null;
    try {
      pressure = getDayPressure(plannedDate, { now: new Date() }).score;
    } catch (error) {
      pressure = null;
    }
    const record = makeBehaviorRecord({
      id: `behavior-task-${task.id}-${subtask.id}`,
      source: 'app',
      taskId: task.id,
      subtaskId: subtask.id,
      taskName: task.name,
      subtaskName: subtask.name,
      course: task.course,
      taskType: task.type,
      priority: task.priority,
      estimateMinutes: subtask.estimated,
      actualMinutes,
      plannedDate,
      plannedStart: subtask.start || '09:00',
      plannedEnd: subtask.end || null,
      completedAt: completedAt.toISOString(),
      wasOverdue: Boolean(plannedEnd && completedAt > plannedEnd),
      pressureScore: pressure,
      weekKey: getBehaviorWeekKey(plannedDate),
      createdAt: completedAt.toISOString()
    });
    if (!Array.isArray(state.behaviorLog)) state.behaviorLog = [];
    const existingIndex = state.behaviorLog.findIndex((item) => item.id === record.id);
    if (existingIndex >= 0) state.behaviorLog[existingIndex] = record;
    else state.behaviorLog.push(record);
  }

  function removeCompletionBehavior(taskId, subtaskId) {
    if (!state || !Array.isArray(state.behaviorLog)) return;
    state.behaviorLog = state.behaviorLog.filter((record) => !(record.taskId === taskId && record.subtaskId === subtaskId));
  }

  function createSampleGoals(now) {
    const examDeadline = addDays(startOfDay(now), 35);
    examDeadline.setHours(23, 59, 0, 0);
    const projectDeadline = addDays(startOfDay(now), 24);
    projectDeadline.setHours(18, 0, 0, 0);
    return [
      {
        id: 'goal-seed-exam',
        title: '传播学期末复习',
        type: 'exam',
        deadline: examDeadline.toISOString(),
        weeklyHours: 8,
        currentProgress: 20,
        scope: 'medium',
        notes: '重点补齐受众分析与传播效果理论，目标 85 分以上，至少完成 2 次限时模拟。',
        createdAt: now.toISOString()
      },
      {
        id: 'goal-seed-project',
        title: '社会调查 · 数据分析项目',
        type: 'project',
        deadline: projectDeadline.toISOString(),
        weeklyHours: 6,
        currentProgress: 30,
        scope: 'medium',
        notes: '完成数据清洗、3 张核心图表和最终报告，最后留出联调与演示彩排时间。',
        createdAt: now.toISOString()
      }
    ];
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
      behaviorLog: [...buildArchiveBehaviorLog(now), ...buildCurrentBehaviorLog(tasks, now)]
        .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt)),
      goals: createSampleGoals(now),
      pluginResults: [],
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

  function loadCourseTaskPreset() {
    if (!state) return;
    const preset = [
      { name: '四级考试', course: '大学英语', deadline: '2026-12-12T09:00:00+08:00', type: 'exam', priority: 'high', weight: 20, deliverable: '四级准考证、听力耳机、身份证 / 学生证', description: '考试时间：2026-12-12 上午。' },
      { name: '素养作业', course: '通识素养', deadline: '2026-12-20T23:59:00+08:00', type: 'general', priority: 'medium', weight: 10, deliverable: '素养作业提交材料', description: '截止：2026-12-20 23:59。' },
      { name: 'python作业', course: 'Python程序设计', deadline: '2026-12-08T23:59:00+08:00', type: 'code', priority: 'high', weight: 15, deliverable: '可运行的 .py 文件 + 运行截图', description: '原截止：2026-12-08 23:59，已过期，按补录保留。' },
      { name: '高数作业', course: '高等数学', deadline: '2026-12-31T23:59:00+08:00', type: 'general', priority: 'high', weight: 10, deliverable: '高数作业书面过程 / 拍照上传', description: '原任务未提供截止日期，暂按 2026-12-31 占位，请在确认后修改。' },
      { name: '步道乐跑', course: '体育', deadline: '2026-12-27T23:59:00+08:00', type: 'general', priority: 'medium', weight: 10, deliverable: '完成规定跑步里程 / 次数', description: '截止：2026-12-27 23:59。' },
      { name: 'wps考试', course: 'WPS办公应用', deadline: '2027-01-07T09:00:00+08:00', type: 'exam', priority: 'high', weight: 20, deliverable: 'WPS 考试完成', description: '考试时间：2027-01-07 上午。' },
      { name: '人工智能网课', course: '人工智能导论', deadline: '2027-01-03T23:59:00+08:00', type: 'general', priority: 'medium', weight: 10, deliverable: '网课视频 + 章节测验', description: '截止：2027-01-03 23:59。' },
      { name: '体育理论考试', course: '体育', deadline: '2026-12-11T09:00:00+08:00', type: 'exam', priority: 'high', weight: 15, deliverable: '体育理论考试完成', description: '考试时间：2026-12-11 上午。' }
    ];
    state.tasks = preset.map((item) => makeTask({ ...item, profile: state.profile }));
    state.goals = (state.goals || []).filter((goal) => !/传播学/.test(`${goal.title || ''} ${goal.notes || ''}`));
    if (!state.goals.some((goal) => goal.id === ui.activeGoalId)) {
      ui.activeGoalId = state.goals[0]?.id || null;
    }
    ui.goalFormNew = !state.goals.length;
    const scheduled = computeSchedule({
      tasks: state.tasks,
      profile: state.profile,
      now: new Date(),
      options: { source: 'course-preset' }
    });
    applyScheduleResultToState(state, scheduled, { onlyTaskIds: state.tasks.map((task) => task.id) });
    state.meta.configDirty = false;
    recomputeState(state, new Date());
    saveState();
    renderApp();
    navigate('today');
    toast('已载入 8 个课程任务，并移除传播学示例目标；高数作业截止日暂按 12/31 占位。', 'success', 6800);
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
   * 本地规则复盘文案。
   * 大模型接口预留位见文件末尾 `generateAIReview` 注释。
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
     4.1 行为分析与目标预测
     ====================================================================== */
  const GOAL_TYPE_META = {
    exam: { label: '考试复习', baseHours: 24, icon: 'i-book' },
    project: { label: '项目交付', baseHours: 36, icon: 'i-layers' },
    paper: { label: '论文 / 报告', baseHours: 28, icon: 'i-file' },
    presentation: { label: '展示 / 汇报', baseHours: 18, icon: 'i-grid' },
    general: { label: '其他目标', baseHours: 20, icon: 'i-flag' }
  };

  const GOAL_SCOPE_META = {
    small: { label: '小规模', factor: 0.7 },
    medium: { label: '中等规模', factor: 1 },
    large: { label: '大规模', factor: 1.35 }
  };

  const GOAL_PHASE_TEMPLATES = {
    exam: [
      { title: '盘点考点与薄弱模块', focus: '先把不会的找出来', ratio: .12, actions: ['按章节列出题型与分值', '标出最不熟悉的两块内容', '建立第一版复习清单'], deliverable: '薄弱点清单' },
      { title: '建立知识地图', focus: '把散点连成结构', ratio: .2, actions: ['整理章节框架与核心概念', '补齐公式、定义和例子', '做一页知识地图'], deliverable: '知识地图 / 速记卡' },
      { title: '第一轮系统复习', focus: '覆盖全部考点', ratio: .28, actions: ['按知识地图逐章过一遍', '每章完成 2 道典型题', '记录卡壳位置'], deliverable: '第一轮复习笔记' },
      { title: '刷题与错题回收', focus: '把失分点变成得分点', ratio: .24, actions: ['完成两套专项练习', '整理错题与易混点', '回到知识地图补洞'], deliverable: '错题本 + 补洞记录' },
      { title: '限时模拟与考前速记', focus: '在真实节奏下走一遍', ratio: .16, actions: ['完成一次限时模拟', '按得分结构复盘', '制作考前最后一页'], deliverable: '模拟成绩 + 考前速记单' }
    ],
    project: [
      { title: '定义验收与边界', focus: '先写清楚怎样算完成', ratio: .12, actions: ['列出最小验收条件', '确认技术栈和依赖', '划掉本期不做的功能'], deliverable: '验收清单 / 范围说明' },
      { title: '搭骨架，跑通最小闭环', focus: '让项目先动起来', ratio: .22, actions: ['建立目录和启动脚本', '跑通一条最小链路', '记录已知风险'], deliverable: '可运行骨架' },
      { title: '完成核心功能', focus: '把主路径做扎实', ratio: .3, actions: ['实现主流程', '每日验证一次可运行版本', '把阻塞问题单独记录'], deliverable: '核心功能闭环' },
      { title: '补边界、测试与打磨', focus: '把“能跑”变成“可用”', ratio: .22, actions: ['覆盖异常和边界输入', '补齐错误提示', '完成回归测试'], deliverable: '测试记录 / 稳定版本' },
      { title: '交付材料与演示', focus: '让完成被看见', ratio: .14, actions: ['写 README 与启动说明', '准备演示脚本', '打包并做最终验证'], deliverable: '交付包 + 演示稿' }
    ],
    paper: [
      { title: '定题、拆要求与资料池', focus: '先确认评分点在问什么', ratio: .14, actions: ['整理评分标准与必答问题', '建立来源清单', '摘录可直接使用的证据'], deliverable: '资料池 / 题目边界' },
      { title: '搭一页论证骨架', focus: '先做结构，不写长句', ratio: .18, actions: ['写出中心论点', '安排每段功能', '标出仍需补证据的位置'], deliverable: '一页提纲' },
      { title: '完成完整初稿', focus: '允许它粗糙，但必须完整', ratio: .34, actions: ['按提纲逐段写作', '引文与案例同步插入', '先不纠结措辞'], deliverable: '完整初稿' },
      { title: '修订论证与压缩冗词', focus: '从“写完”到“说清”', ratio: .22, actions: ['检查每个论点是否有证据', '压缩重复表达', '统一术语和格式'], deliverable: '修订稿' },
      { title: '格式、引文与提交压测', focus: '消除低级扣分', ratio: .12, actions: ['核对引用格式', '检查文件名与页数', '最终导出并打开确认'], deliverable: '最终提交文件' }
    ],
    presentation: [
      { title: '定主线与观众记忆点', focus: '一句话说清要讲什么', ratio: .16, actions: ['写出核心信息', '确定开场和收尾', '按时间做内容取舍'], deliverable: '展示主线' },
      { title: '素材与结构', focus: '让每页只做一件事', ratio: .24, actions: ['收集案例与图片', '搭 10 页结构', '完成第一轮视觉草稿'], deliverable: 'PPT 骨架' },
      { title: '讲稿与页面打磨', focus: '把书面语改成口头表达', ratio: .3, actions: ['完成逐页提示卡', '统一视觉层级', '删掉不需要读的字'], deliverable: '完整初稿' },
      { title: '计时演练与提交', focus: '在真实设备上走场', ratio: .3, actions: ['至少完整演练两次', '按目标时长删减', '导出备份并检查设备'], deliverable: '最终 PPT + 讲稿' }
    ],
    general: [
      { title: '定义交付物与验收标准', focus: '先定义完成', ratio: .15, actions: ['写清交付物', '列出验收条件', '确认不做什么'], deliverable: '目标说明' },
      { title: '准备材料与关键依赖', focus: '让开始变容易', ratio: .2, actions: ['收集必要材料', '确认依赖和工具', '排出第一周动作'], deliverable: '材料清单' },
      { title: '完成核心产出', focus: '做出可以被看见的版本', ratio: .4, actions: ['完成主体内容', '每两天留下一次版本', '记录未解决项'], deliverable: '可审阅初版' },
      { title: '检查、修订与交付', focus: '收尾也算工作量', ratio: .25, actions: ['对照验收清单检查', '完成一轮修改', '打包提交并留底'], deliverable: '最终交付物' }
    ]
  };

  function getBehaviorLog(weeks = 8, now = new Date()) {
    if (!state || !Array.isArray(state.behaviorLog)) return [];
    const cutoff = addDays(startOfDay(now), -Math.max(1, weeks) * 7);
    return state.behaviorLog
      .map((record) => makeBehaviorRecord(record))
      .filter((record) => {
        const completed = new Date(record.completedAt);
        const planned = parseDateKey(record.plannedDate);
        return (completed >= cutoff) || (planned && planned >= cutoff);
      })
      .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
  }

  function getBehaviorRatioRecord(record) {
    return record.estimateMinutes > 0 ? record.actualMinutes / record.estimateMinutes : 1;
  }

  function analyzeBehaviorData(records, { weeks = 8, now = new Date() } = {}) {
    const normalized = records.map((record) => makeBehaviorRecord(record));
    const total = normalized.length;
    if (!total) {
      return {
        windowWeeks: weeks,
        totalRecords: 0,
        overview: { totalEstimated: 0, totalActual: 0, ratio: 1, deviationPct: 0, delayRate: 0, onTimeRate: 0, accuracy: 0 },
        byType: [],
        periods: [],
        pressureWeeks: [],
        profile: {
          archetype: '等待更多数据',
          summary: '完成并记录 3–5 个任务后，这里会开始形成你的学习行为画像。',
          tags: ['样本不足'],
          strengths: [],
          risks: [],
          recommendation: '下次完成任务时记录实际投入，系统会按类型和时段逐步校准预估。',
          bestWindow: '未形成',
          worstWindow: '未形成',
          topDelayedType: '未形成'
        },
        insights: [],
        dataWindow: { start: null, end: null }
      };
    }

    const totalEstimated = sum(normalized.map((record) => record.estimateMinutes));
    const totalActual = sum(normalized.map((record) => record.actualMinutes));
    const ratio = totalEstimated > 0 ? totalActual / totalEstimated : 1;
    const lateCount = normalized.filter((record) => record.wasOverdue).length;
    const delayRate = total ? lateCount / total : 0;
    const withinTolerance = normalized.filter((record) => Math.abs(record.actualMinutes - record.estimateMinutes) / Math.max(1, record.estimateMinutes) <= 0.15).length;
    const accuracy = Math.round((withinTolerance / total) * 100);
    const dateTimes = normalized.map((record) => new Date(record.completedAt)).filter((date) => !Number.isNaN(date.getTime()));
    const dataWindow = {
      start: dateTimes.length ? dateKey(new Date(Math.min(...dateTimes.map((date) => date.getTime())))) : null,
      end: dateTimes.length ? dateKey(new Date(Math.max(...dateTimes.map((date) => date.getTime())))) : null
    };

    const typeMap = new Map();
    normalized.forEach((record) => {
      if (!typeMap.has(record.taskType)) {
        typeMap.set(record.taskType, { type: record.taskType, count: 0, estimated: 0, actual: 0, lateCount: 0 });
      }
      const item = typeMap.get(record.taskType);
      item.count += 1;
      item.estimated += record.estimateMinutes;
      item.actual += record.actualMinutes;
      if (record.wasOverdue) item.lateCount += 1;
    });
    const byType = Array.from(typeMap.values()).map((item) => {
      const typeRatio = item.estimated ? item.actual / item.estimated : 1;
      return {
        ...item,
        label: TYPE_META[item.type]?.label || '其他任务',
        ratio: typeRatio,
        overrunPct: Math.round((typeRatio - 1) * 100),
        delayRate: item.count ? Math.round((item.lateCount / item.count) * 100) : 0,
        avgMinutes: Math.round(item.actual / Math.max(1, item.count))
      };
    }).sort((a, b) => b.overrunPct - a.overrunPct);

    const periodMap = new Map(BEHAVIOR_PERIODS.map((period) => [period.key, {
      key: period.key,
      label: period.label,
      count: 0,
      estimated: 0,
      actual: 0,
      lateCount: 0
    }]));
    normalized.forEach((record) => {
      const period = periodMap.get(record.periodKey) || periodMap.get('afternoon');
      period.count += 1;
      period.estimated += record.estimateMinutes;
      period.actual += record.actualMinutes;
      if (record.wasOverdue) period.lateCount += 1;
    });
    const periods = Array.from(periodMap.values()).map((period) => {
      const periodRatio = period.estimated ? period.actual / period.estimated : 1;
      return {
        ...period,
        ratio: periodRatio,
        overrunPct: Math.round((periodRatio - 1) * 100),
        delayRate: period.count ? Math.round((period.lateCount / period.count) * 100) : 0
      };
    });

    const weekMap = new Map();
    normalized.forEach((record) => {
      const key = record.weekKey || getBehaviorWeekKey(record.plannedDate);
      if (!weekMap.has(key)) {
        weekMap.set(key, { key, records: [], pressureSamples: [], lateCount: 0, actualMinutes: 0 });
      }
      const week = weekMap.get(key);
      week.records.push(record);
      if (record.pressureScore != null) week.pressureSamples.push(record.pressureScore);
      if (record.wasOverdue) week.lateCount += 1;
      week.actualMinutes += record.actualMinutes;
    });
    const pressureWeeks = Array.from(weekMap.values()).map((week) => {
      const weekLateRate = week.records.length ? week.lateCount / week.records.length : 0;
      const derivedPressure = clamp(32 + week.records.length * 11 + weekLateRate * 32, 0, 100);
      const basePressure = week.pressureSamples.length
        ? sum(week.pressureSamples) / week.pressureSamples.length
        : derivedPressure;
      const score = clamp(Math.round(basePressure * .58 + weekLateRate * 100 * .27 + Math.min(100, week.records.length * 14) * .15), 0, 100);
      const level = score >= 76 ? 'danger' : score >= 58 ? 'tense' : 'safe';
      return {
        key: week.key,
        date: parseDateKey(week.key),
        count: week.records.length,
        lateCount: week.lateCount,
        lateRate: Math.round(weekLateRate * 100),
        actualMinutes: week.actualMinutes,
        score,
        level
      };
    }).sort((a, b) => a.key.localeCompare(b.key));

    const highPressureWeeks = pressureWeeks.filter((week) => week.level !== 'safe').sort((a, b) => b.score - a.score);
    const topDelayedType = [...byType].filter((item) => item.count).sort((a, b) => b.delayRate - a.delayRate || b.overrunPct - a.overrunPct)[0] || null;
    const topOverrunType = [...byType].filter((item) => item.count).sort((a, b) => b.overrunPct - a.overrunPct)[0] || null;
    const worstPeriod = [...periods].filter((period) => period.count).sort((a, b) => b.delayRate - a.delayRate || b.overrunPct - a.overrunPct)[0] || null;
    const bestPeriod = [...periods].filter((period) => period.count).sort((a, b) => a.delayRate - b.delayRate || a.overrunPct - b.overrunPct)[0] || null;
    const latestWeek = pressureWeeks[pressureWeeks.length - 1];
    const highestWeek = highPressureWeeks[0];
    const tags = [];
    if (ratio > 1.18) tags.push(`平均低估耗时 ${Math.round((ratio - 1) * 100)}%`);
    if (delayRate > .3) tags.push(`拖延率 ${Math.round(delayRate * 100)}%`);
    if (worstPeriod && ['night', 'evening'].includes(worstPeriod.key)) tags.push(`${worstPeriod.label}容易失控`);
    if (highPressureWeeks.length >= 2) tags.push('高压力周会重复出现');
    if (!tags.length) tags.push('节奏相对稳定');

    const archetype = ratio > 1.2 && delayRate > .25
      ? '乐观冲刺型'
      : ratio > 1.15
        ? '低估耗时型'
        : delayRate > .3
          ? '临界启动型'
          : '稳健推进型';
    const summary = `你完成过 ${total} 个可分析步骤，实际投入约为预估的 ${Math.round(ratio * 100)}%。${topDelayedType ? `「${topDelayedType.label}」的拖延率最高（${topDelayedType.delayRate}%）。` : ''}${worstPeriod ? `${worstPeriod.label}是相对容易超时的时段。` : ''}${highPressureWeeks.length ? `过去一段时间里出现了 ${highPressureWeeks.length} 个偏高压周。` : ''}`;
    const strengths = [];
    const risks = [];
    const bestType = [...byType].filter((item) => item.count).sort((a, b) => a.delayRate - b.delayRate || a.overrunPct - b.overrunPct)[0];
    if (bestType) strengths.push(`「${bestType.label}」是你相对稳定的任务类型（拖延率 ${bestType.delayRate}%）。`);
    if (bestPeriod) strengths.push(`${bestPeriod.label}的任务按时完成率相对最好。`);
    if (accuracy >= 45) strengths.push(`有 ${accuracy}% 的任务把耗时误差控制在 15% 以内。`);
    if (topOverrunType) risks.push(`「${topOverrunType.label}」平均比预估多花 ${Math.max(0, topOverrunType.overrunPct)}%，下一次要先增加缓冲。`);
    if (worstPeriod && worstPeriod.count) risks.push(`${worstPeriod.label}任务拖延率 ${worstPeriod.delayRate}%，不适合承担高返工关键步骤。`);
    if (highPressureWeeks.length) risks.push(`高压周平均出现频率约 ${Math.round((highPressureWeeks.length / Math.max(1, pressureWeeks.length)) * 100)}%，需要提前削减低优先级安排。`);
    const recommendationText = worstPeriod && ['night', 'evening'].includes(worstPeriod.key)
      ? '把需要深度思考的第一步移到上午或下午高效区，晚间只做收尾。'
      : '把高认知任务放进你最稳定的时段，并在预估时主动增加 15–20% 的缓冲。';

    const insights = [];
    if (topDelayedType) insights.push({
      kind: 'delay',
      title: `${topDelayedType.label}最容易拖`,
      detail: `平均耗时 ${topDelayedType.overrunPct > 0 ? '+' : ''}${topDelayedType.overrunPct}%，拖延率 ${topDelayedType.delayRate}%。建议把这类任务的第一步再拆小。`
    });
    if (worstPeriod) insights.push({
      kind: 'time',
      title: `${worstPeriod.label}不是你的最佳战场`,
      detail: `${worstPeriod.label}完成了 ${worstPeriod.count} 个记录，拖延率 ${worstPeriod.delayRate}%，平均耗时偏差 ${worstPeriod.overrunPct}%。`
    });
    if (highestWeek) insights.push({
      kind: 'pressure',
      title: `${formatDateCN(highestWeek.date, false)} 那周压力最高`,
      detail: `压力指数 ${highestWeek.score}，${highestWeek.count} 个完成记录中有 ${highestWeek.lateCount} 个逾期。提前分散 DDL 比临界冲刺更稳。`
    });
    if (latestWeek) insights.push({
      kind: 'recent',
      title: '最近的节奏',
      detail: `最近一周压力 ${latestWeek.score}，拖延率 ${latestWeek.lateRate}%。${latestWeek.level === 'danger' ? '这周需要主动减负。' : latestWeek.level === 'tense' ? '还有余量，但不要再加临时任务。' : '节奏在可控范围内。'}`
    });

    return {
      windowWeeks: weeks,
      totalRecords: total,
      overview: {
        totalEstimated,
        totalActual,
        ratio,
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
        recommendation: recommendationText,
        bestWindow: bestPeriod ? bestPeriod.label : '未形成',
        worstWindow: worstPeriod ? worstPeriod.label : '未形成',
        topDelayedType: topDelayedType ? topDelayedType.label : '未形成'
      },
      insights,
      dataWindow
    };
  }

  function analyzeBehavior(weeks = 8) {
    const now = new Date();
    return analyzeBehaviorData(getBehaviorLog(weeks, now), { weeks, now });
  }

  function generateGoalForecast(goal, behavior, now = new Date()) {
    const typeMeta = GOAL_TYPE_META[goal.type] || GOAL_TYPE_META.general;
    const scopeMeta = GOAL_SCOPE_META[goal.scope] || GOAL_SCOPE_META.medium;
    const deadline = new Date(goal.deadline);
    const totalDays = Math.max(1, diffDays(now, deadline));
    const weeks = Math.max(0.35, totalDays / 7);
    const weeklyHours = Math.max(0.5, safeNumber(goal.weeklyHours, 6));
    const progress = clamp(safeNumber(goal.currentProgress, 0), 0, 95) / 100;
    const historyType = goal.type === 'project' ? 'code' : goal.type;
    const allTypeRecords = behavior.byType.find((item) => item.type === historyType);
    const typeRatio = allTypeRecords && allTypeRecords.count >= 2
      ? clamp(allTypeRecords.ratio, .85, 1.9)
      : clamp(behavior.overview.ratio || 1, .85, 1.9);
    const typeDelay = allTypeRecords ? allTypeRecords.delayRate / 100 : behavior.overview.delayRate / 100;
    const baseHours = typeMeta.baseHours * scopeMeta.factor;
    const adjustedForHistory = baseHours * (1 - progress) * typeRatio;
    const bufferHours = adjustedForHistory * (0.12 + typeDelay * 0.2);
    const requiredHours = Math.max(1, Math.round((adjustedForHistory + bufferHours) * 10) / 10);
    const nominalAvailable = weeklyHours * weeks;
    const activeWorkloadMinutes = state.tasks
      .filter((task) => task.status !== 'done' && new Date(task.deadline) <= deadline)
      .flatMap((task) => task.subtasks.filter((subtask) => subtask.status !== 'done'))
      .reduce((total, subtask) => total + subtask.estimated, 0);
    const activeWorkloadHours = Math.round((activeWorkloadMinutes / 60) * 10) / 10;
    const workloadReserve = Math.min(nominalAvailable * .3, activeWorkloadHours * .25);
    const availableHours = Math.max(0, Math.round((nominalAvailable - workloadReserve) * 10) / 10);
    const gapHours = Math.round((availableHours - requiredHours) * 10) / 10;
    const availabilityRatio = requiredHours > 0 ? availableHours / requiredHours : 1;
    const feasibilityScore = clamp(Math.round(availabilityRatio * 76 + (typeDelay < .25 ? 4 : 0)), 0, 100);
    const feasibilityLevel = feasibilityScore >= 82 ? 'safe' : feasibilityScore >= 58 ? 'tense' : 'danger';
    const difficultyScore = clamp(Math.round(1 + requiredHours / 14 + Math.max(0, 1 - availabilityRatio) * 2), 1, 5);
    const difficultyLabel = ['轻量', '适中', '偏重', '困难', '高压'][difficultyScore - 1];
    // 始终保留完整阶段弧线；短周期只压缩每段时长，不删掉练习、模拟和提交环节。
    const template = GOAL_PHASE_TEMPLATES[goal.type] || GOAL_PHASE_TEMPLATES.general;
    const totalFlexibleMs = deadline.getTime() - now.getTime();
    let elapsedRatio = 0;
    const phasePlan = template.map((phase, index) => {
      const phaseStartRatio = elapsedRatio;
      const phaseEndRatio = Math.min(1, elapsedRatio + phase.ratio);
      elapsedRatio = phaseEndRatio;
      const phaseStart = new Date(now.getTime() + totalFlexibleMs * phaseStartRatio);
      const phaseEnd = new Date(now.getTime() + totalFlexibleMs * phaseEndRatio);
      const phaseWeeks = Math.max(.25, (phaseEnd - phaseStart) / (7 * 24 * 60 * 60 * 1000));
      const hours = Math.max(.5, Math.round(requiredHours * phase.ratio * 10) / 10);
      const phaseWeeklyHours = Math.round((hours / phaseWeeks) * 10) / 10;
      return {
        index: index + 1,
        title: phase.title,
        focus: phase.focus,
        actions: phase.actions,
        deliverable: phase.deliverable,
        startDate: phaseStart.toISOString(),
        endDate: phaseEnd.toISOString(),
        hours,
        weeklyHours: phaseWeeklyHours,
        overCapacity: phaseWeeklyHours > weeklyHours * 1.08,
        level: phaseWeeklyHours > weeklyHours * 1.2 ? 'danger' : phaseWeeklyHours > weeklyHours * 1.05 ? 'tense' : 'safe'
      };
    });
    const bottlenecks = [];
    if (gapHours > 0) {
      bottlenecks.push({
        title: '时间缺口',
        detail: `按现在的每周 ${weeklyHours} 小时投入，还差 ${gapHours} 小时。需要把周投入提高到约 ${Math.ceil((requiredHours / weeks) * 10) / 10} 小时，或缩小目标范围。`,
        tone: 'danger'
      });
    } else {
      bottlenecks.push({
        title: '时间覆盖充足',
        detail: `有效可用时间比预计需求多 ${Math.abs(gapHours)} 小时。把余量留在后半程，不要提前填满。`,
        tone: 'safe'
      });
    }
    if (behavior.topOverrunType) {
      bottlenecks.push({
        title: `${GOAL_TYPE_META[goal.type]?.label || '目标'}的历史耗时风险`,
        detail: allTypeRecords
          ? `你过去的「${allTypeRecords.label}」实际耗时平均比预估${allTypeRecords.overrunPct >= 0 ? '多' : '少'} ${Math.abs(allTypeRecords.overrunPct)}%，这一目标已按个人系数修正。`
          : `这类任务的历史样本不足，暂按整体耗时系数（${Math.round((behavior.overview.ratio || 1) * 100)}%）估算。`,
        tone: allTypeRecords && allTypeRecords.overrunPct > 15 ? 'tense' : 'safe'
      });
    }
    if (behavior.worstPeriod) {
      bottlenecks.push({
        title: `${behavior.worstPeriod.label}需要更保守`,
        detail: `你在${behavior.worstPeriod.label}的历史拖延率为 ${behavior.worstPeriod.delayRate}%。可以把阶段拆解的“启动动作”放在${behavior.bestPeriod?.label || '上午'}，避免把关键产出留到晚间。`,
        tone: 'tense'
      });
    }
    if (behavior.highPressureWeeks?.length) {
      bottlenecks.push({
        title: '会撞上高压周',
        detail: `过去出现了 ${behavior.highPressureWeeks.length} 个高压周。给这个目标至少预留一周纯缓冲，不要把所有阶段压到 DDL 前。`,
        tone: 'tense'
      });
    }
    if (activeWorkloadHours > 0) {
      bottlenecks.push({
        title: '现有任务也在占用注意力',
        detail: `在目标截止前，现有任务仍有约 ${activeWorkloadHours} 小时待完成。本预测已预留 ${Math.round(workloadReserve * 10) / 10} 小时缓冲。`,
        tone: activeWorkloadHours > availableHours * .5 ? 'tense' : 'safe'
      });
    }
    const recommendations = [];
    if (gapHours > 0) {
      recommendations.push(`优先把每周投入从 ${weeklyHours} 小时提到 ${Math.ceil((requiredHours / weeks) * 10) / 10} 小时；做不到时，主动把目标范围缩减 15–25%。`);
    } else {
      recommendations.push(`当前时间覆盖足够，建议把至少 ${Math.max(1, Math.round(Math.abs(gapHours) * .2))} 小时留作不可挪用的缓冲。`);
    }
    recommendations.push(`把第一阶段压缩成 25 分钟可启动动作，不要先做资料搜集到停不下来。`);
    if (behavior.worstPeriod) recommendations.push(`避免在${behavior.worstPeriod.label}安排高返工关键步骤，必要时只做整理、格式和提交检查。`);
    if (behavior.highPressureWeeks?.length) recommendations.push(`查看高压力周的截止聚集，提前把低优先级任务后置，不要让目标与 DDL 爆炸周重叠。`);

    return {
      generatedAt: now.toISOString(),
      goal: { ...goal },
      typeLabel: typeMeta.label,
      scopeLabel: scopeMeta.label,
      totalDays,
      weeks: Math.round(weeks * 10) / 10,
      baseHours: Math.round(baseHours * 10) / 10,
      requiredHours,
      nominalAvailableHours: Math.round(nominalAvailable * 10) / 10,
      availableHours,
      activeWorkloadHours,
      workloadReserve: Math.round(workloadReserve * 10) / 10,
      gapHours,
      availabilityRatio,
      feasibilityScore,
      feasibilityLevel,
      difficultyScore,
      difficultyLabel,
      personalRatio: Math.round(typeRatio * 100) / 100,
      delayRate: Math.round(typeDelay * 100),
      phasePlan,
      bottlenecks,
      recommendations,
      basis: {
        records: behavior.totalRecords,
        matchingTypeRecords: allTypeRecords?.count || 0,
        overallDeviationPct: behavior.overview.deviationPct,
        typeDeviationPct: allTypeRecords?.overrunPct ?? null,
        bestWindow: behavior.bestPeriod?.label || '未形成',
        worstWindow: behavior.worstPeriod?.label || '未形成',
        confidence: (allTypeRecords?.count || 0) >= 4 ? 'high' : (allTypeRecords?.count || 0) >= 2 ? 'medium' : behavior.totalRecords >= 8 ? 'medium' : 'low'
      }
    };
  }

  /* ======================================================================
     5. 全局状态与基础页面事件（渲染函数在下方定义）
     ====================================================================== */
  let state = null;
  let profileSaveTimer = null;
  const ui = {
    view: 'today',
    weekOffset: 0,
    reviewOffset: 0,
    pressureDay: null,
    showCompleted: true,
    modalOpen: false,
    behaviorWeeks: 8,
    activeGoalId: null,
    goalFormNew: false
  };

  const VIEW_META = {
    today: { title: '今日救援', doc: '今日救援', icon: 'i-sun' },
    radar: { title: 'DDL 风险雷达', doc: '风险雷达', icon: 'i-radar' },
    week: { title: '周计划', doc: '周计划', icon: 'i-calendar' },
    community: { title: '学习社区', doc: '学习社区', icon: 'i-users' },
    behavior: { title: '过往行为画像', doc: '行为画像', icon: 'i-brain' },
    goal: { title: '目标预测规划', doc: '目标预测', icon: 'i-compass' },
    config: { title: '个人节奏配置', doc: '节奏配置', icon: 'i-sliders' },
    review: { title: '周复盘', doc: '周复盘', icon: 'i-chart' }
  };

  const community = {
    status: 'idle',
    error: '',
    feed: [],
    stats: { members: 0, plans: 0, checkinsToday: 0 },
    me: null,
    mine: { created: [], joined: [], pending: [] },
    activity: [],
    token: '',
    user: null,
    tab: 'plaza',
    filter: 'all',
    sort: 'latest',
    loadingPromise: null,
    refreshing: false,
    busy: false,
    authMode: 'register',
    currentPost: null,
    postLoading: false,
    lastLoadedAt: null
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
      // file:// 下如果历史 API 被限制，忽略即可，导航仍然有效。
    }
    renderApp({ scrollTop: true });
    if (view === 'community') {
      window.setTimeout(() => ensureCommunityLoaded(), 0);
    }
  }

  function syncSidebarProfile() {
    const card = $('.user-card');
    if (!card) return;
    const name = state.profile.displayName || '林同学';
    const major = state.profile.major || '未填写专业';
    const avatar = $('.avatar', card);
    const nameEl = $('.user-copy strong', card);
    const metaEl = $('.user-copy small', card);
    if (avatar) avatar.textContent = name.trim().slice(0, 1) || '林';
    if (nameEl) nameEl.textContent = name;
    if (metaEl) metaEl.textContent = major;
  }

  function updateChrome() {
    const meta = VIEW_META[ui.view] || VIEW_META.today;
    syncSidebarProfile();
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
    const communityBadge = $('#nav-community-badge');
    if (communityBadge) {
      const pending = community.user ? (community.mine.pending?.length || 0) : 0;
      communityBadge.textContent = pending;
      communityBadge.hidden = pending === 0;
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
      case 'community':
        html = renderCommunityView();
        break;
      case 'behavior':
        html = renderBehaviorView();
        break;
      case 'goal':
        html = renderGoalView();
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
                <strong>${greetingText}，${esc(state.profile.displayName || '林同学')}</strong>
                <span>${padMonthEnglish(now)} · ${WEEKDAY_NAMES[isoWeekday(now) - 1]}</span>
                <span>${icon('i-sparkle')} ${esc(state.profile.major || '未填写专业')} · ${getSemesterInfo(now).season}</span>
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
          <div class="unavailable-block" style="top:${top}px;height:${height}px" title="${esc(item.label)}${item.location ? ` · ${esc(item.location)}` : ''} · ${esc(item.start)}–${esc(item.end)}">
            <strong>${esc(item.label)}</strong>
            ${height > 28 ? `<span>${esc(item.start)}–${esc(item.end)}${item.location && height > 48 ? ` · ${esc(item.location)}` : ''}</span>` : ''}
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
     5.6 过往行为画像
     ====================================================================== */
  function getLatestPluginResult(kind) {
    if (!state || !Array.isArray(state.pluginResults)) return null;
    return [...state.pluginResults].reverse().find((result) => result.kind === kind) || null;
  }

  function renderBehaviorRange() {
    return `
      <div class="behavior-range" role="group" aria-label="分析时间范围">
        ${[4, 8, 12].map((weeks) => `
          <button class="${Number(ui.behaviorWeeks) === weeks ? 'is-active' : ''}" type="button"
            data-action="set-behavior-range" data-weeks="${weeks}">${weeks} 周</button>
        `).join('')}
      </div>
    `;
  }

  function renderBehaviorPluginCallout(kind) {
    const latest = getLatestPluginResult(kind);
    if (!latest) {
      return `
        <div class="behavior-plugin-card">
          <div class="behavior-plugin-mark">${icon('i-sparkle')}</div>
          <div>
            <strong>想听更深的解释？交给 Harness 插件。</strong>
            <p>导出数据到 DeepSeek Harness，用独立插件生成结构化行为分析，再导入这里展示。</p>
          </div>
          <div class="behavior-plugin-actions">
            <button class="btn btn-quiet btn-sm" type="button" data-action="import-data">${icon('i-upload')} 导入插件结果</button>
            <button class="btn btn-outline btn-sm" type="button" data-action="export-data">${icon('i-download')} 导出 JSON</button>
          </div>
        </div>
      `;
    }
    const data = latest.data || {};
    const summary = data.profile?.summary || data.summary || data.overview?.summary || '插件已生成新的结构化分析，可以打开查看完整报告。';
    return `
      <div class="behavior-plugin-card has-result">
        <div class="behavior-plugin-mark">${icon('i-sparkle')}</div>
        <div>
          <span class="plugin-eyebrow">DEEPSEEK HARNESS PLUGIN</span>
          <strong>插件洞察已经导入</strong>
          <p>${esc(summary)}</p>
        </div>
        <div class="behavior-plugin-actions">
          <span class="plugin-import-time">${formatDateTimeShort(latest.importedAt)}</span>
          <button class="btn btn-dark btn-sm" type="button" data-action="open-plugin-result" data-kind="${kind}">查看插件报告 ${icon('i-arrow')}</button>
        </div>
      </div>
    `;
  }

  function renderBehaviorView() {
    const now = new Date();
    const weeks = clamp(Number(ui.behaviorWeeks) || 8, 4, 16);
    const analysis = analyzeBehavior(weeks);
    const empty = analysis.totalRecords === 0;
    const maxTypeDeviation = Math.max(35, ...analysis.byType.map((item) => Math.abs(item.overrunPct)));
    const maxPeriodDelay = Math.max(20, ...analysis.periods.map((period) => period.delayRate));
    const maxWeekScore = Math.max(100, ...analysis.pressureWeeks.map((week) => week.score));
    const topDelayTypes = [...analysis.byType].filter((item) => item.count).sort((a, b) => b.delayRate - a.delayRate || b.overrunPct - a.overrunPct).slice(0, 3);
    const profile = analysis.profile;
    const summaryChips = [
      renderChip(`有效样本 <strong>${analysis.totalRecords}</strong> 条`, 'i-brain', 'is-accent'),
      renderChip(`实际 / 预估 <strong>${Math.round((analysis.overview.ratio || 1) * 100)}%</strong>`, 'i-clock'),
      renderChip(`拖延率 <strong>${analysis.overview.delayRate || 0}%</strong>`, 'i-alert'),
      renderChip(`高压周 <strong>${analysis.highPressureWeeks?.length || 0}</strong> 个`, 'i-trend')
    ];
    return `
      <section class="view page behavior-page">
        ${renderPageHeading({
          eyebrow: `${formatDateCN(now, true)} · 过去 ${weeks} 周行为回溯`,
          title: `你不是不够自律，<br><em>只是还没看见自己的规律。</em>`,
          subtitle: '把每次收工时的实际用时与计划放在一起，你的拖延、误判和高产时段会逐渐浮出水面。画像不是评价，而是下一套计划的设计依据。',
          chips: summaryChips,
          actions: `
            ${renderBehaviorRange()}
            <button class="btn btn-outline btn-sm" type="button" data-action="export-data">${icon('i-download')} 导出给插件</button>
            <button class="btn btn-dark btn-sm" type="button" data-action="import-data">${icon('i-upload')} 导入插件结果</button>
          `
        })}

        ${empty ? `
          <div class="panel behavior-empty-state">
            <div class="empty-icon">${icon('i-brain')}</div>
            <h2>还没有足够的历史记录</h2>
            <p>完成 3–5 个任务并填写实际用时，这里就会开始生成你的行为画像。也可以先导入一份之前导出的 JSON。</p>
            <button class="btn btn-dark btn-sm" type="button" data-action="import-data">${icon('i-upload')} 导入历史数据</button>
          </div>
        ` : `
          <div class="behavior-kpi-grid">
            <div class="behavior-kpi">
              <div class="behavior-kpi-label">${icon('i-clock')} 实际 vs 预估</div>
              <div class="behavior-kpi-main">
                <strong>${analysis.overview.deviationPct > 0 ? '+' : ''}${analysis.overview.deviationPct}%</strong>
                <span class="${analysis.overview.deviationPct > 10 ? 'tone-danger' : analysis.overview.deviationPct < -10 ? 'tone-safe' : 'tone-tense'}">${analysis.overview.deviationPct > 10 ? '系统性低估' : analysis.overview.deviationPct < -10 ? '预估偏保守' : '大致准确'}</span>
              </div>
              <div class="behavior-kpi-foot">预估 ${formatDurationShort(analysis.overview.totalEstimated)} → 实际 ${formatDurationShort(analysis.overview.totalActual)}</div>
            </div>
            <div class="behavior-kpi">
              <div class="behavior-kpi-label">${icon('i-alert')} 拖延发生率</div>
              <div class="behavior-kpi-main">
                <strong>${analysis.overview.delayRate}%</strong>
                <span class="${analysis.overview.delayRate > 30 ? 'tone-danger' : analysis.overview.delayRate > 15 ? 'tone-tense' : 'tone-safe'}">${analysis.overview.delayRate > 30 ? '高风险' : analysis.overview.delayRate > 15 ? '需提前启动' : '较稳定'}</span>
              </div>
              <div class="behavior-kpi-foot">${analysis.totalRecords} 条记录里，按时完成的占 ${analysis.overview.onTimeRate}%</div>
            </div>
            <div class="behavior-kpi">
              <div class="behavior-kpi-label">${icon('i-target')} 预估准确率</div>
              <div class="behavior-kpi-main">
                <strong>${analysis.overview.accuracy}%</strong>
                <span class="${analysis.overview.accuracy >= 50 ? 'tone-safe' : 'tone-tense'}">误差 ≤ 15%</span>
              </div>
              <div class="behavior-kpi-foot">误差越小，系统给你的目标预测越可靠</div>
            </div>
            <div class="behavior-kpi">
              <div class="behavior-kpi-label">${icon('i-trend')} 高压力周</div>
              <div class="behavior-kpi-main">
                <strong>${analysis.highPressureWeeks?.length || 0}</strong>
                <span class="${(analysis.highPressureWeeks?.length || 0) >= 2 ? 'tone-danger' : 'tone-safe'}">次 / ${weeks} 周</span>
              </div>
              <div class="behavior-kpi-foot">${analysis.pressureWeeks.length ? `最高压力周 ${analysis.pressureWeeks.reduce((best, week) => week.score > best.score ? week : best, analysis.pressureWeeks[0]).score} / 100` : '暂无足够数据'}</div>
            </div>
          </div>

          <div class="behavior-top-grid">
            <section class="behavior-profile-card">
              <div class="profile-card-head">
                <span>PERSONAL LEARNING PATTERN</span>
                ${engineChip('本地规则分析')}
              </div>
              <h2>你更像一个<br><em>${esc(profile.archetype)}</em>。</h2>
              <p class="behavior-profile-summary">${esc(profile.summary)}</p>
              <div class="behavior-profile-tags">
                ${profile.tags.map((tag) => `<span>${esc(tag)}</span>`).join('')}
              </div>
              <div class="behavior-profile-columns">
                <div>
                  <span class="profile-mini-title">${icon('i-check')} 你的优势</span>
                  <ul>${profile.strengths.map((item) => `<li>${esc(item)}</li>`).join('') || '<li>样本继续积累后会出现。</li>'}</ul>
                </div>
                <div>
                  <span class="profile-mini-title tone-warn">${icon('i-alert')} 值得警惕</span>
                  <ul>${profile.risks.map((item) => `<li>${esc(item)}</li>`).join('') || '<li>目前没有显著风险。</li>'}</ul>
                </div>
              </div>
              <div class="behavior-profile-quote">
                ${icon('i-sparkle')}
                <p>${esc(profile.recommendation)}</p>
              </div>
              <div class="behavior-profile-foot">
                <span>分析窗口 ${analysis.dataWindow.start ? `${formatDateShort(parseDateKey(analysis.dataWindow.start))} – ${formatDateShort(parseDateKey(analysis.dataWindow.end))}` : '—'}</span>
                <button class="text-button" type="button" data-view="goal">用这套画像预测目标 ${icon('i-arrow')}</button>
              </div>
            </section>

            <section class="panel behavior-quality-card">
              <div class="panel-heading">
                <div>
                  <span class="eyebrow-sm">SIGNAL QUALITY</span>
                  <h2>这份画像有多可信？</h2>
                  <p>不是人格测试，而是对真实完成记录的统计归纳。</p>
                </div>
                ${renderPressureBadge(analysis.totalRecords >= 15 ? 'safe' : 'tense', analysis.totalRecords >= 15 ? '样本充足' : '样本一般')}
              </div>
              <div class="behavior-quality-list">
                <div><span>样本步骤</span><strong>${analysis.totalRecords}</strong><small>完成并记录实际用时</small></div>
                <div><span>覆盖时段</span><strong>${analysis.periods.filter((period) => period.count).length}</strong><small>个不同学习时段</small></div>
                <div><span>最稳时段</span><strong>${esc(profile.bestWindow)}</strong><small>拖延率最低</small></div>
                <div><span>最危险时段</span><strong>${esc(profile.worstWindow)}</strong><small>最容易拖到最后</small></div>
              </div>
              <div class="behavior-quality-note">${icon('i-info')} 画像会随着每次完成记录自动更新。导入过插件报告后，可在下方查看插件给出的独立结论。</div>
              ${renderBehaviorPluginCallout('behavior_analysis')}
            </section>
          </div>

          <div class="behavior-chart-grid">
            <section class="panel behavior-chart-panel">
              <div class="panel-heading">
                <div>
                  <span class="eyebrow-sm">ESTIMATION BIAS</span>
                  <h2>你在哪种任务上最容易低估？</h2>
                  <p>以 0 为基准，向右代表实际更久，向左代表比预估更快。</p>
                </div>
                <span class="badge ${analysis.overview.deviationPct > 10 ? 'danger' : 'neutral'}">整体 ${analysis.overview.deviationPct > 0 ? '+' : ''}${analysis.overview.deviationPct}%</span>
              </div>
              <div class="behavior-deviation-list">
                ${analysis.byType.filter((item) => item.count).map((item) => {
                  const width = clamp((Math.abs(item.overrunPct) / maxTypeDeviation) * 50, 3, 50);
                  return `
                    <div class="behavior-deviation-row">
                      <div class="behavior-deviation-label">
                        <strong>${esc(item.label)}</strong>
                        <span>${item.count} 次 · 拖延 ${item.delayRate}%</span>
                      </div>
                      <div class="deviation-track" title="平均偏差 ${item.overrunPct > 0 ? '+' : ''}${item.overrunPct}%">
                        <i class="deviation-center"></i>
                        ${item.overrunPct >= 0
                          ? `<i class="deviation-fill over" style="left:50%;width:${width}%"></i>`
                          : `<i class="deviation-fill under" style="right:50%;width:${width}%"></i>`}
                      </div>
                      <strong class="behavior-deviation-value ${item.overrunPct > 10 ? 'tone-danger' : item.overrunPct < -10 ? 'tone-safe' : ''}">${item.overrunPct > 0 ? '+' : ''}${item.overrunPct}%</strong>
                    </div>
                  `;
                }).join('')}
              </div>
              <div class="deviation-legend"><span><i class="under"></i>比预估快</span><span><i class="over"></i>比预估慢</span></div>
            </section>

            <section class="panel behavior-chart-panel">
              <div class="panel-heading">
                <div>
                  <span class="eyebrow-sm">TIME OF DAY</span>
                  <h2>哪些时段容易超时？</h2>
                  <p>按计划开始时段分组，观察拖延率与耗时偏差。</p>
                </div>
                <span class="badge ${profile.worstWindow ? 'tense' : 'neutral'}">最不稳：${esc(profile.worstWindow)}</span>
              </div>
              <div class="behavior-period-list">
                ${analysis.periods.map((period) => {
                  const width = period.count ? clamp((period.delayRate / maxPeriodDelay) * 100, 3, 100) : 0;
                  return `
                    <div class="behavior-period-row ${period.key === analysis.worstPeriod?.key ? 'is-worst' : ''}">
                      <div class="behavior-period-name">${period.label}${period.key === analysis.worstPeriod?.key ? '<span>高风险</span>' : ''}</div>
                      <div class="behavior-period-track"><i class="${period.delayRate >= 35 ? 'danger' : period.delayRate >= 15 ? 'tense' : 'safe'}" style="width:${width}%"></i></div>
                      <div class="behavior-period-meta"><strong>${period.delayRate}%</strong><span>${period.overrunPct > 0 ? '+' : ''}${period.overrunPct}% · ${period.count} 次</span></div>
                    </div>
                  `;
                }).join('')}
              </div>
            </section>
          </div>

          <div class="behavior-bottom-grid">
            <section class="panel behavior-weeks-panel">
              <div class="panel-heading">
                <div>
                  <span class="eyebrow-sm">PRESSURE HISTORY</span>
                  <h2>高压力周不是偶然</h2>
                  <p>综合任务量、拖延与平均压力，回看过去几周。</p>
                </div>
              </div>
              <div class="behavior-week-chart">
                ${analysis.pressureWeeks.map((week) => `
                  <div class="behavior-week-column level-${week.level}" title="${formatDateCN(week.date, true)} · 压力 ${week.score} · ${week.count} 个完成记录">
                    <span class="behavior-week-score">${week.score}</span>
                    <div class="behavior-week-track"><i style="height:${Math.max(6, (week.score / maxWeekScore) * 100)}%"></i></div>
                    <b>${WEEKDAY_SHORT[isoWeekday(week.date) - 1]}</b>
                    <small>${formatDateShort(week.date)}</small>
                  </div>
                `).join('')}
              </div>
              <div class="behavior-week-foot">
                ${analysis.highPressureWeeks?.length
                  ? `${icon('i-alert')} ${analysis.highPressureWeeks.length} 周进入高压区，最高出现在 ${formatDateCN(analysis.highPressureWeeks[0].date, false)}（${analysis.highPressureWeeks[0].score}/100）。`
                  : `${icon('i-check')} 近 ${weeks} 周没有明显高压周，继续保留缓冲。`}
              </div>
            </section>

            <section class="panel behavior-delay-panel">
              <div class="panel-heading">
                <div>
                  <span class="eyebrow-sm">PROCRASTINATION PROFILE</span>
                  <h2>经常拖延的任务类型</h2>
                  <p>拖延率与耗时偏差一起看，不只看“有没有做完”。</p>
                </div>
              </div>
              ${topDelayTypes.length ? `
                <div class="behavior-delay-types">
                  ${topDelayTypes.map((item, index) => `
                    <div class="behavior-delay-type">
                      <span class="behavior-delay-rank">${pad2(index + 1)}</span>
                      <div class="behavior-delay-copy">
                        <div><strong>${esc(item.label)}</strong>${item.delayRate >= 30 ? '<span class="badge danger">高发</span>' : item.delayRate >= 15 ? '<span class="badge tense">需要留意</span>' : ''}</div>
                        <p>拖延率 ${item.delayRate}% · 平均耗时 ${item.overrunPct > 0 ? '+' : ''}${item.overrunPct}%</p>
                      </div>
                      <span class="behavior-delay-bar"><i style="width:${clamp(item.delayRate, 2, 100)}%"></i></span>
                    </div>
                  `).join('')}
                </div>
              ` : `<div class="empty-state" style="padding:20px"><p>还没有足够的任务类型数据。</p></div>`}
            </section>
          </div>

          <section class="behavior-insight-section">
            <div class="section-marker">
              <div><h2>画像给出的判断</h2><p>可执行的洞察，而不是“你不够努力”。</p></div>
              <button class="text-button" type="button" data-action="export-data">${icon('i-download')} 导出给 Harness 插件</button>
            </div>
            <div class="behavior-insight-grid">
              ${(analysis.insights.length ? analysis.insights : [{ title: '继续记录', detail: '再完成几个任务，画像会更有区分度。', kind: 'recent' }]).map((insight, index) => `
                <article class="behavior-insight-card ${insight.kind}">
                  <span class="behavior-insight-index">${pad2(index + 1)}</span>
                  <h3>${esc(insight.title)}</h3>
                  <p>${esc(insight.detail)}</p>
                </article>
              `).join('')}
            </div>
          </section>
        `}
      </section>
    `;
  }

  function engineChip(label) {
    return `<span class="engine-mini">${icon('i-sparkle')} ${esc(label)}</span>`;
  }

  /* ======================================================================
     5.7 目标预测规划
     ====================================================================== */
  function getActiveGoal() {
    if (!state || !Array.isArray(state.goals)) return null;
    return state.goals.find((goal) => goal.id === ui.activeGoalId) || null;
  }

  function getGoalFormDefaults() {
    const now = new Date();
    const deadline = addDays(startOfDay(now), 30);
    deadline.setHours(23, 59, 0, 0);
    return {
      title: '',
      type: 'exam',
      deadline: toDatetimeLocalValue(deadline).slice(0, 10),
      weeklyHours: 6,
      currentProgress: 0,
      scope: 'medium',
      notes: ''
    };
  }

  function renderGoalView() {
    const now = new Date();
    if (!ui.activeGoalId && !ui.goalFormNew && state.goals.length) {
      ui.activeGoalId = state.goals[0].id;
    }
    if (ui.activeGoalId && !state.goals.some((goal) => goal.id === ui.activeGoalId)) {
      ui.activeGoalId = state.goals[0]?.id || null;
    }
    const activeGoal = getActiveGoal();
    const isNew = !activeGoal || ui.goalFormNew;
    const formData = !isNew ? activeGoal : getGoalFormDefaults();
    const analysis = analyzeBehavior(8);
    const forecast = activeGoal ? generateGoalForecast(activeGoal, analysis, now) : null;
    const latestPluginGoal = getLatestPluginResult('goal_prediction');
    const typeOptions = Object.entries(GOAL_TYPE_META).map(([value, meta]) =>
      `<option value="${value}" ${formData.type === value ? 'selected' : ''}>${meta.label}</option>`
    ).join('');
    const scopeOptions = Object.entries(GOAL_SCOPE_META).map(([value, meta]) =>
      `<option value="${value}" ${formData.scope === value ? 'selected' : ''}>${meta.label}</option>`
    ).join('');
    const deadlineValue = formData.deadline
      ? dateKey(new Date(formData.deadline))
      : getGoalFormDefaults().deadline;
    const dateMin = dateKey(addDays(startOfDay(now), 1));

    const header = renderPageHeading({
      eyebrow: `${formatDateCN(now, true)} · 中长期目标推演`,
      title: `在开始以前，<br><em>先看看这条路走不走得通。</em>`,
      subtitle: '基于你的历史耗时偏差、拖延率与现有任务负荷，预测这个目标需要多少投入、是否会出现时间缺口，并把剩余时间拆成阶段。',
      chips: [
        renderChip(`历史校准 <strong>${analysis.totalRecords}</strong> 条记录`, 'i-brain', 'is-accent'),
        renderChip(`平均耗时系数 <strong>${Math.round((analysis.overview.ratio || 1) * 100)}%</strong>`, 'i-clock'),
        renderChip(`拖延率 <strong>${analysis.overview.delayRate || 0}%</strong>`, 'i-trend'),
        renderChip(`最稳时段 <strong>${esc(analysis.profile.bestWindow)}</strong>`, 'i-target')
      ],
      actions: `
        <button class="btn btn-outline btn-sm" type="button" data-action="export-data">${icon('i-download')} 导出给插件</button>
        <button class="btn btn-dark btn-sm" type="button" data-action="import-data">${icon('i-upload')} 导入插件结果</button>
      `
    });

    return `
      <section class="view page goal-page">
        ${header}
        <div class="goal-layout">
          <aside class="goal-sidebar">
            <section class="panel goal-form-panel">
              <div class="panel-heading">
                <div>
                  <span class="eyebrow-sm">NEW FORECAST</span>
                  <h2>${isNew ? '定义一个新目标' : '调整当前目标'}</h2>
                  <p>${isNew ? '填写终点和可投入时间，系统会结合历史画像推演。' : '修改参数后会重新生成阶段计划。'}</p>
                </div>
                ${isNew ? '' : `<button class="text-button" type="button" data-action="new-goal">${icon('i-plus')} 新建</button>`}
              </div>
              <form id="goal-form" class="goal-form" novalidate>
                <div class="field-group">
                  <label class="form-label" for="goal-title">目标名称 <span class="required">*</span></label>
                  <input class="input" id="goal-title" name="title" type="text" required value="${esc(formData.title || '')}" placeholder="例如：传播学期末复习 / 课程项目交付">
                </div>
                <div class="goal-form-two">
                  <div class="field-group">
                    <label class="form-label" for="goal-type">目标类型</label>
                    <select class="select" id="goal-type" name="type">${typeOptions}</select>
                  </div>
                  <div class="field-group">
                    <label class="form-label" for="goal-scope">规模</label>
                    <select class="select" id="goal-scope" name="scope">${scopeOptions}</select>
                  </div>
                </div>
                <div class="field-group">
                  <label class="form-label" for="goal-deadline">目标截止日 <span class="required">*</span></label>
                  <input class="input" id="goal-deadline" name="deadline" type="date" required min="${dateMin}" value="${esc(deadlineValue)}">
                </div>
                <div class="goal-form-two">
                  <div class="field-group">
                    <label class="form-label" for="goal-weekly-hours">每周可投入</label>
                    <div class="input-with-suffix">
                      <input class="input" id="goal-weekly-hours" name="weeklyHours" type="number" min="1" max="60" step="0.5" value="${esc(formData.weeklyHours || 6)}">
                      <span class="input-suffix">小时</span>
                    </div>
                  </div>
                  <div class="field-group">
                    <label class="form-label" for="goal-progress">当前进度</label>
                    <div class="input-with-suffix">
                      <input class="input" id="goal-progress" name="currentProgress" type="number" min="0" max="95" step="5" value="${esc(formData.currentProgress || 0)}">
                      <span class="input-suffix">%</span>
                    </div>
                  </div>
                </div>
                <div class="field-group">
                  <label class="form-label" for="goal-notes">目标说明 / 约束 <span class="optional">可选</span></label>
                  <textarea class="textarea" id="goal-notes" name="notes" rows="3" placeholder="例如：目标 85 分，至少完成两次模拟；每周三和周五晚上不能学习。">${esc(formData.notes || '')}</textarea>
                </div>
                <button class="btn btn-accent btn-block" type="submit">${icon('i-compass')} ${isNew ? '预测并生成阶段计划' : '重新预测并更新计划'}</button>
                <div class="goal-form-note">${icon('i-info')} 预测会把历史耗时偏差与拖延率折算进来，不是单纯按理想工时计算。</div>
              </form>
            </section>

            <section class="panel goal-saved-panel">
              <div class="panel-heading">
                <div>
                  <h3>已保存目标</h3>
                  <p>${state.goals.length} 个目标 · 点击切换预测</p>
                </div>
              </div>
              <div class="goal-saved-list">
                ${state.goals.length ? state.goals.map((goal) => {
                  const meta = GOAL_TYPE_META[goal.type] || GOAL_TYPE_META.general;
                  const deadlineDate = new Date(goal.deadline);
                  const days = Math.max(0, diffDays(now, deadlineDate));
                  return `
                    <div class="goal-saved-item ${goal.id === activeGoal?.id && !ui.goalFormNew ? 'is-active' : ''}">
                      <button class="goal-saved-main" type="button" data-action="select-goal" data-id="${esc(goal.id)}">
                        <span class="goal-saved-icon">${icon(meta.icon)}</span>
                        <span class="goal-saved-copy">
                          <strong>${esc(goal.title)}</strong>
                          <small>${meta.label} · ${days} 天后 · 每周 ${goal.weeklyHours}h</small>
                        </span>
                      </button>
                      <button class="goal-saved-delete" type="button" data-action="delete-goal" data-id="${esc(goal.id)}" aria-label="删除目标" title="删除目标">${icon('i-trash')}</button>
                    </div>
                  `;
                }).join('') : '<div class="goal-empty-inline">还没有保存的目标。</div>'}
              </div>
            </section>

            ${renderBehaviorPluginCallout('goal_prediction')}
          </aside>

          <div class="goal-main">
            ${forecast ? renderGoalForecast(forecast, analysis, activeGoal) : `
              <div class="panel goal-empty-state">
                <div class="empty-icon">${icon('i-compass')}</div>
                <h2>先定义一个值得预测的目标</h2>
                <p>左侧填写目标类型、截止日和每周可投入时间，系统会结合你的历史行为给出可行性、时间缺口和阶段路线。</p>
              </div>
            `}
          </div>
        </div>
      </section>
    `;
  }

  function renderGoalForecast(forecast, analysis, goal) {
    const tone = forecast.feasibilityLevel;
    const toneLabel = tone === 'safe' ? '从容' : tone === 'tense' ? '偏紧' : '高风险';
    const toneCopy = tone === 'safe' ? '时间覆盖足够' : tone === 'tense' ? '可完成，但要守住节奏' : '预计存在明显时间缺口';
    const gapTone = forecast.gapHours >= 0 ? 'safe' : 'danger';
    const gaugeColor = tone === 'safe' ? 'var(--safe-bright)' : tone === 'tense' ? 'var(--warn-bright)' : 'var(--danger-bright)';
    const typeMeta = GOAL_TYPE_META[goal.type] || GOAL_TYPE_META.general;
    return `
      <section class="goal-result">
        <div class="goal-result-head">
          <div>
            <div class="goal-result-eyebrow">${icon(typeMeta.icon)} ${typeMeta.label} · ${GOAL_SCOPE_META[goal.scope]?.label || '中等规模'} · ${forecast.weeks} 周</div>
            <h2>${esc(goal.title)}</h2>
            <p>截止 ${formatDateCN(new Date(goal.deadline), true)} · 当前进度 ${Math.round(goal.currentProgress || 0)}% · 基于最近 ${analysis.totalRecords} 条行为记录</p>
          </div>
          <div class="goal-result-actions">
            <button class="icon-btn" type="button" data-action="export-data" aria-label="导出全部数据" title="导出全部数据">${icon('i-download')}</button>
            <button class="icon-btn" type="button" data-action="new-goal" aria-label="新建目标" title="新建目标">${icon('i-plus')}</button>
          </div>
        </div>

        <div class="goal-feasibility-card tone-${tone}">
          <div class="goal-feasibility-gauge" style="--score:${forecast.feasibilityScore};--gauge:${gaugeColor}">
            <div><strong>${forecast.feasibilityScore}</strong><span>/ 100</span></div>
          </div>
          <div class="goal-feasibility-copy">
            <span class="eyebrow-sm">FEASIBILITY FORECAST</span>
            <h3>${toneLabel}：${toneCopy}</h3>
            <p>按每周 ${goal.weeklyHours} 小时投入，目标需要约 <strong>${forecast.requiredHours} 小时</strong>；扣除现有任务占用后，可用约 <strong>${forecast.availableHours} 小时</strong>。</p>
            <div class="goal-feasibility-tags">
              ${renderPressureBadge(tone, toneLabel)}
              <span class="badge neutral">难度 ${forecast.difficultyScore}/5 · ${forecast.difficultyLabel}</span>
              <span class="badge neutral">历史系数 ${Math.round(forecast.personalRatio * 100)}%</span>
            </div>
          </div>
          <div class="goal-feasibility-metrics">
            <div><span>预计总投入</span><strong>${forecast.requiredHours}<small>h</small></strong></div>
            <div><span>有效可用</span><strong>${forecast.availableHours}<small>h</small></strong></div>
            <div><span>时间缺口</span><strong class="${forecast.gapHours < 0 ? 'tone-danger' : 'tone-safe'}">${forecast.gapHours > 0 ? '+' : ''}${forecast.gapHours}<small>h</small></strong></div>
          </div>
        </div>

        <div class="goal-supply-card">
          <div class="goal-supply-head">
            <span>${icon('i-chart')} 需求 vs 可用时间</span>
            <strong>${forecast.gapHours >= 0 ? `还剩 ${Math.abs(forecast.gapHours)}h 余量` : `缺 ${Math.abs(forecast.gapHours)}h`}</strong>
          </div>
          <div class="goal-supply-row">
            <span>需求</span>
            <div class="goal-supply-track"><i class="need" style="width:${clamp((forecast.requiredHours / Math.max(forecast.requiredHours, forecast.availableHours)) * 100, 4, 100)}%"></i></div>
            <strong>${forecast.requiredHours}h</strong>
          </div>
          <div class="goal-supply-row">
            <span>可用</span>
            <div class="goal-supply-track"><i class="have" style="width:${clamp((forecast.availableHours / Math.max(forecast.requiredHours, forecast.availableHours)) * 100, 4, 100)}%"></i></div>
            <strong>${forecast.availableHours}h</strong>
          </div>
          <p>${icon('i-info')} 现有任务在目标截止前还有约 ${forecast.activeWorkloadHours} 小时，预测已预留 ${forecast.workloadReserve} 小时缓冲。</p>
        </div>

        <div class="goal-body-grid">
          <section class="panel goal-phases-panel">
            <div class="panel-heading">
              <div>
                <span class="eyebrow-sm">PHASED ROADMAP</span>
                <h2>阶段路线图</h2>
                <p>避开“最后一周才开始”，把不确定性摊到每个阶段。</p>
              </div>
              <span class="badge ${forecast.phasePlan.some((phase) => phase.level === 'danger') ? 'danger' : forecast.phasePlan.some((phase) => phase.level === 'tense') ? 'tense' : 'safe'}">${forecast.phasePlan.length} 个阶段</span>
            </div>
            <div class="goal-phase-timeline">
              ${forecast.phasePlan.map((phase) => `
                <article class="goal-phase ${phase.level}">
                  <div class="goal-phase-marker"><span>${pad2(phase.index)}</span><i></i></div>
                  <div class="goal-phase-card">
                    <div class="goal-phase-head">
                      <div>
                        <h3>${esc(phase.title)}</h3>
                        <p>${esc(phase.focus)}</p>
                      </div>
                      <span class="goal-phase-hours">${phase.hours}h</span>
                    </div>
                    <div class="goal-phase-meta">
                      <span>${formatDateShort(new Date(phase.startDate))} – ${formatDateShort(new Date(phase.endDate))}</span>
                      <span>周均 ${phase.weeklyHours}h</span>
                      ${phase.overCapacity ? `<span class="badge danger">超出周投入</span>` : `<span class="badge safe">可承载</span>`}
                    </div>
                    <div class="goal-phase-actions">
                      ${phase.actions.map((action) => `<span>${icon('i-check')} ${esc(action)}</span>`).join('')}
                    </div>
                    <div class="goal-phase-deliverable">${icon('i-flag')} 交付：${esc(phase.deliverable)}</div>
                  </div>
                </article>
              `).join('')}
            </div>
          </section>

          <aside class="goal-side-result">
            <section class="panel goal-bottleneck-panel">
              <div class="panel-heading">
                <div>
                  <span class="eyebrow-sm">BOTTLENECKS</span>
                  <h2>最可能卡住的地方</h2>
                </div>
              </div>
              <div class="goal-bottleneck-list">
                ${forecast.bottlenecks.map((item) => `
                  <div class="goal-bottleneck ${item.tone}">
                    <span class="goal-bottleneck-dot"></span>
                    <div><strong>${esc(item.title)}</strong><p>${esc(item.detail)}</p></div>
                  </div>
                `).join('')}
              </div>
            </section>
            <section class="panel goal-recommendation-panel">
              <div class="panel-heading">
                <div>
                  <span class="eyebrow-sm">NEXT ACTIONS</span>
                  <h2>建议这样开始</h2>
                </div>
              </div>
              <ol class="goal-recommendations">
                ${forecast.recommendations.map((item, index) => `<li><span>${pad2(index + 1)}</span><p>${esc(item)}</p></li>`).join('')}
              </ol>
            </section>
            <section class="goal-basis-card">
              <div class="goal-basis-head"><span>${icon('i-brain')} 预测依据</span><span class="badge neutral">可信度 ${forecast.basis.confidence === 'high' ? '高' : forecast.basis.confidence === 'medium' ? '中' : '低'}</span></div>
              <div><span>同类历史样本</span><strong>${forecast.basis.matchingTypeRecords} 条</strong></div>
              <div><span>同类耗时偏差</span><strong>${forecast.basis.typeDeviationPct == null ? '样本不足' : `${forecast.basis.typeDeviationPct > 0 ? '+' : ''}${forecast.basis.typeDeviationPct}%`}</strong></div>
              <div><span>最稳 / 最险时段</span><strong>${esc(forecast.basis.bestWindow)} / ${esc(forecast.basis.worstWindow)}</strong></div>
            </section>
            <button class="text-button goal-delete-button" type="button" data-action="delete-goal" data-id="${esc(goal.id)}">${icon('i-trash')} 删除这个目标</button>
          </aside>
        </div>
      </section>
    `;
  }

  function handleGoalFormSubmit(form) {
    if (!form) return;
    const titleInput = $('#goal-title', form);
    const typeInput = $('#goal-type', form);
    const scopeInput = $('#goal-scope', form);
    const deadlineInput = $('#goal-deadline', form);
    const weeklyInput = $('#goal-weekly-hours', form);
    const progressInput = $('#goal-progress', form);
    const notesInput = $('#goal-notes', form);
    if (!titleInput || !deadlineInput) return;
    const title = titleInput.value.trim();
    const deadlineValue = deadlineInput.value;
    const deadline = deadlineValue ? new Date(`${deadlineValue}T23:59:00`) : null;
    const weeklyHours = clamp(safeNumber(weeklyInput?.value, 6), 1, 60);
    const progress = clamp(safeNumber(progressInput?.value, 0), 0, 95);
    const validTitle = title.length >= 2;
    const validDeadline = deadline && !Number.isNaN(deadline.getTime()) && deadline > new Date();
    titleInput.setAttribute('aria-invalid', validTitle ? 'false' : 'true');
    deadlineInput.setAttribute('aria-invalid', validDeadline ? 'false' : 'true');
    if (!validTitle || !validDeadline) {
      toast(!validTitle ? '目标名称至少需要 2 个字。' : '截止日期需要设置在未来。', 'warn');
      return;
    }
    const fields = {
      title,
      type: GOAL_TYPE_META[typeInput?.value] ? typeInput.value : 'general',
      scope: GOAL_SCOPE_META[scopeInput?.value] ? scopeInput.value : 'medium',
      deadline: deadline.toISOString(),
      weeklyHours,
      currentProgress: progress,
      notes: notesInput?.value.trim() || ''
    };
    const existing = !ui.goalFormNew ? getActiveGoal() : null;
    let activeId;
    if (existing) {
      Object.assign(existing, fields);
      activeId = existing.id;
    } else {
      const goal = {
        id: uid('goal'),
        ...fields,
        createdAt: new Date().toISOString()
      };
      state.goals.unshift(goal);
      activeId = goal.id;
    }
    ui.activeGoalId = activeId;
    ui.goalFormNew = false;
    saveState();
    renderApp();
    window.setTimeout(() => {
      const result = $('.goal-result');
      if (result) result.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 100);
    toast(existing ? '目标参数已更新，阶段计划已重新推演。' : '目标已加入预测队列，阶段计划生成完成。', 'success');
  }

  /* ======================================================================
     5.8 学习社区：匿名身份、监督小组、打卡与评论
     ====================================================================== */
  const COMMUNITY_TOKEN_KEY = 'ddl_community_session_v1';
  const COMMUNITY_API_KEY = 'ddl_community_api_base';
  const COMMUNITY_AVATARS = ['🌱', '📚', '🧠', '☕', '🪐', '🎯', '🐧', '🍀', '🌙', '🔥', '🧩', '🐳', '🎧', '🪴', '✨', '🧭'];
  const COMMUNITY_TYPES = {
    exam: { label: '考试复习', icon: 'i-book', tone: 'exam' },
    project: { label: '项目交付', icon: 'i-layers', tone: 'project' },
    paper: { label: '论文 / 报告', icon: 'i-file', tone: 'paper' },
    presentation: { label: '展示 / 汇报', icon: 'i-grid', tone: 'presentation' },
    general: { label: '其他计划', icon: 'i-flag', tone: 'general' }
  };
  const COMMUNITY_FREQUENCIES = {
    daily: '每天',
    every2days: '每两天',
    weekly: '每周'
  };

  function getCommunityApiBase() {
    try {
      const custom = localStorage.getItem(COMMUNITY_API_KEY);
      if (custom) return custom.replace(/\/+$/, '');
    } catch (error) { /* ignore */ }
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      return `${window.location.origin}/api/community`;
    }
    return '';
  }

  function getCommunityApiHelp() {
    return '在项目根目录运行 `node community-server/server.mjs`，然后访问终端里的 8787 端口；Docker 部署请见 README。';
  }

  function hydrateCommunitySession() {
    try {
      const raw = localStorage.getItem(COMMUNITY_TOKEN_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data && data.token && data.user) {
        community.token = data.token;
        community.user = data.user;
      }
    } catch (error) {
      try { localStorage.removeItem(COMMUNITY_TOKEN_KEY); } catch (e) { /* ignore */ }
    }
  }

  function saveCommunitySession(token, user) {
    community.token = token;
    community.user = user;
    try {
      localStorage.setItem(COMMUNITY_TOKEN_KEY, JSON.stringify({ token, user }));
    } catch (error) { /* ignore */ }
  }

  function clearCommunitySession() {
    community.token = '';
    community.user = null;
    community.me = null;
    community.mine = { created: [], joined: [], pending: [] };
    community.activity = [];
    community.currentPost = null;
    community.feed = community.feed.map((post) => ({
      ...post,
      isMember: false,
      isAuthor: false,
      cheered: false,
      myCheckedInToday: false,
      myStreak: 0
    }));
    try { localStorage.removeItem(COMMUNITY_TOKEN_KEY); } catch (error) { /* ignore */ }
  }

  async function communityFetch(path, { method = 'GET', body = null, timeout = 14000 } = {}) {
    const base = getCommunityApiBase();
    if (!base) {
      const error = new Error('社区服务未连接');
      error.offline = true;
      throw error;
    }
    if (typeof window.fetch !== 'function') {
      const error = new Error('当前浏览器不支持社区请求。');
      error.offline = true;
      throw error;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeout);
    try {
      const headers = { Accept: 'application/json' };
      if (community.token) headers.Authorization = `Bearer ${community.token}`;
      if (body) headers['Content-Type'] = 'application/json';
      const response = await window.fetch(`${base}${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal
      });
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        const error = new Error('社区服务未连接');
        error.offline = true;
        throw error;
      }
      let data = null;
      try { data = await response.json(); } catch (error) { data = null; }
      if (!response.ok) {
        const error = new Error(data?.error?.message || `社区请求失败（${response.status}）。`);
        error.status = response.status;
        error.code = data?.error?.code;
        throw error;
      }
      return data || {};
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('社区响应超时，请稍后再试。');
      if (error.name === 'TypeError' || error instanceof TypeError) error.offline = true;
      throw error;
    } finally {
      window.clearTimeout(timer);
    }
  }

  function communityErrorText(error) {
    if (error?.offline) return '社区服务未连接，本地任务数据不受影响。';
    if (error?.status === 401) return '社区登录已过期，请重新登录。';
    return error?.message || '社区操作失败，请稍后再试。';
  }

  function communityToastError(error) {
    if (error?.status === 401) {
      clearCommunitySession();
      updateChrome();
      if (ui.view === 'community') renderApp();
    }
    if (error?.offline) {
      community.status = 'offline';
      community.error = communityErrorText(error);
      if (ui.view === 'community') renderApp();
    }
    toast(communityErrorText(error), 'warn', 5200);
  }

  async function ensureCommunityLoaded(force = false, { silent = false } = {}) {
    if (!getCommunityApiBase()) {
      community.status = 'offline';
      community.error = getCommunityApiHelp();
      if (!silent && ui.view === 'community') renderApp();
      return;
    }
    if (community.loadingPromise) {
      if (!force) return community.loadingPromise;
      // Mutations call force refresh. Wait for the in-flight snapshot first,
      // then fetch a newer one instead of returning stale data.
      try { await community.loadingPromise; } catch (error) { /* the next load sets the visible error */ }
    }
    if (!force && community.status === 'ready' && community.lastLoadedAt && Date.now() - community.lastLoadedAt < 15000) return;
    if (!silent) {
      community.status = community.feed.length ? 'ready' : 'loading';
      community.refreshing = Boolean(community.feed.length);
      community.error = '';
      if (ui.view === 'community') renderApp();
    }

    const task = (async () => {
      try {
        const feedData = await communityFetch(`/posts?limit=40&sort=${community.sort}`);
        community.feed = Array.isArray(feedData.posts) ? feedData.posts : [];
        community.stats = feedData.stats || community.stats;
        let meData = null;
        if (community.token) {
          try {
            meData = await communityFetch('/me');
          } catch (error) {
            if (error.status === 401) {
              clearCommunitySession();
              if (!silent) toast('社区登录已过期，请重新登录。', 'warn');
            } else if (!error.offline) {
              throw error;
            }
          }
        }
        if (meData?.user) {
          community.me = meData;
          community.user = meData.user;
          community.mine.pending = Array.isArray(meData.pending) ? meData.pending : [];
          const [mineResult, activityResult] = await Promise.allSettled([
            communityFetch('/mine'),
            communityFetch('/activity')
          ]);
          if (mineResult.status === 'fulfilled') {
            community.mine = {
              created: mineResult.value.created || [],
              joined: mineResult.value.joined || [],
              pending: mineResult.value.pending || community.mine.pending
            };
          }
          community.activity = activityResult.status === 'fulfilled' ? (activityResult.value.items || []) : [];
          try {
            localStorage.setItem(COMMUNITY_TOKEN_KEY, JSON.stringify({ token: community.token, user: community.user }));
          } catch (error) { /* ignore */ }
        } else {
          community.me = null;
          if (!community.token) {
            community.mine = { created: [], joined: [], pending: [] };
            community.activity = [];
          }
        }
        community.status = 'ready';
        community.error = '';
        community.lastLoadedAt = Date.now();
      } catch (error) {
        if (!silent) {
          community.status = error.offline ? 'offline' : 'error';
          community.error = error.offline ? getCommunityApiHelp() : communityErrorText(error);
        }
      } finally {
        community.refreshing = false;
        community.loadingPromise = null;
        if (!silent && ui.view === 'community') renderApp();
        updateChrome();
      }
    })();

    community.loadingPromise = task;
    await task;
  }

  async function loadCommunityBadge() {
    if (!community.token || !getCommunityApiBase()) return;
    try {
      const data = await communityFetch('/me');
      community.me = data;
      community.user = data.user;
      community.mine.pending = data.pending || [];
      updateChrome();
    } catch (error) {
      if (error.status === 401) {
        clearCommunitySession();
        updateChrome();
      }
    }
  }

  function communityTypeMeta(type) {
    return COMMUNITY_TYPES[type] || COMMUNITY_TYPES.general;
  }

  function communityAvatarTone(userOrId) {
    const text = typeof userOrId === 'string' ? userOrId : (userOrId?.id || userOrId?.nickname || 'x');
    let hash = 0;
    for (let index = 0; index < text.length; index += 1) hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
    return `avatar-tone-${hash % 6}`;
  }

  function communityAvatar(user, size = '') {
    const safeUser = user || { nickname: '匿名同学', avatar: '🌱', id: 'anonymous' };
    return `<span class="community-avatar ${size} ${communityAvatarTone(safeUser)}" title="${esc(safeUser.nickname || '匿名同学')}" aria-hidden="true">${esc(safeUser.avatar || '🌱')}</span>`;
  }

  function communityText(value) {
    return esc(value || '').replace(/\n/g, '<br>');
  }

  function communityExcerpt(value, max = 150) {
    const text = String(value || '');
    return `${esc(text.slice(0, max))}${text.length > max ? '…' : ''}`.replace(/\n/g, '<br>');
  }

  function communityTime(value) {
    if (!value) return '刚刚';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const diff = Date.now() - date.getTime();
    if (diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return `${Math.max(1, Math.floor(diff / 60000))} 分钟前`;
    if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)} 小时前`;
    if (diff < 48 * 60 * 60 * 1000) return '昨天';
    return formatDateShort(date);
  }

  function communityDeadline(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return { text: '日期未定', tone: 'neutral', days: 0, date };
    const days = diffDays(new Date(), date);
    const tone = date < new Date() ? 'danger' : days <= 3 ? 'warn' : days <= 7 ? 'tense' : 'safe';
    return {
      text: date < new Date() ? '已到期' : days === 0 ? '就是今天' : `还剩 ${days} 天`,
      tone,
      days,
      date
    };
  }

  function communityFilteredFeed() {
    let posts = [...community.feed];
    if (community.filter !== 'all') posts = posts.filter((post) => post.type === community.filter);
    if (community.sort === 'trending') {
      posts.sort((a, b) => {
        const score = (post) => (post.cheerCount || 0) * 2 + (post.commentCount || 0) * 3 + (post.todayCheckinCount || 0) * 4;
        return score(b) - score(a) || new Date(b.createdAt) - new Date(a.createdAt);
      });
    } else {
      posts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }
    return posts;
  }

  function communityPendingCount() {
    return community.user ? (community.mine.pending?.length || community.me?.pending?.length || 0) : 0;
  }

  function communityMilestonesPreview(post) {
    const milestones = Array.isArray(post.milestones) ? post.milestones : [];
    if (!milestones.length) return '';
    return `
      <div class="community-plan-steps">
        ${milestones.slice(0, 3).map((milestone, index) => `
          <div><span>${pad2(index + 1)}</span><p>${esc(milestone.title)}</p></div>
        `).join('')}
        ${milestones.length > 3 ? `<small>还有 ${milestones.length - 3} 个阶段</small>` : ''}
      </div>
    `;
  }

  function communityAvatarStack(members, max = 5) {
    const list = Array.isArray(members) ? members : [];
    return `
      <span class="community-avatar-stack">
        ${list.slice(0, max).map((member) => communityAvatar(member, 'is-sm')).join('')}
        ${list.length > max ? `<span class="community-avatar-more">+${list.length - max}</span>` : ''}
      </span>
    `;
  }

  function communityTypeBadge(type) {
    const meta = communityTypeMeta(type);
    return `<span class="community-type-badge ${meta.tone}">${icon(meta.icon)} ${meta.label}</span>`;
  }

  function renderCommunityPostCard(post) {
    const author = post.author || { nickname: '匿名同学', avatar: '🌱' };
    const deadline = communityDeadline(post.deadline);
    const checked = Boolean(post.myCheckedInToday);
    const members = post.members || [];
    const latest = post.latestCheckin;
    return `
      <article class="community-post-card" data-community-post="${esc(post.id)}">
        <header class="community-post-head">
          <div class="community-author">
            ${communityAvatar(author)}
            <div>
              <strong>${esc(author.nickname)} ${post.isDemo ? '<span class="community-demo-badge">示例</span>' : ''}</strong>
              <span>${esc(author.focus || '正在寻找同路人')} · ${communityTime(post.createdAt)}</span>
            </div>
          </div>
          <div class="community-post-badges">
            ${communityTypeBadge(post.type)}
            ${post.isMember ? `<span class="community-membership-badge">${post.isAuthor ? '我发起的' : '监督中'}</span>` : ''}
          </div>
        </header>
        <div class="community-post-body">
          <button class="community-post-title" type="button" data-action="community-open-post" data-post-id="${esc(post.id)}">${esc(post.title)}</button>
          <p class="community-post-goal">${esc(post.goal)}</p>
          <p class="community-post-desc">${communityExcerpt(post.description, 170)}</p>
          <div class="community-post-meta">
            <span class="${deadline.tone}">${icon('i-calendar')} ${deadline.text}</span>
            <span>${icon('i-refresh')} ${COMMUNITY_FREQUENCIES[post.checkInFrequency] || '每天'}打卡</span>
            <span>${icon('i-users')} ${post.memberCount} 人监督</span>
          </div>
          ${(post.tags || []).length ? `<div class="community-tags">${post.tags.map((tag) => `<span>#${esc(tag)}</span>`).join('')}</div>` : ''}
          ${communityMilestonesPreview(post)}
          ${latest ? `
            <div class="community-latest-checkin">
              ${communityAvatar(latest.user, 'is-sm')}
              <p><strong>${esc(latest.user?.nickname || '同学')}</strong> 今天打卡：${esc(latest.note)}</p>
              <span>${latest.progress}%</span>
            </div>
          ` : ''}
        </div>
        <footer class="community-post-foot">
          <div class="community-group">
            ${communityAvatarStack(members)}
            <span>${post.todayCheckinCount || 0} 人今天已打卡</span>
          </div>
          <div class="community-actions">
            <button type="button" class="community-action ${post.cheered ? 'is-active' : ''}" data-action="community-cheer" data-post-id="${esc(post.id)}" aria-label="给这个计划加油">
              ${icon('i-heart')} <span>${post.cheerCount || 0}</span>
            </button>
            <button type="button" class="community-action" data-action="community-open-post" data-post-id="${esc(post.id)}">
              ${icon('i-send')} <span>${post.commentCount || 0}</span>
            </button>
            ${post.isAuthor ? '<span class="community-owner-tag">发起人</span>' : `
              <button type="button" class="community-action ${post.isMember ? 'is-active' : ''}" data-action="community-join" data-post-id="${esc(post.id)}">
                ${icon('i-users')} ${post.isMember ? '退出监督' : '加入监督'}
              </button>
            `}
            ${post.isMember ? (checked
              ? `<span class="community-checked-tag">${icon('i-check')} 今日已打卡</span>`
              : `<button type="button" class="community-action community-action-primary" data-action="community-checkin" data-post-id="${esc(post.id)}">${icon('i-check')} 打卡</button>`)
              : ''}
          </div>
        </footer>
      </article>
    `;
  }

  function renderCommunitySidebar() {
    const user = community.user;
    const activeGoal = (state.goals || [])[0] || null;
    const pending = community.mine.pending || [];
    return `
      <aside class="community-sidebar">
        ${user ? `
          <section class="community-me-card">
            <div class="community-me-head">
              ${communityAvatar(user, 'is-lg')}
              <div><strong>${esc(user.nickname)}</strong><span>${esc(user.focus || '正在寻找同路人')}</span></div>
            </div>
            ${user.bio ? `<p class="community-me-bio">${esc(user.bio)}</p>` : ''}
            <div class="community-me-stats">
              <div><strong>${community.me?.stats?.myPlans ?? 0}</strong><span>发起计划</span></div>
              <div><strong>${community.me?.stats?.supervising ?? 0}</strong><span>监督中</span></div>
              <div><strong>${community.me?.stats?.currentStreak ?? 0}</strong><span>连续打卡</span></div>
            </div>
            <div class="community-me-actions">
              <button class="btn btn-dark btn-sm" type="button" data-action="community-open-compose">${icon('i-plus')} 发布计划</button>
              <button class="btn btn-quiet btn-sm" type="button" data-action="community-invite">${icon('i-users')} 邀请</button>
            </div>
            <button class="community-logout" type="button" data-action="community-logout">退出社区</button>
          </section>
          ${pending.length ? `
            <section class="community-pending-card">
              <div class="community-side-title"><span>${icon('i-alert')} 今日待打卡</span><b>${pending.length}</b></div>
              ${pending.slice(0, 4).map((item) => `
                <div class="community-pending-row">
                  <span>${esc(item.title)}</span>
                  <button type="button" data-action="community-checkin" data-post-id="${esc(item.id)}">打卡</button>
                </div>
              `).join('')}
            </section>
          ` : ''}
        ` : `
          <section class="community-guest-card">
            <span class="community-guest-icon">${icon('i-users')}</span>
            <h3>把计划说出口，</h3>
            <h3><em>就更容易做到。</em></h3>
            <p>创建一个匿名社区身份，发布学习计划，加入监督小组。你不需要公开真实姓名。</p>
            <button class="btn btn-accent btn-sm btn-block" type="button" data-action="community-open-auth" data-mode="register">创建社区身份</button>
            <button class="text-button" type="button" data-action="community-open-auth" data-mode="login">已有身份，去登录</button>
          </section>
        `}
        ${activeGoal ? `
          <section class="community-goal-bridge">
            <span class="eyebrow-sm">FROM YOUR GOAL</span>
            <strong>${esc(activeGoal.title)}</strong>
            <p>把这个目标变成公开监督计划，自动带入阶段和截止日。</p>
            <button class="btn btn-outline btn-sm btn-block" type="button" data-action="community-open-compose">${icon('i-compass')} 发布到社区</button>
          </section>
        ` : ''}
        <section class="community-rules-card">
          <div class="community-side-title"><span>${icon('i-lock')} 社区公约</span></div>
          <p>只发布自己的真实计划，不冒充、不贬低。</p>
          <p>可以催进度，但不羞辱、不攻击。</p>
          <p>公开内容会显示昵称和头像；不要填写真实姓名、学号或联系方式。</p>
          <p>发现不当内容，使用计划详情里的举报。3 人举报会自动隐藏。</p>
        </section>
        <div class="community-service-status">
          <span class="status-dot ${community.status === 'ready' ? 'safe' : 'tense'}"></span>
          <span>${community.status === 'ready' ? '社区服务已连接' : community.status === 'offline' ? '社区服务未连接' : '正在连接社区'}</span>
        </div>
      </aside>
    `;
  }

  function renderCommunityPostModal(post) {
    const author = post.author || { nickname: '匿名同学', avatar: '🌱' };
    const deadline = communityDeadline(post.deadline);
    const members = post.members || [];
    const checkins = post.checkins || [];
    const comments = post.comments || [];
    const canComment = Boolean(community.user);
    const checked = Boolean(post.myCheckedInToday);
    openModal({
      eyebrow: 'COMMUNITY PLAN · 社区监督计划',
      title: esc(post.title),
      subtitle: `由 ${esc(author.nickname)} 发起 · ${esc(communityTypeMeta(post.type).label)} · ${post.memberCount} 人正在监督`,
      size: 'modal-wide',
      content: `
        <div class="community-post-detail">
          <div class="community-detail-author">
            ${communityAvatar(author, 'is-lg')}
            <div><strong>${esc(author.nickname)} ${post.isDemo ? '<span class="community-demo-badge">示例</span>' : ''}</strong><span>${esc(author.focus || '正在寻找同路人')} · ${communityTime(post.createdAt)}</span></div>
            <span class="community-detail-deadline ${deadline.tone}">${icon('i-calendar')} ${deadline.text}</span>
          </div>
          <p class="community-detail-goal">${esc(post.goal)}</p>
          <p class="community-detail-desc">${communityText(post.description)}</p>
          <div class="community-detail-meta">
            <span>${icon('i-refresh')} ${COMMUNITY_FREQUENCIES[post.checkInFrequency] || '每天'}打卡</span>
            <span>${icon('i-users')} ${post.memberCount} 人监督</span>
            <span>${icon('i-heart')} ${post.cheerCount} 次加油</span>
            <span>${icon('i-calendar')} ${formatDateCN(new Date(post.deadline), true)}</span>
          </div>
          ${(post.tags || []).length ? `<div class="community-tags">${post.tags.map((tag) => `<span>#${esc(tag)}</span>`).join('')}</div>` : ''}
          <section class="community-detail-section">
            <div class="community-detail-section-title"><span>阶段计划</span><small>${post.milestones.length} 个阶段</small></div>
            <div class="community-milestone-list">
              ${post.milestones.map((milestone, index) => `
                <div><span>${pad2(index + 1)}</span><p>${esc(milestone.title)}</p>${milestone.dueDate ? `<small>${formatDateShort(new Date(milestone.dueDate))}</small>` : ''}</div>
              `).join('')}
            </div>
          </section>
          <section class="community-detail-section">
            <div class="community-detail-section-title"><span>${icon('i-users')} 监督小组</span><small>${post.todayCheckinCount} / ${post.memberCount} 人今天已打卡</small></div>
            <div class="community-member-row">
              ${communityAvatarStack(members, 8)}
              <span>${members.map((member) => esc(member.nickname)).join('、')}</span>
            </div>
            ${checkins.length ? `
              <div class="community-checkin-list">
                ${checkins.slice(0, 12).map((checkin) => `
                  <div class="community-checkin-item">
                    ${communityAvatar(checkin.user, 'is-sm')}
                    <div>
                      <div><strong>${esc(checkin.user?.nickname || '同学')}</strong><span>${communityTime(checkin.createdAt)} · ${checkin.progress}%</span></div>
                      <p>${esc(checkin.note)}</p>
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : `<div class="community-inline-empty">还没有人打卡。发起人可以先做第一个。</div>`}
          </section>
          <section class="community-detail-section">
            <div class="community-detail-section-title"><span>${icon('i-send')} 讨论</span><small>${post.commentCount} 条</small></div>
            ${comments.length ? `
              <div class="community-comment-list">
                ${comments.map((comment) => `
                  <div class="community-comment">
                    ${communityAvatar(comment.user, 'is-sm')}
                    <div><div><strong>${esc(comment.user?.nickname || '同学')}</strong><span>${communityTime(comment.createdAt)}</span></div><p>${esc(comment.content)}</p></div>
                  </div>
                `).join('')}
              </div>
            ` : `<div class="community-inline-empty">还没有讨论，说一句“我也在”。</div>`}
            ${canComment ? `
              <form class="community-comment-form" id="community-comment-form">
                <textarea class="textarea" id="community-comment-input" rows="2" maxlength="400" placeholder="给这个计划一点具体的回应或监督建议…"></textarea>
                <button class="btn btn-dark btn-sm" type="submit">发表</button>
              </form>
            ` : `
              <div class="community-login-inline">${icon('i-lock')} <button type="button" data-action="community-open-auth" data-mode="login">登录</button> 后参与评论与监督。</div>
            `}
          </section>
          <div class="community-detail-foot">
            <span>公开计划 · 请勿填写真实姓名、学号或联系方式</span>
            <button type="button" class="text-button" data-action="community-report" data-post-id="${esc(post.id)}">举报不当内容</button>
          </div>
        </div>
      `,
      footer: `
        <span class="modal-foot-note">${post.isDemo ? '这是示例计划，可加入体验监督流程。' : '监督是陪伴，不是替你完成计划。'}</span>
        ${community.user
          ? `<button class="btn btn-soft btn-sm" type="button" data-action="community-cheer" data-post-id="${esc(post.id)}">${icon('i-heart')} ${post.cheered ? '已加油' : '加油'} ${post.cheerCount || ''}</button>
             ${post.isAuthor ? '' : `<button class="btn btn-outline btn-sm" type="button" data-action="community-join" data-post-id="${esc(post.id)}">${post.isMember ? '退出监督' : '加入监督'}</button>`}
             ${post.isMember ? (checked ? `<span class="community-checked-tag">${icon('i-check')} 今日已打卡</span>` : `<button class="btn btn-accent btn-sm" type="button" data-action="community-checkin" data-post-id="${esc(post.id)}">${icon('i-check')} 今日打卡</button>`) : ''}
             <button class="btn btn-quiet btn-sm" type="button" data-action="close-modal">关闭</button>`
          : `<button class="btn btn-accent btn-sm" type="button" data-action="community-open-auth" data-mode="register">加入社区</button>
             <button class="btn btn-quiet btn-sm" type="button" data-action="close-modal">关闭</button>`}
      `,
      onMount: () => {
        const form = $('#community-comment-form');
        if (form) {
          form.addEventListener('submit', (event) => {
            event.preventDefault();
            submitCommunityComment(form);
          });
        }
      }
    });
  }

  async function openCommunityPost(postId) {
    if (!postId) return;
    try {
      const data = await communityFetch(`/posts/${encodeURIComponent(postId)}`);
      community.currentPost = data.post;
      renderCommunityPostModal(data.post);
    } catch (error) {
      communityToastError(error);
    }
  }

  function renderCommunityFeed() {
    const posts = communityFilteredFeed();
    return `
      <div class="community-filterbar">
        <div class="community-filter-chips">
          ${[['all', '全部'], ['exam', '考试'], ['project', '项目'], ['paper', '论文'], ['presentation', '展示'], ['general', '其他']].map(([key, label]) => `
            <button type="button" class="${community.filter === key ? 'is-active' : ''}" data-action="community-filter" data-filter="${key}">${label}</button>
          `).join('')}
        </div>
        <div class="community-sort-toggle">
          <button type="button" class="${community.sort === 'latest' ? 'is-active' : ''}" data-action="community-sort" data-sort="latest">最新</button>
          <button type="button" class="${community.sort === 'trending' ? 'is-active' : ''}" data-action="community-sort" data-sort="trending">最热</button>
        </div>
      </div>
      ${posts.length ? posts.map(renderCommunityPostCard).join('') : `
        <div class="community-empty">
          <span class="community-empty-icon">${icon('i-users')}</span>
          <h3>这个分类还没有计划</h3>
          <p>第一个把计划说出来的人，往往也最早找到同路人。</p>
          <button class="btn btn-dark btn-sm" type="button" data-action="community-open-compose">${icon('i-plus')} 发布第一个计划</button>
        </div>
      `}
    `;
  }

  function renderCommunityMine() {
    if (!community.user) {
      return `
        <div class="community-empty">
          <span class="community-empty-icon">${icon('i-lock')}</span>
          <h3>登录后才能看到监督中的计划</h3>
          <p>社区身份只需要一个昵称和口令，不需要手机号或真实姓名。</p>
          <button class="btn btn-accent btn-sm" type="button" data-action="community-open-auth" data-mode="register">创建社区身份</button>
        </div>
      `;
    }
    const created = community.mine.created || [];
    const joined = community.mine.joined || [];
    const pending = community.mine.pending || [];
    return `
      ${pending.length ? `
        <section class="community-pending-strip">
          <div><span class="eyebrow-sm">TODAY</span><h3>今天还有 ${pending.length} 个计划待打卡</h3></div>
          <div class="community-pending-actions">
            ${pending.slice(0, 3).map((item) => `<button type="button" class="btn btn-soft btn-sm" data-action="community-checkin" data-post-id="${esc(item.id)}">${esc(item.title)} → 打卡</button>`).join('')}
          </div>
        </section>
      ` : ''}
      <section class="community-mine-section">
        <div class="community-section-heading"><div><span class="eyebrow-sm">MY PLANS</span><h2>我发起的计划</h2></div><span>${created.length}</span></div>
        ${created.length ? created.map(renderCommunityPostCard).join('') : `<div class="community-inline-empty">还没有发起计划。把你的目标公开出来，会更容易开始。</div>`}
      </section>
      <section class="community-mine-section">
        <div class="community-section-heading"><div><span class="eyebrow-sm">SUPERVISING</span><h2>我正在监督</h2></div><span>${joined.length}</span></div>
        ${joined.length ? joined.map(renderCommunityPostCard).join('') : `<div class="community-inline-empty">还没有加入别人的监督小组。去广场找一个同路人。</div>`}
      </section>
    `;
  }

  function renderCommunityActivity() {
    if (!community.user) {
      return `
        <div class="community-empty">
          <span class="community-empty-icon">${icon('i-users')}</span>
          <h3>登录后查看同路人的动态</h3>
          <p>当你加入一个监督小组，组员的打卡和讨论会在这里出现。</p>
          <button class="btn btn-accent btn-sm" type="button" data-action="community-open-auth" data-mode="register">加入社区</button>
        </div>
      `;
    }
    const items = community.activity || [];
    return items.length ? `
      <div class="community-activity-list">
        ${items.map((item) => `
          <button class="community-activity-item" type="button" data-action="community-open-post" data-post-id="${esc(item.postId)}">
            ${communityAvatar(item.actor, 'is-sm')}
            <div>
              <p><strong>${esc(item.actor?.nickname || '同学')}</strong> ${item.type === 'checkin' ? '完成了一次打卡' : '参与了讨论'} · <span>${esc(item.postTitle)}</span></p>
              <small>${item.type === 'checkin' ? esc(item.note) : esc(item.note)}</small>
            </div>
            <time>${communityTime(item.createdAt)}</time>
          </button>
        `).join('')}
      </div>
    ` : `
      <div class="community-empty">
        <span class="community-empty-icon">${icon('i-refresh')}</span>
        <h3>暂时没有新的监督动态</h3>
        <p>加入一个计划后，组员的每日打卡与评论会出现在这里。</p>
      </div>
    `;
  }

  function renderCommunityReady() {
    const tabs = [
      ['plaza', '社区广场', community.feed.length],
      ['mine', '我的监督', (community.mine.created?.length || 0) + (community.mine.joined?.length || 0)],
      ['activity', '监督动态', community.activity.length]
    ];
    return `
      <div class="community-tabs">
        ${tabs.map(([key, label, count]) => `<button type="button" class="${community.tab === key ? 'is-active' : ''}" data-action="community-tab" data-tab="${key}">${label}<span>${count}</span></button>`).join('')}
      </div>
      ${!community.user ? `
        <div class="community-onboarding-banner">
          ${communityAvatar({ nickname: '新同学', avatar: '🌱', id: 'welcome' }, 'is-lg')}
          <div><strong>先浏览，还是直接加入？</strong><p>社区身份只需要昵称和口令。你可以先公开自己的学习计划，再邀请同路人组成监督小组。</p></div>
          <div><button class="btn btn-accent btn-sm" type="button" data-action="community-open-auth" data-mode="register">创建身份</button><button class="btn btn-quiet btn-sm" type="button" data-action="community-open-auth" data-mode="login">登录</button></div>
        </div>
      ` : ''}
      <div class="community-layout">
        <main class="community-main">
          ${community.tab === 'plaza' ? renderCommunityFeed() : community.tab === 'mine' ? renderCommunityMine() : renderCommunityActivity()}
        </main>
        ${renderCommunitySidebar()}
      </div>
    `;
  }

  function renderCommunitySkeleton() {
    return `
      <div class="community-skeleton">
        <div class="community-skeleton-line short"></div>
        <div class="community-skeleton-line"></div>
        <div class="community-skeleton-card"></div>
        <div class="community-skeleton-card"></div>
      </div>
    `;
  }

  function renderCommunityOffline() {
    return `
      <div class="community-offline-card">
        <span class="community-offline-icon">${icon('i-users')}</span>
        <span class="eyebrow-sm">COMMUNITY API</span>
        <h2>社区服务还没有连接</h2>
        <p>网页本身可以完全离线使用；社区需要旁边运行一个轻量服务。启动后，这里就可以发布计划、加入监督小组和每日打卡。</p>
        <div class="community-offline-command">
          <span>本地启动</span>
          <code>node community-server/server.mjs</code>
          <button type="button" data-action="community-copy-command">${icon('i-file')} 复制命令</button>
        </div>
        <p class="community-offline-note">然后打开 <code>http://127.0.0.1:8787</code>。使用 Docker 时，网页和社区服务会一起启动。你的任务、课表和完成记录仍然只保存在本地浏览器，不受影响。</p>
        <div class="community-offline-actions">
          <button class="btn btn-dark btn-sm" type="button" data-action="community-retry">${icon('i-refresh')} 重试连接</button>
          <button class="btn btn-quiet btn-sm" type="button" data-view="config">${icon('i-info')} 打开数据与演示</button>
        </div>
      </div>
    `;
  }

  function renderCommunityView() {
    const pending = communityPendingCount();
    const stats = community.stats || {};
    const chips = community.status === 'ready' ? [
      renderChip(`社区成员 <strong>${stats.members || 0}</strong>`, 'i-users', 'is-accent'),
      renderChip(`公开计划 <strong>${stats.plans || 0}</strong>`, 'i-flag'),
      renderChip(`今日打卡 <strong>${stats.checkinsToday || 0}</strong> 次`, 'i-check'),
      community.user ? renderChip(`待打卡 <strong>${pending}</strong>`, 'i-alert') : renderChip('匿名昵称参与', 'i-lock')
    ] : [];
    const actions = `
      <button class="btn btn-soft btn-sm" type="button" data-action="community-refresh">${icon('i-refresh')} 刷新</button>
      <button class="btn btn-outline btn-sm" type="button" data-action="community-invite">${icon('i-users')} 邀请同学</button>
      ${community.user
        ? `<button class="btn btn-dark btn-sm" type="button" data-action="community-open-compose">${icon('i-plus')} 发布计划</button>`
        : `<button class="btn btn-dark btn-sm" type="button" data-action="community-open-auth" data-mode="register">${icon('i-users')} 加入社区</button>`}
    `;
    let body = '';
    if (community.status === 'idle' || community.status === 'loading') {
      body = renderCommunitySkeleton();
    } else if (community.status === 'offline' && !community.feed.length) {
      body = renderCommunityOffline();
    } else if (community.status === 'error' && !community.feed.length) {
      body = `
        <div class="community-error-card">
          <span class="community-offline-icon">${icon('i-alert')}</span>
          <h2>连接社区时出了点问题</h2>
          <p>${esc(community.error || '请稍后再试。')}</p>
          <button class="btn btn-dark btn-sm" type="button" data-action="community-retry">${icon('i-refresh')} 重新连接</button>
        </div>
      `;
    } else {
      body = `
        ${community.error ? `<div class="community-inline-error">${icon('i-alert')} ${esc(community.error)} <button type="button" data-action="community-retry">重试</button></div>` : ''}
        ${renderCommunityReady()}
      `;
    }
    return `
      <section class="view page community-page">
        ${renderPageHeading({
          eyebrow: `LEARNING COMMUNITY · ${formatDateCN(new Date(), true)}`,
          title: '一个人计划，<br><em>一群人监督。</em>',
          subtitle: '公开你的学习计划，找到正在做相似事情的同路人。每天打一次卡，给彼此一个具体的回应；不比较谁更自律，只比较今天有没有开始。',
          chips,
          actions
        })}
        ${body}
      </section>
    `;
  }

  function openCommunityAuthModal(mode = 'register') {
    const safeMode = mode === 'login' ? 'login' : 'register';
    community.authMode = safeMode;
    const isRegister = safeMode === 'register';
    openModal({
      eyebrow: 'COMMUNITY ID · 匿名社区身份',
      title: isRegister ? '用一个昵称，找到同路人。' : '欢迎回来。',
      subtitle: isRegister
        ? '不需要手机号、邮箱或真实姓名。昵称、头像和公开计划会展示给社区成员。'
        : '用注册时的昵称和社区口令登录。换设备也可以继续你的监督记录。',
      size: 'modal-narrow',
      content: `
        <div class="community-auth-modal">
          <div class="community-auth-tabs">
            <button type="button" class="${isRegister ? 'is-active' : ''}" data-action="community-auth-mode" data-mode="register">创建身份</button>
            <button type="button" class="${!isRegister ? 'is-active' : ''}" data-action="community-auth-mode" data-mode="login">登录</button>
          </div>
          <form id="community-auth-form" class="community-auth-form" novalidate autocomplete="on">
            <div class="field-group">
              <label class="form-label" for="community-nickname">社区昵称 <span class="required">*</span></label>
              <input class="input" id="community-nickname" name="nickname" type="text" maxlength="16" placeholder="例如：阿满、Momo、小周" autocomplete="nickname" required autofocus>
              <small class="community-field-help">2–16 个中英文、数字或 _-.· 字符；建议不要用真实姓名。</small>
            </div>
            <div class="field-group">
              <label class="form-label" for="community-passcode">社区口令 <span class="required">*</span></label>
              <input class="input" id="community-passcode" name="passcode" type="password" minlength="4" maxlength="64" placeholder="至少 4 位，换设备登录时还要用" autocomplete="${isRegister ? 'new-password' : 'current-password'}" required>
              <small class="community-field-help">${isRegister ? '口令只用于社区登录，无法找回；不要和其他账号共用。' : '忘记口令无法恢复，只能换一个昵称重新加入。'}</small>
            </div>
            ${isRegister ? `
              <div class="field-group">
                <label class="form-label">选一个社区头像</label>
                <div class="community-avatar-picker">
                  ${COMMUNITY_AVATARS.map((avatar, index) => `
                    <label class="${index === 0 ? 'is-checked' : ''}">
                      <input type="radio" name="community-avatar" value="${avatar}" ${index === 0 ? 'checked' : ''}>
                      <span>${avatar}</span>
                    </label>
                  `).join('')}
                </div>
              </div>
              <div class="field-group">
                <label class="form-label" for="community-focus">当前关注 <span class="optional">可选</span></label>
                <input class="input" id="community-focus" name="focus" type="text" maxlength="40" placeholder="例如：传播学 · 大二 / 毕业设计">
              </div>
            ` : ''}
            <div class="community-auth-error" id="community-auth-error" hidden></div>
            <button class="btn btn-accent btn-block" type="submit" id="community-auth-submit">${isRegister ? '创建社区身份' : '登录社区'}</button>
          </form>
          <p class="community-auth-note">${icon('i-lock')} 社区身份与本地任务数据分离；不会读取你的课表、任务或行为记录，除非你主动发布到社区。</p>
        </div>
      `,
      footer: `
        <span class="modal-foot-note">公开内容请避免真实姓名、学号和联系方式。</span>
        <button class="btn btn-quiet btn-sm" type="button" data-action="close-modal">取消</button>
      `,
      onMount: () => {
        const form = $('#community-auth-form');
        const picker = $('.community-avatar-picker');
        if (picker) {
          picker.addEventListener('change', () => {
            $$('label', picker).forEach((label) => {
              const input = $('input', label);
              label.classList.toggle('is-checked', Boolean(input?.checked));
            });
          });
        }
        if (form) {
          form.addEventListener('submit', (event) => {
            event.preventDefault();
            submitCommunityAuth(safeMode, form);
          });
        }
      }
    });
  }

  async function submitCommunityAuth(mode, form) {
    if (community.busy) return;
    const nickname = $('#community-nickname', form)?.value.trim() || '';
    const passcode = $('#community-passcode', form)?.value || '';
    const focus = $('#community-focus', form)?.value.trim() || '';
    const avatar = $('input[name="community-avatar"]:checked', form)?.value || '🌱';
    const errorEl = $('#community-auth-error');
    const button = $('#community-auth-submit', form);
    const showError = (message) => {
      if (!errorEl) return;
      errorEl.hidden = false;
      errorEl.textContent = message;
    };
    if (!nickname || !passcode) return showError('昵称和社区口令都需要填写。');
    if (mode === 'register' && passcode.length < 4) return showError('社区口令至少 4 位。');
    community.busy = true;
    if (button) { button.disabled = true; button.textContent = mode === 'register' ? '正在创建…' : '正在登录…'; }
    if (errorEl) errorEl.hidden = true;
    try {
      const data = await communityFetch(mode === 'register' ? '/register' : '/login', {
        method: 'POST',
        body: mode === 'register' ? { nickname, passcode, avatar, focus } : { nickname, passcode }
      });
      saveCommunitySession(data.token, data.user);
      community.busy = false;
      closeModal();
      community.tab = 'plaza';
      await ensureCommunityLoaded(true);
      toast(mode === 'register' ? '社区身份已创建，欢迎找到同路人。' : '已登录学习社区。', 'success');
    } catch (error) {
      showError(communityErrorText(error));
    } finally {
      community.busy = false;
      if (button) {
        button.disabled = false;
        button.textContent = mode === 'register' ? '创建社区身份' : '登录社区';
      }
    }
  }

  function communityComposeDraft() {
    const goal = getActiveGoal() || (state.goals || [])[0] || null;
    if (goal) {
      let forecast = null;
      try { forecast = generateGoalForecast(goal, analyzeBehavior(8)); } catch (error) { forecast = null; }
      const type = COMMUNITY_TYPES[goal.type] ? goal.type : 'general';
      return {
        goal,
        title: goal.title.slice(0, 60),
        target: (goal.notes || `在 ${formatDateCN(new Date(goal.deadline), false)} 前完成「${goal.title}」，并留下可检查的阶段成果。`).slice(0, 100),
        type,
        deadline: dateKey(new Date(goal.deadline)),
        frequency: 'daily',
        description: (goal.notes || '把目标拆成阶段，找同路人一起监督。').slice(0, 800),
        milestones: (forecast?.phasePlan?.map((phase) => phase.title).join('\n') || '').slice(0, 800),
        tags: [GOAL_TYPE_META[goal.type]?.label || '学习计划', '互相监督']
      };
    }
    const defaultDeadline = addDays(new Date(), 21);
    return {
      goal: null,
      title: '',
      target: '',
      type: 'general',
      deadline: dateKey(defaultDeadline),
      frequency: 'daily',
      description: '',
      milestones: '',
      tags: ['互相监督']
    };
  }

  function openCommunityComposeModal() {
    if (!community.user) {
      toast('先创建一个社区身份，再发布计划。', 'info');
      openCommunityAuthModal('register');
      return;
    }
    const draft = communityComposeDraft();
    openModal({
      eyebrow: 'PUBLISH A PLAN · 发布监督计划',
      title: '把目标说出来，让同路人看见。',
      subtitle: '发布后会展示昵称、头像和计划内容。你可以随时修改计划说明，但社区不会自动同步你的本地任务。',
      size: 'modal-wide',
      content: `
        <form class="community-compose-form" id="community-compose-form" novalidate>
          ${draft.goal ? `<div class="community-draft-banner">${icon('i-compass')} 已从「${esc(draft.goal.title)}」带入阶段和截止日，可继续修改。</div>` : ''}
          <div class="field-group">
            <label class="form-label" for="community-plan-title">计划标题 <span class="required">*</span></label>
            <input class="input" id="community-plan-title" type="text" maxlength="60" required value="${esc(draft.title)}" placeholder="例如：传播学期末复习 · 想稳稳拿到 85+">
          </div>
          <div class="field-group">
            <label class="form-label" for="community-plan-goal">一句话目标 <span class="required">*</span></label>
            <input class="input" id="community-plan-goal" type="text" maxlength="100" required value="${esc(draft.target)}" placeholder="例如：6 个章节 + 3 套真题，考前不靠通宵。">
          </div>
          <div class="community-form-grid">
            <div class="field-group">
              <label class="form-label" for="community-plan-type">类型</label>
              <select class="select" id="community-plan-type">
                ${Object.entries(COMMUNITY_TYPES).map(([value, meta]) => `<option value="${value}" ${draft.type === value ? 'selected' : ''}>${meta.label}</option>`).join('')}
              </select>
            </div>
            <div class="field-group">
              <label class="form-label" for="community-plan-deadline">截止日 <span class="required">*</span></label>
              <input class="input" id="community-plan-deadline" type="date" min="${dateKey(new Date())}" value="${esc(draft.deadline)}" required>
            </div>
            <div class="field-group">
              <label class="form-label" for="community-plan-frequency">打卡频率</label>
              <select class="select" id="community-plan-frequency">
                ${Object.entries(COMMUNITY_FREQUENCIES).map(([value, label]) => `<option value="${value}" ${draft.frequency === value ? 'selected' : ''}>${label}</option>`).join('')}
              </select>
            </div>
            <div class="field-group">
              <label class="form-label" for="community-plan-tags">标签 <span class="optional">逗号分隔</span></label>
              <input class="input" id="community-plan-tags" type="text" maxlength="80" value="${esc((draft.tags || []).join('，'))}" placeholder="期末，传播学，每天一小时">
            </div>
          </div>
          <div class="field-group">
            <label class="form-label" for="community-plan-description">计划说明 <span class="optional">可选</span></label>
            <textarea class="textarea" id="community-plan-description" rows="4" maxlength="800" placeholder="为什么做这个计划？你希望同路人怎样监督你？">${esc(draft.description)}</textarea>
          </div>
          <div class="field-group">
            <label class="form-label" for="community-plan-milestones">阶段 / 里程碑 <span class="optional">每行一个</span></label>
            <textarea class="textarea" id="community-plan-milestones" rows="5" maxlength="800" placeholder="第一周：盘点薄弱章节&#10;第二周：知识地图 + 第一轮&#10;第三周：真题与错题">${esc(draft.milestones)}</textarea>
          </div>
          <div class="community-compose-note">${icon('i-lock')} 发布内容会公开给社区成员；不要填写真实姓名、学号、联系方式或其他敏感信息。</div>
          <div class="community-auth-error" id="community-compose-error" hidden></div>
          <button class="btn btn-accent btn-block" type="submit" id="community-compose-submit">${icon('i-users')} 发布到社区</button>
        </form>
      `,
      footer: `
        <span class="modal-foot-note">发布后，同路人可以加入监督小组，你也会收到打卡与讨论动态。</span>
        <button class="btn btn-quiet btn-sm" type="button" data-action="close-modal">取消</button>
      `,
      onMount: () => {
        const form = $('#community-compose-form');
        if (form) form.addEventListener('submit', (event) => {
          event.preventDefault();
          submitCommunityPlan(form);
        });
      }
    });
  }

  async function submitCommunityPlan(form) {
    if (community.busy) return;
    const title = $('#community-plan-title', form)?.value.trim() || '';
    const goal = $('#community-plan-goal', form)?.value.trim() || '';
    const type = $('#community-plan-type', form)?.value || 'general';
    const deadlineValue = $('#community-plan-deadline', form)?.value || '';
    const frequency = $('#community-plan-frequency', form)?.value || 'daily';
    const tags = ($('#community-plan-tags', form)?.value || '').split(/[,，]/).map((tag) => tag.trim()).filter(Boolean).slice(0, 5);
    const description = $('#community-plan-description', form)?.value.trim() || '';
    const milestones = ($('#community-plan-milestones', form)?.value || '').split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 8);
    const errorEl = $('#community-compose-error');
    const button = $('#community-compose-submit', form);
    const showError = (message) => { if (errorEl) { errorEl.hidden = false; errorEl.textContent = message; } };
    if (title.length < 4) return showError('计划标题至少需要 4 个字。');
    if (!goal) return showError('写一句清楚的目标，同路人才知道怎样监督你。');
    if (!deadlineValue) return showError('请选择截止日。');
    const deadline = new Date(`${deadlineValue}T23:59:00`);
    if (Number.isNaN(deadline.getTime()) || deadline < new Date()) return showError('截止日需要是今天或未来。');
    community.busy = true;
    if (button) { button.disabled = true; button.textContent = '正在发布…'; }
    if (errorEl) errorEl.hidden = true;
    try {
      const data = await communityFetch('/posts', {
        method: 'POST',
        body: { title, goal, type, deadline: deadline.toISOString(), checkInFrequency: frequency, description, milestones, tags }
      });
      closeModal();
      community.tab = 'plaza';
      syncCommunityPost(data.post);
      renderApp();
      updateChrome();
      await ensureCommunityLoaded(true);
      toast('计划已发布，去找同路人吧。', 'success');
      if (data.post?.id) window.setTimeout(() => openCommunityPost(data.post.id), 180);
    } catch (error) {
      showError(communityErrorText(error));
    } finally {
      community.busy = false;
      if (button) { button.disabled = false; button.innerHTML = `${icon('i-users')} 发布到社区`; }
    }
  }

  function findCommunityPost(postId) {
    return community.currentPost?.id === postId
      ? community.currentPost
      : community.feed.find((post) => post.id === postId)
      || community.mine.created.find((post) => post.id === postId)
      || community.mine.joined.find((post) => post.id === postId)
      || null;
  }

  function syncCommunityPost(post) {
    if (!post) return;
    const exists = community.feed.some((item) => item.id === post.id);
    community.feed = exists
      ? community.feed.map((item) => item.id === post.id ? post : item)
      : [post, ...community.feed];
    ['created', 'joined'].forEach((key) => {
      community.mine[key] = community.mine[key].map((item) => item.id === post.id ? post : item);
    });
    if (post.isAuthor && !community.mine.created.some((item) => item.id === post.id)) {
      community.mine.created.unshift(post);
    }
    if (post.isMember && !post.isAuthor && !community.mine.joined.some((item) => item.id === post.id)) {
      community.mine.joined.unshift(post);
    }
    if (!post.isMember) {
      community.mine.joined = community.mine.joined.filter((item) => item.id !== post.id);
    }
    const pending = Array.isArray(community.mine.pending) ? community.mine.pending : [];
    const index = pending.findIndex((item) => item.id === post.id);
    if (post.isMember && !post.myCheckedInToday) {
      if (index < 0) pending.push({ id: post.id, title: post.title });
    } else if (index >= 0) {
      pending.splice(index, 1);
    }
    community.mine.pending = pending;
    community.stats = { ...community.stats, plans: Math.max(community.stats.plans || 0, community.feed.length) };
    if (community.currentPost?.id === post.id) community.currentPost = post;
  }

  async function openCommunityCheckinModal(postId) {
    if (!community.user) {
      toast('先加入社区，再给计划打卡。', 'info');
      openCommunityAuthModal('register');
      return;
    }
    const post = findCommunityPost(postId);
    if (!post) return openCommunityPost(postId);
    if (!post.isMember) {
      toast('先加入这个计划的监督小组，再一起打卡。', 'info');
      openCommunityPost(postId);
      return;
    }
    if (post.myCheckedInToday) {
      toast('今天已经打过卡了，明天再来。', 'info');
      return;
    }
    const progress = clamp(post.myLastProgress || 20, 0, 100);
    openModal({
      eyebrow: 'DAILY CHECK-IN · 今日打卡',
      title: '今天为这个计划，走了哪一步？',
      subtitle: `${esc(post.title)} · 每天只能打一次卡，内容会展示给监督小组。`,
      size: 'modal-narrow',
      content: `
        <form class="community-checkin-form" id="community-checkin-form">
          <div class="field-group">
            <label class="form-label" for="community-checkin-progress">当前总进度 <span id="community-checkin-progress-value">${progress}%</span></label>
            <input class="community-range" id="community-checkin-progress" type="range" min="0" max="100" step="5" value="${progress}">
            <div class="community-range-labels"><span>刚刚开始</span><span>接近完成</span></div>
          </div>
          <div class="field-group">
            <label class="form-label" for="community-checkin-note">今天做了什么 <span class="required">*</span></label>
            <textarea class="textarea" id="community-checkin-note" rows="4" maxlength="300" placeholder="具体写下一步，比“今天很努力”更有用。例如：补完第三章知识卡片，做了 2 道真题。" required autofocus></textarea>
            <small class="community-field-help">同路人会看到这句话，也会用它来决定怎样回应你。</small>
          </div>
          <div class="community-auth-error" id="community-checkin-error" hidden></div>
          <button class="btn btn-accent btn-block" type="submit" id="community-checkin-submit">${icon('i-check')} 提交今日打卡</button>
        </form>
      `,
      footer: `<span class="modal-foot-note">打卡不是交作业，是一次诚实的进度同步。</span><button class="btn btn-quiet btn-sm" type="button" data-action="close-modal">取消</button>`,
      onMount: () => {
        const range = $('#community-checkin-progress');
        const value = $('#community-checkin-progress-value');
        if (range && value) range.addEventListener('input', () => { value.textContent = `${range.value}%`; });
        const form = $('#community-checkin-form');
        if (form) form.addEventListener('submit', (event) => {
          event.preventDefault();
          submitCommunityCheckin(form, post);
        });
      }
    });
  }

  async function submitCommunityCheckin(form, post) {
    if (community.busy) return;
    const note = $('#community-checkin-note', form)?.value.trim() || '';
    const progress = Number($('#community-checkin-progress', form)?.value || 0);
    const errorEl = $('#community-checkin-error');
    const button = $('#community-checkin-submit', form);
    if (note.length < 2) {
      if (errorEl) { errorEl.hidden = false; errorEl.textContent = '写一句今天具体做了什么。'; }
      return;
    }
    community.busy = true;
    if (button) { button.disabled = true; button.textContent = '正在打卡…'; }
    try {
      const data = await communityFetch(`/posts/${encodeURIComponent(post.id)}/checkins`, {
        method: 'POST',
        body: { note, progress }
      });
      community.currentPost = data.post;
      syncCommunityPost(data.post);
      closeModal();
      renderApp();
      updateChrome();
      toast('今日打卡完成。你的监督小组会看到这条进展。', 'success');
      ensureCommunityLoaded(true, { silent: true });
    } catch (error) {
      communityToastError(error);
      if (errorEl) { errorEl.hidden = false; errorEl.textContent = communityErrorText(error); }
    } finally {
      community.busy = false;
    }
  }

  async function submitCommunityComment(form) {
    if (!community.user) {
      openCommunityAuthModal('login');
      return;
    }
    if (community.busy) return;
    const input = $('#community-comment-input', form);
    const content = input?.value.trim() || '';
    if (content.length < 2) {
      toast('写一句具体的回应，再发表。', 'info');
      return;
    }
    const postId = community.currentPost?.id;
    if (!postId) return;
    community.busy = true;
    try {
      const data = await communityFetch(`/posts/${encodeURIComponent(postId)}/comments`, {
        method: 'POST',
        body: { content }
      });
      community.currentPost = data.post;
      syncCommunityPost(data.post);
      renderCommunityPostModal(data.post);
      toast('评论已发表。', 'success');
      ensureCommunityLoaded(true, { silent: true });
    } catch (error) {
      communityToastError(error);
    } finally {
      community.busy = false;
    }
  }

  async function handleCommunityJoin(postId) {
    if (!community.user) {
      toast('先创建社区身份，再加入监督小组。', 'info');
      openCommunityAuthModal('register');
      return;
    }
    if (community.busy) return;
    const reopen = community.currentPost?.id === postId && ui.modalOpen;
    community.busy = true;
    try {
      const data = await communityFetch(`/posts/${encodeURIComponent(postId)}/join`, { method: 'POST' });
      community.currentPost = data.post;
      syncCommunityPost(data.post);
      if (reopen) renderCommunityPostModal(data.post);
      else renderApp();
      updateChrome();
      toast(data.joined ? '已加入监督小组。记得今天打卡。' : '已退出监督小组。', 'success');
      ensureCommunityLoaded(true, { silent: true });
    } catch (error) {
      communityToastError(error);
    } finally {
      community.busy = false;
    }
  }

  async function handleCommunityCheer(postId) {
    if (!community.user) {
      toast('先创建社区身份，再给计划加油。', 'info');
      openCommunityAuthModal('register');
      return;
    }
    if (community.busy) return;
    const reopen = community.currentPost?.id === postId && ui.modalOpen;
    community.busy = true;
    try {
      const data = await communityFetch(`/posts/${encodeURIComponent(postId)}/reactions`, { method: 'POST' });
      community.currentPost = data.post;
      syncCommunityPost(data.post);
      if (reopen) renderCommunityPostModal(data.post);
      else renderApp();
      toast(data.cheered ? '已给这个计划加油。' : '已取消加油。', 'success');
      ensureCommunityLoaded(true, { silent: true });
    } catch (error) {
      communityToastError(error);
    } finally {
      community.busy = false;
    }
  }

  async function handleCommunityReport(postId) {
    if (!community.user) {
      openCommunityAuthModal('login');
      return;
    }
    if (!window.confirm('确定举报这个计划吗？3 位成员举报后会自动隐藏。')) return;
    try {
      const data = await communityFetch(`/posts/${encodeURIComponent(postId)}/report`, {
        method: 'POST',
        body: { reason: 'other' }
      });
      closeModal();
      toast(data.message || '举报已记录。', 'success');
      await ensureCommunityLoaded(true);
    } catch (error) {
      communityToastError(error);
    }
  }

  async function copyCommunityInvite() {
    const link = `${window.location.origin}${window.location.pathname}#community`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
        toast('社区链接已复制，发给同学一起加入。', 'success');
        return;
      }
      throw new Error('clipboard unavailable');
    } catch (error) {
      window.prompt('复制这个社区链接发给同学：', link);
    }
  }

  async function copyCommunityCommand() {
    const command = 'node community-server/server.mjs';
    try {
      await navigator.clipboard.writeText(command);
      toast('启动命令已复制。', 'success');
    } catch (error) {
      window.prompt('复制启动命令：', command);
    }
  }

  hydrateCommunitySession();

  /* ======================================================================
     5.9 个人节奏配置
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
            title="${item.location ? `地点：${esc(item.location)}${item.importedAt ? ' · 由截图导入' : ''}` : (item.importedAt ? '由截图导入' : '')}"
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
    const hidden = new Set(state.profile.hiddenCourses || []);
    const courses = getCourseList().filter((course) => !hidden.has(course));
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
          <button class="priority-delete" type="button" data-action="remove-course-priority" data-course="${esc(course)}"
            aria-label="从课程优先级移除 ${esc(course)}" title="从课程优先级移除">${icon('i-x')}</button>
        </div>
      `;
    }).join('');
  }

  /* ======================================================================
     5.5.1 课表截图导入：本地取字 → 规则解析 → 人工校对
     图片不会离开浏览器；浏览器没有原生取字能力时，可粘贴识别文字继续。
     ====================================================================== */
  const PERIOD_TIME_MAP = {
    1: ['08:00', '08:45'],
    2: ['08:55', '09:40'],
    3: ['10:00', '10:45'],
    4: ['10:55', '11:40'],
    5: ['14:00', '14:45'],
    6: ['14:55', '15:40'],
    7: ['16:00', '16:45'],
    8: ['16:55', '17:40'],
    9: ['19:00', '19:45'],
    10: ['19:55', '20:40'],
    11: ['20:50', '21:35'],
    12: ['21:45', '22:30']
  };

  const DAY_TEXT_MAP = {
    '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 7, '天': 7,
    '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7
  };
  const ENGLISH_DAY_MAP = {
    mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2,
    wed: 3, weds: 3, wednesday: 3, thu: 4, thur: 4, thurs: 4, thursday: 4,
    fri: 5, friday: 5, sat: 6, saturday: 6, sun: 7, sunday: 7
  };

  const SAMPLE_IMPORT_COURSES = [
    { name: '高等数学（上）', day: 1, start: '10:00', end: '11:40', location: '教二-201' },
    { name: '线性代数', day: 2, start: '14:00', end: '15:40', location: '教一-108' },
    { name: '程序设计基础', day: 3, start: '10:00', end: '11:40', location: '实验楼B404' },
    { name: '学术英语', day: 4, start: '14:00', end: '15:40', location: '外语楼201' },
    { name: '数据结构', day: 5, start: '08:00', end: '09:40', location: '教一-302' }
  ];

  const SAMPLE_IMPORT_TEXT = SAMPLE_IMPORT_COURSES
    .map((course) => `${WEEKDAY_NAMES[course.day - 1]} ${course.start}-${course.end} ${course.name} @${course.location}`)
    .join('\n');

  const COURSE_NAME_STOPWORDS = new Set([
    '课程', '课程表', '课表', '学生课表', '时间表', '节次', '时间', '地点', '教室',
    '教师', '老师', '学分', '周次', '教学班', '上课班级', '课程性质', '考核方式',
    '备注', '上午', '下午', '晚上', '午休', '星期一', '星期二', '星期三', '星期四',
    '星期五', '星期六', '星期日', '星期天', '周一', '周二', '周三', '周四',
    '周五', '周六', '周日', '周天', '节', '课程名称', '任课教师', '上课地点',
    '教务系统', '学期', '学年', '打印', '导出', '查询', '学生', '专业', '班级'
  ]);

  function normalizeScheduleText(value) {
    return String(value == null ? '' : value)
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/[：]/g, ':')
      .replace(/[｜]/g, '|')
      .replace(/[–—－]/g, '-')
      .replace(/[～]/g, '~')
      .replace(/[，]/g, ',')
      .replace(/[；]/g, ';')
      .replace(/\u00A0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .trim();
  }

  function normalizeClockText(hours, minutes) {
    const hour = Number(hours);
    const minute = Number(minutes);
    if (!Number.isFinite(hour) || !Number.isFinite(minute) || hour > 23 || minute > 59) return null;
    return `${pad2(hour)}:${pad2(minute)}`;
  }

  function extractDayNumbers(text) {
    const found = new Set();
    let cleaned = normalizeScheduleText(text);
    cleaned = cleaned.replace(/(?:星期|周|礼拜)\s*([一二三四五六日天1-7])\s*(?:[/、,，和]\s*([一二三四五六日天1-7]))?/g, (_, first, second) => {
      if (DAY_TEXT_MAP[first]) found.add(DAY_TEXT_MAP[first]);
      if (second && DAY_TEXT_MAP[second]) found.add(DAY_TEXT_MAP[second]);
      return ' ';
    });
    cleaned = cleaned.replace(/\b(mon(?:day)?|tue(?:sday)?|tues|wed(?:nesday)?|weds|thu(?:rsday)?|thur|thurs|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b/gi, (word) => {
      const key = word.toLowerCase();
      if (ENGLISH_DAY_MAP[key]) found.add(ENGLISH_DAY_MAP[key]);
      return ' ';
    });
    return { days: Array.from(found).sort((a, b) => a - b), cleaned };
  }

  function extractScheduleTime(text) {
    let cleaned = normalizeScheduleText(text);
    let start = null;
    let end = null;
    let confidence = 'high';

    const range = cleaned.match(/(\d{1,2}):(\d{2})\s*(?:-|~|至|到|\s)\s*(\d{1,2}):(\d{2})/);
    if (range) {
      start = normalizeClockText(range[1], range[2]);
      end = normalizeClockText(range[3], range[4]);
      cleaned = cleaned.replace(range[0], ' ');
    }

    if (!start || !end) {
      const period = cleaned.match(/(?:第\s*)?(\d{1,2})\s*(?:[-~、,，/至到]\s*(\d{1,2}))?\s*节/);
      if (period) {
        const startPeriod = Number(period[1]);
        const endPeriod = Number(period[2] || period[1]);
        if (PERIOD_TIME_MAP[startPeriod] && PERIOD_TIME_MAP[endPeriod]) {
          start = PERIOD_TIME_MAP[startPeriod][0];
          end = PERIOD_TIME_MAP[endPeriod][1];
          confidence = 'medium';
          cleaned = cleaned.replace(period[0], ' ');
        }
      }
    }

    if (!start || !end) {
      const timeMatches = Array.from(cleaned.matchAll(/(\d{1,2}):(\d{2})/g))
        .map((match) => ({ raw: match[0], value: normalizeClockText(match[1], match[2]) }))
        .filter((item) => Boolean(item.value));
      if (timeMatches.length >= 2) {
        start = timeMatches[0].value;
        end = timeMatches[1].value;
        confidence = 'medium';
        timeMatches.forEach((match) => { cleaned = cleaned.replace(match.raw, ' '); });
      } else if (timeMatches.length === 1) {
        start = timeMatches[0].value;
        const [hour, minute] = start.split(':').map(Number);
        const endMinutes = Math.min(23 * 60 + 50, hour * 60 + minute + 95);
        end = hhmmFromMinutes(endMinutes);
        confidence = 'low';
        cleaned = cleaned.replace(timeMatches[0].raw, ' ');
      }
    }

    if (start && end && start >= end) {
      const [hour, minute] = start.split(':').map(Number);
      const fallback = Math.min(23 * 60 + 50, hour * 60 + minute + 95);
      end = hhmmFromMinutes(fallback);
      confidence = confidence === 'high' ? 'medium' : confidence;
    }
    return { start, end, confidence, cleaned };
  }

  function extractScheduleLocation(text) {
    let cleaned = normalizeScheduleText(text);
    let location = '';
    const labeled = cleaned.match(/(?:上课地点|地点|教室)\s*:\s*([^\s|,;]+)/);
    if (labeled) {
      location = labeled[1].trim();
      cleaned = cleaned.replace(labeled[0], ' ');
    }
    if (!location) {
      const at = cleaned.match(/[@＠]\s*([^\s|,;]+)/);
      if (at) {
        location = at[1].trim();
        cleaned = cleaned.replace(at[0], ' ');
      }
    }
    if (!location) {
      const room = cleaned.match(/((?:教[一二三四五六七八九十\d]+(?:楼)?(?:[-－]?[A-Za-z]?\d{2,4})?|(?:实验楼|实验中心|综合楼|外语楼|图书馆|体育馆|文体楼|艺术楼|教学楼)[^\s|,;]{0,14}|[A-Za-z]\d{2,4}(?:室)?|(?:[A-Za-z]?\d{1,2}号楼)\s*[A-Za-z]?\d{2,4}|[Rr]oom\s*[A-Za-z]?\d{2,4}))/);
      if (room) {
        location = room[1].trim();
        cleaned = cleaned.replace(room[0], ' ');
      }
    }
    return { location, cleaned };
  }

  function scoreCourseNameCandidate(token) {
    const value = String(token || '').trim();
    if (!value || value.length < 2 || value.length > 42) return -100;
    if (COURSE_NAME_STOPWORDS.has(value)) return -100;
    if (/^(?:周|星期|礼拜)[一二三四五六日天\d]$/.test(value)) return -100;
    if (/^\d{1,3}(?:[-~]\d{1,3})?(?:周|节)?$/.test(value)) return -100;
    if (/(?:老师|教授|讲师|辅导员)$/.test(value)) return -60;
    if (/(?:楼|教室|校区|室|门|号)$/.test(value) && value.length <= 10) return -50;
    if (/(?:周次|学分|考核|选课|教室|教师)/.test(value)) return -40;
    const chinese = (value.match(/[\u4e00-\u9fa5]/g) || []).length;
    const letters = (value.match(/[A-Za-z]/g) || []).length;
    if (!chinese && letters < 2) return -100;
    return chinese * 2.2 + letters * 0.8 + Math.min(value.length, 12) * .25 - (value.match(/\d/g) || []).length * .65;
  }

  function extractCourseNameFromLine(cleaned) {
    const original = normalizeScheduleText(cleaned);
    const explicit = original.match(/(?:课程名称|课程名)\s*:\s*([^\s|,;]{2,40})/);
    if (explicit && scoreCourseNameCandidate(explicit[1]) > -20) return explicit[1].trim();

    let work = original
      .replace(/(?:第\s*)?\d{1,2}\s*[-~]\s*\d{1,2}\s*周/g, ' ')
      .replace(/(?:单周|双周|每周|周次|学分|考核方式|课程性质|教学班|上课班级|选课人数)\s*:?\s*/g, ' ')
      .replace(/(?:课程名称|课程名)\s*:/g, ' ')
      .replace(/[\[\]{}]/g, ' ')
      .replace(/\(\s*\)|（\s*）/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // 英文课程名允许有空格；不要把 “Linear Algebra” 拆成半截。
    const latinRun = work.match(/[A-Za-z][A-Za-z0-9 &+.#'’()\/-]{2,40}/);
    if (latinRun && !/(?:room|building|teacher|class)/i.test(latinRun[0])) {
      const value = latinRun[0].replace(/\s+/g, ' ').trim();
      if (scoreCourseNameCandidate(value) > 0) return value;
    }

    const tokens = work
      .split(/[\s|,;、/•·]+/)
      .map((token) => token.replace(/^[\-:：·•]+|[\-:：·•]+$/g, '').trim())
      .filter(Boolean);
    const candidates = tokens
      .map((token) => ({ token, score: scoreCourseNameCandidate(token) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);
    if (candidates.length) return candidates[0].token;

    // 整个单元格只剩一个没有空格的课程名时，直接使用清理后的文本。
    const compact = work.replace(/^[\-:：·•]+|[\-:：·•]+$/g, '').trim();
    if (compact.length >= 2 && compact.length <= 42 && scoreCourseNameCandidate(compact) > -40) return compact;
    return '';
  }

  function createImportRow(data = {}) {
    return {
      id: data.id || uid('import'),
      name: data.name || '',
      day: clamp(Number(data.day) || 1, 1, 7),
      start: data.start || '08:00',
      end: data.end || '09:40',
      location: data.location || '',
      confidence: data.confidence || 'medium',
      selected: data.selected !== false,
      source: data.source || 'ocr',
      duplicate: false
    };
  }

  function dedupeImportRows(rows) {
    const seen = new Set();
    const result = [];
    rows.forEach((row) => {
      const key = `${String(row.name || '').replace(/\s+/g, '').toLowerCase()}|${row.day}|${row.start}|${row.end}`;
      if (seen.has(key)) return;
      seen.add(key);
      result.push(row);
    });
    return result;
  }

  /**
   * 解析 OCR / 手工粘贴的课表文本。
   * 支持：
   *   周一 08:00-09:40 高等数学 @教二201
   *   星期二 第5-6节 大学物理 教三305
   *   Monday 10:00-11:40 Linear Algebra Room 201
   */
  function parseScheduleText(rawText) {
    const rawLines = String(rawText || '')
      .replace(/\r/g, '')
      .split('\n')
      .map((line) => normalizeScheduleText(line))
      .filter((line) => line.length > 2 && !/^(?:课程表|课表|时间表)$/.test(line));
    const courses = [];
    const warnings = [];
    let timeOnlyLines = 0;

    rawLines.forEach((line, lineIndex) => {
      const dayResult = extractDayNumbers(line);
      const timeResult = extractScheduleTime(dayResult.cleaned);
      const locationResult = extractScheduleLocation(timeResult.cleaned);
      const name = extractCourseNameFromLine(locationResult.cleaned);
      const days = dayResult.days;
      const hasTime = Boolean(timeResult.start && timeResult.end);

      if (!days.length && !hasTime) {
        // 常见表头 / 与课程无关的说明行直接忽略。
        return;
      }
      if (!days.length) {
        timeOnlyLines += 1;
        if (name) warnings.push(`第 ${lineIndex + 1} 行缺少星期，已跳过。`);
        return;
      }
      if (!hasTime) {
        // “星期一 星期二 星期三”这类表头没有课程名，不当作错误提醒。
        if (name) warnings.push(`第 ${lineIndex + 1} 行缺少明确时间，已跳过。`);
        return;
      }
      if (!name) {
        warnings.push(`第 ${lineIndex + 1} 行识别到时间但没有课程名，可在下方手动添加。`);
        return;
      }

      days.forEach((day) => {
        courses.push(createImportRow({
          name,
          day,
          start: timeResult.start,
          end: timeResult.end,
          location: locationResult.location,
          confidence: timeResult.confidence,
          source: 'parsed'
        }));
      });
    });

    const uniqueCourses = dedupeImportRows(courses).sort((a, b) =>
      a.day - b.day || a.start.localeCompare(b.start) || a.name.localeCompare(b.name, 'zh-CN')
    );
    if (!uniqueCourses.length) {
      warnings.push('没有解析出完整课程。请检查每行是否同时包含星期、时间和课程名。');
    } else if (timeOnlyLines) {
      warnings.push(`有 ${timeOnlyLines} 行只有时间没有星期，可能是表头或被裁切的截图。`);
    }
    return { courses: uniqueCourses, warnings, lines: rawLines.length };
  }

  function groupOCRFragmentsIntoLines(fragments) {
    const items = fragments
      .map((fragment) => {
        const text = normalizeScheduleText(fragment.text || fragment.rawValue || '');
        const box = fragment.boundingBox || fragment.box || {};
        return {
          text,
          x: safeNumber(box.x, safeNumber(box.left, 0)),
          y: safeNumber(box.y, safeNumber(box.top, 0)),
          width: safeNumber(box.width, 0),
          height: safeNumber(box.height, 16)
        };
      })
      .filter((item) => item.text)
      .sort((a, b) => a.y - b.y || a.x - b.x);
    if (!items.length) return [];
    const groups = [];
    items.forEach((item) => {
      const centerY = item.y + item.height / 2;
      let group = groups.find((candidate) => Math.abs(candidate.centerY - centerY) <= Math.max(10, Math.min(24, item.height * .7)));
      if (!group) {
        group = { centerY, items: [] };
        groups.push(group);
      }
      group.items.push(item);
      group.centerY = group.items.reduce((total, child) => total + child.y + child.height / 2, 0) / group.items.length;
    });
    return groups
      .sort((a, b) => a.centerY - b.centerY)
      .map((group) => group.items.sort((a, b) => a.x - b.x).map((item) => item.text).join(' '))
      .filter(Boolean);
  }

  /**
   * 当 OCR 返回的是一个个表格文字块，而不是整齐的行时，
   * 用星期列位置 + 时间行位置重建课程。识别结果一定会在预览里让用户校对。
   */
  function parseScheduleFromGrid(fragments) {
    const items = fragments
      .map((fragment) => {
        const text = normalizeScheduleText(fragment.text || fragment.rawValue || '');
        const box = fragment.boundingBox || fragment.box || {};
        return {
          text,
          x: safeNumber(box.x, 0),
          y: safeNumber(box.y, 0),
          width: safeNumber(box.width, 0),
          height: safeNumber(box.height, 16),
          centerX: safeNumber(box.x, 0) + safeNumber(box.width, 0) / 2,
          centerY: safeNumber(box.y, 0) + safeNumber(box.height, 16) / 2
        };
      })
      .filter((item) => item.text);
    if (items.length < 5) return [];

    const dayHeaders = [];
    items.forEach((item) => {
      const compact = item.text.replace(/[\s|,;:：-]/g, '');
      const dayResult = extractDayNumbers(compact);
      if (dayResult.days.length === 1 && dayResult.cleaned.replace(/[\s|,;:：-]/g, '').length <= 2) {
        if (!dayHeaders.some((header) => header.day === dayResult.days[0])) {
          dayHeaders.push({ day: dayResult.days[0], centerX: item.centerX, y: item.y, height: item.height });
        }
      }
    });
    if (dayHeaders.length < 3) return [];
    dayHeaders.sort((a, b) => a.centerX - b.centerX);
    const headerBottom = Math.max(...dayHeaders.map((header) => header.y + header.height));

    const timeRows = [];
    items.forEach((item) => {
      const timeResult = extractScheduleTime(item.text);
      if (!timeResult.start || !timeResult.end) return;
      const remainder = timeResult.cleaned.replace(/[\s|,;:：-]/g, '');
      if (remainder.length > 10) return;
      if (!timeRows.some((row) => Math.abs(row.centerY - item.centerY) < 12 && row.start === timeResult.start)) {
        timeRows.push({ centerY: item.centerY, centerX: item.centerX, start: timeResult.start, end: timeResult.end, raw: item.text });
      }
    });
    if (!timeRows.length) return [];
    timeRows.sort((a, b) => a.centerY - b.centerY);

    const cells = new Map();
    items.forEach((item) => {
      if (item.y + item.height <= headerBottom + 2) return;
      if (dayHeaders.some((header) => Math.abs(header.centerX - item.centerX) < 4 && Math.abs(header.y - item.y) < 4)) return;
      if (timeRows.some((row) => Math.abs(row.centerY - item.centerY) < 14 && Math.abs(row.centerX - item.centerX) < 42)) return;
      const compact = item.text.replace(/\s+/g, '');
      if (compact.length < 2 || COURSE_NAME_STOPWORDS.has(compact)) return;
      const nearestDay = [...dayHeaders].sort((a, b) => Math.abs(a.centerX - item.centerX) - Math.abs(b.centerX - item.centerX))[0];
      if (!nearestDay) return;
      const row = [...timeRows].filter((candidate) => candidate.centerY <= item.centerY + 10).pop() || timeRows[0];
      const key = `${nearestDay.day}|${row.start}`;
      if (!cells.has(key)) {
        cells.set(key, { day: nearestDay.day, time: row, texts: [] });
      }
      cells.get(key).texts.push(item.text);
    });

    const courses = [];
    cells.forEach((cell) => {
      const sortedTexts = [...cell.texts].sort((a, b) => scoreCourseNameCandidate(b) - scoreCourseNameCandidate(a));
      const name = sortedTexts.map((text) => extractCourseNameFromLine(text)).find((value) => value) || '';
      if (!name) return;
      const location = sortedTexts
        .map((text) => extractScheduleLocation(text).location)
        .find(Boolean) || '';
      courses.push(createImportRow({
        name,
        day: cell.day,
        start: cell.time.start,
        end: cell.time.end,
        location,
        confidence: 'low',
        source: 'grid'
      }));
    });
    return dedupeImportRows(courses);
  }

  function parseScheduleFromOCR(fragments) {
    const lines = groupOCRFragmentsIntoLines(fragments);
    const lineResult = parseScheduleText(lines.join('\n'));
    const gridCourses = parseScheduleFromGrid(fragments);
    if (lineResult.courses.length >= 2 || gridCourses.length <= lineResult.courses.length) {
      return { ...lineResult, linesText: lines.join('\n'), methods: ['rows'] };
    }
    return {
      courses: gridCourses,
      warnings: [
        'OCR 返回的是表格单元格，不是整行文字，系统已按截图位置重建课程。',
        '位置重建可能把地点或教师误认成课程名，请在导入前核对。'
      ],
      lines: lines.length,
      linesText: lines.join('\n'),
      methods: ['grid']
    };
  }

  function buildSampleScheduleSvg() {
    const width = 1200;
    const height = 760;
    const left = 96;
    const top = 150;
    const rowHeight = 90;
    const columnWidth = (width - left - 40) / 5;
    const days = WEEKDAY_NAMES.slice(0, 5);
    const slots = [
      ['08:00–09:40', 0],
      ['10:00–11:40', 1],
      ['14:00–15:40', 2],
      ['16:00–17:40', 3],
      ['19:00–20:40', 4]
    ];
    const colors = ['#eef2dc', '#e9f1ee', '#f1ebe2', '#ebedf7', '#f6eedf'];
    const content = SAMPLE_IMPORT_COURSES.map((course, index) => {
      const col = course.day - 1;
      const slot = slots.findIndex(([label]) => label.startsWith(course.start.slice(0, 5)));
      const x = left + col * columnWidth + 9;
      const y = top + slot * rowHeight + 8;
      return `
        <rect x="${x}" y="${y}" width="${columnWidth - 18}" height="${rowHeight - 16}" rx="9" fill="${colors[index % colors.length]}" stroke="#d5d9c9"/>
        <rect x="${x}" y="${y}" width="4" height="${rowHeight - 16}" rx="2" fill="#486a4b"/>
        <text x="${x + 15}" y="${y + 29}" font-family="'Microsoft YaHei', 'PingFang SC', sans-serif" font-size="21" font-weight="700" fill="#243026">${escapeHTML(course.name)}</text>
        <text x="${x + 15}" y="${y + 53}" font-family="'Microsoft YaHei', 'PingFang SC', sans-serif" font-size="13" fill="#717b70">${escapeHTML(course.location)}</text>
      `;
    }).join('');
    const dayCells = days.map((day, index) => `
      <text x="${left + index * columnWidth + columnWidth / 2}" y="${top - 25}" text-anchor="middle" font-family="'Microsoft YaHei', 'PingFang SC', sans-serif" font-size="17" font-weight="600" fill="#59635a">${day}</text>
      <line x1="${left + (index + 1) * columnWidth}" y1="${top - 44}" x2="${left + (index + 1) * columnWidth}" y2="${height - 36}" stroke="#e3e4da" stroke-width="1"/>
    `).join('');
    const rowLines = slots.map(([label, index]) => `
      <text x="${left - 22}" y="${top + index * rowHeight + 40}" text-anchor="end" font-family="'Microsoft YaHei', 'PingFang SC', sans-serif" font-size="12" fill="#889087">${label}</text>
      <line x1="${left}" y1="${top + index * rowHeight}" x2="${width - 40}" y2="${top + index * rowHeight}" stroke="#ecece4" stroke-width="1"/>
    `).join('');
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
        <rect width="${width}" height="${height}" fill="#f6f5ef"/>
        <rect x="24" y="24" width="${width - 48}" height="${height - 48}" rx="20" fill="#fffdf9" stroke="#dedfd4"/>
        <circle cx="60" cy="57" r="11" fill="#d9ff63"/>
        <text x="82" y="64" font-family="'Microsoft YaHei', 'PingFang SC', sans-serif" font-size="24" font-weight="800" fill="#1a271d">青禾大学 · 学生课表</text>
        <text x="${width - 48}" y="62" text-anchor="end" font-family="'Microsoft YaHei', 'PingFang SC', sans-serif" font-size="12" fill="#9aa095">2026 秋季学期 · 示例截图</text>
        <line x1="48" y1="92" x2="${width - 48}" y2="92" stroke="#e4e5db"/>
        ${dayCells}
        ${rowLines}
        ${content}
      </svg>
    `;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function getImportedCourseKey(course) {
    return `${String(course.name || '').trim().toLowerCase()}|${course.day}|${course.start}|${course.end}`;
  }

  function getExistingScheduleKey(item) {
    return `${String(item.label || '').trim().toLowerCase()}|${item.day}|${item.start}|${item.end}`;
  }

  function isDuplicateScheduleCourse(row) {
    return state.profile.unavailable.some((item) => getExistingScheduleKey(item) === getImportedCourseKey(row));
  }

  function getImportOverlapCount(rows) {
    const all = [
      ...state.profile.unavailable.map((item) => ({ label: item.label, day: Number(item.day), start: item.start, end: item.end })),
      ...rows.filter((row) => row.selected).map((row) => ({ label: row.name, day: Number(row.day), start: row.start, end: row.end }))
    ];
    let count = 0;
    all.forEach((left, index) => {
      all.slice(index + 1).forEach((right) => {
        if (left.day === right.day && left.start < right.end && right.start < left.end) count += 1;
      });
    });
    return count;
  }

  function openScheduleImportModal(options = {}) {
    const ocrSupported = typeof window.TextDetector === 'function';
    openModal({
      eyebrow: 'SCREENSHOT IMPORT · 本机识别',
      title: '把课表截图，变成能排期的时间。',
      subtitle: '上传或粘贴教务系统截图，自动提取课程与时间。识别结果会在下方逐门列出，确认后写入课表并立即重新生成计划。',
      size: 'modal-wide',
      content: renderScheduleImportModalContent(ocrSupported),
      footer: `
        <span class="modal-foot-note import-footer-note">${icon('i-lock')} 图片只在本机处理，不会上传服务器</span>
        <button class="btn btn-soft btn-sm" type="button" data-action="close-modal">取消</button>
        <button class="btn btn-accent btn-sm" id="apply-schedule-import" type="button" disabled>导入并自动重排</button>
      `,
      onMount: () => mountScheduleImportModal({ ocrSupported, autoDemo: Boolean(options.autoDemo) })
    });
  }

  function renderScheduleImportModalContent(ocrSupported) {
    return `
      <div class="schedule-import-modal" id="schedule-import-modal">
        <div class="import-progress" aria-label="导入进度">
          <div class="import-progress-step is-active" id="import-step-1"><span>01</span><strong>上传或粘贴截图</strong></div>
          <div class="import-progress-step" id="import-step-2"><span>02</span><strong>校对识别结果</strong></div>
          <div class="import-progress-step" id="import-step-3"><span>03</span><strong>写入课表并重排</strong></div>
        </div>

        <div class="import-workspace">
          <div class="import-preview-column">
            <div class="import-section-label"><b>SOURCE</b> 课表截图</div>
            <input class="sr-only" id="schedule-image-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" tabindex="-1" />
            <div class="screenshot-stage" id="screenshot-stage" tabindex="0" role="button" aria-label="选择或拖入课表截图">
              <div class="screenshot-placeholder" id="screenshot-placeholder">
                <span class="scan-icon">${icon('i-scan')}</span>
                <strong>拖入或粘贴课表截图</strong>
                <p>支持教务系统网页截图、手机课表截图。尽量保留星期表头和课程时间。</p>
                <span class="drop-format">${icon('i-image')} PNG · JPG · WEBP · ≤ 10MB</span>
              </div>
            </div>
            <div class="screenshot-actions">
              <button class="btn btn-dark btn-sm" type="button" id="choose-screenshot">${icon('i-upload')} 选择截图</button>
              <button class="btn btn-outline btn-sm" type="button" id="load-sample-screenshot">${icon('i-scan')} 示例截图</button>
              <button class="text-button" type="button" id="paste-image-tip">${icon('i-image')} Ctrl / ⌘ + V 也可粘贴</button>
            </div>
          </div>

          <aside class="import-engine-column">
            <div class="import-engine-card" id="import-engine-card">
              <div class="import-engine-head">
                <span>LOCAL VISION</span>
                <span class="engine-pill ${ocrSupported ? 'is-ready' : 'is-warn'}" id="engine-pill">${ocrSupported ? '本机 OCR 可用' : '使用文本校对'}</span>
              </div>
              <h3>你的图片，不离开浏览器。</h3>
              <p id="ocr-status" role="status" aria-live="polite">${ocrSupported
                ? '选择截图后，会在本机提取文字并按课程表结构解析。识别完成前请保持页面打开。'
                : '当前浏览器（常见为 Windows 版 Edge / Chrome）没有开放本地图片取字能力。图片可以预览，但不会自动变成文字；请用系统截图工具复制课表文字，粘贴到下方文本框。'}</p>
              <div class="ocr-progress-track"><i id="ocr-progress"></i></div>
              <div class="ocr-support" id="ocr-support">${icon('i-lock')} 所有识别与解析都在当前标签页完成</div>
              <button class="text-button" type="button" id="retry-ocr" hidden>${icon('i-scan')} 重新识别这张截图</button>
              ${!ocrSupported ? `
                <div class="ocr-fallback-guide">
                  <strong>图片识别不可用，但文字导入可用</strong>
                  <p>Windows：按 <kbd>Win + Shift + S</kbd> 截图后使用“文本操作”，或按 <kbd>Win + Shift + T</kbd>（PowerToys 文字提取），把文字粘贴到下方。也可以在「示例截图」里体验完整流程。</p>
                  <button class="btn btn-soft btn-sm" type="button" id="focus-ocr-text">${icon('i-sparkle')} 去粘贴课表文字</button>
                </div>
              ` : ''}
            </div>
            <details class="import-text-details" id="ocr-text-details" ${ocrSupported ? '' : 'open'}>
              <summary>${icon('i-image')} 也可以粘贴课表文字 <span class="summary-chevron">${icon('i-chevron')}</span></summary>
              <div class="ocr-text-body">
                <p>每行一门课，例如：周一 08:00-09:40 高等数学 @教二201。第 3-4 节会按常用两节连排时间换算，导入前可逐门修改。识别不完整时，可以先在这里修正原文再解析。</p>
                <textarea class="textarea" id="schedule-ocr-text" placeholder="周一 08:00-09:40 高等数学 @教二201&#10;星期三 第5-6节 大学物理 @教三305"></textarea>
                <div class="ocr-text-actions">
                  <button class="btn btn-dark btn-sm" type="button" id="parse-ocr-text">${icon('i-sparkle')} 解析为课程</button>
                  <button class="text-button" type="button" id="clear-ocr-text">清空文字</button>
                </div>
              </div>
            </details>
            <div class="import-privacy-note">${icon('i-lock')} 图片不会写入 localStorage，也不会被发送到任何服务器；导入后只保存课程名称、星期与时间。</div>
          </aside>
        </div>

        <div class="import-results" id="import-results">
          <div class="import-results-head">
            <div class="import-results-title">
              <div class="import-section-label"><b>REVIEW</b> 校对课程</div>
              <h3>要编入课表的课程 <span id="import-result-count">0 门</span></h3>
            </div>
            <div class="import-result-actions">
              <button class="text-button" type="button" id="select-all-import-rows">全选</button>
              <button class="btn btn-soft btn-sm" type="button" id="add-import-row">${icon('i-plus')} 手动添加</button>
            </div>
          </div>
          <div id="import-feedback" role="status" aria-live="polite"></div>
          <div class="import-empty" id="import-empty">
            ${icon('i-image')}
            <strong>识别结果会出现在这里</strong>
            <p>先上传一张课表截图；或者在右侧直接粘贴识别文字。所有课程都可以在导入前修改。</p>
          </div>
          <div class="import-rows" id="import-rows"></div>
          <div class="import-summary" id="import-summary"></div>
        </div>
      </div>
    `;
  }

  function mountScheduleImportModal({ ocrSupported, autoDemo }) {
    const modal = $('#schedule-import-modal');
    if (!modal) return;
    const stage = $('#screenshot-stage', modal);
    const input = $('#schedule-image-input', modal);
    const fileButton = $('#choose-screenshot', modal);
    const demoButton = $('#load-sample-screenshot', modal);
    const rowsRoot = $('#import-rows', modal);
    const emptyState = $('#import-empty', modal);
    const feedback = $('#import-feedback', modal);
    const summary = $('#import-summary', modal);
    const rawText = $('#schedule-ocr-text', modal);
    const applyButton = $('#apply-schedule-import');
    const engineCard = $('#import-engine-card', modal);
    const enginePill = $('#engine-pill', modal);
    const ocrStatus = $('#ocr-status', modal);
    const ocrSupport = $('#ocr-support', modal);
    const ocrProgress = $('#ocr-progress', modal);
    const retryButton = $('#retry-ocr', modal);
    const details = $('#ocr-text-details', modal);
    const stateRef = {
      rows: [],
      rawText: '',
      imageDataUrl: '',
      imageName: '',
      imageVersion: 0,
      processing: false,
      lastSource: '',
      warnings: []
    };

    function setStep(activeStep) {
      [1, 2, 3].forEach((step) => {
        const element = $(`#import-step-${step}`);
        if (!element) return;
        element.classList.toggle('is-active', step === activeStep);
        element.classList.toggle('is-done', step < activeStep);
      });
    }

    function setEngineState(kind, statusText, supportText = '') {
      engineCard.classList.toggle('is-scanning', kind === 'scanning');
      enginePill.classList.remove('is-ready', 'is-warn', 'is-busy');
      if (kind === 'ready' || (kind === 'idle' && ocrSupported)) enginePill.classList.add('is-ready');
      else if (kind === 'warn') enginePill.classList.add('is-warn');
      else if (kind === 'scanning') enginePill.classList.add('is-busy');
      enginePill.textContent = kind === 'ready'
        ? '本机 OCR 可用'
        : kind === 'scanning'
          ? '正在识别'
          : kind === 'warn'
            ? '需要校对'
            : ocrSupported ? '本机 OCR 可用' : '使用文本校对';
      ocrStatus.textContent = statusText;
      if (supportText) ocrSupport.innerHTML = `${icon('i-lock')} ${esc(supportText)}`;
      if (kind === 'scanning') {
        ocrProgress.style.width = '42%';
      } else if (kind === 'ready') {
        ocrProgress.style.width = '100%';
      } else if (kind === 'warn') {
        ocrProgress.style.width = '100%';
      } else {
        ocrProgress.style.width = '0';
      }
      retryButton.hidden = !(ocrSupported && stateRef.imageDataUrl && !stateRef.processing);
    }

    function setImagePreview(dataUrl, name = '课表截图') {
      stateRef.imageDataUrl = dataUrl;
      stateRef.imageName = name;
      stateRef.imageVersion += 1;
      stage.classList.add('has-image');
      stage.setAttribute('role', 'group');
      stage.setAttribute('aria-label', '课表截图预览');
      stage.removeAttribute('tabindex');
      stage.innerHTML = `
        <div class="screenshot-preview-wrap">
          <img class="screenshot-preview-image" alt="课表截图预览" src="${dataUrl}">
          <div class="screenshot-preview-bar">
            <span class="screenshot-preview-chip">${icon('i-image')} ${esc(name)}</span>
            <button class="screenshot-remove" type="button" id="remove-schedule-image">移除</button>
          </div>
        </div>
      `;
      stage.classList.remove('is-scanning');
      setStep(2);
      const removeButton = $('#remove-schedule-image', stage);
      if (removeButton) {
        removeButton.addEventListener('click', (event) => {
          event.stopPropagation();
          resetImage();
        });
      }
      retryButton.hidden = !ocrSupported;
    }

    function resetImage() {
      stateRef.imageDataUrl = '';
      stateRef.imageName = '';
      stateRef.imageVersion += 1;
      stateRef.rows = [];
      stateRef.rawText = '';
      stateRef.warnings = [];
      stage.classList.remove('has-image', 'is-scanning');
      stage.setAttribute('role', 'button');
      stage.setAttribute('aria-label', '选择或拖入课表截图');
      stage.setAttribute('tabindex', '0');
      stage.innerHTML = `
        <div class="screenshot-placeholder" id="screenshot-placeholder">
          <span class="scan-icon">${icon('i-scan')}</span>
          <strong>拖入或粘贴课表截图</strong>
          <p>支持教务系统网页截图、手机课表截图。尽量保留星期表头和课程时间。</p>
          <span class="drop-format">${icon('i-image')} PNG · JPG · WEBP · ≤ 10MB</span>
        </div>
      `;
      setEngineState('idle', ocrSupported
        ? '选择截图后，会在本机提取文字并按课程表结构解析。'
        : '当前浏览器没有开放本地图片取字能力。你仍可粘贴课表识别文字，或先试用示例截图。');
      ocrSupport.innerHTML = `${icon('i-lock')} 所有识别与解析都在当前标签页完成`;
      setStep(1);
      rawText.value = '';
      $('#ocr-text-details', modal).open = !ocrSupported;
      updateRows();
    }

    function renderConfidence(row) {
      if (isDuplicateScheduleCourse(row)) return '<span class="import-confidence is-duplicate">课表已有</span>';
      if (row.confidence === 'high') return '<span class="import-confidence">自动匹配</span>';
      if (row.confidence === 'medium') return '<span class="import-confidence is-medium">建议校对</span>';
      return '<span class="import-confidence is-low">按位置推断</span>';
    }

    function refreshImportSummary() {
      const selected = stateRef.rows.filter((row) => row.selected);
      const valid = selected.filter((row) => row.name.trim() && row.start && row.end && row.start < row.end);
      const invalid = selected.length - valid.length;
      const duplicates = selected.filter(isDuplicateScheduleCourse).length;
      const totalMinutes = selected.reduce((total, row) => {
        const start = minutesFromHHMM(row.start);
        const end = minutesFromHHMM(row.end);
        return total + (start != null && end != null && end > start ? end - start : 0);
      }, 0);
      const overlaps = getImportOverlapCount(stateRef.rows);
      const countEl = $('#import-result-count', modal);
      if (countEl) countEl.textContent = `${stateRef.rows.length} 门`;
      emptyState.hidden = stateRef.rows.length > 0;
      const selectAllButton = $('#select-all-import-rows', modal);
      if (selectAllButton) {
        selectAllButton.textContent = stateRef.rows.length && stateRef.rows.every((row) => row.selected) ? '全不选' : '全选';
      }
      if (!feedback) return;
      const warnings = Array.isArray(stateRef.warnings) ? stateRef.warnings.slice(0, 3) : [];
      if (!stateRef.rows.length) {
        feedback.innerHTML = '';
      } else if (warnings.length) {
        feedback.innerHTML = `<div class="import-warning-box">${icon('i-info')}<span>${warnings.map(esc).join(' ')}</span></div>`;
      } else if (overlaps) {
        feedback.innerHTML = `<div class="import-warning-box">${icon('i-info')}<span>检测到 ${overlaps} 处与现有课表重叠。导入后这些时段会合并避让，建议再核对一下。</span></div>`;
      } else {
        feedback.innerHTML = `<div class="import-warning-box is-safe">${icon('i-check')}<span>识别结果没有发现与现有课表的时间重叠，可以继续导入。</span></div>`;
      }
      if (summary) {
        summary.innerHTML = stateRef.rows.length ? `
          <span>${icon('i-check')} 已选 <strong>${selected.length}</strong> 门</span>
          <span>${icon('i-clock')} 每周 ${formatDurationShort(totalMinutes)}</span>
          ${duplicates ? `<span>${icon('i-info')} ${duplicates} 门已在课表中，导入时会自动跳过</span>` : ''}
          ${invalid ? `<span style="color:var(--danger)">${icon('i-alert')} ${invalid} 门信息待补全</span>` : ''}
          <span style="margin-left:auto">图片不会被保存或上传</span>
        ` : '';
      }
      if (applyButton) {
        const importable = stateRef.rows.filter((row) => row.selected && row.name.trim() && row.start && row.end && row.start < row.end);
        applyButton.disabled = !importable.length || invalid > 0;
        applyButton.innerHTML = importable.length ? `${icon('i-calendar')} 导入 ${importable.length} 门并自动重排` : '导入并自动重排';
      }
      if (stateRef.rows.length) setStep(3);
      else if (stateRef.imageDataUrl) setStep(2);
      else setStep(1);
    }

    function updateRows() {
      rowsRoot.innerHTML = stateRef.rows.map((row) => {
        const duplicate = isDuplicateScheduleCourse(row);
        return `
          <div class="import-row ${row.selected ? 'is-selected' : ''} ${duplicate ? 'is-duplicate' : ''}" data-import-row-id="${esc(row.id)}">
            <label class="import-check-cell" title="选择这门课">
              <input type="checkbox" data-import-field="selected" ${row.selected ? 'checked' : ''} aria-label="选择 ${esc(row.name || '未命名课程')}">
              <span class="import-check-ui">${icon('i-check')}</span>
            </label>
            <label class="import-field import-name-field">
              <span>课程名称</span>
              <input class="input" type="text" data-import-field="name" value="${esc(row.name)}" placeholder="课程名称" aria-label="课程名称">
            </label>
            <label class="import-field import-day-field">
              <span>星期</span>
              <select class="select" data-import-field="day" aria-label="星期">
                ${WEEKDAY_NAMES.map((day, index) => `<option value="${index + 1}" ${Number(row.day) === index + 1 ? 'selected' : ''}>${day}</option>`).join('')}
              </select>
            </label>
            <label class="import-field import-start-field">
              <span>开始</span>
              <input class="input" type="time" data-import-field="start" value="${esc(row.start)}" aria-label="开始时间">
            </label>
            <label class="import-field import-end-field">
              <span>结束</span>
              <input class="input" type="time" data-import-field="end" value="${esc(row.end)}" aria-label="结束时间">
            </label>
            <label class="import-field import-location-field">
              <span>地点</span>
              <input class="input" type="text" data-import-field="location" value="${esc(row.location || '')}" placeholder="可选" aria-label="地点">
            </label>
            <div class="import-row-state">
              ${renderConfidence(row)}
              <button class="import-delete" type="button" data-import-action="remove-row" data-row-id="${esc(row.id)}" aria-label="删除这门课" title="删除">${icon('i-trash')}</button>
            </div>
          </div>
        `;
      }).join('');
      refreshImportSummary();
    }

    function setRows(courses, source = 'parse') {
      stateRef.rows = courses.map((course) => createImportRow({
        ...course,
        source: course.source || source
      }));
      stateRef.lastSource = source;
      rawText.value = stateRef.rawText || rawText.value;
      updateRows();
    }

    function parseCurrentText(source = 'text') {
      const parsed = parseScheduleText(rawText.value);
      stateRef.rawText = rawText.value;
      stateRef.warnings = parsed.warnings;
      if (parsed.courses.length) {
        setRows(parsed.courses, source);
        setEngineState('ready', `已从文字中解析出 ${parsed.courses.length} 门课程，请核对星期与时间。`, '识别文本已完成本地解析，图片无需上传。');
      } else {
        stateRef.rows = [];
        updateRows();
        setEngineState('warn', '这段文字里没有找到完整课程。请确认每行同时包含星期、时间和课程名。', '也可以手动添加课程行。');
      }
    }

    async function runNativeOCR(imageElement, version) {
      if (!ocrSupported) {
        stateRef.processing = false;
        setEngineState('warn', '当前浏览器不支持本地图片取字。请把课表文字粘贴到下方文本框，系统会自动解析。', '不会上传图片。');
        details.open = true;
        if (rawText) rawText.focus();
        return;
      }
      stateRef.processing = true;
      stage.classList.add('is-scanning');
      setEngineState('scanning', '正在本机读取截图中的文字……', '这可能需要几秒，页面不会上传任何图片。');
      try {
        const detector = new window.TextDetector();
        const detection = detector.detect(imageElement);
        const timeout = new Promise((_, reject) => {
          window.setTimeout(() => reject(new Error('识别超时')), 15000);
        });
        const results = await Promise.race([detection, timeout]);
        if (!modal.isConnected || version !== stateRef.imageVersion) return;
        const fragments = (results || []).map((result) => ({
          text: result.rawValue || result.text || '',
          boundingBox: result.boundingBox || result.box || null
        })).filter((fragment) => fragment.text.trim());
        if (!fragments.length) {
          throw new Error('截图中没有识别到文字');
        }
        const parsed = parseScheduleFromOCR(fragments);
        stateRef.rawText = parsed.linesText || '';
        rawText.value = stateRef.rawText;
        stateRef.warnings = parsed.warnings || [];
        if (parsed.courses.length) {
          stateRef.rows = parsed.courses.map((course) => createImportRow({ ...course, source: 'ocr' }));
          setEngineState('ready', `已识别 ${fragments.length} 段文字，匹配出 ${parsed.courses.length} 门课程。请核对后导入。`, '图片已在当前标签页完成识别，没有上传。');
          updateRows();
          window.setTimeout(() => {
            const results = $('#import-results', modal);
            if (results && results.scrollIntoView) results.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }, 80);
        } else {
          stateRef.rows = [];
          updateRows();
          setEngineState('warn', '识别到了文字，但暂时没能还原成课程。可以在下方文本框校正原文后重新解析。', '图片没有上传。');
          details.open = true;
        }
      } catch (error) {
        stateRef.processing = false;
        stage.classList.remove('is-scanning');
        if (!modal.isConnected || version !== stateRef.imageVersion) return;
        const reason = error && error.message ? error.message : '识别失败';
        setEngineState('warn', `本地识别没有完成（${reason}）。你仍可以通过下方文字校对完成导入。`, '图片没有上传，不会离开当前页面。');
        details.open = true;
        updateRows();
        return;
      }
      stateRef.processing = false;
      stage.classList.remove('is-scanning');
      retryButton.hidden = false;
    }

    function processImageFile(file) {
      if (!file) return;
      if (!file.type || !file.type.startsWith('image/')) {
        toast('请选择一张图片截图。', 'warn');
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        toast('图片超过 10MB，请压缩或裁切后再试。', 'warn');
        return;
      }
      if (!file.type.match(/png|jpeg|jpg|webp|gif/)) {
        toast('请使用 PNG、JPG、WEBP 或 GIF 格式的截图。', 'warn');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const version = stateRef.imageVersion + 1;
        setImagePreview(dataUrl, file.name || '课表截图');
        stateRef.rows = [];
        stateRef.rawText = '';
        stateRef.warnings = [];
        rawText.value = '';
        updateRows();
        if (!ocrSupported) {
          runNativeOCR(null, version);
          return;
        }
        const img = new Image();
        img.onload = () => {
          if (!modal.isConnected) return;
          runNativeOCR(img, version);
        };
        img.onerror = () => {
          setEngineState('warn', '图片预览加载失败，请换一张截图或直接粘贴文字。', '图片没有上传。');
        };
        img.src = dataUrl;
      };
      reader.onerror = () => toast('读取截图失败，请重新选择图片。', 'danger');
      reader.readAsDataURL(file);
    }

    function loadDemoScreenshot() {
      const demoUrl = buildSampleScheduleSvg();
      stateRef.imageVersion += 1;
      setImagePreview(demoUrl, '示例课表截图');
      stateRef.imageName = '示例课表截图';
      stateRef.rawText = SAMPLE_IMPORT_TEXT;
      rawText.value = SAMPLE_IMPORT_TEXT;
      const parsed = parseScheduleText(SAMPLE_IMPORT_TEXT);
      stateRef.warnings = [];
      stateRef.rows = parsed.courses.map((course) => createImportRow({ ...course, confidence: 'high', source: 'demo' }));
      setEngineState('ready', `示例截图解析完成：识别出 ${stateRef.rows.length} 门课程。你可以在下方修改后导入。`, '真实截图会在本机取字；示例仅用于体验流程。');
      setStep(3);
      updateRows();
      window.setTimeout(() => {
        const results = $('#import-results', modal);
        if (results && results.scrollIntoView) results.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }, 80);
    }

    // 初始状态。
    setEngineState(ocrSupported ? 'idle' : 'warn', ocrSupported
      ? '选择截图后，会在本机提取文字并按课程表结构解析。识别完成前请保持页面打开。'
      : '当前浏览器没有开放本地图片取字能力。你仍可粘贴课表识别文字，或先试用示例截图。');
    setStep(1);
    updateRows();

    fileButton.addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (file) processImageFile(file);
      input.value = '';
    });
    stage.addEventListener('click', (event) => {
      if (stateRef.imageDataUrl) return;
      if (event.target.closest('button, input')) return;
      input.click();
    });
    stage.addEventListener('keydown', (event) => {
      if (stateRef.imageDataUrl) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        input.click();
      }
    });
    ['dragenter', 'dragover'].forEach((type) => {
      stage.addEventListener(type, (event) => {
        event.preventDefault();
        stage.classList.add('is-dragging');
      });
    });
    ['dragleave', 'drop'].forEach((type) => {
      stage.addEventListener(type, (event) => {
        event.preventDefault();
        stage.classList.remove('is-dragging');
      });
    });
    stage.addEventListener('drop', (event) => {
      const file = event.dataTransfer?.files?.[0];
      if (file) processImageFile(file);
    });
    demoButton.addEventListener('click', loadDemoScreenshot);
    $('#paste-image-tip', modal).addEventListener('click', () => {
      stage.focus();
      toast('按 Ctrl / ⌘ + V 粘贴剪贴板中的课表截图。', 'info');
    });
    $('#parse-ocr-text', modal).addEventListener('click', () => parseCurrentText('text'));
    const focusOcrText = $('#focus-ocr-text', modal);
    if (focusOcrText) {
      focusOcrText.addEventListener('click', () => {
        details.open = true;
        rawText.focus();
        if (rawText.scrollIntoView) rawText.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
    }
    $('#clear-ocr-text', modal).addEventListener('click', () => {
      rawText.value = '';
      stateRef.rawText = '';
    });
    $('#add-import-row', modal).addEventListener('click', () => {
      const row = createImportRow({ name: '', day: 1, start: '08:00', end: '09:40', confidence: 'low' });
      stateRef.rows.push(row);
      updateRows();
      const rowElement = $(`[data-import-row-id="${row.id}"]`, modal);
      const inputEl = rowElement ? $('[data-import-field="name"]', rowElement) : null;
      if (inputEl) inputEl.focus();
    });
    $('#select-all-import-rows', modal).addEventListener('click', () => {
      const allSelected = stateRef.rows.every((row) => row.selected);
      stateRef.rows.forEach((row) => { row.selected = !allSelected; });
      updateRows();
    });
    retryButton.addEventListener('click', () => {
      if (!stateRef.imageDataUrl || !ocrSupported) return;
      stateRef.rows = [];
      updateRows();
      const version = stateRef.imageVersion;
      const img = new Image();
      img.onload = () => {
        if (modal.isConnected) runNativeOCR(img, version);
      };
      img.onerror = () => setEngineState('warn', '图片预览加载失败，请重新选择截图。', '图片没有上传。');
      img.src = stateRef.imageDataUrl;
      setEngineState('scanning', '正在重新读取截图……', '识别仍在当前标签页完成。');
    });
    function updateRowFromInput(event) {
      const field = event.target.dataset.importField;
      const rowElement = event.target.closest('[data-import-row-id]');
      if (!field || !rowElement) return;
      const row = stateRef.rows.find((item) => item.id === rowElement.dataset.importRowId);
      if (!row) return;
      if (field === 'selected') row.selected = Boolean(event.target.checked);
      else if (field === 'day') row.day = Number(event.target.value);
      else row[field] = event.target.value;
      rowElement.classList.toggle('is-selected', Boolean(row.selected));
      // 不重绘整行，避免每输入一个字就丢失焦点。
      refreshImportSummary();
    }
    rowsRoot.addEventListener('input', updateRowFromInput);
    rowsRoot.addEventListener('change', updateRowFromInput);
    rowsRoot.addEventListener('click', (event) => {
      const button = event.target.closest('[data-import-action="remove-row"]');
      if (!button) return;
      stateRef.rows = stateRef.rows.filter((row) => row.id !== button.dataset.rowId);
      updateRows();
    });
    applyButton.addEventListener('click', () => {
      applyScheduleImport(stateRef);
    });
    if (autoDemo) {
      window.setTimeout(loadDemoScreenshot, 120);
    }

    // 供全局粘贴事件调用。
    if (modalContext) {
      modalContext.scheduleImageHandler = processImageFile;
    }
  }

  function applyScheduleImport(importState) {
    if (!importState || !state) return;
    const selected = importState.rows.filter((row) => row.selected);
    if (!selected.length) {
      toast('还没有选中任何课程。', 'warn');
      return;
    }
    const invalid = selected.filter((row) => !String(row.name || '').trim() || !row.start || !row.end || row.start >= row.end);
    if (invalid.length) {
      toast('还有课程缺少名称或时间，请先补全。', 'warn');
      return;
    }
    const existingKeys = new Set(state.profile.unavailable.map(getExistingScheduleKey));
    const added = [];
    selected.forEach((row) => {
      const name = row.name.trim();
      const key = getImportedCourseKey({ name, day: Number(row.day), start: row.start, end: row.end });
      if (existingKeys.has(key)) return;
      existingKeys.add(key);
      added.push({
        id: uid('imported'),
        label: name,
        type: 'course',
        day: clamp(Number(row.day) || 1, 1, 7),
        start: row.start,
        end: row.end,
        location: row.location || '',
        importedAt: new Date().toISOString(),
        source: 'screenshot'
      });
    });
    if (!added.length) {
      toast('这些课程已经在课表里了，没有新增内容。', 'info');
      return;
    }
    added.forEach((course) => {
      state.profile.unavailable.push(course);
      ensureCoursePriority(course.label);
    });
    state.meta.lastScheduleImport = {
      at: new Date().toISOString(),
      count: added.length,
      extracted: importState.rows.length,
      source: importState.lastSource || 'screenshot'
    };
    state.meta.configDirty = true;
    const result = regenerateAllPlans({ source: 'screenshot-import' });
    state.meta.configDirty = false;
    saveState();
    closeModal();
    navigate('week');
    const totalScheduled = result.assignments.size;
    toast(`已从截图导入 ${added.length} 门课程，并重新排入 ${totalScheduled} 个任务步骤。`, 'success', 5600);
  }

  /* ======================================================================
     5.9 数据导入导出与插件结果渲染
     ====================================================================== */
  function buildExportBundle() {
    return {
      app: 'DDL 不爆炸',
      schemaVersion: 1,
      exportKind: 'full-backup',
      exportedAt: new Date().toISOString(),
      note: '包含全部任务、课表、排期、行为记录、目标与已导入的插件结果；可直接交给 dsh-plugin-ddl-coach。',
      profile: deepClone(state.profile),
      tasks: deepClone(state.tasks),
      plan: deepClone(state.plan),
      behaviorLog: deepClone(Array.isArray(state.behaviorLog) ? state.behaviorLog : []),
      goals: deepClone(Array.isArray(state.goals) ? state.goals : []),
      pluginResults: deepClone(Array.isArray(state.pluginResults) ? state.pluginResults : []),
      meta: {
        lastScheduleImport: state.meta?.lastScheduleImport || null,
        lastRescue: state.meta?.lastRescue || null,
        lastCascade: state.meta?.lastCascade || null
      }
    };
  }

  function downloadJsonFile(data, filename) {
    const text = JSON.stringify(data, null, 2);
    const safeName = filename || `ddl-no-boom-${new Date().toISOString().slice(0, 10)}.json`;
    try {
      const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = safeName;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      window.setTimeout(() => {
        anchor.remove();
        URL.revokeObjectURL(url);
      }, 500);
    } catch (error) {
      const anchor = document.createElement('a');
      anchor.href = `data:application/json;charset=utf-8,${encodeURIComponent(text)}`;
      anchor.download = safeName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    }
  }

  function exportAllData() {
    const bundle = buildExportBundle();
    const stamp = new Date();
    const filename = `ddl-no-boom-${dateKey(stamp)}-${pad2(stamp.getHours())}${pad2(stamp.getMinutes())}.json`;
    downloadJsonFile(bundle, filename);
    toast('已导出全部数据，可以直接交给 Harness 插件。', 'success');
  }

  function normalizePluginKind(kind) {
    const text = String(kind || '').toLowerCase().replace(/[\s-]+/g, '_');
    if (['behavior_analysis', 'behavior_analytics', 'behavior', 'behaviour_analysis'].includes(text)) return 'behavior_analysis';
    if (['goal_prediction', 'goal_forecast', 'goal_plan', 'goal'].includes(text)) return 'goal_prediction';
    if (['task_plan', 'task_planning', 'plan'].includes(text)) return 'task_plan';
    if (['ddl_rescue', 'emergency_rescue', 'rescue'].includes(text)) return 'ddl_rescue';
    return '';
  }

  function normalizePluginResult(payload) {
    if (!payload || typeof payload !== 'object') return null;
    let candidate = payload;
    if (candidate.result && typeof candidate.result === 'object') {
      candidate = candidate.result.value && typeof candidate.result.value === 'object'
        ? candidate.result.value
        : candidate.result;
    }
    let kind = normalizePluginKind(candidate.kind || candidate.type || candidate.operation || candidate.tool);
    if (!kind) {
      if (candidate.behavior || candidate.profile?.archetype) kind = 'behavior_analysis';
      else if (candidate.goal || candidate.phasePlan || candidate.phases) kind = 'goal_prediction';
      else if (candidate.subtasks || candidate.schedule) kind = 'task_plan';
    }
    if (!kind) return null;
    let data = candidate.data;
    if (!data || typeof data !== 'object') {
      if (kind === 'behavior_analysis' && candidate.behavior) data = candidate.behavior;
      else if (kind === 'goal_prediction' && (candidate.goal || candidate.phasePlan)) data = candidate;
      else if ((kind === 'task_plan' || kind === 'ddl_rescue') && (candidate.subtasks || candidate.schedule)) data = candidate;
      else data = candidate;
    }
    return {
      schemaVersion: candidate.schemaVersion || 1,
      kind,
      source: candidate.source || candidate.tool || 'dsh-plugin-ddl-coach',
      generatedAt: candidate.generatedAt || new Date().toISOString(),
      data,
      raw: payload
    };
  }

  function extractJsonFromText(text) {
    let value = String(text || '').trim();
    const fenced = value.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) value = fenced[1].trim();
    if (!value.startsWith('{') && !value.startsWith('[')) {
      const objectStart = value.indexOf('{');
      const arrayStart = value.indexOf('[');
      const start = objectStart < 0 ? arrayStart : arrayStart < 0 ? objectStart : Math.min(objectStart, arrayStart);
      if (start > 0) {
        const end = Math.max(value.lastIndexOf('}'), value.lastIndexOf(']'));
        if (end > start) value = value.slice(start, end + 1);
      }
    }
    return value;
  }

  function parseDataImportText(text) {
    let parsed;
    try {
      parsed = JSON.parse(extractJsonFromText(text));
    } catch (error) {
      return { error: 'JSON 格式不正确：' + error.message + '（可以直接粘贴 Harness 工具返回的整个 JSON 代码块）' };
    }
    if (Array.isArray(parsed)) {
      const records = parsed.map((record) => makeBehaviorRecord(record));
      if (!records.length) return { error: '这个数组里没有可识别的历史记录。' };
      return { type: 'history', records, raw: parsed };
    }
    if (parsed && typeof parsed === 'object') {
      // 完整备份：必须有任务与档案
      if (Array.isArray(parsed.tasks) && parsed.profile && typeof parsed.profile === 'object') {
        return { type: 'bundle', bundle: parsed, raw: parsed };
      }
      // 插件输出
      const plugin = normalizePluginResult(parsed);
      if (plugin) return { type: 'plugin', plugin, raw: parsed };
      // 仅行为历史
      if (Array.isArray(parsed.behaviorLog) || Array.isArray(parsed.history) || Array.isArray(parsed.records)) {
        const records = (parsed.behaviorLog || parsed.history || parsed.records).map((record) => makeBehaviorRecord(record));
        if (records.length) return { type: 'history', records, raw: parsed };
      }
      if (parsed.app === 'DDL 不爆炸' && parsed.schemaVersion) {
        return { error: '这看起来是 DDL 不爆炸的导出文件，但缺少 profile 或 tasks，无法完整恢复。' };
      }
    }
    return { error: '无法识别这份 JSON。请导入完整备份、行为记录数组或 Harness 插件结果。' };
  }

  function getImportPreviewSummary(preview) {
    if (!preview) return null;
    if (preview.type === 'bundle') {
      const bundle = preview.bundle;
      const taskCount = Array.isArray(bundle.tasks) ? bundle.tasks.length : 0;
      const subtaskCount = Array.isArray(bundle.tasks) ? sum(bundle.tasks.map((task) => Array.isArray(task.subtasks) ? task.subtasks.length : 0)) : 0;
      const recordCount = Array.isArray(bundle.behaviorLog) ? bundle.behaviorLog.length : 0;
      return {
        type: 'bundle',
        title: '完整数据备份',
        tone: 'danger',
        description: '导入后会替换当前浏览器中的全部任务、课表、排期、行为记录与目标。',
        facts: [
          { label: '任务', value: `${taskCount} 个` },
          { label: '子任务', value: `${subtaskCount} 个` },
          { label: '行为记录', value: `${recordCount} 条` },
          { label: '导出时间', value: bundle.exportedAt ? formatDateTimeShort(bundle.exportedAt) : '未知' }
        ],
        applyLabel: '覆盖并恢复数据'
      };
    }
    if (preview.type === 'plugin') {
      const labels = {
        behavior_analysis: '行为分析报告',
        goal_prediction: '目标预测结果',
        task_plan: '任务拆解与排期',
        ddl_rescue: 'DDL 急救方案'
      };
      return {
        type: 'plugin',
        title: labels[preview.plugin.kind] || '插件结果',
        tone: 'safe',
        description: '这份结果会在网页中渲染展示，不会覆盖你现有的任务和行为记录。',
        facts: [
          { label: '来源', value: preview.plugin.source || 'Harness 插件' },
          { label: '生成时间', value: formatDateTimeShort(preview.plugin.generatedAt) },
          { label: '结果类型', value: preview.plugin.kind }
        ],
        applyLabel: '导入并查看结果'
      };
    }
    if (preview.type === 'history') {
      return {
        type: 'history',
        title: '行为历史记录',
        tone: 'safe',
        description: `将合并 ${preview.records.length} 条历史记录；同 ID 的记录会更新，不会删除现有数据。`,
        facts: [
          { label: '记录数', value: `${preview.records.length} 条` },
          { label: '最早记录', value: formatDateCN(new Date(Math.min(...preview.records.map((record) => new Date(record.completedAt).getTime()))), false) }
        ],
        applyLabel: '合并历史记录'
      };
    }
    return null;
  }

  function openDataImportModal() {
    openModal({
      eyebrow: 'DATA PORT · 本地 JSON',
      title: '导入数据，或接住插件的分析结果。',
      subtitle: '支持完整数据备份、历史行为记录数组，以及 DeepSeek Harness 插件输出的结构化 JSON。文件只在浏览器内解析。',
      size: 'modal-wide',
      content: `
        <div class="data-import-modal" id="data-import-modal">
          <div class="data-import-grid">
            <div class="data-import-source">
              <div class="import-section-label"><b>INPUT</b> JSON 数据</div>
              <div class="json-dropzone" id="json-dropzone" tabindex="0" role="button" aria-label="选择或拖入 JSON 文件">
                <input class="sr-only" id="json-file-input" type="file" accept=".json,application/json" tabindex="-1">
                <span class="json-drop-icon">${icon('i-file')}</span>
                <strong>拖入 .json 文件，或点击选择</strong>
                <p>也可以从 Harness 的工具结果中复制整段 JSON，粘贴到下方。</p>
                <button class="btn btn-outline btn-sm" type="button" id="choose-json-file">${icon('i-upload')} 选择文件</button>
              </div>
              <div class="data-import-divider"><span>或直接粘贴 JSON</span></div>
              <textarea class="textarea data-json-textarea" id="data-json-text" rows="9" placeholder='{"kind":"behavior_analysis", ...}'></textarea>
              <div class="data-import-tools">
                <button class="btn btn-dark btn-sm" type="button" id="inspect-json">${icon('i-scan')} 检查内容</button>
                <button class="text-button" type="button" id="export-before-import">${icon('i-download')} 先导出当前数据</button>
              </div>
            </div>
            <div class="data-import-preview-column">
              <div class="import-section-label"><b>PREVIEW</b> 导入预览</div>
              <div class="data-import-preview" id="data-import-preview">
                <div class="data-import-placeholder">${icon('i-file')}<strong>等待数据</strong><span>导入前会先完成格式检查，并告诉你会发生什么。</span></div>
              </div>
              <div class="data-import-privacy">${icon('i-lock')} 数据只在当前标签页解析；导入插件结果不会上传或替换现有任务。</div>
            </div>
          </div>
        </div>
      `,
      footer: `
        <span class="modal-foot-note">插件结果由 DeepSeek Harness 生成，网页只负责可视化与保存。</span>
        <button class="btn btn-soft btn-sm" type="button" data-action="close-modal">取消</button>
        <button class="btn btn-accent btn-sm" type="button" id="apply-data-import" disabled>导入数据</button>
      `,
      onMount: () => mountDataImportModal()
    });
  }

  function mountDataImportModal() {
    const modal = $('#data-import-modal');
    if (!modal) return;
    const input = $('#json-file-input', modal);
    const dropzone = $('#json-dropzone', modal);
    const textarea = $('#data-json-text', modal);
    const previewRoot = $('#data-import-preview', modal);
    const applyButton = $('#apply-data-import');
    let preview = null;

    function renderPreview() {
      if (!preview) {
        previewRoot.innerHTML = `<div class="data-import-placeholder">${icon('i-file')}<strong>等待数据</strong><span>导入前会先完成格式检查，并告诉你会发生什么。</span></div>`;
        applyButton.disabled = true;
        applyButton.textContent = '导入数据';
        return;
      }
      if (preview.error) {
        previewRoot.innerHTML = `<div class="data-import-error">${icon('i-alert')}<strong>无法导入</strong><p>${esc(preview.error)}</p></div>`;
        applyButton.disabled = true;
        applyButton.textContent = '导入数据';
        return;
      }
      const summary = getImportPreviewSummary(preview);
      previewRoot.innerHTML = `
        <div class="data-import-preview-card tone-${summary.tone}">
          <div class="data-import-preview-head">
            <span class="badge ${summary.tone === 'danger' ? 'danger' : summary.tone === 'safe' ? 'safe' : 'neutral'}">${summary.type === 'bundle' ? '完整备份' : summary.type === 'plugin' ? '插件结果' : '行为记录'}</span>
            <span>格式检查通过</span>
          </div>
          <h3>${esc(summary.title)}</h3>
          <p>${esc(summary.description)}</p>
          <div class="data-import-facts">
            ${summary.facts.map((fact) => `<div><span>${esc(fact.label)}</span><strong>${esc(fact.value)}</strong></div>`).join('')}
          </div>
          <div class="data-import-warning">${summary.tone === 'danger' ? icon('i-alert') : icon('i-check')} ${summary.tone === 'danger' ? '建议先导出当前数据作为备份。' : '不会影响现有数据，可放心继续。'}</div>
        </div>
      `;
      applyButton.disabled = false;
      applyButton.textContent = summary.applyLabel;
    }

    function inspectText(text) {
      if (!text || !text.trim()) {
        preview = { error: '还没有粘贴 JSON。' };
        renderPreview();
        return;
      }
      if (text.length > 15 * 1024 * 1024) {
        preview = { error: 'JSON 文件超过 15MB，请先精简数据。' };
        renderPreview();
        return;
      }
      preview = parseDataImportText(text);
      renderPreview();
    }

    function readJsonFile(file) {
      if (!file) return;
      if (!/json|text/.test(file.type) && !file.name.toLowerCase().endsWith('.json')) {
        toast('请选择 .json 文件。', 'warn');
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        toast('JSON 文件超过 15MB，请先精简数据。', 'warn');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        textarea.value = String(reader.result || '');
        inspectText(textarea.value);
      };
      reader.onerror = () => toast('读取 JSON 文件失败。', 'danger');
      reader.readAsText(file);
    }

    function applyImport() {
      if (!preview || preview.error) return;
      if (preview.type === 'bundle') {
        if (!window.confirm('导入完整备份会覆盖当前浏览器中的全部任务、课表、目标与行为记录。确定继续吗？')) return;
        const imported = ensureStateShape({
          version: APP_VERSION,
          profile: preview.bundle.profile,
          tasks: preview.bundle.tasks,
          plan: preview.bundle.plan || { generatedAt: new Date().toISOString(), buffers: [] },
          behaviorLog: preview.bundle.behaviorLog || [],
          goals: preview.bundle.goals || [],
          pluginResults: preview.bundle.pluginResults || [],
          meta: preview.bundle.meta || {}
        });
        recomputeState(imported);
        state = imported;
        ui.activeGoalId = null;
        ui.goalFormNew = false;
        ui.weekOffset = 0;
        saveState();
        closeModal();
        navigate('today');
        toast('完整数据已恢复。', 'success');
        return;
      }
      if (preview.type === 'history') {
        const existing = Array.isArray(state.behaviorLog) ? state.behaviorLog : [];
        const map = new Map(existing.map((record) => [record.id, record]));
        preview.records.forEach((record) => {
          map.set(record.id, makeBehaviorRecord(record));
        });
        state.behaviorLog = Array.from(map.values()).sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
        saveState();
        closeModal();
        navigate('behavior');
        toast(`已合并 ${preview.records.length} 条行为记录。`, 'success');
        return;
      }
      if (preview.type === 'plugin') {
        const normalized = preview.plugin;
        const stored = {
          id: uid('plugin'),
          kind: normalized.kind,
          source: normalized.source,
          generatedAt: normalized.generatedAt,
          importedAt: new Date().toISOString(),
          data: normalized.data,
          raw: normalized.raw
        };
        if (!Array.isArray(state.pluginResults)) state.pluginResults = [];
        state.pluginResults.push(stored);
        state.pluginResults = state.pluginResults.slice(-20);
        saveState();
        closeModal();
        if (stored.kind === 'behavior_analysis') navigate('behavior');
        else if (stored.kind === 'goal_prediction') navigate('goal');
        window.setTimeout(() => openPluginResultModal(stored), 260);
        toast('插件结果已导入并保存。', 'success');
      }
    }

    $('#choose-json-file', modal).addEventListener('click', () => input.click());
    dropzone.addEventListener('click', (event) => {
      if (event.target.closest('button, input')) return;
      input.click();
    });
    dropzone.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        input.click();
      }
    });
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (file) readJsonFile(file);
      input.value = '';
    });
    ['dragenter', 'dragover'].forEach((type) => {
      dropzone.addEventListener(type, (event) => {
        event.preventDefault();
        dropzone.classList.add('is-dragging');
      });
    });
    ['dragleave', 'drop'].forEach((type) => {
      dropzone.addEventListener(type, (event) => {
        event.preventDefault();
        dropzone.classList.remove('is-dragging');
      });
    });
    dropzone.addEventListener('drop', (event) => {
      readJsonFile(event.dataTransfer?.files?.[0]);
    });
    $('#inspect-json', modal).addEventListener('click', () => inspectText(textarea.value));
    $('#export-before-import', modal).addEventListener('click', exportAllData);
    applyButton.addEventListener('click', applyImport);
  }

  function renderPluginResultLoadingFallback(data) {
    return `<pre class="plugin-json-block">${esc(JSON.stringify(data, null, 2))}</pre>`;
  }

  function openPluginResultModal(result) {
    if (!result) return;
    const data = result.data || {};
    const labels = {
      behavior_analysis: ['行为分析报告', 'BEHAVIOR ANALYSIS'],
      goal_prediction: ['目标预测结果', 'GOAL FORECAST'],
      task_plan: ['任务拆解与排期', 'TASK PLAN'],
      ddl_rescue: ['DDL 急救方案', 'DDL RESCUE']
    };
    const [title, eyebrow] = labels[result.kind] || ['插件结果', 'PLUGIN RESULT'];
    let content = '';
    if (result.kind === 'behavior_analysis') {
      const overview = data.overview || {};
      const profile = data.profile || {};
      const byType = Array.isArray(data.byType) ? data.byType : [];
      const weeks = Array.isArray(data.highPressureWeeks) ? data.highPressureWeeks : (Array.isArray(data.pressureWeeks) ? data.pressureWeeks.filter((week) => week.level !== 'safe') : []);
      const insights = Array.isArray(data.insights) ? data.insights : [];
      content = `
        <div class="plugin-result-hero">
          <span class="plugin-result-source">${icon('i-sparkle')} ${esc(result.source || 'DeepSeek Harness')} · ${formatDateTimeShort(result.generatedAt || result.importedAt)}</span>
          <h3>${esc(profile.archetype || '你的行为画像')}</h3>
          <p>${esc(profile.summary || '插件已生成行为分析报告。')}</p>
          ${Array.isArray(profile.tags) && profile.tags.length ? `<div class="plugin-result-tags">${profile.tags.map((tag) => `<span>${esc(tag)}</span>`).join('')}</div>` : ''}
        </div>
        <div class="plugin-result-kpis">
          <div><span>实际 / 预估</span><strong>${overview.ratio ? Math.round(overview.ratio * 100) : (overview.deviationPct != null ? 100 + overview.deviationPct : '—')}%</strong></div>
          <div><span>拖延率</span><strong>${overview.delayRate ?? '—'}%</strong></div>
          <div><span>按时率</span><strong>${overview.onTimeRate ?? '—'}%</strong></div>
          <div><span>高压周</span><strong>${weeks.length}</strong></div>
        </div>
        ${byType.length ? `
          <div class="plugin-section-title">任务类型偏差</div>
          <div class="plugin-type-list">
            ${byType.slice(0, 6).map((item) => `<div><span>${esc(item.label || item.type || '其他')}</span><strong>${item.overrunPct != null ? `${item.overrunPct > 0 ? '+' : ''}${item.overrunPct}%` : '—'}</strong><small>拖延 ${item.delayRate ?? '—'}%</small></div>`).join('')}
          </div>
        ` : ''}
        ${insights.length ? `
          <div class="plugin-section-title">插件洞察</div>
          <div class="plugin-insight-list">
            ${insights.slice(0, 5).map((item, index) => `<div><span>${pad2(index + 1)}</span><p><strong>${esc(item.title || '洞察')}</strong>${esc(item.detail || item.text || '')}</p></div>`).join('')}
          </div>
        ` : ''}
        ${Array.isArray(profile.strengths) && profile.strengths.length ? `<div class="plugin-note-list"><strong>优势</strong>${profile.strengths.map((item) => `<p>${icon('i-check')} ${esc(item)}</p>`).join('')}</div>` : ''}
        ${Array.isArray(profile.risks) && profile.risks.length ? `<div class="plugin-note-list is-risk"><strong>风险</strong>${profile.risks.map((item) => `<p>${icon('i-alert')} ${esc(item)}</p>`).join('')}</div>` : ''}
      `;
    } else if (result.kind === 'goal_prediction') {
      const goal = data.goal || {};
      const phases = Array.isArray(data.phasePlan) ? data.phasePlan : (Array.isArray(data.phases) ? data.phases : []);
      const bottlenecks = Array.isArray(data.bottlenecks) ? data.bottlenecks : [];
      const recommendations = Array.isArray(data.recommendations) ? data.recommendations : [];
      content = `
        <div class="plugin-result-hero">
          <span class="plugin-result-source">${icon('i-sparkle')} ${esc(result.source || 'DeepSeek Harness')} · ${formatDateTimeShort(result.generatedAt || result.importedAt)}</span>
          <h3>${esc(goal.title || data.title || '目标预测结果')}</h3>
          <p>${esc(data.summary || data.conclusion || '插件已完成可行性预测与阶段拆解。')}</p>
        </div>
        <div class="plugin-result-kpis">
          <div><span>可行性</span><strong>${data.feasibilityScore ?? '—'}${data.feasibilityScore != null ? '/100' : ''}</strong></div>
          <div><span>需要投入</span><strong>${data.requiredHours ?? data.estimatedHours ?? '—'}h</strong></div>
          <div><span>可用时间</span><strong>${data.availableHours ?? '—'}h</strong></div>
          <div><span>时间缺口</span><strong>${data.gapHours != null ? `${data.gapHours > 0 ? '+' : ''}${data.gapHours}h` : '—'}</strong></div>
        </div>
        ${phases.length ? `
          <div class="plugin-section-title">阶段计划</div>
          <div class="plugin-phase-list">
            ${phases.map((phase, index) => `
              <div>
                <span class="plugin-phase-num">${pad2(index + 1)}</span>
                <div><strong>${esc(phase.title || phase.name || '阶段')}</strong><p>${esc(phase.focus || phase.description || '')}</p>${phase.hours ? `<small>${phase.hours}h</small>` : ''}</div>
              </div>
            `).join('')}
          </div>
        ` : ''}
        ${bottlenecks.length ? `<div class="plugin-section-title">瓶颈预判</div><div class="plugin-note-list is-risk">${bottlenecks.map((item) => `<p>${icon('i-alert')} <span><strong>${esc(item.title || '瓶颈')}</strong>${esc(item.detail || item.text || '')}</span></p>`).join('')}</div>` : ''}
        ${recommendations.length ? `<div class="plugin-section-title">行动建议</div><ol class="plugin-recommendation-list">${recommendations.map((item) => `<li>${esc(typeof item === 'string' ? item : item.text || item.detail || '')}</li>`).join('')}</ol>` : ''}
      `;
    } else if (result.kind === 'task_plan' || result.kind === 'ddl_rescue') {
      const task = data.task || {};
      const subtasks = Array.isArray(data.subtasks) ? data.subtasks : (Array.isArray(data.plan) ? data.plan : []);
      const schedule = Array.isArray(data.schedule) ? data.schedule : [];
      const risks = Array.isArray(data.risks) ? data.risks : (Array.isArray(data.riskNotes) ? data.riskNotes : []);
      const tradeoffs = Array.isArray(data.tradeoffs) ? data.tradeoffs : [];
      content = `
        <div class="plugin-result-hero">
          <span class="plugin-result-source">${icon('i-sparkle')} ${esc(result.source || 'DeepSeek Harness')} · ${formatDateTimeShort(result.generatedAt || result.importedAt)}</span>
          <h3>${esc(task.name || data.taskName || title)}</h3>
          <p>${esc(data.summary || data.conclusion || '插件已返回任务拆解与排期建议。')}</p>
        </div>
        ${subtasks.length ? `<div class="plugin-section-title">拆解步骤</div><div class="plugin-task-list">${subtasks.map((item, index) => `<div><span>${pad2(index + 1)}</span><div><strong>${esc(item.name || item.title || '步骤')}</strong><p>${esc(item.completionCriteria || item.criteria || '')}</p></div>${item.estimated || item.minutes ? `<em>${item.estimated || item.minutes}m</em>` : ''}</div>`).join('')}</div>` : ''}
        ${schedule.length ? `<div class="plugin-section-title">建议排期</div><div class="plugin-schedule-list">${schedule.map((item) => `<div><span>${esc(item.taskName || item.name || '任务')}</span><strong>${esc(item.planDate || item.date || '')} ${esc(item.start || '')}–${esc(item.end || '')}</strong></div>`).join('')}</div>` : ''}
        ${risks.length ? `<div class="plugin-section-title">风险备注</div><div class="plugin-note-list is-risk">${risks.map((item) => `<p>${icon('i-alert')} ${esc(typeof item === 'string' ? item : item.text || item.detail || '')}</p>`).join('')}</div>` : ''}
        ${tradeoffs.length ? `<div class="plugin-section-title">取舍说明</div><ol class="plugin-recommendation-list">${tradeoffs.map((item) => `<li>${esc(typeof item === 'string' ? item : item.text || item.detail || '')}</li>`).join('')}</ol>` : ''}
      `;
    }
    if (!content.trim()) content = renderPluginResultLoadingFallback(data);
    content += `
      <details class="plugin-raw-details">
        <summary>${icon('i-file')} 查看原始结构化 JSON</summary>
        <pre class="plugin-json-block">${esc(JSON.stringify(result.raw || result.data || data, null, 2))}</pre>
      </details>
    `;
    openModal({
      eyebrow: `HARNESS PLUGIN · ${eyebrow}`,
      title,
      subtitle: '以下内容由 DeepSeek Harness 插件生成，导入网页后只用于展示与会话内保存。',
      size: 'modal-wide',
      content,
      footer: `
        <span class="modal-foot-note">插件结果已保存在本机，不会自动修改任务与课表。</span>
        <button class="btn btn-outline btn-sm" type="button" id="download-plugin-result">${icon('i-download')} 导出结果</button>
        <button class="btn btn-dark btn-sm" type="button" data-action="close-modal">关闭</button>
      `,
      onMount: () => {
        const button = $('#download-plugin-result');
        if (button) button.addEventListener('click', () => downloadJsonFile(result.raw || result, `ddl-plugin-${result.kind}-${dateKey(new Date())}.json`));
      }
    });
  }

  function renderRecentPluginResults() {
    const results = Array.isArray(state.pluginResults) ? state.pluginResults : [];
    if (!results.length) return '';
    const labels = {
      behavior_analysis: '行为分析',
      goal_prediction: '目标预测',
      task_plan: '任务排期',
      ddl_rescue: 'DDL 急救'
    };
    const seen = new Set();
    const latest = [...results].reverse().filter((result) => {
      if (seen.has(result.kind)) return false;
      seen.add(result.kind);
      return true;
    }).slice(0, 4);
    return `
      <div class="recent-plugin-results">
        <div class="recent-plugin-results-head"><span>${icon('i-sparkle')} 已导入的 Harness 插件结果</span><small>${results.length} 条记录</small></div>
        ${latest.map((result) => `
          <button type="button" data-action="open-plugin-result" data-kind="${esc(result.kind)}">
            <span>${esc(labels[result.kind] || result.kind)}</span>
            <small>${formatDateTimeShort(result.importedAt)}</small>
            ${icon('i-arrow')}
          </button>
        `).join('')}
      </div>
    `;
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
              <div class="schedule-import-card">
                <span class="schedule-import-mark">${icon('i-image')}</span>
                <div class="schedule-import-copy">
                  <div class="schedule-import-eyebrow">SCREENSHOT TO SCHEDULE <span class="badge lime">本地处理</span></div>
                  <h3>有课表截图？直接拖进来。</h3>
                  <p>自动识别课程、星期与时间，确认后写入课表，并重新为所有任务排期。</p>
                  <div class="schedule-import-meta">
                    <span>${icon('i-lock')} 图片不上传</span>
                    <span>PNG / JPG · ≤ 10MB</span>
                    ${state.meta.lastScheduleImport ? `<span class="import-last">${icon('i-check')} 上次导入 ${state.meta.lastScheduleImport.count} 门 · ${formatDateTimeShort(state.meta.lastScheduleImport.at)}</span>` : ''}
                  </div>
                </div>
                <div class="schedule-import-actions">
                  <button class="btn btn-dark btn-sm" type="button" data-action="import-schedule">
                    ${icon('i-upload')} 截图导入课表
                  </button>
                  <button class="text-button" type="button" data-action="demo-screenshot">${icon('i-scan')} 试用示例截图</button>
                </div>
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
                  <h2>${icon('i-users')} 个人资料</h2>
                  <p class="config-helper">只影响本机问候和显示，不会公开到学习社区。</p>
                </div>
              </div>
              <div class="config-field">
                <div class="config-label-row">
                  <label for="display-name">显示昵称</label>
                  <span>今日救援顶部会显示</span>
                </div>
                <input class="input" id="display-name" type="text" maxlength="12"
                  value="${esc(state.profile.displayName || '林同学')}"
                  data-config="profile" data-field="displayName" placeholder="例如：林同学">
              </div>
              <div class="config-field">
                <div class="config-label-row">
                  <label for="profile-major">专业 / 方向</label>
                  <span>显示在日期旁边</span>
                </div>
                <input class="input" id="profile-major" type="text" maxlength="24"
                  value="${esc(state.profile.major || '')}"
                  data-config="profile" data-field="major" placeholder="例如：新闻传播学 / 计算机科学">
                <p class="config-helper" style="margin-top:6px">修改后自动保存在本机；回到「今日救援」即可看到。</p>
              </div>
            </section>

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
              <p class="config-helper" style="margin-top:8px">点右侧 × 只从优先级列表移除，不删任务和课表；改完权重后，点底部「保存并重新生成计划」才会影响排期。</p>
              ${(state.profile.hiddenCourses || []).length ? `<button class="text-button" type="button" data-action="restore-hidden-courses">恢复已移除的 ${state.profile.hiddenCourses.length} 门课程</button>` : ''}
            </section>

            <section class="panel config-section">
              <div class="panel-heading">
                <div>
                  <h2>${icon('i-lock')} 数据与演示</h2>
                  <p class="config-helper">所有内容只保存在这个浏览器。清理浏览器站点数据会一并移除。</p>
                </div>
              </div>
              <div class="data-note">${icon('i-info')}<span>数据导出包含全部任务、课表、计划、行为记录、目标和插件结果，可直接交给 DeepSeek Harness 插件分析。</span></div>
              <div class="data-actions data-actions-primary">
                <button class="btn btn-dark btn-sm" type="button" data-action="export-data">${icon('i-download')} 导出全部数据</button>
                <button class="btn btn-outline btn-sm" type="button" data-action="import-data">${icon('i-upload')} 导入数据 / 插件结果</button>
              </div>
              ${renderRecentPluginResults()}
              <div class="data-actions">
                <button class="btn btn-soft btn-sm" type="button" data-action="demo-guide">${icon('i-play')} 演示导览</button>
                <button class="btn btn-outline btn-sm" type="button" data-action="load-course-tasks">${icon('i-upload')} 载入 8 个课程任务</button>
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
                <span class="ai-source">AI 接口预留</span>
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
                <small>由本地规则生成 · 接入大模型后可获得更个性化的复盘文案</small>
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

  /*
   * =====================================================================
   * 大模型接口预留（当前版本不发起任何网络请求）
   * ---------------------------------------------------------------------
   * 未来如果接入 AI，只需要把 getReviewData() 的结果整理成摘要，替换本地
   * suggestions 即可。接口示例：
   *
   * async function generateAIReview(reviewSummary) {
   *   const response = await fetch('/api/weekly-review', {
   *     method: 'POST',
   *     headers: { 'Content-Type': 'application/json' },
   *     body: JSON.stringify({
   *       summary: reviewSummary,
   *       instruction: '请以克制、具体、不评判的语气给出三条可执行建议'
   *     })
   *   });
   *   if (!response.ok) throw new Error('AI review failed');
   *   return response.json();
   * }
   *
   * 调用失败时必须回退到 generateReviewSuggestions()，保证离线也能使用。
   * =====================================================================
   */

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

  const QUICK_DATE_PATTERNS = {
    iso: /(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[ T](\d{1,2})[:：](\d{2}))?/,
    cn: /(\d{1,2})月(\d{1,2})日(?:[ T]?(\d{1,2})[:：](\d{2}))?/,
    slash: /(?<!\d)(\d{1,2})[\/-](\d{1,2})(?!\d)(?:[ T](\d{1,2})[:：](\d{2}))?/,
    relative: /(今天|明天|后天|大后天)/,
    week: /(本周|这周|下周|下下周|周)([一二三四五六日天])/
  };

  function stripQuickDatePhrases(text) {
    return String(text || '')
      .replace(QUICK_DATE_PATTERNS.iso, ' ')
      .replace(QUICK_DATE_PATTERNS.cn, ' ')
      .replace(QUICK_DATE_PATTERNS.relative, ' ')
      .replace(QUICK_DATE_PATTERNS.week, ' ')
      .replace(QUICK_DATE_PATTERNS.slash, ' ')
      .replace(/(?:上午|下午|晚上|中午)?\s*\d{1,2}\s*(?:[:：]\d{1,2}|点(?:半|\d{1,2}\s*分?)?)/g, ' ')
      .replace(/(?:截止|deadline|之前交|前交|之前完成|前完成|以前|之前|前)(?:\s|$)/gi, ' ')
      .replace(/[，,。；;：:]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseQuickDeadline(rawText, now = new Date()) {
    const text = String(rawText || '');
    let date = null;
    let explicitYear = false;
    let match = null;

    const iso = text.match(QUICK_DATE_PATTERNS.iso);
    if (iso) {
      explicitYear = true;
      date = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
      match = iso;
    }
    if (!date) {
      const cn = text.match(QUICK_DATE_PATTERNS.cn);
      if (cn) {
        date = new Date(now.getFullYear(), Number(cn[1]) - 1, Number(cn[2]));
        match = cn;
      }
    }
    if (!date) {
      const relative = text.match(QUICK_DATE_PATTERNS.relative);
      if (relative) {
        const offset = { 今天: 0, 明天: 1, 后天: 2, 大后天: 3 }[relative[1]];
        date = new Date(now);
        date.setDate(date.getDate() + offset);
        match = relative;
      }
    }
    if (!date) {
      const week = text.match(QUICK_DATE_PATTERNS.week);
      if (week) {
        const target = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7 }[week[2]];
        const thisWeek = new Date(now);
        thisWeek.setHours(0, 0, 0, 0);
        const current = isoWeekday(thisWeek);
        let delta = target - current;
        if (week[1] === '下周') delta += 7;
        else if (week[1] === '下下周') delta += 14;
        else if (delta < 0) delta += 7;
        date = addDays(thisWeek, delta);
        match = week;
      }
    }
    if (!date) {
      const slash = text.match(QUICK_DATE_PATTERNS.slash);
      if (slash) {
        date = new Date(now.getFullYear(), Number(slash[1]) - 1, Number(slash[2]));
        match = slash;
      }
    }
    if (!date) return { date: null, match: '', hasTime: false };

    let hour = null;
    let minute = null;
    const explicitTime = text.match(/(?:上午|下午|晚上|中午)?\s*(\d{1,2})\s*(?:[:：](\d{1,2})|点(?:半|(\d{1,2})\s*分?)?)/);
    if (explicitTime) {
      hour = Number(explicitTime[1]);
      minute = explicitTime[2] != null ? Number(explicitTime[2]) : explicitTime[3] != null ? Number(explicitTime[3]) : /半/.test(explicitTime[0]) ? 30 : 0;
      if (/(?:下午|晚上)/.test(explicitTime[0]) && hour < 12) hour += 12;
      if (/中午/.test(explicitTime[0]) && hour < 11) hour += 11;
      if (hour > 23) hour = 23;
      if (minute > 59) minute = 59;
    }
    date.setHours(hour == null ? 23 : hour, minute == null ? 59 : minute, 0, 0);

    if (!explicitYear && !text.match(QUICK_DATE_PATTERNS.iso) && date.getTime() < new Date(now).setHours(0, 0, 0, 0)) {
      date.setFullYear(date.getFullYear() + 1);
    }
    return { date, match: match ? match[0] : '', hasTime: hour != null };
  }

  function inferDeliverableFromText(text = '') {
    const source = String(text || '');
    const chars = source.match(/(\d{2,5})\s*字/);
    if (/论文|课程报告|文献|essay|paper/i.test(source)) {
      return chars ? `${chars[1]} 字论文 / 报告` : '论文 / 报告';
    }
    if (/ppt|幻灯片|演示|汇报|路演/i.test(source)) return 'PPT / 展示材料';
    if (/代码|程序|项目|网站|app|开发/i.test(source)) return '代码仓库 / 可运行程序';
    if (/海报/.test(source)) return '海报';
    if (/作业/.test(source)) return '可提交作业';
    if (chars) return `${chars[1]} 字文档`;
    return '';
  }

  function parseQuickTask(rawText, now = new Date()) {
    const text = String(rawText || '').trim();
    if (!text) return null;
    const deadline = parseQuickDeadline(text, now);
    let title = stripQuickDatePhrases(text)
      .replace(/^(?:在)?(?:截止)?(?:之前|前)\s*(?:交上|提交|交|完成)?\s*/g, '')
      .replace(/^(?:请|帮我|帮忙|我要|我需要|需要|记得|完成|提交|交上|交|写|做|准备|开始|在)\s*/g, '')
      .replace(/^(?:一篇|一份|一个|一项)\s*/g, '')
      .replace(/(?:优先级|优先)\s*[高中低]?|高优先级|低优先级|紧急重要|紧急|重要/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (title.length < 2) title = text.slice(0, 60);
    title = title.slice(0, 60);
    const deliverable = inferDeliverableFromText(text);
    const type = detectTaskType(title, text);
    const priority = /低优先|不急/.test(text) ? 'low' : /优先级\s*高|高优先级|紧急|重要/.test(text) ? 'high' : 'medium';
    const courseMatch = text.match(/(?:课程|科目)[：:]\s*([^\s，,。；;]{2,16})/);
    return {
      title,
      deadline: deadline.date,
      hasTime: deadline.hasTime,
      deliverable,
      type,
      priority,
      course: courseMatch ? courseMatch[1] : '',
      description: text
    };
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
          <div class="quick-task-entry">
            <div class="quick-task-entry-head">
              <strong>一句话录入</strong>
              <span>可选 · 自动填入名称、截止时间和交付物</span>
            </div>
            <div class="quick-task-entry-row">
              <input class="input" id="task-quick-input" type="text" autocomplete="off"
                placeholder="例如：12月20日前交传播学3000字论文，优先级高">
              <button class="btn btn-soft btn-sm" type="button" id="task-quick-parse">${icon('i-sparkle')} 解析</button>
            </div>
            <p class="quick-task-entry-help">支持“12月20日 / 2026-12-20 / 下周五 / 明天”等日期，以及论文、报告、PPT、代码等任务。</p>
          </div>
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
              <label class="form-label" for="task-deliverable">交付物 <span class="optional">建议填写</span></label>
              <input class="input" id="task-deliverable" name="deliverable" type="text"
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
        const quickInput = $('#task-quick-input', form);
        const quickButton = $('#task-quick-parse', form);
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

        const applyQuickTask = () => {
          const parsed = parseQuickTask(quickInput ? quickInput.value : '');
          if (!parsed) {
            toast('先输入一句任务描述，例如「12月20日前交传播学3000字论文」。', 'warn');
            if (quickInput) quickInput.focus();
            return;
          }
          nameInput.value = parsed.title;
          if (parsed.course) courseInput.value = parsed.course;
          if (parsed.deadline) deadlineInput.value = toDatetimeLocalValue(parsed.deadline);
          deliverableInput.value = parsed.deliverable || inferDeliverableFromText(`${parsed.title} ${parsed.description}`);
          const priorityRadio = form.querySelector(`input[name="priority"][value="${parsed.priority}"]`);
          if (priorityRadio) priorityRadio.checked = true;
          typeSelect.value = parsed.type;
          manualType = true;
          updatePreview();
          if (!descInput.value.trim()) descInput.value = parsed.description;
          const bits = [];
          bits.push(parsed.deadline ? `截止 ${formatDateCN(parsed.deadline, true)}` : '未识别日期，保留默认截止时间');
          if (deliverableInput.value) bits.push(`交付物「${deliverableInput.value}」`);
          toast(`已填入任务：${parsed.title}。${bits.join('；')}。`, parsed.deadline ? 'success' : 'warn', 5200);
        };

        if (quickButton) quickButton.addEventListener('click', applyQuickTask);
        if (quickInput) {
          quickInput.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            applyQuickTask();
          });
        }

        form.addEventListener('submit', (event) => {
          event.preventDefault();
          const name = nameInput.value.trim();
          const course = courseInput.value.trim() || '综合任务';
          const deadline = deadlineInput.value ? new Date(deadlineInput.value) : null;
          const selectedPriority = form.querySelector('input[name="priority"]:checked')?.value || 'medium';
          const weight = safeNumber($('#task-weight', form)?.value, 0);
          let deliverable = deliverableInput.value.trim();
          let inferredDeliverable = false;
          if (!deliverable) {
            deliverable = inferDeliverableFromText(`${name} ${descInput.value}`) || '可提交的最终成果';
            deliverableInput.value = deliverable;
            inferredDeliverable = true;
          }
          let invalid = false;

          if (!name) {
            nameInput.setAttribute('aria-invalid', 'true');
            invalid = true;
          } else nameInput.removeAttribute('aria-invalid');
          if (!deadline || deadline.getTime() <= Date.now() + 5 * 60000) {
            deadlineInput.setAttribute('aria-invalid', 'true');
            invalid = true;
          } else deadlineInput.removeAttribute('aria-invalid');

          if (invalid) {
            toast('请补全任务名称，并把截止时间设在未来。', 'warn');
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
          toast(`已拆成 ${task.subtasks.length} 步，其中 ${scheduledCount} 步找到时间块。${inferredDeliverable ? ' 交付物已按任务文本自动补全。' : ''}`, 'success', 5200);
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
    recordCompletionBehavior(task, subtask, subtask.actualMinutes);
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
    removeCompletionBehavior(taskId, subtaskId);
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
        <div class="demo-tip">${icon('i-image')} 新功能：在「节奏配置」中可以把课表截图导入课表，确认后会自动写入课程并重排任务。</div>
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

  function scheduleProfileSave() {
    if (profileSaveTimer) clearTimeout(profileSaveTimer);
    profileSaveTimer = setTimeout(() => {
      profileSaveTimer = null;
      saveState();
    }, 250);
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
      if (field === 'displayName') {
        state.profile.displayName = String(target.value || '').trim().slice(0, 12) || '林同学';
        target.value = state.profile.displayName;
        syncSidebarProfile();
        scheduleProfileSave();
        return;
      } else if (field === 'major') {
        state.profile.major = String(target.value || '').trim().slice(0, 24);
        syncSidebarProfile();
        scheduleProfileSave();
        return;
      } else if (field === 'focusMinutes') {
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

  function removeCoursePriority(course) {
    if (!course) return;
    state.profile.hiddenCourses = [...new Set([...(state.profile.hiddenCourses || []), course])];
    delete state.profile.coursePriority[course];
    markConfigDirty();
    renderApp();
    toast(`已从课程优先级移除「${course}」；课表和任务不受影响。`, 'success', 4200);
  }

  function restoreHiddenCourses() {
    state.profile.hiddenCourses = [];
    saveState();
    renderApp();
    toast('已恢复课程优先级列表。', 'success');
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
      case 'import-schedule':
        openScheduleImportModal();
        break;
      case 'demo-screenshot':
        openScheduleImportModal({ autoDemo: true });
        break;
      case 'set-behavior-range':
        ui.behaviorWeeks = [4, 8, 12].includes(Number(element.dataset.weeks)) ? Number(element.dataset.weeks) : 8;
        renderApp();
        break;
      case 'new-goal':
        ui.activeGoalId = null;
        ui.goalFormNew = true;
        renderApp();
        window.setTimeout(() => {
          const titleInput = $('#goal-title');
          if (titleInput) {
            titleInput.focus();
            titleInput.scrollIntoView({ block: 'center', behavior: 'smooth' });
          }
        }, 80);
        break;
      case 'select-goal':
        ui.activeGoalId = element.dataset.id;
        ui.goalFormNew = false;
        renderApp();
        window.setTimeout(() => {
          const result = $('.goal-result');
          if (result) result.scrollIntoView({ block: 'start', behavior: 'smooth' });
        }, 80);
        break;
      case 'delete-goal':
        if (!window.confirm('删除这个目标预测？不会删除任务和行为记录。')) break;
        state.goals = state.goals.filter((goal) => goal.id !== element.dataset.id);
        if (ui.activeGoalId === element.dataset.id) {
          ui.activeGoalId = state.goals[0]?.id || null;
          ui.goalFormNew = !state.goals.length;
        }
        saveState();
        renderApp();
        toast('目标已删除。', 'info');
        break;
      case 'export-data':
        exportAllData();
        break;
      case 'import-data':
        openDataImportModal();
        break;
      case 'open-plugin-result': {
        const latest = getLatestPluginResult(element.dataset.kind);
        if (latest) openPluginResultModal(latest);
        else toast('还没有导入这类插件结果。', 'info');
        break;
      }
      case 'community-open-auth':
        openCommunityAuthModal(element.dataset.mode || 'register');
        break;
      case 'community-auth-mode':
        openCommunityAuthModal(element.dataset.mode || 'register');
        break;
      case 'community-open-compose':
        openCommunityComposeModal();
        break;
      case 'community-open-post':
        openCommunityPost(element.dataset.postId);
        break;
      case 'community-join':
        handleCommunityJoin(element.dataset.postId);
        break;
      case 'community-cheer':
        handleCommunityCheer(element.dataset.postId);
        break;
      case 'community-checkin':
        openCommunityCheckinModal(element.dataset.postId);
        break;
      case 'community-report':
        handleCommunityReport(element.dataset.postId);
        break;
      case 'community-refresh':
      case 'community-retry':
        ensureCommunityLoaded(true);
        break;
      case 'community-tab':
        community.tab = ['plaza', 'mine', 'activity'].includes(element.dataset.tab) ? element.dataset.tab : 'plaza';
        renderApp();
        break;
      case 'community-filter':
        community.filter = ['all', 'exam', 'project', 'paper', 'presentation', 'general'].includes(element.dataset.filter) ? element.dataset.filter : 'all';
        renderApp();
        break;
      case 'community-sort':
        community.sort = element.dataset.sort === 'trending' ? 'trending' : 'latest';
        renderApp();
        break;
      case 'community-invite':
        copyCommunityInvite();
        break;
      case 'community-copy-command':
        copyCommunityCommand();
        break;
      case 'community-logout':
        if (!window.confirm('退出社区登录？本地任务数据不会受影响。')) break;
        clearCommunitySession();
        community.feed = community.feed.map((post) => ({
          ...post,
          isMember: false,
          isAuthor: false,
          cheered: false,
          myCheckedInToday: false,
          myStreak: 0
        }));
        community.status = 'ready';
        renderApp();
        updateChrome();
        ensureCommunityLoaded(true, { silent: true });
        toast('已退出社区。', 'info');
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
      case 'remove-course-priority':
        removeCoursePriority(element.dataset.course);
        break;
      case 'restore-hidden-courses':
        restoreHiddenCourses();
        break;
      case 'regenerate-plan':
        regenerateFromConfig();
        break;
      case 'load-course-tasks':
        if (window.confirm('会替换当前所有任务，保留昵称、专业、课表和社区数据。确定载入 8 个课程任务吗？')) {
          loadCourseTaskPreset();
        }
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
    document.addEventListener('paste', (event) => {
      if (!ui.modalOpen || !modalContext || typeof modalContext.scheduleImageHandler !== 'function') return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select')) return;
      const items = Array.from(event.clipboardData?.items || []);
      const imageItem = items.find((item) => item.type && item.type.startsWith('image/'));
      if (!imageItem) return;
      const file = imageItem.getAsFile();
      if (!file) return;
      event.preventDefault();
      modalContext.scheduleImageHandler(file);
    });
    document.addEventListener('submit', (event) => {
      if (event.target && event.target.id === 'goal-form') {
        event.preventDefault();
        handleGoalFormSubmit(event.target);
      }
    });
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
    if (!Array.isArray(targetState.behaviorLog)) targetState.behaviorLog = [];
    if (!Array.isArray(targetState.goals)) targetState.goals = createSampleGoals(new Date());
    if (!Array.isArray(targetState.pluginResults)) targetState.pluginResults = [];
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
    // 旧版本数据没有行为记录：用已有完成步骤补齐，避免画像页永远为空。
    const knownBehaviorIds = new Set(targetState.behaviorLog.map((record) => record.id));
    buildCurrentBehaviorLog(targetState.tasks, new Date()).forEach((record) => {
      if (!knownBehaviorIds.has(record.id)) {
        targetState.behaviorLog.push(record);
        knownBehaviorIds.add(record.id);
      }
    });
    targetState.behaviorLog = targetState.behaviorLog
      .map((record) => makeBehaviorRecord(record))
      .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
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
    if (ui.view === 'community') {
      window.setTimeout(() => ensureCommunityLoaded(), 0);
    } else if (community.token) {
      window.setTimeout(() => loadCommunityBadge(), 700);
    }
    if (autoCascaded) {
      window.setTimeout(() => {
        toast(`检测到前置步骤逾期，${autoCascaded} 个下游步骤已自动顺延。建议启动急救重排。`, 'warn', 6500);
      }, 450);
    }
  }

  /*
   * 测试 / 调试入口：不会显示在页面上。
   * 可用 window.__DDL_DEBUG__.getState() 读取当前本地状态，方便验收交互。
   */
  window.__DDL_DEBUG__ = {
    getState: () => deepClone(state),
    getUI: () => ({ ...ui }),
    simulateOverdue,
    openRescueModal,
    openScheduleImport: (autoDemo = false) => openScheduleImportModal({ autoDemo }),
    parseSchedule: parseScheduleText,
    parseScheduleOCR: parseScheduleFromOCR,
    parseQuickTask,
    generateReview: () => getReviewData(startOfWeek(new Date())),
    getCommunity: () => ({
      status: community.status,
      busy: community.busy,
      user: community.user,
      stats: community.stats,
      feed: deepClone(community.feed),
      feedCount: community.feed.length,
      mine: community.mine,
      pendingCount: communityPendingCount(),
      apiBase: getCommunityApiBase()
    }),
    loadCommunity: (force = true) => ensureCommunityLoaded(force),
    reset: resetDemoData
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
