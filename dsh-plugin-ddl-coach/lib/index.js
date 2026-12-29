/**
 * dsh-plugin-ddl-coach
 *
 * Four model-facing tools. Every tool returns a canonical JSON object:
 *   { schemaVersion, kind, source, generatedAt, data }
 * The same object can be pasted/imported into the static DDL 不爆炸 web app.
 */
import { defineTool } from '@deepseek-ai/dsh-tools';
import { startDdlAppServer, stopDdlAppServer } from './app-server.js';
import {
  analyzeBehavior,
  buildRescuePlan,
  buildTaskPlan,
  extractStudyContext,
  forecastGoal,
  parseJsonArg,
  __internals
} from './core.js';

const SOURCE = 'dsh-plugin-ddl-coach';
const SOURCE_LABEL = 'DDL 不爆炸 · 学习行为教练';

export const name = 'dsh-plugin-ddl-coach';
export const inject = ['tools'];

const output = {
  schema: { type: 'object', additionalProperties: true },
  render: (_args, value) => [{
    type: 'text',
    text: `${SOURCE_LABEL} 已生成结构化结果。可直接把下方 JSON 导入 DDL 不爆炸网页（数据与演示 → 导入数据 / 插件结果，或行为画像 / 目标预测页的导入按钮）。\n\n\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\``
  }]
};

function envelope(kind, data) {
  return {
    schemaVersion: 1,
    kind,
    source: SOURCE,
    sourceLabel: SOURCE_LABEL,
    generatedAt: new Date().toISOString(),
    data
  };
}

function readContext(args = {}) {
  return extractStudyContext({
    bundleJson: args.bundle_json,
    historyJson: args.history_json,
    profileJson: args.profile_json
  });
}

function requireDeadline(value, label = 'deadline') {
  const date = __internals.parseDateInput(value, true);
  if (!date) throw new Error(`${label} 必须是合法的日期（YYYY-MM-DD）或 ISO 时间。`);
  return date;
}

function safeNow(value) {
  if (!value) return new Date();
  const date = __internals.parseDateInput(value, false);
  return date && !Number.isNaN(date.getTime()) ? date : new Date();
}

const contextParameters = {
  bundle_json: {
    type: 'string',
    description: 'DDL 不爆炸网页导出的完整 JSON 字符串（包含 profile、tasks、behaviorLog、goals）。优先级最高。'
  },
  history_json: {
    type: 'string',
    description: '可选的行为历史 JSON 字符串：可以是 behaviorLog 数组、历史记录数组，或含 behaviorLog/tasks 的对象。'
  },
  profile_json: {
    type: 'string',
    description: '可选个人档案 JSON 字符串；若不传，会从 bundle_json.profile 读取。'
  }
};

export function apply(ctx) {
  ctx.tools.register(defineTool({
    name: 'ddl_behavior_analysis',
    description: '分析 DDL 不爆炸导出的历史任务 JSON，计算实际 vs 预估耗时偏差、经常拖延的任务类型、容易超时的时段、高压力周，并生成个人学习行为画像。输出结构化 JSON，可直接导入网页的行为画像页渲染展示。',
    parameters: {
      ...contextParameters,
      window_weeks: {
        type: 'number',
        description: '回看最近几周，默认 8，允许 1–52。'
      }
    },
    output,
    isConcurrencySafe: true,
    timeoutMs: 15000,
    execute(args) {
      const context = readContext(args);
      if (!context.records.length) {
        throw new Error('没有找到历史行为记录。请传入网页导出的 bundle_json（包含 behaviorLog 或已完成 tasks），或传入 history_json 数组。');
      }
      const analysis = analyzeBehavior(context.records, {
        weeks: args.window_weeks ?? 8,
        now: new Date()
      });
      return envelope('behavior_analysis', analysis);
    }
  }));

  ctx.tools.register(defineTool({
    name: 'ddl_goal_forecast',
    description: '结合历史行为画像预测一个中长期目标（期末复习、项目交付、论文等）的难度、总投入、时间缺口和分阶段计划。输出结构化 JSON，可直接导入网页的目标预测页渲染展示。',
    parameters: {
      goal_title: { type: 'string', required: true, description: '目标名称，例如「传播学期末复习」。' },
      deadline: { type: 'string', required: true, description: '目标截止日期，YYYY-MM-DD 或 ISO 时间。' },
      goal_type: {
        type: 'string',
        description: '目标类型：exam（考试复习）、project（项目交付）、paper（论文/报告）、presentation（展示/汇报）、general（其他）。默认 general。'
      },
      scope: {
        type: 'string',
        description: '目标规模：small、medium、large。默认 medium。'
      },
      weekly_hours: { type: 'number', description: '每周可投入这个目标的小时数，默认 6。' },
      current_progress: { type: 'number', description: '当前完成进度 0–95，默认 0。' },
      description: { type: 'string', description: '目标说明、约束或验收标准。' },
      ...contextParameters
    },
    output,
    isConcurrencySafe: true,
    timeoutMs: 15000,
    execute(args) {
      const context = readContext(args);
      const deadline = requireDeadline(args.deadline, 'deadline');
      const analysis = analyzeBehavior(context.records, { weeks: 8, now: new Date() });
      const goal = {
        title: args.goal_title,
        type: args.goal_type || 'general',
        scope: args.scope || 'medium',
        deadline: deadline.toISOString(),
        weeklyHours: args.weekly_hours ?? 6,
        currentProgress: args.current_progress ?? 0,
        notes: args.description || ''
      };
      const forecast = forecastGoal(goal, {
        analysis,
        records: context.records,
        tasks: context.tasks,
        profile: context.profile
      });
      return envelope('goal_prediction', forecast);
    }
  }));

  ctx.tools.register(defineTool({
    name: 'ddl_task_plan',
    description: '解析一段任务描述，按类型拆解成可执行步骤，结合个人课表/高效时段排入具体时间块，并给出 DDL 风险评估。输出结构化 JSON，可直接导入网页渲染展示。',
    parameters: {
      task_name: { type: 'string', required: true, description: '任务名称或原始任务描述。' },
      deadline: { type: 'string', required: true, description: '任务截止日期，YYYY-MM-DD 或 ISO 时间。' },
      task_type: { type: 'string', description: '任务类型：paper、code、exam、presentation、general；不传则自动识别。' },
      course: { type: 'string', description: '课程或项目名称。' },
      deliverable: { type: 'string', description: '最终交付物。' },
      priority: { type: 'string', description: '优先级：high、medium、low。默认 medium。' },
      description: { type: 'string', description: '任务要求、评分标准或限制。' },
      ...contextParameters
    },
    output,
    isConcurrencySafe: true,
    timeoutMs: 15000,
    execute(args) {
      const context = readContext(args);
      const deadline = requireDeadline(args.deadline, 'deadline');
      const plan = buildTaskPlan({
        name: args.task_name,
        deadline: deadline.toISOString(),
        type: args.task_type,
        course: args.course || '综合任务',
        deliverable: args.deliverable || '',
        priority: args.priority || 'medium',
        description: args.description || ''
      }, context, new Date());
      return envelope('task_plan', plan);
    }
  }));

  ctx.tools.register(defineTool({
    name: 'ddl_emergency_rescue',
    description: 'DDL 急救：接收多个待办任务及其剩余步骤，按截止日与优先级重新安排时间，输出可交付的救援排期、建议后置的步骤和取舍说明。输出结构化 JSON，可直接导入网页渲染展示。',
    parameters: {
      tasks_json: {
        type: 'string',
        description: '待救援任务的 JSON 字符串：任务数组，或 { tasks: [...] }；每个任务可含 subtasks、deadline、priority。'
      },
      now: { type: 'string', description: '可选当前时间（ISO），用于复现排期；不传则使用服务器当前时间。' },
      ...contextParameters
    },
    output,
    isConcurrencySafe: true,
    timeoutMs: 15000,
    execute(args) {
      const context = readContext(args);
      const tasksJson = parseJsonArg(args.tasks_json, 'tasks_json');
      const now = safeNow(args.now);
      const rescue = buildRescuePlan({
        tasks: context.tasks,
        tasksJson,
        profile: context.profile,
        now,
        bundleJson: null
      });
      return envelope('ddl_rescue', rescue);
    }
  }));

  // Starts the same static + community server used by the sidebar page. If a
  // standalone community server is already on 127.0.0.1:8787, it is reused.
  ctx.effect(() => {
    let active = true;
    startDdlAppServer()
      .then(({ url, owned }) => {
        if (active) console.log(`[dsh-plugin-ddl-coach] DDL app ready at ${url}${owned ? '' : ' (existing server)'}`);
      })
      .catch((error) => {
        console.warn('[dsh-plugin-ddl-coach] failed to start the DDL app server:', error?.message || error);
      });
    return () => {
      active = false;
      void stopDdlAppServer();
    };
  }, 'dsh-plugin-ddl-coach: DDL app server');
}
