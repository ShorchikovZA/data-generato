(() => {
  const TOTAL_ROWS = 3_000_000_000;
  const ROW_HEIGHT = 30;
  const VISIBLE_ROWS = 18;
  const BUFFER_ROWS = 5;
  const PAGE_SIZE = 256;
  const MAX_CACHE_PAGES = 8;

  // Virtual scroll compression ratio (browsers cap element height around ~15-30M px)
  const MAX_VIRTUAL_HEIGHT = 15_000_000;
  const SCROLL_SCALE = (TOTAL_ROWS * ROW_HEIGHT) / MAX_VIRTUAL_HEIGHT;

  const FIRST_NAMES_M = ['Александр', 'Дмитрий', 'Максим', 'Сергей', 'Андрей', 'Алексей', 'Артём', 'Илья', 'Кирилл', 'Михаил', 'Никита', 'Матвей', 'Роман', 'Егор', 'Арсений', 'Иван', 'Денис', 'Евгений', 'Даниил', 'Тимофей'];
  const FIRST_NAMES_F = ['Анастасия', 'Мария', 'Анна', 'Виктория', 'Екатерина', 'Наталья', 'Марина', 'Полина', 'София', 'Дарья', 'Алина', 'Ирина', 'Елена', 'Ольга', 'Ксения', 'Юлия', 'Татьяна', 'Светлана', 'Валерия', 'Алиса'];
  const LAST_NAMES_BASE = ['Иванов', 'Смирнов', 'Кузнецов', 'Попов', 'Васильев', 'Петров', 'Соколов', 'Михайлов', 'Новиков', 'Фёдоров', 'Морозов', 'Волков', 'Алексеев', 'Лебедев', 'Семёнов', 'Егоров', 'Павлов', 'Козлов', 'Степанов', 'Николаев', 'Орлов', 'Андреев', 'Макаров', 'Никитин', 'Захаров'];
  const CITIES = ['Москва', 'Санкт-Петербург', 'Новосибирск', 'Екатеринбург', 'Казань', 'Нижний Новгород', 'Челябинск', 'Самара', 'Омск', 'Ростов-на-Дону', 'Уфа', 'Красноярск', 'Воронеж', 'Пермь', 'Волгоград', 'Краснодар', 'Саратов', 'Тюмень', 'Тольятти', 'Ижевск'];
  const PROFESSIONS = ['Инженер-программист', 'Аналитик данных', 'Геодезист', 'Картограф', 'Системный администратор', 'Менеджер проектов', 'Архитектор ПО', 'DevOps-инженер', 'Специалист по ИБ', 'Дизайнер интерфейсов', 'Тестировщик QA', 'Data Scientist', 'Бизнес-аналитик', 'Экономист', 'Маркетолог', 'Бухгалтер', 'Юрист', 'Преподаватель', 'Врач-терапевт', 'Логист'];
  const DOMAINS = ['mail.ru', 'yandex.ru', 'gmail.com', 'bk.ru', 'inbox.ru', 'list.ru', 'rambler.ru'];

  const TRANSLIT = {
    'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z','и':'i','й':'y',
    'к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f',
    'х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya'
  };

  function transliterate(str) {
    return str.toLowerCase().split('').map(c => TRANSLIT[c] !== undefined ? TRANSLIT[c] : c).join('');
  }

  // Deterministic 32-bit hash mixer from 64-bit-like row index
  function hashRow(rowIndex, salt) {
    let lo = (rowIndex % 0x100000000) >>> 0;
    let hi = Math.floor(rowIndex / 0x100000000) >>> 0;
    let h = (lo ^ (hi * 0x9e3779b9) ^ (salt * 0x85ebca6b)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  }

  let totalGeneratedCount = 0;

  function generateRow(rowIndex) {
    totalGeneratedCount++;
    const h1 = hashRow(rowIndex, 1);
    const h2 = hashRow(rowIndex, 2);
    const h3 = hashRow(rowIndex, 3);
    const h4 = hashRow(rowIndex, 4);

    const isFemale = (h1 & 1) === 1;
    const firstName = isFemale
      ? FIRST_NAMES_F[(h1 >>> 1) % FIRST_NAMES_F.length]
      : FIRST_NAMES_M[(h1 >>> 1) % FIRST_NAMES_M.length];
    const baseLast = LAST_NAMES_BASE[(h1 >>> 8) % LAST_NAMES_BASE.length];
    const lastName = isFemale ? baseLast + 'а' : baseLast;

    const age = 18 + ((h2 >>> 0) % 48);
    const city = CITIES[(h2 >>> 8) % CITIES.length];
    const profession = PROFESSIONS[(h2 >>> 16) % PROFESSIONS.length];
    const salary = (35 + ((h3 >>> 0) % 266)) * 1000;

    const domain = DOMAINS[(h3 >>> 12) % DOMAINS.length];
    const email = `${transliterate(firstName)}.${transliterate(lastName)}${(rowIndex % 9973)}@${domain}`;

    const code = 900 + ((h4 >>> 0) % 99);
    const p1 = String((h4 >>> 8) % 1000).padStart(3, '0');
    const p2 = String((h4 >>> 18) % 100).padStart(2, '0');
    const p3 = String((h4 >>> 25) % 100).padStart(2, '0');
    const phone = `+7 (${code}) ${p1}-${p2}-${p3}`;

    // Registration date between 2018-01-01 and 2026-12-31
    const baseEpoch = Date.UTC(2018, 0, 1);
    const dayOffset = (h3 >>> 4) % 3285;
    const d = new Date(baseEpoch + dayOffset * 86400000);
    const regDate = d.toISOString().slice(0, 10);

    const idHex = (hashRow(rowIndex, 99) >>> 0).toString(16).toUpperCase().padStart(8, '0');

    return {
      rowNum: rowIndex,
      id: `USR-${idHex}`,
      firstName,
      lastName,
      age,
      city,
      email,
      phone,
      profession,
      salary,
      regDate
    };
  }

  // LRU Page Cache
  class LRUCache {
    constructor(limit) {
      this.limit = limit;
      this.map = new Map();
    }
    getPage(pageIdx) {
      if (this.map.has(pageIdx)) {
        const val = this.map.get(pageIdx);
        this.map.delete(pageIdx);
        this.map.set(pageIdx, val);
        return val;
      }
      const startRow = pageIdx * PAGE_SIZE + 1;
      const rows = [];
      for (let i = 0; i < PAGE_SIZE && (startRow + i) <= TOTAL_ROWS; i++) {
        rows.push(generateRow(startRow + i));
      }
      if (this.map.size >= this.limit) {
        const oldestKey = this.map.keys().next().value;
        this.map.delete(oldestKey);
      }
      this.map.set(pageIdx, rows);
      return rows;
    }
    getRow(rowIndex) {
      const zeroIdx = rowIndex - 1;
      const pageIdx = Math.floor(zeroIdx / PAGE_SIZE);
      const offset = zeroIdx % PAGE_SIZE;
      return this.getPage(pageIdx)[offset];
    }
    get cachedRowCount() {
      let sum = 0;
      for (const page of this.map.values()) sum += page.length;
      return sum;
    }
  }

  const cache = new LRUCache(MAX_CACHE_PAGES);
  let currentStartRow = 1;
  let highlightedRow = null;

  const viewport = document.getElementById('viewport');
  const scrollSpacer = document.getElementById('scroll-spacer');
  const tbody = document.getElementById('table-body');
  const statusRange = document.getElementById('status-range');
  const statMem = document.getElementById('stat-mem');
  const statDom = document.getElementById('stat-dom');
  const statCache = document.getElementById('stat-cache');
  const statTotalGen = document.getElementById('stat-total-gen');

  scrollSpacer.style.height = `${MAX_VIRTUAL_HEIGHT}px`;

  function formatNum(n) {
    return n.toLocaleString('ru-RU');
  }

  function renderWindow(startRow) {
    startRow = Math.max(1, Math.min(TOTAL_ROWS - VISIBLE_ROWS + 1, Math.floor(startRow)));
    currentStartRow = startRow;

    const renderCount = VISIBLE_ROWS + BUFFER_ROWS;
    const endRender = Math.min(TOTAL_ROWS, startRow + renderCount - 1);
    const endVisible = Math.min(TOTAL_ROWS, startRow + VISIBLE_ROWS - 1);

    const frag = document.createDocumentFragment();
    for (let r = startRow; r <= endRender; r++) {
      const data = cache.getRow(r);
      const tr = document.createElement('tr');
      if (r === highlightedRow) tr.classList.add('highlight');
      tr.innerHTML = `
        <td>${formatNum(data.rowNum)}</td>
        <td>${data.id}</td>
        <td>${data.firstName}</td>
        <td>${data.lastName}</td>
        <td>${data.age}</td>
        <td>${data.city}</td>
        <td>${data.email}</td>
        <td>${data.phone}</td>
        <td>${data.profession}</td>
        <td>${formatNum(data.salary)}</td>
        <td>${data.regDate}</td>
      `;
      frag.appendChild(tr);
    }

    tbody.innerHTML = '';
    tbody.appendChild(frag);

    statusRange.textContent = `Показаны строки ${formatNum(startRow)}–${formatNum(endVisible)} из ${formatNum(TOTAL_ROWS)}`;
    statMem.textContent = `${formatNum(cache.cachedRowCount)} строк`;
    statDom.textContent = String(endRender - startRow + 1);
    statCache.textContent = `${cache.map.size}/${MAX_CACHE_PAGES}`;
    statTotalGen.textContent = formatNum(totalGeneratedCount);
  }

  function jumpToRow(rowNum, highlight = true) {
    const target = Math.max(1, Math.min(TOTAL_ROWS, Math.floor(rowNum)));
    highlightedRow = highlight ? target : null;
    const scrollTop = ((target - 1) * ROW_HEIGHT) / SCROLL_SCALE;
    viewport.scrollTop = scrollTop;
    renderWindow(target);
  }

  viewport.addEventListener('scroll', () => {
    const virtualPx = viewport.scrollTop * SCROLL_SCALE;
    const row = Math.floor(virtualPx / ROW_HEIGHT) + 1;
    renderWindow(row);
  });

  // Navigation buttons
  document.getElementById('btn-start').addEventListener('click', () => jumpToRow(1, false));
  document.getElementById('btn-end').addEventListener('click', () => jumpToRow(TOTAL_ROWS - VISIBLE_ROWS + 1, false));
  document.getElementById('btn-plus-mln').addEventListener('click', () => jumpToRow(currentStartRow + 1_000_000, true));
  document.getElementById('btn-random').addEventListener('click', () => {
    const randRow = Math.floor(Math.random() * TOTAL_ROWS) + 1;
    jumpToRow(randRow, true);
  });

  document.getElementById('btn-goto').addEventListener('click', () => {
    const val = Number(document.getElementById('goto-input').value);
    if (val >= 1 && val <= TOTAL_ROWS) {
      jumpToRow(val, true);
    }
  });

  document.getElementById('goto-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('btn-goto').click();
  });

  // Search forward from current position (up to 500,000 rows scan)
  document.getElementById('btn-search').addEventListener('click', () => {
    const q = document.getElementById('search-input').value.trim().toLowerCase();
    if (!q) return;
    const maxScan = 500_000;
    const startScan = highlightedRow ? highlightedRow + 1 : currentStartRow;
    for (let i = 0; i < maxScan; i++) {
      const idx = ((startScan - 1 + i) % TOTAL_ROWS) + 1;
      const r = generateRow(idx);
      const hay = `${r.id} ${r.firstName} ${r.lastName} ${r.city} ${r.email} ${r.phone} ${r.profession}`.toLowerCase();
      if (hay.includes(q)) {
        jumpToRow(idx, true);
        return;
      }
    }
    alert('Совпадений в ближайших 500 000 строках не найдено.');
  });

  document.getElementById('search-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('btn-search').click();
  });

  // CSV Export Modal
  const csvModal = document.getElementById('csv-modal');
  const csvStartInput = document.getElementById('csv-start');
  const csvCountInput = document.getElementById('csv-count');
  const csvProgress = document.getElementById('csv-progress');

  document.getElementById('btn-csv').addEventListener('click', () => {
    csvStartInput.value = currentStartRow;
    csvProgress.textContent = '';
    csvModal.classList.remove('hidden');
  });

  document.getElementById('btn-csv-cancel').addEventListener('click', () => {
    csvModal.classList.add('hidden');
  });

  document.getElementById('btn-csv-download').addEventListener('click', () => {
    const start = Math.max(1, Math.min(TOTAL_ROWS, Number(csvStartInput.value) || 1));
    const count = Math.max(1, Math.min(1_000_000, Number(csvCountInput.value) || 1000));
    const end = Math.min(TOTAL_ROWS, start + count - 1);

    csvProgress.textContent = `Генерация ${formatNum(end - start + 1)} строк...`;

    setTimeout(() => {
      const header = '№ строки;ID;Имя;Фамилия;Возраст;Город;Email;Телефон;Профессия;Зарплата, ₽;Дата регистрации
';
      const chunks = ['﻿' + header];
      let buf = [];
      for (let r = start; r <= end; r++) {
        const d = generateRow(r);
        buf.push(`${d.rowNum};${d.id};${d.firstName};${d.lastName};${d.age};${d.city};${d.email};${d.phone};${d.profession};${d.salary};${d.regDate}`);
        if (buf.length >= 10000) {
          chunks.push(buf.join('
') + '
');
          buf = [];
        }
      }
      if (buf.length > 0) chunks.push(buf.join('
') + '
');

      const blob = new Blob(chunks, { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `synthetic_data_${start}_${end}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      csvProgress.textContent = 'Готово!';
      setTimeout(() => csvModal.classList.add('hidden'), 600);
    }, 30);
  });

  // Initial render
  renderWindow(1);
})();
