/* 面粉统计 - 页面逻辑
   结构说明：
   - store.js 负责数据读写（当前 localStorage，打包 APK 时可整体替换）
   - app.js   负责配置、计算与渲染
*/
(function () {
  'use strict';

  // ================= 配置区（以后扩展主要改这里） =================
  const CFG = {
    year: 2026,
    month: 12,
    dayCount: 31 // 12月1日 - 12月30日；如需显示到31日改成 31
  };
  const MONTH_KEY = CFG.year + '-' + String(CFG.month).padStart(2, '0');//取两位,不足两位在前面补0

  // 用户可直接输入的字段
  const INPUT_FIELDS = ['flour', 'water', 'dough', 'taken'];

  // 表格列定义（顺序即显示顺序，扩展时在此增删列）
  const COLUMNS = [
    { key: 'date',          label: '日期' },
    { key: 'flour',         label: '面粉(kg)',       type: 'input' },
    { key: 'water',         label: '水(kg)',         type: 'input' },
    { key: 'dry',           label: '干面粉(kg)',     type: 'calc' },
    { key: 'dough',         label: '成品面(kg)',     type: 'input' },
    { key: 'produced',      label: '今日新生产(kg)',  type: 'calc' },
    { key: 'taken',         label: '今日拿走(kg)',   type: 'input' },
    { key: 'remaining',     label: '今天剩余(kg)',   type: 'calc' },
    { key: 'weekRemaining', label: '每周剩余(kg)',   type: 'week' },
    { key: 'weekProduced',  label: '每周生产(kg)',   type: 'week' }
  ];

  // ================= 状态 =================
  const records = {}; // day -> { flour, water, dough, taken }
  for (let d = 1; d <= CFG.dayCount; d++) {
    const saved = Store.getDay(MONTH_KEY, String(d)) || {};
    records[d] = {};
    INPUT_FIELDS.forEach(function (f) {
      records[d][f] = saved[f] !== undefined ? saved[f] : '';
    });
  }

  const rows = [];  // day -> <tr>
  const cells = {}; // day -> { 计算列key: <td> }

  // ================= 工具 =================
  const DOW = ['日', '一', '二', '三', '四', '五', '六'];
  function isNum(v) {
    return v !== '' && v !== null && v !== undefined && Number.isFinite(parseFloat(v));
  }
  function fmt(n) {
    if (typeof n !== 'number' || !Number.isFinite(n)) return '';
    return String(Math.round(n * 100) / 100);
  }

  // ================= 核心计算 =================
  function computeMonth() {
    // 1. 按周分组（周一为一周开始）
    const weekOfDay = new Array(CFG.dayCount + 1);
    const weeks = [];
    for (let d = 1; d <= CFG.dayCount; d++) {
      const date = new Date(CFG.year, CFG.month - 1, d);
      const monday = new Date(date);
      monday.setDate(date.getDate() - ((date.getDay() + 6) % 7));
      let w = null;
      for (const x of weeks) {
        if (x.monday === monday.getTime()) { w = x; break; }
      }
      if (!w) {
        w = { monday: monday.getTime(), produced: 0, lastDay: d };
        weeks.push(w);
      }
      w.lastDay = d;
      weekOfDay[d] = w;
    }

    // 2. 逐日计算（剩余量逐日结转）
    const results = {};
    let carry = 0;
    let started = false; // 是否已出现过有数据的一天
    for (let d = 1; d <= CFG.dayCount; d++) {
      const r = records[d];
      const flour = isNum(r.flour) ? parseFloat(r.flour) : null;
      const water = isNum(r.water) ? parseFloat(r.water) : null;
      const dough = isNum(r.dough) ? parseFloat(r.dough) : null;
      const taken = isNum(r.taken) ? parseFloat(r.taken) : null;

      // 干面粉 = 成品面 - 水 - 面粉（未填按 0）
      const dry = dough !== null ? dough - (water || 0) - (flour || 0) : null;

      // 今日新生产 = 当日成品面重量
      const produced = dough;

      const isEmpty = flour === null && water === null && dough === null && taken === null;

      // 今天剩余 = 前一天剩余 + 今日新生产 - 今日拿走
      let remaining;
      if (!isEmpty) {
        remaining = carry + (produced || 0) - (taken || 0);
        carry = remaining;
        started = true;
      } else {
        remaining = started ? carry : null; // 空白天沿用前一天的剩余
      }

      if (produced !== null) weekOfDay[d].produced += produced;

      results[d] = {
        dry: dry,
        produced: produced,
        remaining: remaining,
        isEmpty: isEmpty,
        weekEnd: false,
        weekRemaining: null,
        weekProduced: null
      };
    }

    // 3. 周统计标在每周最后一天
    for (const w of weeks) {
      const last = results[w.lastDay];
      last.weekEnd = true;
      last.weekRemaining = last.remaining;
      last.weekProduced = w.produced;
    }
    return results;
  }

  // ================= 渲染 =================
  function buildTable() {
    const table = document.getElementById('sheet');

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    COLUMNS.forEach(function (c) {
      const th = document.createElement('th');
      th.innerHTML = c.label.replace('(', '<br>(');
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    const now = new Date();
    const todayStr = now.getFullYear() + '-' + (now.getMonth() + 1) + '-' + now.getDate();

    for (let d = 1; d <= CFG.dayCount; d++) {
      const tr = document.createElement('tr');
      const date = new Date(CFG.year, CFG.month - 1, d);

      COLUMNS.forEach(function (c) {
        const td = document.createElement('td');
        if (c.key === 'date') {
          td.className = 'date-cell';
          td.innerHTML = CFG.month + '月' + d + '日<span class="dow">周' + DOW[date.getDay()] + '</span>';
        } else if (c.type === 'input') {
          const input = document.createElement('input');
          input.type = 'number';
          input.step = '0.01';
          input.min = '0';
          input.inputMode = 'decimal';
          input.dataset.day = d;
          input.dataset.field = c.key;
          if (isNum(records[d][c.key])) input.value = records[d][c.key];
          td.appendChild(input);
        } else {
          td.className = 'calc' + (c.type === 'week' ? ' week-cell' : '');
          td.dataset.calc = c.key;
          cells[d] = cells[d] || {};
          cells[d][c.key] = td;
        }
        tr.appendChild(td);
      });

      if (todayStr === CFG.year + '-' + CFG.month + '-' + d) tr.classList.add('today-row');
      tr.dataset.day = d;
      rows[d] = tr;
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    return tbody;
  }

  function refreshCalc() {
    const data = computeMonth();
    for (let d = 1; d <= CFG.dayCount; d++) {
      const res = data[d];
      for (const key in cells[d]) {
        const td = cells[d][key];
        const v = res[key];
        td.textContent = fmt(v);
        td.classList.toggle('neg', typeof v === 'number' && v < 0);
        if (key === 'remaining') td.classList.toggle('carry', res.isEmpty);
      }
      rows[d].classList.toggle('week-end', res.weekEnd);
    }
  }

  // ================= 存档 =================
  let saveTimer = null;
  function persistDay(d) {
    const out = {};
    INPUT_FIELDS.forEach(function (f) {
      if (isNum(records[d][f])) out[f] = parseFloat(records[d][f]);
    });
    Store.setDay(MONTH_KEY, String(d), out);
  }

  // ================= 启动 =================
  document.getElementById('title').textContent = '面粉统计 · ' + CFG.year + '年' + CFG.month + '月';
  const tbody = buildTable();
  refreshCalc();

  // 输入时：更新状态 → 重算 → 防抖存档
  tbody.addEventListener('input', function (e) {
    const el = e.target;
    if (el.tagName !== 'INPUT') return;
    const d = Number(el.dataset.day);
    records[d][el.dataset.field] = el.value;
    refreshCalc();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { persistDay(d); }, 400);
  });
  tbody.addEventListener('change', function (e) {
    if (e.target.tagName !== 'INPUT') return;
    persistDay(Number(e.target.dataset.day));
  });

  // 点击左侧日期列：整行高亮便于定位；再次点击同一行取消
  let selectedDay = null;
  tbody.addEventListener('click', function (e) {
    const td = e.target.closest('td.date-cell');
    if (!td) return;
    const d = Number(td.parentElement.dataset.day);
    if (selectedDay !== null) rows[selectedDay].classList.remove('selected-row');
    if (selectedDay === d) {
      selectedDay = null;
    } else {
      rows[d].classList.add('selected-row');
      selectedDay = d;
    }
  });

  document.getElementById('clearBtn').addEventListener('click', function () {
    if (!confirm('确定清空 ' + CFG.year + '年' + CFG.month + '月 的所有数据？此操作不可恢复。')) return;
    Store.clearMonth(MONTH_KEY);
    for (let d = 1; d <= CFG.dayCount; d++) {
      INPUT_FIELDS.forEach(function (f) { records[d][f] = ''; });
      rows[d].querySelectorAll('input').forEach(function (i) { i.value = ''; });
    }
    refreshCalc();
  });
})();
