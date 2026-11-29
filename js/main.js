/* Рядом — поведение страницы: вкладки, симулятор протокола, форма заявки */
(function () {
  'use strict';

  var CONFIG = window.RYADOM_CONFIG || {};
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var isSet = function (v) { return v && v.charAt(0) !== '['; };

  /* ---------- Контакты ---------- */
  var linksEl = document.getElementById('links');
  function addLink(label, value, href) {
    var li = document.createElement('li');
    var b = document.createElement('b');
    b.textContent = label;
    li.appendChild(b);
    if (isSet(value)) {
      var a = document.createElement('a');
      a.href = href;
      a.textContent = value;
      a.rel = 'noopener';
      li.appendChild(a);
    } else {
      var s = document.createElement('span');
      s.className = 'placeholder';
      s.textContent = '[' + label + ']';
      li.appendChild(s);
    }
    linksEl.appendChild(li);
  }
  addLink('Telegram', CONFIG.telegram, 'https://t.me/' + CONFIG.telegram);
  addLink('E-mail', CONFIG.email, 'mailto:' + CONFIG.email);
  addLink('GitHub', CONFIG.github, 'https://github.com/' + CONFIG.github);

  /* ---------- Вкладки ---------- */
  var tabBtns = Array.prototype.slice.call(document.querySelectorAll('.tab-btn'));
  var panels = Array.prototype.slice.call(document.querySelectorAll('.tab-panel'));
  var current = 'overview';

  function scrollTop() {
    var header = document.querySelector('.header-wrap');
    var limit = header ? header.offsetHeight : 0;
    if (window.scrollY > limit) {
      window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    }
  }

  function centerTab(btn) {
    var list = btn.parentElement;
    if (!list || list.scrollWidth <= list.clientWidth) return;
    var left = btn.offsetLeft - (list.clientWidth - btn.offsetWidth) / 2;
    list.scrollTo({ left: left, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  }

  function activateTab(name, opts) {
    opts = opts || {};
    var panel = document.getElementById('panel-' + name);
    if (!panel || name === current && !opts.force) return;
    current = name;

    tabBtns.forEach(function (btn) {
      var on = btn.dataset.tab === name;
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.tabIndex = on ? 0 : -1;
      if (on) centerTab(btn);
    });
    panels.forEach(function (p) { p.classList.toggle('active', p === panel); });

    if (opts.scroll !== false) scrollTop();
    if (opts.hash !== false && history.replaceState) {
      history.replaceState(null, '', '#' + name);
    }
    if (opts.focusTab) {
      var btn = document.getElementById('tab-' + name);
      if (btn) btn.focus();
    }
  }

  tabBtns.forEach(function (btn, i) {
    btn.addEventListener('click', function () { activateTab(btn.dataset.tab); });
    btn.addEventListener('keydown', function (e) {
      var next = null;
      if (e.key === 'ArrowRight') next = (i + 1) % tabBtns.length;
      else if (e.key === 'ArrowLeft') next = (i - 1 + tabBtns.length) % tabBtns.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabBtns.length - 1;
      if (next === null) return;
      e.preventDefault();
      activateTab(tabBtns[next].dataset.tab, { focusTab: true, scroll: false });
    });
  });

  document.querySelectorAll('[data-go]').forEach(function (el) {
    el.addEventListener('click', function () { activateTab(el.dataset.go); });
  });

  function tabFromHash() {
    var h = location.hash.replace('#', '');
    if (h === 'request') h = 'contacts';
    return document.getElementById('panel-' + h) ? h : null;
  }
  window.addEventListener('hashchange', function () {
    var t = tabFromHash();
    if (t) activateTab(t, { hash: false });
  });
  var initial = tabFromHash();
  if (initial) activateTab(initial, { hash: false, scroll: false, force: true });
  else tabBtns.forEach(function (b) { b.tabIndex = b.dataset.tab === 'overview' ? 0 : -1; });

  /* ---------- Симулятор протокола LoRa + ACK ---------- */
  var simLog = document.getElementById('sim-log');
  var simBtns = document.querySelectorAll('.btn-sim');
  var nodes = {
    pendant: document.getElementById('sim-n-pendant'),
    gateway: document.getElementById('sim-n-gateway'),
    family: document.getElementById('sim-n-family'),
    l1: document.getElementById('sim-l1'),
    l2: document.getElementById('sim-l2')
  };
  var simTimers = [];

  // state: список элементов, которые должны гореть на этом шаге
  var SCENARIOS = {
    sos: [
      [0,    ['pendant'], '[Кулон] Кнопка SOS нажата (2 сек) → отправка пакета TX #01 по LoRa...'],
      [750,  ['pendant', 'l1', 'gateway'], '[Шлюз] Пакет #01 принят (RSSI -78 dBm) → отправка ACK кулону...'],
      [1500, ['pendant', 'l1', 'gateway', 'l2', 'family'], '[Кулон] ACK получен ✓ Светодиод подтвердил доставку. Шлюз отправил тревогу родным.']
    ],
    fall: [
      [0,    ['pendant'], '[Кулон] Акселерометр: резкое ускорение + неподвижность → тревога падения TX #02...'],
      [800,  ['pendant', 'l1', 'gateway'], '[Шлюз] Пакет #02 (FALL_ALERT) принят → отправка ACK и выход в Wi-Fi...'],
      [1600, ['pendant', 'l1', 'gateway', 'l2', 'family'], '[Уведомление] Сообщение «Зафиксировано падение» доставлено близким ✓']
    ],
    retry: [
      [0,    ['pendant'], '[Кулон] Отправка TX #03 по LoRa... (таймаут ожидания ACK 1.5 сек)'],
      [900,  ['pendant', 'warn'], '[Кулон] ACK не пришёл → автоматический повтор TX #03 (попытка 2)...'],
      [1800, ['pendant', 'l1', 'gateway'], '[Шлюз] Повторный пакет #03 принят → ACK отправлен...'],
      [2600, ['pendant', 'l1', 'gateway', 'l2', 'family'], '[Кулон] ACK получен ✓ Доставка гарантирована, родные уведомлены.']
    ]
  };

  function render(on) {
    nodes.pendant.classList.toggle('on', on.indexOf('pendant') > -1);
    nodes.pendant.classList.toggle('warn', on.indexOf('warn') > -1);
    nodes.gateway.classList.toggle('on', on.indexOf('gateway') > -1);
    nodes.family.classList.toggle('on', on.indexOf('family') > -1);
    nodes.l1.classList.toggle('on', on.indexOf('l1') > -1);
    nodes.l2.classList.toggle('on', on.indexOf('l2') > -1);
  }

  function say(text) {
    simLog.textContent = text;
    simLog.classList.remove('swap');
    void simLog.offsetWidth; // перезапуск CSS-анимации появления строки
    simLog.classList.add('swap');
  }

  simBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      simTimers.forEach(clearTimeout);
      simTimers = [];
      render([]);
      simBtns.forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      (SCENARIOS[btn.dataset.sim] || []).forEach(function (step) {
        simTimers.push(setTimeout(function () {
          render(step[1]);
          say(step[2]);
        }, step[0]));
      });
    });
  });

  /* ---------- Форма заявки ---------- */
  var form = document.getElementById('request');
  var msg = document.getElementById('status-msg');
  function status(text, cls) { msg.textContent = text; msg.className = 'status ' + (cls || ''); }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var d = Object.fromEntries(new FormData(form).entries());
    var nameEl = form.elements.name;
    var contactEl = form.elements.contact;
    var bad = [];
    [nameEl, contactEl].forEach(function (el) {
      var empty = !el.value.trim();
      el.setAttribute('aria-invalid', empty ? 'true' : 'false');
      if (empty) bad.push(el);
    });
    if (bad.length) {
      status('Заполните имя и контакт для ответа.', 'err');
      bad[0].focus();
      return;
    }

    var text = 'Имя: ' + d.name + '\nКонтакт: ' + d.contact + '\nКто: ' + d.role + '\n\n' + (d.msg || '');

    if (CONFIG.formspree) {
      status('Отправляем…', '');
      fetch(CONFIG.formspree, {
        method: 'POST',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(d)
      }).then(function (r) {
        if (r.ok) { status('Заявка отправлена. Мы ответим по указанному контакту.', 'ok'); form.reset(); }
        else status('Не удалось отправить заявку. Напишите нам напрямую по контактам выше.', 'err');
      }).catch(function () {
        status('Нет связи с сервером. Напишите нам напрямую по контактам выше.', 'err');
      });
      return;
    }

    if (isSet(CONFIG.email)) {
      location.href = 'mailto:' + CONFIG.email +
        '?subject=' + encodeURIComponent('Заявка: Рядом') +
        '&body=' + encodeURIComponent(text);
      status('Открываем почтовое приложение. Если письмо не создалось, напишите на ' + CONFIG.email + '.', 'ok');
    } else {
      status('Не указан e-mail получателя. Укажите его в js/config.js (поле email).', 'err');
    }
  });

  form.addEventListener('input', function (e) {
    if (e.target.getAttribute('aria-invalid') === 'true' && e.target.value.trim()) {
      e.target.setAttribute('aria-invalid', 'false');
    }
  });
})();
