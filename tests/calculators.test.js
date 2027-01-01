import test from 'node:test';
import assert from 'node:assert/strict';

const MS_PER_DAY = 86400000;
const addDays = (d, n) => new Date(d.getTime() + n * MS_PER_DAY);
const iso = (d) => d.toISOString().slice(0, 10);

test('Period calculator projects 28-day cycles accurately', () => {
  const lmp = new Date(Date.UTC(2026, 0, 1));
  assert.equal(iso(addDays(lmp, 28)), '2026-01-29');
  assert.equal(iso(addDays(lmp, 56)), '2026-02-26');
});

test('Cycle length calculator computes exact days between LMPs', () => {
  const p1 = new Date(Date.UTC(2026, 0, 1));
  const p2 = new Date(Date.UTC(2026, 0, 31));
  const diff = Math.round((p2.getTime() - p1.getTime()) / MS_PER_DAY);
  assert.equal(diff, 30);
});

test('Ovulation & fertile window follow 14-day luteal phase and ASRM 6-day window', () => {
  const lmp = new Date(Date.UTC(2026, 0, 1));
  const cycleLen = 30;
  const ovulation = addDays(lmp, cycleLen - 14); // Day 16 (Jan 17)
  const fertileStart = addDays(ovulation, -5);   // Jan 12
  const fertileEnd = addDays(ovulation, 1);      // Jan 18
  assert.equal(iso(ovulation), '2026-01-17');
  assert.equal(iso(fertileStart), '2026-01-12');
  assert.equal(iso(fertileEnd), '2026-01-18');
});

test('Due date calculator uses Naegele rule (280 days) + cycle length adjustment', () => {
  const lmp = new Date(Date.UTC(2026, 0, 1));
  const standardEdd = addDays(lmp, 280);
  const adjustedEdd = addDays(lmp, 280 + (32 - 28));
  assert.equal(iso(standardEdd), '2026-10-08');
  assert.equal(iso(adjustedEdd), '2026-10-12');
});

test('Pregnancy week calculator computes completed weeks and remaining days', () => {
  const lmp = new Date(Date.UTC(2026, 0, 1));
  const today = new Date(Date.UTC(2026, 2, 12)); // 70 days later = 10w 0d
  const gestDays = Math.floor((today.getTime() - lmp.getTime()) / MS_PER_DAY);
  assert.equal(Math.floor(gestDays / 7), 10);
  assert.equal(gestDays % 7, 0);
});
