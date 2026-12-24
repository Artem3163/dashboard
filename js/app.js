(function () {
  'use strict';

  /* ===== Данные из задания ===== */
  var DATA = {
    periods: {
      jun: { name: 'Июнь', warm: 92, hot: 9 },
      jul: { name: 'Июль', warm: 127, hot: 14 },
      aug: { name: 'Август', warm: 176, hot: 18 }
    },
    order: ['jun', 'jul', 'aug'],
    launch: { launch: 420, peak: 690 },
    eveningShare: 0.64,
    eveningHours: 4,
    workHours: 48,      // полезных часов в день при августовском потоке
    shiftHours: 7,      // полезных часов менеджера за смену
    funnel: {
      warm: { title: 'Из 100 тёплых контактов', start: 'Тёплые контакты', values: [100, 64, 18, 7] },
      hot: { title: 'Из 100 горячих заявок', start: 'Горячие заявки', values: [100, 82, 61, 43] }
    }
  };
  var STAGES = ['', 'Начали диалог', 'Оформили заказ или внесли деньги', 'Полностью оплатили за 14 дней'];

  var state = { period: 'aug', funnel: 'warm', load: 'day', managers: 7, reserve: 20 };

  function $(id) { return document.getElementById(id); }

  function num(value, digits) {
    return value.toLocaleString('ru-RU', { maximumFractionDigits: digits || 0 });
  }

  function press(container, attr, value) {
    container.querySelectorAll('[data-' + attr + ']').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-' + attr) === value));
    });
  }

  /* ===== Поток ===== */
  function delta(current, previous, previousName) {
    if (previous === null) return 'начало периода наблюдения';
    var change = Math.round((current / previous - 1) * 100);
    var arrow = change > 0 ? '▲ +' : change < 0 ? '▼ ' : '';
    return arrow + change + ' % к ' + previousName;
  }

  function kpiCard(title, value, context, dot) {
    return '<article class="card kpi"><h3>' + (dot ? '<i class="dot ' + dot + '"></i>' : '') + title +
      '</h3><p class="value">' + value + '</p><p class="ctx">' + context + '</p></article>';
  }

  function hoursFor(period) {
    return DATA.workHours * DATA.periods[period].warm / DATA.periods.aug.warm;
  }

  function renderPeriod() {
    var key = state.period;
    var current = DATA.periods[key];
    var index = DATA.order.indexOf(key);
    var prev = index > 0 ? DATA.periods[DATA.order[index - 1]] : null;
    var prevName = index === 1 ? 'июню' : 'июлю';
    var hours = hoursFor(key);

    $('periodKpis').innerHTML =
      kpiCard('Тёплые контакты в день', num(current.warm), delta(current.warm, prev && prev.warm, prevName), 'warm') +
      kpiCard('Горячие заявки в день', num(current.hot), delta(current.hot, prev && prev.hot, prevName), 'hot') +
      kpiCard('Контактов на 1 горячую', num(current.warm / current.hot, 1), current.name + ' 2026') +
      kpiCard('Полезной работы в день', (key === 'aug' ? '' : '≈ ') + num(hours) + ' ч',
        (key === 'aug' ? 'из допущения задания · ' : 'пропорционально потоку · ') +
        Math.ceil(hours / DATA.shiftHours - 1e-9) + ' чел. в смене');

    drawBars('warmChart', 'warm', 'var(--warm)');
    drawBars('hotChart', 'hot', 'var(--hot)');
    press($('periodSwitch'), 'period', key);
  }

  function drawBars(id, field, color) {
    var box = $(id);
    var max = Math.max.apply(null, DATA.order.map(function (k) { return DATA.periods[k][field]; }));
    if (!box.children.length) {
      box.innerHTML = DATA.order.map(function (k) {
        var p = DATA.periods[k];
        return '<button type="button" class="bar" data-period="' + k + '" aria-label="' + p.name + ': ' + p[field] + ' в день">' +
          '<span class="bar-area"><span class="bar-val">' + p[field] + '</span>' +
          '<span class="bar-fill" style="height:' + (p[field] / max * 82) + '%;background:' + color + '"></span></span>' +
          '<span class="bar-label">' + p.name + '</span></button>';
      }).join('');
    }
    press(box, 'period', state.period);
  }

  /* ===== Воронка ===== */
  function renderFunnel() {
    var type = state.funnel;
    var funnel = DATA.funnel[type];
    var color = type === 'warm' ? 'var(--warm)' : 'var(--hot)';
    var box = $('funnelChart');

    $('funnelTitle').textContent = funnel.title;

    if (!box.children.length) {
      box.innerHTML = funnel.values.map(function () {
        return '<div class="f-row"><div class="f-name"><span></span><small></small></div>' +
          '<div class="f-track"><span class="f-fill"></span><span class="f-num"></span></div></div>';
      }).join('');
    }

    Array.prototype.forEach.call(box.children, function (row, i) {
      var value = funnel.values[i];
      row.querySelector('.f-name span').textContent = i === 0 ? funnel.start : STAGES[i];
      row.querySelector('small').textContent = i === 0
        ? 'база расчёта'
        : num(value / funnel.values[i - 1] * 100) + ' % от прошлого этапа';
      var fill = row.querySelector('.f-fill');
      fill.style.width = value + '%';
      fill.style.background = color;
      var label = row.querySelector('.f-num');
      label.textContent = value;
      label.style.left = value + '%';
      label.classList.toggle('inside', value > 85);
    });

    $('compare').innerHTML = ['warm', 'hot'].map(function (key) {
      var paid = DATA.funnel[key].values[3];
      return '<div class="meter' + (key === type ? '' : ' dim') + '"><div class="meter-label"><span>' +
        DATA.funnel[key].start + '</span><b>' + paid + '</b></div><div class="track"><span class="fill" style="width:' +
        paid + '%;background:var(--' + key + ')"></span></div></div>';
    }).join('');

    var period = DATA.periods[state.period];
    var perDay = period[type] * funnel.values[3] / 100;
    $('funnelInsight').innerHTML =
      (type === 'warm'
        ? 'Крупнейший спад — между диалогом и заказом: из 64 остаётся 18. '
        : 'До полной оплаты доходят 43 из 100 — в 6,1 раза больше, чем у тёплых. Им нужен приоритет. ') +
      period.name + ': <b>≈ ' + num(perDay, 1) + ' полных оплат в день</b> из этого потока, если конверсия неизменна.';

    press($('funnelSwitch'), 'funnel', type);
  }

  /* ===== Симулятор штата ===== */
  function renderSim() {
    var period = DATA.periods[state.period];
    var hours, note;
    if (state.load === 'day') {
      hours = hoursFor(state.period);
      note = 'Обычный день: ' + period.name.toLowerCase() + ', ' + period.warm + ' контактов, ' +
        (state.period === 'aug' ? '' : '≈ ') + num(hours) + ' ч работы.';
    } else {
      var contacts = DATA.launch[state.load];
      hours = DATA.workHours * contacts / DATA.periods.aug.warm;
      note = contacts + ' контактов ≈ ' + num(hours) + ' ч работы. Оценка сверху: трудоёмкость растёт пропорционально контактам.';
    }

    var n = state.managers;
    var per = hours / n;
    var util = per / DATA.shiftHours * 100;
    var need = Math.ceil(hours / DATA.shiftHours - 1e-9);
    var base = Math.ceil(need * 7 / 5 - 1e-9);
    var total = Math.ceil(base * (100 + state.reserve) / 100);

    var status, label, explain;
    if (util > 100) {
      status = 'deficit';
      label = '▼ Дефицит';
      explain = 'Не хватает ' + (need - n) + ' чел.: без них остаётся ≈ ' + num(hours - n * DATA.shiftHours, 1) + ' ч необработанной работы в день.';
    } else if (util >= 85) {
      status = 'balance';
      label = '● Баланс';
      explain = 'Смена справляется, свободно ≈ ' + num(n * DATA.shiftHours - hours, 1) + ' ч на всех.';
    } else {
      status = 'reserve';
      label = '▲ Резерв';
      explain = 'Свободно ≈ ' + num(n * DATA.shiftHours - hours, 1) + ' ч на всех — запас на всплески или избыток людей.';
    }

    $('managersOut').textContent = n;
    $('managers').value = n;
    $('reserveOut').textContent = state.reserve + ' %';
    $('loadNote').textContent = note;
    $('perPerson').textContent = num(per, 1) + ' ч из ' + DATA.shiftHours;
    var pill = $('status');
    pill.className = 'status ' + status;
    pill.textContent = label;
    $('bulletBar').style.width = Math.min(util / 150 * 100, 100) + '%';
    $('bullet').setAttribute('aria-label', 'Загрузка ' + num(util) + ' процентов');
    $('explain').innerHTML = '<b>Загрузка ' + num(util) + ' %.</b> ' + explain;
    $('need').textContent = need + ' чел.';
    $('base').textContent = base + ' чел.';
    $('withReserve').textContent = total + ' чел.';

    var eveningHours = hours * DATA.eveningShare;
    var eveningNeed = Math.ceil(eveningHours / DATA.eveningHours - 1e-9);
    $('evening').innerHTML = '<b>Вечернее окно:</b> ≈ ' + num(eveningHours) + ' ч работы за 4 часа. Чтобы разобрать всё сразу, нужно ' +
      eveningNeed + ' чел. одновременно' +
      (n >= eveningNeed
        ? ' — выбранной смены достаточно, если все на линии.'
        : ', выбрано ' + n + '. Горячие заявки — сразу, часть тёплых придётся перенести или добавить людей на вечер.');

    press($('loadSwitch'), 'load', state.load);
  }

  function setManagers(value) {
    var input = $('managers');
    state.managers = Math.min(Number(input.max), Math.max(Number(input.min), value));
    renderSim();
  }

  /* ===== События ===== */
  function onPeriodClick(event) {
    var button = event.target.closest('[data-period]');
    if (!button) return;
    state.period = button.getAttribute('data-period');
    renderPeriod();
    renderFunnel();
    renderSim();
  }
  ['periodSwitch', 'warmChart', 'hotChart'].forEach(function (id) {
    $(id).addEventListener('click', onPeriodClick);
  });

  $('funnelSwitch').addEventListener('click', function (event) {
    var button = event.target.closest('[data-funnel]');
    if (!button) return;
    state.funnel = button.getAttribute('data-funnel');
    renderFunnel();
  });

  $('loadSwitch').addEventListener('click', function (event) {
    var button = event.target.closest('[data-load]');
    if (!button) return;
    state.load = button.getAttribute('data-load');
    renderSim();
  });

  $('managers').addEventListener('input', function () { setManagers(Number(this.value)); });
  $('minus').addEventListener('click', function () { setManagers(state.managers - 1); });
  $('plus').addEventListener('click', function () { setManagers(state.managers + 1); });
  $('reserve').addEventListener('input', function () {
    state.reserve = Number(this.value);
    renderSim();
  });

  var dialog = $('recDialog');
  function closeDialog() {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }
  $('showRec').addEventListener('click', function () {
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else $('plan').scrollIntoView();
  });
  dialog.addEventListener('click', function (event) {
    // клик по затемнению или по кнопке закрытия
    var box = dialog.getBoundingClientRect();
    var outside = event.target === dialog &&
      (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom);
    if (outside || event.target.closest('[data-close]')) closeDialog();
  });
  $('toPlan').addEventListener('click', function () {
    closeDialog();
    $('plan').scrollIntoView();
  });

  renderPeriod();
  renderFunnel();
  renderSim();
})();
