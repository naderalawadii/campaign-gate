import test from 'node:test';
import assert from 'node:assert';
import * as guard from '../src/guard.js';

const contact = { opted_out: false, consent_source: 'فورم الموقع', consent_date: '2026-12-01', city: 'القاهرة', title: 'مدير المبيعات' };
const base = { contact, enrollment: { status: 'pending' }, number: { id: 1, daily_cap: 20 }, sentToday: 0, isReply: false, timeZone: 'Africa/Cairo' };
const campaign = conditions => ({ status: 'active', type: 'outbound', max_followups: 1, conditions: JSON.stringify(conditions) });
const sunday = new Date('2026-12-27T09:00:00Z'); // 11:00 in Cairo

test('conditions can only be stricter than the fixed limits', () => {
  const c = guard.cleanConditions({ from_hour: 3, to_hour: 23, daily_limit: 500, max_first_chars: 5000, consent_max_days: 9999, days: [] });
  assert.deepStrictEqual([c.from_hour, c.to_hour, c.daily_limit, c.max_first_chars, c.consent_max_days], [10, 21, 50, 700, 365]);
  assert.ok(c.days.length);
});

test('outbound sending follows targeting, days, hours and campaign limit', () => {
  const run = (conditions, extra = {}) => guard.checkSend({ ...base, campaign: campaign(conditions), now: sunday, ...extra });
  assert.deepStrictEqual(run({}), []);
  assert.match(run({ cities: 'الإسكندرية' }).join(), /المدينة/);
  assert.match(run({ titles: 'مؤسس' }).join(), /المسمى/);
  assert.match(run({ consent_max_days: 10 }).join(), /أقدم/);
  assert.match(run({ days: [1] }).join(), /أيام/);
  assert.match(run({ from_hour: 14 }).join(), /ساعات الحملة/);
  assert.match(run({ daily_limit: 2 }, { campaignSentToday: 2 }).join(), /حد الحملة/);
  // Answering a customer is not outreach, so campaign conditions do not block it.
  assert.deepStrictEqual(run({ days: [1] }, { isReply: true }), []);
});

test('a deleted campaign only allows answering a fresh message', () => {
  const at = new Date('2026-12-27T10:00:00Z'), number = { id: 1, provider: 'cloud', daily_cap: 20 }, contact = {};
  const check = (hours, isReply) => guard.checkSend({ contact, campaign: { type: 'warm', status: 'deleted', max_followups: 2 }, number, sentToday: 0, isReply, now: at, timeZone: 'Africa/Cairo',
    enrollment: { status: 'replied', followups: 0, last_in_at: new Date(+at - hours * 36e5) } });
  assert.deepStrictEqual(check(1, true), []);
  assert.ok(check(25, true).includes('الحملة مش مفعلة'));
  assert.ok(check(1, false).includes('الحملة مش مفعلة'));
});

test('first outbound message rules', () => {
  const c = guard.cleanConditions({ max_first_chars: 100 });
  assert.strictEqual(guard.checkFirstMessage('صباح الخير', c).length, 0);
  assert.strictEqual(guard.checkFirstMessage('شوف https://example.com ' + 'ا'.repeat(100), c).length, 2);
});
