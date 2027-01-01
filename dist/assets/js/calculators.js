(() => {
  const MS_PER_DAY = 86400000;

  function parseDateInput(val) {
    if (!val || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return null;
    const [y, m, d] = val.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return dt;
  }

  function addDays(date, days) {
    return new Date(date.getTime() + days * MS_PER_DAY);
  }

  function formatDate(date) {
    return date.toLocaleDateString('en-US', {
      timeZone: 'UTC',
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }

  function showError(container, msg) {
    container.innerHTML = `<div class="error-msg" role="alert">${msg}</div>`;
  }

  function renderStats(container, heading, stats) {
    const html = stats
      .map(
        (s) => `<div class="result-stat"><span>${s.label}</span><strong>${s.value}</strong>${s.note ? `<small>${s.note}</small>` : ''}</div>`
      )
      .join('');
    container.innerHTML = `<div class="calc-result"><h2>${heading}</h2>${html}</div>`;
  }

  const form = document.querySelector('[data-calc-type]');
  const output = document.getElementById('calc-output');
  if (!form || !output) return;

  const type = form.getAttribute('data-calc-type');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(form);

    if (type === 'period') {
      const lmp = parseDateInput(data.get('lmp'));
      const cycleLen = Number(data.get('cycleLength'));
      const periodLen = Number(data.get('periodLength'));
      if (!lmp) return showError(output, 'Please enter a valid first day of your last period.');
      if (!Number.isInteger(cycleLen) || cycleLen < 21 || cycleLen > 45) {
        return showError(output, 'Cycle length must be between 21 and 45 days.');
      }
      if (!Number.isInteger(periodLen) || periodLen < 2 || periodLen > 10) {
        return showError(output, 'Period duration must be between 2 and 10 days.');
      }
      const next1 = addDays(lmp, cycleLen);
      const next2 = addDays(next1, cycleLen);
      const next3 = addDays(next2, cycleLen);
      renderStats(output, 'Estimated Upcoming Periods', [
        { label: 'Next period', value: `${formatDate(next1)} – ${formatDate(addDays(next1, periodLen - 1))}` },
        { label: 'Following cycle', value: `${formatDate(next2)} – ${formatDate(addDays(next2, periodLen - 1))}` },
        { label: 'Third cycle', value: `${formatDate(next3)} – ${formatDate(addDays(next3, periodLen - 1))}` }
      ]);
    } else if (type === 'cycle-length') {
      const d1 = parseDateInput(data.get('period1'));
      const d2 = parseDateInput(data.get('period2'));
      if (!d1 || !d2) return showError(output, 'Please enter both period start dates.');
      const diff = Math.round((d2.getTime() - d1.getTime()) / MS_PER_DAY);
      if (diff < 15 || diff > 90) {
        return showError(output, 'Dates must be between 15 and 90 days apart.');
      }
      const rangeNote = diff >= 21 && diff <= 35
        ? 'Within the typical adult range of 21–35 days (ACOG).'
        : 'Outside the typical 21–35 day adult range. Consider sharing cycle logs with a healthcare provider.';
      renderStats(output, 'Cycle Length Result', [
        { label: 'Calculated cycle length', value: `${diff} days`, note: rangeNote },
        { label: 'Estimated next period', value: formatDate(addDays(d2, diff)) }
      ]);
    } else if (type === 'ovulation') {
      const lmp = parseDateInput(data.get('lmp'));
      const cycleLen = Number(data.get('cycleLength'));
      if (!lmp) return showError(output, 'Please enter a valid last period start date.');
      if (!Number.isInteger(cycleLen) || cycleLen < 21 || cycleLen > 45) {
        return showError(output, 'Cycle length must be between 21 and 45 days.');
      }
      const nextPeriod = addDays(lmp, cycleLen);
      const ovulation = addDays(nextPeriod, -14);
      const fertileStart = addDays(ovulation, -5);
      const fertileEnd = addDays(ovulation, 1);
      renderStats(output, 'Estimated Ovulation', [
        { label: 'Estimated ovulation day', value: formatDate(ovulation), note: 'Based on a ~14-day luteal phase before your next expected period.' },
        { label: 'Estimated fertile window', value: `${formatDate(fertileStart)} – ${formatDate(fertileEnd)}` },
        { label: 'Next expected period', value: formatDate(nextPeriod) }
      ]);
    } else if (type === 'fertile-window') {
      const lmp = parseDateInput(data.get('lmp'));
      const cycleLen = Number(data.get('cycleLength'));
      if (!lmp) return showError(output, 'Please enter a valid last period start date.');
      if (!Number.isInteger(cycleLen) || cycleLen < 21 || cycleLen > 45) {
        return showError(output, 'Cycle length must be between 21 and 45 days.');
      }
      const ovulation = addDays(lmp, cycleLen - 14);
      const fertileStart = addDays(ovulation, -5);
      const fertileEnd = addDays(ovulation, 1);
      renderStats(output, 'Estimated Fertile Window', [
        { label: 'Highest-fertility window', value: `${formatDate(fertileStart)} – ${formatDate(fertileEnd)}`, note: 'Sperm can survive up to 5 days; an egg survives ~12–24 hours after ovulation.' },
        { label: 'Estimated ovulation day', value: formatDate(ovulation) }
      ]);
    } else if (type === 'due-date') {
      const lmp = parseDateInput(data.get('lmp'));
      const cycleLen = Number(data.get('cycleLength') || 28);
      if (!lmp) return showError(output, 'Please enter a valid first day of your last menstrual period.');
      if (!Number.isInteger(cycleLen) || cycleLen < 21 || cycleLen > 45) {
        return showError(output, 'Cycle length must be between 21 and 45 days.');
      }
      // Naegele's rule: 280 days from LMP, adjusted for cycle length variance from 28 days
      const dueDate = addDays(lmp, 280 + (cycleLen - 28));
      const now = new Date();
      const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      const gestDays = Math.floor((todayUtc.getTime() - lmp.getTime()) / MS_PER_DAY);
      const weeks = Math.floor(gestDays / 7);
      const days = gestDays % 7;
      const stats = [
        { label: 'Estimated due date (40 weeks)', value: formatDate(dueDate), note: 'Calculated using Naegele’s rule adjusted for cycle length.' }
      ];
      if (gestDays >= 0 && gestDays <= 300) {
        stats.push({ label: 'Estimated gestational age today', value: `${weeks} weeks, ${days} days` });
      }
      renderStats(output, 'Estimated Due Date', stats);
    } else if (type === 'pregnancy-week') {
      const lmp = parseDateInput(data.get('lmp'));
      if (!lmp) return showError(output, 'Please enter a valid first day of your last menstrual period.');
      const now = new Date();
      const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      const gestDays = Math.floor((todayUtc.getTime() - lmp.getTime()) / MS_PER_DAY);
      if (gestDays < 0 || gestDays > 300) {
        return showError(output, 'Please enter a date within the past 42 weeks.');
      }
      const weeks = Math.floor(gestDays / 7);
      const days = gestDays % 7;
      const trimester = weeks < 13 ? '1st Trimester (Weeks 1–12)' : weeks < 28 ? '2nd Trimester (Weeks 13–27)' : '3rd Trimester (Weeks 28–40+)';
      const dueDate = addDays(lmp, 280);
      renderStats(output, 'Pregnancy Week Estimate', [
        { label: 'Current gestational age', value: `${weeks} weeks, ${days} days` },
        { label: 'Trimester', value: trimester },
        { label: 'Estimated due date', value: formatDate(dueDate) }
      ]);
    }
  });
})();
