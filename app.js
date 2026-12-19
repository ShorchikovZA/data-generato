const TOTAL_ROWS = 3_000_000_000;
const ROW_HEIGHT = 30;
const PAGE_SIZE = 256;
const CACHE_CAPACITY = 8;
const MAX_SCROLL_HEIGHT = 15_000_000;
const OVERSCAN_ROWS = 6;

const FIRST_NAMES = ['Алексей', 'Мария', 'Дмитрий', 'Елена', 'Иван', 'Анна', 'Сергей', 'Ольга', 'Артём', 'Наталья'];
const LAST_NAMES = ['Иванов', 'Смирнов', 'Кузнецов', 'Попов', 'Васильев', 'Петров', 'Соколов', 'Михайлов', 'Новиков', 'Фёдоров'];
const CITIES = ['Москва', 'Санкт-Петербург', 'Казань', 'Новосибирск', 'Екатеринбург', 'Нижний Новгород', 'Самара', 'Пермь'];
const PROFESSIONS = ['Инженер', 'Аналитик', 'Разработчик', 'Архитектор', 'Менеджер', 'Администратор', 'Тестировщик', 'Специалист'];

const viewport = document.getElementById('viewport');
const spacer = document.getElementById('spacer');
const tableContainer = document.querySelector('.table-container');
const tableBody = document.getElementById('tableBody');

const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const resetSearchBtn = document.getElementById('resetSearchBtn');

const jumpInput = document.getElementById('jumpInput');
const jumpBtn = document.getElementById('jumpBtn');
const startBtn = document.getElementById('startBtn');
const plusMillionBtn = document.getElementById('plusMillionBtn');
const randomBtn = document.getElementById('randomBtn');
const endBtn = document.getElementById('endBtn');

const openCsvBtn = document.getElementById('openCsvBtn');
const csvModal = document.getElementById('csvModal');
const csvStart = document.getElementById('csvStart');
const csvCount = document.getElementById('csvCount');
const csvProgress = document.getElementById('csvProgress');
const cancelCsvBtn = document.getElementById('cancelCsvBtn');
const downloadCsvBtn = document.getElementById('downloadCsvBtn');

const rangeLabel = document.getElementById('rangeLabel');
const statDomRows = document.getElementById('statDomRows');
const statCachePages = document.getElementById('statCachePages');
const statMemoryRows = document.getElementById('statMemoryRows');
const statServerRows = document.getElementById('statServerRows');
const statGeneratedRows = document.getElementById('statGeneratedRows');

const cache = new Map();
let generatedCount = 0;
let searchQuery = '';
let isSyncingScroll = false;
let syncScrollTimer = null;
let scrollRaf = null;

function splitMix64(indexBig) {
  let z = (indexBig + 0x9e3779b97f4a7c15n) & 0xffffffffffffffffn;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & 0xffffffffffffffffn;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & 0xffffffffffffffffn;
  return z ^ (z >> 31n);
}

function generateRow(rowNumber) {
  const idx = BigInt(rowNumber - 1);
  const h1 = splitMix64(idx);
  const h2 = splitMix64(idx ^ 0xa5a5a5a5a5a5a5a5n);

  const firstName = FIRST_NAMES[Number(h1 % BigInt(FIRST_NAMES.length))];
  const lastName = LAST_NAMES[Number((h1 >> 8n) % BigInt(LAST_NAMES.length))];
  const age = 18 + Number((h1 >> 16n) % 48n);
  const city = CITIES[Number((h1 >> 24n) % BigInt(CITIES.length))];
  const profession = PROFESSIONS[Number((h1 >> 32n) % BigInt(PROFESSIONS.length))];
  const salary = 45_000 + Number(h2 % 255_000n);
  const phoneTail = String(Number(h2 % 10_000_000n)).padStart(7, '0');
  const phone = `+7 (9${String(Number((h2 >> 28n) % 90n) + 10)}) ${phoneTail.slice(0, 3)}-${phoneTail.slice(3, 5)}-${phoneTail.slice(5)}`;
  const email = `user${rowNumber}@example.org`;

  const dayOffset = Number(h2 % 3650n);
  const date = new Date(Date.UTC(2016, 0, 1) + dayOffset * 86_400_000);
  const regDate = date.toISOString().slice(0, 10);

  return {
    rowNumber,
    id: `ID-${String(rowNumber).padStart(10, '0')}`,
    firstName,
    lastName,
    age,
    city,
    email,
    phone,
    profession,
    salary,
    regDate,
  };
}

function getPage(pageIndex) {
  if (cache.has(pageIndex)) {
    const rows = cache.get(pageIndex);
    cache.delete(pageIndex);
    cache.set(pageIndex, rows);
    return rows;
  }

  const startRow = pageIndex * PAGE_SIZE + 1;
  const endRow = Math.min(TOTAL_ROWS, startRow + PAGE_SIZE - 1);
  const rows = [];

  for (let r = startRow; r <= endRow; r += 1) {
    rows.push(generateRow(r));
    generatedCount += 1;
  }

  cache.set(pageIndex, rows);
  if (cache.size > CACHE_CAPACITY) {
    const oldestKey = cache.keys().next().value;
    cache.delete(oldestKey);
  }

  return rows;
}

function getRowsRange(startRow, count) {
  const safeStart = Math.max(1, Math.min(TOTAL_ROWS, startRow));
  const safeEnd = Math.min(TOTAL_ROWS, safeStart + count - 1);
  const result = [];

  let current = safeStart;
  while (current <= safeEnd) {
    const pageIndex = Math.floor((current - 1) / PAGE_SIZE);
    const page = getPage(pageIndex);
    const offsetInPage = (current - 1) % PAGE_SIZE;
    const take = Math.min(page.length - offsetInPage, safeEnd - current + 1);
    for (let i = 0; i < take; i += 1) {
      result.push(page[offsetInPage + i]);
    }
    current += take;
  }

  return result;
}

function getVirtualScrollHeight() {
  const rawHeight = TOTAL_ROWS * ROW_HEIGHT;
  return Math.min(MAX_SCROLL_HEIGHT, rawHeight);
}

function getViewportHeight() {
  return Math.max(180, viewport?.clientHeight || 540);
}

function scrollTopToStartRow(scrollTop) {
  const virtualHeight = getVirtualScrollHeight();
  const viewportHeight = getViewportHeight();
  const maxScroll = Math.max(1, virtualHeight - viewportHeight);
  const ratio = Math.min(1, Math.max(0, scrollTop / maxScroll));
  const visibleCount = Math.max(1, Math.ceil(viewportHeight / ROW_HEIGHT));
  const maxStartRow = Math.max(1, TOTAL_ROWS - visibleCount + 1);
  return Math.floor(ratio * (maxStartRow - 1)) + 1;
}

function startRowToScrollTop(startRow) {
  const virtualHeight = getVirtualScrollHeight();
  const viewportHeight = getViewportHeight();
  const maxScroll = Math.max(0, virtualHeight - viewportHeight);
  const visibleCount = Math.max(1, Math.ceil(viewportHeight / ROW_HEIGHT));
  const maxStartRow = Math.max(1, TOTAL_ROWS - visibleCount + 1);
  const ratio = (startRow - 1) / Math.max(1, maxStartRow - 1);
  return Math.round(ratio * maxScroll);
}

function rowMatchesQuery(row, q) {
  if (!q) return false;
  const needle = q.toLowerCase();
  return (
    String(row.rowNumber).includes(needle) ||
    row.id.toLowerCase().includes(needle) ||
    row.firstName.toLowerCase().includes(needle) ||
    row.lastName.toLowerCase().includes(needle) ||
    row.city.toLowerCase().includes(needle) ||
    row.email.toLowerCase().includes(needle) ||
    row.profession.toLowerCase().includes(needle)
  );
}

function syncTablePosition(scrollTop) {
  if (tableContainer) {
    tableContainer.style.transform = `translate3d(0, ${scrollTop}px, 0)`;
  }
}

function render(startRow) {
  if (!tableBody || !viewport) return;

  const viewportHeight = getViewportHeight();
  const visibleCount = Math.max(18, Math.ceil(viewportHeight / ROW_HEIGHT) + OVERSCAN_ROWS);
  const rows = getRowsRange(startRow, visibleCount);
  const actualStart = rows.length ? rows[0].rowNumber : startRow;
  const actualEnd = rows.length ? rows[rows.length - 1].rowNumber : startRow;

  const fragment = document.createDocumentFragment();
  for (const row of rows) {
    const tr = document.createElement('tr');
    if (rowMatchesQuery(row, searchQuery)) {
      tr.className = 'highlight';
    }

    const cells = [
      row.rowNumber.toLocaleString('ru-RU'),
      row.id,
      row.firstName,
      row.lastName,
      String(row.age),
      row.city,
      row.email,
      row.phone,
      row.profession,
      row.salary.toLocaleString('ru-RU'),
      row.regDate,
    ];

    for (const value of cells) {
      const td = document.createElement('td');
      td.textContent = value;
      td.title = value;
      tr.appendChild(td);
    }
    fragment.appendChild(tr);
  }

  tableBody.replaceChildren(fragment);

  let cachedRows = 0;
  for (const pageRows of cache.values()) {
    cachedRows += pageRows.length;
  }

  rangeLabel.textContent = `${actualStart.toLocaleString('ru-RU')}–${actualEnd.toLocaleString('ru-RU')}`;
  statDomRows.textContent = String(rows.length);
  statCachePages.textContent = `${cache.size}/${CACHE_CAPACITY}`;
  statMemoryRows.textContent = `${cachedRows.toLocaleString('ru-RU')} строк`;
  statServerRows.textContent = '0';
  statGeneratedRows.textContent = generatedCount.toLocaleString('ru-RU');
}

function jumpToRow(rowNumber) {
  const clamped = Math.max(1, Math.min(TOTAL_ROWS, Math.floor(rowNumber)));
  const targetTop = startRowToScrollTop(clamped);
  isSyncingScroll = true;
  clearTimeout(syncScrollTimer);
  viewport.scrollTop = targetTop;
  syncTablePosition(targetTop);
  render(clamped);
  syncScrollTimer = setTimeout(() => {
    isSyncingScroll = false;
  }, 60);
}

function syncViewport() {
  scrollRaf = null;
  const top = viewport.scrollTop;
  syncTablePosition(top);
  if (isSyncingScroll) return;
  render(scrollTopToStartRow(top));
}

viewport.addEventListener('scroll', () => {
  if (!scrollRaf) {
    scrollRaf = requestAnimationFrame(syncViewport);
  }
});

window.addEventListener('resize', () => {
  if (spacer) {
    spacer.style.height = `${getVirtualScrollHeight()}px`;
  }
  syncTablePosition(viewport.scrollTop);
  render(scrollTopToStartRow(viewport.scrollTop));
});

searchBtn.addEventListener('click', () => {
  searchQuery = searchInput.value.trim();
  render(scrollTopToStartRow(viewport.scrollTop));
});

resetSearchBtn.addEventListener('click', () => {
  searchInput.value = '';
  searchQuery = '';
  render(scrollTopToStartRow(viewport.scrollTop));
});

jumpBtn.addEventListener('click', () => {
  const value = Number(jumpInput.value);
  if (Number.isFinite(value) && value >= 1) {
    jumpToRow(value);
  }
});

startBtn.addEventListener('click', () => jumpToRow(1));
plusMillionBtn.addEventListener('click', () => {
  const current = scrollTopToStartRow(viewport.scrollTop);
  jumpToRow(current + 1_000_000);
});
randomBtn.addEventListener('click', () => {
  const randomRow = Math.floor(Math.random() * TOTAL_ROWS) + 1;
  jumpToRow(randomRow);
});
endBtn.addEventListener('click', () => jumpToRow(TOTAL_ROWS));

openCsvBtn.addEventListener('click', () => {
  csvProgress.textContent = '';
  csvModal.classList.remove('hidden');
});

cancelCsvBtn.addEventListener('click', () => {
  csvModal.classList.add('hidden');
});

downloadCsvBtn.addEventListener('click', () => {
  const start = Math.max(1, Math.min(TOTAL_ROWS, Number(csvStart.value) || 1));
  const count = Math.max(1, Math.min(1_000_000, Number(csvCount.value) || 1000));
  const end = Math.min(TOTAL_ROWS, start + count - 1);

  const lines = ['row_number,id,first_name,last_name,age,city,email,phone,profession,salary,reg_date'];
  for (let r = start; r <= end; r += 1) {
    const row = generateRow(r);
    const cols = [
      row.rowNumber,
      row.id,
      row.firstName,
      row.lastName,
      row.age,
      row.city,
      row.email,
      row.phone,
      row.profession,
      row.salary,
      row.regDate,
    ].map((v) => `"${String(v).replaceAll('"', '""')}"`);
    lines.push(cols.join(','));
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `dataset_${start}_${end}.csv`;
  link.click();
  URL.revokeObjectURL(url);

  csvProgress.textContent = `Готово: выгружено ${end - start + 1} строк.`;
});

if (spacer) {
  spacer.style.height = `${getVirtualScrollHeight()}px`;
}
syncTablePosition(0);
render(1);
