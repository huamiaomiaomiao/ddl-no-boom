import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeBehavior,
  buildRescuePlan,
  buildTaskPlan,
  extractStudyContext,
  forecastGoal,
  parseJsonArg
} from '../lib/core.js';

const now = new Date('2026-12-03T15:40:00+08:00');

function behaviorRecord(index, type, estimate, actual, dayOffset, start, late, pressure) {
  const planned = new Date('2026-10-05T00:00:00+08:00');
  planned.setDate(planned.getDate() + dayOffset * 7);
  const plannedDate = `${planned.getFullYear()}-${String(planned.getMonth() + 1).padStart(2, '0')}-${String(planned.getDate()).padStart(2, '0')}`;
  const [hour, minute] = start.split(':').map(Number);
  const completed = new Date(planned);
  completed.setHours(hour + Math.floor((minute + actual) / 60), (minute + actual) % 60, 0, 0);
  if (late) completed.setDate(completed.getDate() + 1);
  return {
    id: `test-${index}`,
    taskName: `任务 ${index}`,
    taskType: type,
    estimateMinutes: estimate,
    actualMinutes: actual,
    plannedDate,
    plannedStart: start,
    completedAt: completed.toISOString(),
    wasOverdue: late,
    pressureScore: pressure,
    weekKey: plannedDate
  };
}

const records = [
  behaviorRecord(1, 'paper', 90, 140, 0, '21:00', true, 74),
  behaviorRecord(2, 'paper', 80, 124, 1, '20:30', true, 78),
  behaviorRecord(3, 'paper', 70, 101, 2, '21:30', true, 80),
  behaviorRecord(4, 'code', 100, 126, 1, '14:00', false, 61),
  behaviorRecord(5, 'code', 90, 110, 3, '10:00', false, 52),
  behaviorRecord(6, 'exam', 80, 83, 2, '09:00', false, 55),
  behaviorRecord(7, 'exam', 70, 72, 4, '09:30', false, 48),
  behaviorRecord(8, 'presentation', 45, 48, 3, '15:00', false, 44),
  behaviorRecord(9, 'presentation', 50, 52, 5, '14:00', false, 46),
  behaviorRecord(10, 'general', 40, 49, 4, '20:00', false, 58)
];

const bundle = {
  app: 'DDL 不爆炸',
  schemaVersion: 1,
  profile: {
    focusMinutes: 50,
    dailyLimit: 4,
    unavailable: [{ day: 1, start: '08:00', end: '09:40' }],
    highEnergy: [
      { days: [1, 2, 3, 4, 5], start: '09:00', end: '11:30' },
      { days: [1, 2, 3, 4, 5], start: '14:00', end: '17:00' },
      { days: [1, 2, 3, 4, 5], start: '20:00', end: '22:30' }
    ]
  },
  tasks: [],
  behaviorLog: records
};

test('context accepts a full export and preserves profile', () => {
  const context = extractStudyContext({ bundleJson: JSON.stringify(bundle) });
  assert.equal(context.records.length, 10);
  assert.equal(context.profile.focusMinutes, 50);
  assert.equal(context.tasks.length, 0);
});

test('behavior analysis identifies underestimation, delay, and pressure', () => {
  const analysis = analyzeBehavior(records, { weeks: 12, now });
  assert.equal(analysis.totalRecords, 10);
  assert.ok(analysis.overview.ratio > 1.15);
  assert.ok(analysis.overview.delayRate >= 20);
  assert.equal(analysis.byType.find((item) => item.type === 'paper').delayRate, 100);
  assert.ok(analysis.highPressureWeeks.length >= 2);
  assert.ok(analysis.profile.summary.length > 20);
  assert.ok(analysis.recommendations.length >= 2);
});

test('goal forecast returns feasibility, gap and a phase plan', () => {
  const analysis = analyzeBehavior(records, { weeks: 12, now });
  const forecast = forecastGoal({
    title: '传播学期末复习',
    type: 'exam',
    scope: 'medium',
    deadline: '2026-12-28',
    weeklyHours: 8,
    currentProgress: 20
  }, { analysis, records, tasks: [], profile: bundle.profile }, now);
  assert.ok(forecast.requiredHours > 0);
  assert.ok(forecast.availableHours > 0);
  assert.ok(forecast.phasePlan.length >= 3);
  assert.ok(forecast.phasePlan.every((phase) => phase.hours > 0));
  assert.ok(forecast.bottlenecks.length >= 2);
  assert.ok(forecast.feasibilityScore >= 0 && forecast.feasibilityScore <= 100);
  assert.ok(forecast.summary.includes('预计需要'));

  const projectForecast = forecastGoal({
    title: '课程项目交付',
    type: 'project',
    scope: 'medium',
    deadline: '2026-12-24',
    weeklyHours: 6,
    currentProgress: 10
  }, { analysis, records, tasks: [], profile: bundle.profile }, now);
  assert.ok(projectForecast.basis.matchingTypeRecords >= 2, 'project maps to code history');
});

test('task plan creates subtasks and blocks without exceeding the deadline', () => {
  const plan = buildTaskPlan({
    name: '传播学概论 · 期末课程论文',
    type: 'paper',
    deadline: '2026-12-18',
    course: '传播学概论',
    priority: 'high',
    description: '3000 字课程论文，APA 引用'
  }, { profile: bundle.profile }, now);
  assert.ok(plan.subtasks.length >= 5);
  assert.ok(plan.schedule.length >= 1);
  assert.ok(plan.schedule.every((block) => block.planDate <= '2026-12-18'));
  assert.ok(plan.risk.level === 'safe' || plan.risk.level === 'tense');
  assert.ok(plan.latestStartDate);
});

test('rescue plan schedules multiple tasks and reports deferred steps when overloaded', () => {
  const tasks = [];
  for (let index = 0; index < 4; index++) {
    tasks.push({
      id: `rescue-task-${index}`,
      name: `紧急任务 ${index + 1}`,
      type: 'paper',
      deadline: '2026-12-04',
      priority: index === 0 ? 'high' : 'low',
      subtasks: Array.from({ length: 5 }, (_, step) => ({
        id: `rescue-${index}-${step}`,
        name: `步骤 ${step + 1}`,
        estimated: 60,
        timeType: 'deep',
        status: 'todo'
      }))
    });
  }
  const rescue = buildRescuePlan({
    tasksJson: { tasks },
    profile: { ...bundle.profile, dailyLimit: 2 },
    now: new Date('2026-12-03T20:00:00+08:00')
  });
  assert.equal(rescue.tasks.length, 4);
  assert.ok(rescue.schedule.length > 0);
  assert.ok(rescue.deferred.length > 0);
  assert.equal(rescue.risk.level, 'danger');
  assert.ok(rescue.tradeoffs.length >= 2);
});

test('json argument accepts fenced model output', () => {
  const parsed = parseJsonArg('```json\n{"tasks":[]}\n```');
  assert.deepEqual(parsed, { tasks: [] });
});
