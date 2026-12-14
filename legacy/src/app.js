/* =====================================================
   SpendSmart – Main Application JS
   Uses Gemini API for bill scanning
   localStorage for persistence
   ===================================================== */

'use strict';

// ============================================================
// CONSTANTS & CONFIG
// ============================================================
const GEMINI_MODELS = [
  'gemini-3.6-flash',       // primary  — confirmed working with JSON mode
  'gemini-3.5-flash-lite',  // fallback 1 — confirmed working
  'gemini-3.1-flash-lite',  // fallback 2 — confirmed working
];
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_API_KEY = '';

const CAT_ICONS = {
  Vegetables: '🥦', Fruits: '🍎', Dairy: '🥛', Meat: '🥩',
  Bakery: '🍞', Beverages: '🥤', Snacks: '🍫', Frozen: '🧊',
  Household: '🧹', Groceries: '🛒', Transport: '🚌', Dining: '🍽️',
  Health: '💊', Education: '📚', Entertainment: '🎮', Clothing: '👕',
  Other: '📦'
};

// ============================================================
// STATE
// ============================================================
let state = {
  bills: [],         // { id, store, date, photo, items:[{name,price,qty,category}], total, notes }
  expenses: [],      // { id, desc, amount, category, date, store, notes }
  settings: {
    name: '',
    budget: 0,
    apiKey: DEFAULT_API_KEY,
    currency: '€'
  }
};

let currentScanData = {
  imageBase64: null,
  imageType: null,
  items: []
};

let weeklyChart = null;
let categoryChart = null;

// ============================================================
// STORAGE HELPERS
// ============================================================
function saveState() {
  try {
    localStorage.setItem('spendsmart_bills', JSON.stringify(state.bills));
    localStorage.setItem('spendsmart_expenses', JSON.stringify(state.expenses));
    localStorage.setItem('spendsmart_settings', JSON.stringify(state.settings));
  } catch (e) {
    console.warn('Storage save failed:', e);
  }
}

function loadState() {
  try {
    const bills = localStorage.getItem('spendsmart_bills');
    const expenses = localStorage.getItem('spendsmart_expenses');
    const settings = localStorage.getItem('spendsmart_settings');
    if (bills) state.bills = JSON.parse(bills);
    if (expenses) state.expenses = JSON.parse(expenses);
    if (settings) state.settings = { ...state.settings, ...JSON.parse(settings) };
    // Ensure API key is always set
    if (!state.settings.apiKey) state.settings.apiKey = DEFAULT_API_KEY;
  } catch (e) {
    console.warn('Storage load failed:', e);
  }
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// ============================================================
// CURRENCY HELPER
// ============================================================
function fmt(amount) {
  const sym = state.settings.currency || '€';
  return `${sym}${parseFloat(amount || 0).toFixed(2)}`;
}

// ============================================================
// DATE HELPERS
// ============================================================
function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-DE', { day: 'numeric', month: 'short', year: 'numeric' });
}

function getMonthKey(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getMonthLabel(key) {
  if (!key) return '';
  const [y, m] = key.split('-');
  const d = new Date(parseInt(y), parseInt(m) - 1, 1);
  return d.toLocaleDateString('en-DE', { month: 'long', year: 'numeric' });
}

function todayStr() {
  return new Date().toISOString().split('T')[0];
}

function getCurrentMonthKey() {
  return getMonthKey(todayStr());
}

// ============================================================
// TOAST
// ============================================================
function toast(msg, type = '') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast show ${type}`;
  setTimeout(() => { el.className = 'toast hidden'; }, 3000);
}

// ============================================================
// LOADING OVERLAY
// ============================================================
function showLoading(text = 'Processing...') {
  document.getElementById('loading-text').textContent = text;
  document.getElementById('loading-overlay').classList.remove('hidden');
}
function hideLoading() {
  document.getElementById('loading-overlay').classList.add('hidden');
}

function initLoadingCancel() {
  document.getElementById('btn-cancel-loading').addEventListener('click', () => {
    hideLoading();
    toast('Cancelled', '');
  });
}

// ============================================================
// NAVIGATION
// ============================================================
function navigateTo(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const target = document.getElementById(`page-${page}`);
  if (target) target.classList.add('active');
  const navBtn = document.querySelector(`.nav-btn[data-page="${page}"]`);
  if (navBtn) navBtn.classList.add('active');
  // Render page-specific content
  if (page === 'dashboard') renderDashboard();
  if (page === 'bills') renderBillsPage();
  if (page === 'items') renderItemsPage();
}

// ============================================================
// GEMINI API
// ============================================================
async function callGeminiWithImage(base64Image, mimeType, prompt) {
  const apiKey = state.settings.apiKey || DEFAULT_API_KEY;

  const body = {
    contents: [{
      parts: [
        { inline_data: { mime_type: mimeType, data: base64Image } },
        { text: prompt }
      ]
    }],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 8192
    }
  };

  let lastError = null;

  for (const model of GEMINI_MODELS) {
    const url = `${GEMINI_BASE}/${model}:generateContent?key=${apiKey}`;

    for (let attempt = 1; attempt <= 2; attempt++) {
      const controller = new AbortController();
      const timeoutId  = setTimeout(() => controller.abort(), 45000);

      try {
        const res = await fetch(url, {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:   JSON.stringify(body),
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          console.log(`[Gemini] model: ${model}, response length: ${text.length} chars`);
          if (text) return text;
          lastError = new Error('Empty response from API');
          break;
        }

        const errData = await res.json().catch(() => ({}));
        const errMsg  = errData?.error?.message || `HTTP ${res.status}`;
        console.warn(`[Gemini ${model}] attempt ${attempt} error:`, errMsg);

        const isLoad = res.status === 503
          || errMsg.toLowerCase().includes('overload')
          || errMsg.toLowerCase().includes('high demand')
          || errMsg.toLowerCase().includes('unavailable');
        const isGone = res.status === 404
          || errMsg.toLowerCase().includes('not found')
          || errMsg.toLowerCase().includes('no longer available')
          || errMsg.toLowerCase().includes('deprecated');

        lastError = new Error(errMsg);
        if (isGone) break;
        if (isLoad && attempt === 1) {
          await new Promise(r => setTimeout(r, 2000));
          continue;
        }
        break;

      } catch (err) {
        clearTimeout(timeoutId);
        console.warn(`[Gemini ${model}] fetch error:`, err.message);
        lastError = err.name === 'AbortError'
          ? new Error('Request timed out. Check your internet connection.')
          : new Error(`Network error: ${err.message}`);
        break;
      }
    }
  }

  throw lastError || new Error('All Gemini models failed. Please try again.');
}

// Compress image before sending to Gemini (resize to max 600px, quality 0.75)
function compressImageBase64(base64, mimeType) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const MAX = 600;   // receipts are narrow — 600px is plenty to read text
      let { width, height } = img;
      if (width > MAX || height > MAX) {
        const ratio = Math.min(MAX / width, MAX / height);
        width  = Math.round(width  * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width  = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(img, 0, 0, width, height);
      const compressed = canvas.toDataURL('image/jpeg', 0.75);
      const b64 = compressed.split(',')[1];
      resolve({ base64: b64, mimeType: 'image/jpeg' });
    };
    img.onerror = () => resolve({ base64, mimeType }); // fallback: use original
    img.src = `data:${mimeType};base64,${base64}`;
  });
}

// Robust JSON parser — handles every format Gemini might return:
// plain JSON, ```json fences, backtick fences, text before/after JSON
function robustParseJSON(text, expect) {
  if (!text) return null;

  // 1. Strip ALL variations of markdown code fences (with or without newlines)
  let cleaned = text.trim();
  // Remove opening fence: ```json or ```JSON or ``` (with optional newline/spaces)
  cleaned = cleaned.replace(/^```[a-zA-Z]*[\r\n]*/i, '');
  // Remove closing fence
  cleaned = cleaned.replace(/[\r\n]*```\s*$/i, '');
  cleaned = cleaned.trim();

  // 2. Try direct parse
  try { return JSON.parse(cleaned); } catch {}

  // 3. Extract array or object
  if (expect === 'array') {
    const m = cleaned.match(/\[[\s\S]*\]/);
    if (m) { try { return JSON.parse(m[0]); } catch {} }
  }
  if (expect === 'object') {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) { try { return JSON.parse(m[0]); } catch {} }
  }

  // 4. Last resort on original
  try { return JSON.parse(text.trim()); } catch {}

  console.error('[robustParseJSON] could not parse:', text);
  return null;
}

async function extractBillItems(base64Image, mimeType) {
  // Compress first so the request doesn't hang
  const compressed = await compressImageBase64(base64Image, mimeType);
  base64Image = compressed.base64;
  mimeType    = compressed.mimeType;
  const prompt = `Parse this German grocery receipt. Return a JSON array only, no markdown, no explanation.

Each item: {"name":"English name","nameOriginal":"German name","price":1.99,"qty":1,"category":"Vegetables"}

Categories: Vegetables, Fruits, Dairy, Meat, Bakery, Beverages, Snacks, Frozen, Household, Other

Rules:
- Translate German names to English (Kartoffeln=Potatoes, Milch=Milk, Brot=Bread, Käse=Cheese, Eier=Eggs, etc.)
- Skip tax lines (MwSt), total lines (Summe/Gesamt), and deposit lines (Pfand)
- price is a positive number
- Return ONLY the JSON array, starting with [ and ending with ]`;

  const text = await callGeminiWithImage(base64Image, mimeType, prompt);

  // Parse robustly — handle markdown fences, plain JSON, or wrapped text
  const parsed = robustParseJSON(text, 'array');
  if (!Array.isArray(parsed)) throw new Error('Could not parse AI response. Please try again.');

  return parsed.map(item => ({
    name: String(item.name || 'Unknown Item').trim(),
    nameOriginal: String(item.nameOriginal || item.name || '').trim(),
    price: Math.abs(parseFloat(item.price)) || 0,
    qty: parseInt(item.qty) || 1,
    category: item.category || 'Other'
  }));
}

// ============================================================
// TRANSLATE FULL BILL (dedicated feature)
// ============================================================
async function translateBillFull(base64Image, mimeType, storeName, dateStr) {
  // Compress first so the request doesn't hang
  const compressed = await compressImageBase64(base64Image, mimeType);
  base64Image = compressed.base64;
  mimeType    = compressed.mimeType;
  const prompt = `You are translating a German supermarket receipt to English.

Analyze this receipt image and provide a complete, beautifully formatted English translation.

Return ONLY valid JSON in this exact format, no markdown, no extra text:
{
  "storeName": "Store name in English if translatable, otherwise keep original",
  "date": "date shown on receipt if visible, otherwise empty string",
  "address": "store address if visible",
  "items": [
    {
      "lineNumber": 1,
      "nameOriginal": "exact German text from receipt",
      "nameEnglish": "translated English name",
      "qty": 1,
      "unitPrice": 1.99,
      "totalPrice": 1.99,
      "category": "Vegetables"
    }
  ],
  "subtotal": 0.00,
  "tax": 0.00,
  "total": 0.00,
  "paymentMethod": "cash or card if visible",
  "notes": "any other relevant info like loyalty points, discounts, etc."
}

Translation rules:
- Translate every German item name to clear, natural English
- Keep the original German text in nameOriginal
- For deposits (Pfand), mark category as "Deposit"
- For discounts (Rabatt), mark category as "Discount" and use negative price
- Identify the payment method if visible (Bar=Cash, EC=Debit Card, Kreditkarte=Credit Card)
- Return ONLY the JSON object`;

  const text = await callGeminiWithImage(base64Image, mimeType, prompt);

  const result = robustParseJSON(text, 'object');
  if (!result || typeof result !== 'object') throw new Error('Could not parse translation response');
  return result;
}

// ============================================================
// SCAN PAGE
// ============================================================
function initScanPage() {
  const dropZone = document.getElementById('scan-drop-zone');
  const fileInput = document.getElementById('file-input');
  const btnChoose = document.getElementById('btn-choose-file');
  const btnClear = document.getElementById('btn-clear-scan');
  const btnScanAI = document.getElementById('btn-scan-ai');
  const btnSaveBill = document.getElementById('btn-save-bill');
  const btnAddManual = document.getElementById('btn-add-manual-item');

  // Set today's date as default
  document.getElementById('scan-date').value = todayStr();

  // Click to open file dialog
  btnChoose.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('click', (e) => {
    if (e.target === dropZone || e.target.classList.contains('scan-icon') ||
        e.target.classList.contains('scan-title') || e.target.classList.contains('scan-sub')) {
      fileInput.click();
    }
  });

  // File selected
  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) handleFileSelected(file);
  });

  // Drag & Drop
  dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelected(file);
  });

  // Clear button
  btnClear.addEventListener('click', clearScan);

  // AI Extract
  btnScanAI.addEventListener('click', async () => {
    if (!currentScanData.imageBase64) { toast('Please upload a receipt image first', 'error'); return; }
    
    showLoading('✨ AI is reading & translating your receipt...');
    try {
      const items = await extractBillItems(currentScanData.imageBase64, currentScanData.imageType);
      currentScanData.items = items;
      renderExtractedItems();
      document.getElementById('scan-result-box').classList.remove('hidden');
      // Show translate button since bill may be German
      document.getElementById('btn-translate-bill').classList.remove('hidden');
      toast('✅ Items extracted & translated!', 'success');
    } catch (err) {
      console.error('[Scan error]', err);
      toast(`AI extraction failed: ${err.message.substring(0, 100)}`, 'error');
      currentScanData.items = [];
      renderExtractedItems();
      document.getElementById('scan-result-box').classList.remove('hidden');
    } finally {
      hideLoading();
    }
  });

  // Full bill translation
  document.getElementById('btn-translate-bill').addEventListener('click', async () => {
    if (!currentScanData.imageBase64) return;
    showLoading('🇬🇧 Translating full bill to English...');
    try {
      const storeName = document.getElementById('scan-store').value.trim();
      const dateVal  = document.getElementById('scan-date').value;
      const result = await translateBillFull(
        currentScanData.imageBase64, currentScanData.imageType, storeName, dateVal
      );
      currentScanData.lastTranslation = result;
      openTranslationModal(result);
    } catch (err) {
      console.error(err);
      toast(`Translation failed: ${err.message}`, 'error');
    } finally {
      hideLoading();
    }
  });

  // Add manual item
  btnAddManual.addEventListener('click', () => {
    const name = document.getElementById('manual-item-name').value.trim();
    const price = parseFloat(document.getElementById('manual-item-price').value) || 0;
    const cat = document.getElementById('manual-item-cat').value;
    if (!name) { toast('Enter item name', 'error'); return; }
    currentScanData.items.push({ name, price, qty: 1, category: cat });
    renderExtractedItems();
    document.getElementById('manual-item-name').value = '';
    document.getElementById('manual-item-price').value = '';
  });

  // Save Bill
  btnSaveBill.addEventListener('click', saveBill);
}

function handleFileSelected(file) {
  if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
    toast('Please upload an image file', 'error');
    return;
  }

  const reader = new FileReader();
  reader.onload = async (e) => {
    const dataUrl = e.target.result;
    const parts = dataUrl.split(',');
    const mimeMatch = parts[0].match(/data:(.*);base64/);
    const rawBase64 = parts[1];
    const rawMime   = mimeMatch ? mimeMatch[1] : 'image/jpeg';

    // Compress immediately on load — faster AI + smaller storage
    const compressed = await compressImageBase64(rawBase64, rawMime);
    currentScanData.imageBase64 = compressed.base64;
    currentScanData.imageType   = compressed.mimeType;

    // Show preview using compressed version
    document.getElementById('bill-preview-img').src =
      `data:${compressed.mimeType};base64,${compressed.base64}`;
    document.getElementById('bill-preview-box').classList.remove('hidden');
    document.getElementById('scan-result-box').classList.add('hidden');
    document.getElementById('scan-date').value = todayStr();
  };
  reader.readAsDataURL(file);
}

function clearScan() {
  currentScanData = { imageBase64: null, imageType: null, items: [] };
  document.getElementById('bill-preview-box').classList.add('hidden');
  document.getElementById('scan-result-box').classList.add('hidden');
  document.getElementById('file-input').value = '';
  document.getElementById('bill-preview-img').src = '';
  document.getElementById('scan-store').value = '';
  document.getElementById('scan-date').value = todayStr();
}

function renderExtractedItems() {
  const list = document.getElementById('extracted-items-list');
  list.innerHTML = '';
  
  if (currentScanData.items.length === 0) {
    list.innerHTML = '<div class="empty-state" style="padding:1rem"><p>No items yet. Add manually below.</p></div>';
    updateScanTotal();
    return;
  }

  currentScanData.items.forEach((item, idx) => {
    const div = document.createElement('div');
    div.className = 'extracted-item';
    const hasTranslation = item.nameOriginal && item.nameOriginal.toLowerCase() !== item.name.toLowerCase();
    div.innerHTML = `
      <div class="ei-names">
        <span class="ei-name">${CAT_ICONS[item.category] || '📦'} ${escapeHtml(item.name)}${item.qty > 1 ? ` ×${item.qty}` : ''}</span>
        ${hasTranslation ? `<span class="ei-original">🇩🇪 ${escapeHtml(item.nameOriginal)}</span>` : ''}
      </div>
      <span class="ei-cat">${escapeHtml(item.category)}</span>
      <span class="ei-price">${fmt(item.price)}</span>
      <button class="ei-remove" data-idx="${idx}" title="Remove">✕</button>
    `;
    list.appendChild(div);
  });

  // Remove item listeners
  list.querySelectorAll('.ei-remove').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const idx = parseInt(e.target.dataset.idx);
      currentScanData.items.splice(idx, 1);
      renderExtractedItems();
    });
  });

  updateScanTotal();
}

function updateScanTotal() {
  const total = currentScanData.items.reduce((s, i) => s + (parseFloat(i.price) || 0), 0);
  document.getElementById('scan-total-display').textContent = fmt(total);
}

function saveBill() {
  if (currentScanData.items.length === 0) { toast('No items to save', 'error'); return; }
  
  const store = document.getElementById('scan-store').value.trim() || 'Unknown Store';
  const date = document.getElementById('scan-date').value || todayStr();
  const total = currentScanData.items.reduce((s, i) => s + parseFloat(i.price || 0), 0);

  const bill = {
    id: generateId(),
    store,
    date,
    photo: currentScanData.imageBase64 ? `data:${currentScanData.imageType};base64,${currentScanData.imageBase64}` : null,
    items: [...currentScanData.items],
    total: parseFloat(total.toFixed(2)),
    notes: '',
    createdAt: new Date().toISOString()
  };

  state.bills.unshift(bill);
  saveState();
  toast(`✅ Bill saved! ${fmt(total)}`, 'success');
  clearScan();
  navigateTo('bills');
}

// ============================================================
// DASHBOARD
// ============================================================
function renderDashboard() {
  const thisMonth = getCurrentMonthKey();
  const monthLabel = getMonthLabel(thisMonth);

  document.getElementById('dash-month-label').textContent = monthLabel;

  // Bills this month
  const monthBills = state.bills.filter(b => getMonthKey(b.date) === thisMonth);
  const monthExpenses = state.expenses.filter(e => getMonthKey(e.date) === thisMonth);

  const billTotal = monthBills.reduce((s, b) => s + (b.total || 0), 0);
  const expenseTotal = monthExpenses.reduce((s, e) => s + (e.amount || 0), 0);
  const monthTotal = billTotal + expenseTotal;

  document.getElementById('dash-month-total').textContent = fmt(monthTotal);
  document.getElementById('dash-bill-count').textContent = state.bills.length;

  // Unique items across all bills
  const allItemNames = new Set(state.bills.flatMap(b => b.items.map(i => i.name.toLowerCase())));
  document.getElementById('dash-item-count').textContent = allItemNames.size;

  // Avg per bill
  const avg = state.bills.length > 0 ? state.bills.reduce((s, b) => s + b.total, 0) / state.bills.length : 0;
  document.getElementById('dash-avg-bill').textContent = fmt(avg);

  // Budget bar
  renderBudgetSection(monthTotal);

  // Charts
  renderWeeklyChart();
  renderCategoryChart();

  // Top items
  renderTopItems();

  // Recent bills
  renderRecentBills();
}

function renderBudgetSection(monthTotal) {
  const budget = parseFloat(state.settings.budget) || 0;
  if (budget <= 0) return;
  
  // Check if budget section exists, create if needed
  let budgetSection = document.getElementById('budget-section');
  if (!budgetSection) {
    budgetSection = document.createElement('div');
    budgetSection.id = 'budget-section';
    budgetSection.className = 'section-card';
    const topItems = document.getElementById('top-items-list').closest('.section-card');
    topItems.parentNode.insertBefore(budgetSection, topItems);
  }
  
  const pct = Math.min((monthTotal / budget) * 100, 100);
  const cls = pct >= 90 ? 'danger' : pct >= 70 ? 'warning' : '';
  budgetSection.innerHTML = `
    <h3>💳 Monthly Budget</h3>
    <div class="budget-bar-container">
      <div class="budget-bar-label">
        <span>${fmt(monthTotal)} spent</span>
        <span>${fmt(budget)} budget</span>
      </div>
      <div class="budget-bar-track">
        <div class="budget-bar-fill ${cls}" style="width:${pct}%"></div>
      </div>
      <div class="budget-bar-label" style="margin-top:4px">
        <span style="color:var(--text-muted)">Remaining: ${fmt(Math.max(budget - monthTotal, 0))}</span>
        <span style="color:var(--text-muted)">${pct.toFixed(0)}%</span>
      </div>
    </div>
  `;
}

function renderWeeklyChart() {
  const ctx = document.getElementById('chart-weekly').getContext('2d');
  if (weeklyChart) weeklyChart.destroy();

  // Last 7 days
  const days = [];
  const amounts = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    days.push(d.toLocaleDateString('en-DE', { weekday: 'short' }));
    
    const billAmt = state.bills.filter(b => b.date === dateStr).reduce((s, b) => s + b.total, 0);
    const expAmt = state.expenses.filter(e => e.date === dateStr).reduce((s, e) => s + e.amount, 0);
    amounts.push(parseFloat((billAmt + expAmt).toFixed(2)));
  }

  weeklyChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: days,
      datasets: [{
        data: amounts,
        backgroundColor: 'rgba(99,102,241,0.6)',
        borderColor: 'rgba(99,102,241,1)',
        borderWidth: 1,
        borderRadius: 4,
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8888a8', font: { size: 9 } } },
        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8888a8', font: { size: 9 }, callback: v => `€${v}` } }
      }
    }
  });
}

function renderCategoryChart() {
  const ctx = document.getElementById('chart-category').getContext('2d');
  if (categoryChart) categoryChart.destroy();

  // Count by category from all bills items
  const catTotals = {};
  state.bills.forEach(b => {
    b.items.forEach(item => {
      const cat = item.category || 'Other';
      catTotals[cat] = (catTotals[cat] || 0) + (item.price || 0);
    });
  });
  state.expenses.forEach(e => {
    const cat = e.category || 'Other';
    catTotals[cat] = (catTotals[cat] || 0) + (e.amount || 0);
  });

  const entries = Object.entries(catTotals).sort((a, b) => b[1] - a[1]).slice(0, 6);
  
  if (entries.length === 0) {
    document.getElementById('chart-category').parentElement.innerHTML = `<h3>Category Breakdown</h3><div class="empty-state" style="padding:1rem"><p>No data yet</p></div>`;
    return;
  }

  const colors = ['#6366f1','#22c55e','#f97316','#a855f7','#f59e0b','#ef4444'];

  categoryChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: entries.map(e => e[0]),
      datasets: [{
        data: entries.map(e => parseFloat(e[1].toFixed(2))),
        backgroundColor: colors,
        borderColor: '#1e1e28',
        borderWidth: 2,
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: '#8888a8', font: { size: 9 }, boxWidth: 10, padding: 6 }
        }
      },
      cutout: '65%'
    }
  });
}

function renderTopItems() {
  const container = document.getElementById('top-items-list');
  
  // Count item occurrences
  const itemCount = {};
  state.bills.forEach(b => {
    b.items.forEach(item => {
      const key = item.name.toLowerCase();
      if (!itemCount[key]) itemCount[key] = { name: item.name, count: 0, category: item.category };
      itemCount[key].count++;
    });
  });

  const sorted = Object.values(itemCount).sort((a, b) => b.count - a.count).slice(0, 12);
  
  if (sorted.length === 0) {
    container.innerHTML = '<span class="text-muted text-sm">No items tracked yet</span>';
    return;
  }

  container.innerHTML = sorted.map(item => `
    <div class="item-pill" data-item="${escapeHtml(item.name)}">
      ${CAT_ICONS[item.category] || '📦'} ${escapeHtml(item.name)}
      <span class="pill-count">${item.count}</span>
    </div>
  `).join('');

  container.querySelectorAll('.item-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      navigateTo('items');
      setTimeout(() => {
        document.getElementById('items-search').value = pill.dataset.item;
        renderItemsPage(pill.dataset.item);
      }, 100);
    });
  });
}

function renderRecentBills() {
  const container = document.getElementById('recent-bills-list');
  const recent = state.bills.slice(0, 5);
  
  if (recent.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">🧾</div><h3>No bills yet</h3><p>Scan your first receipt!</p></div>`;
    return;
  }

  container.innerHTML = recent.map(bill => buildBillItemHTML(bill)).join('');
  attachBillItemListeners(container);
}

// ============================================================
// BILLS PAGE
// ============================================================
function renderBillsPage(filterVal) {
  const allBills = state.bills;
  const monthSelect = document.getElementById('bills-filter-month');
  
  // Populate month filter
  const months = [...new Set(allBills.map(b => getMonthKey(b.date)))].sort().reverse();
  const currentMonth = monthSelect.value;
  monthSelect.innerHTML = '<option value="">All Months</option>' +
    months.map(m => `<option value="${m}" ${m === currentMonth ? 'selected' : ''}>${getMonthLabel(m)}</option>`).join('');

  document.getElementById('bills-count-label').textContent = `${allBills.length} bill${allBills.length !== 1 ? 's' : ''} stored`;

  applyBillsFilter();
}

function applyBillsFilter() {
  const search = document.getElementById('bills-search').value.toLowerCase();
  const month = document.getElementById('bills-filter-month').value;
  const container = document.getElementById('bills-list-container');

  let bills = state.bills;
  if (month) bills = bills.filter(b => getMonthKey(b.date) === month);
  if (search) bills = bills.filter(b =>
    b.store.toLowerCase().includes(search) ||
    b.items.some(i => i.name.toLowerCase().includes(search))
  );

  if (bills.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">🧾</div><h3>No bills found</h3><p>Try a different search or scan a new receipt.</p></div>`;
    return;
  }

  // Group by month
  const grouped = {};
  bills.forEach(b => {
    const mk = getMonthKey(b.date);
    if (!grouped[mk]) grouped[mk] = [];
    grouped[mk].push(b);
  });

  container.innerHTML = '';
  Object.entries(grouped).sort((a, b) => b[0].localeCompare(a[0])).forEach(([monthKey, monthBills]) => {
    const group = document.createElement('div');
    group.className = 'bills-month-group';
    const groupTotal = monthBills.reduce((s, b) => s + b.total, 0);
    group.innerHTML = `<h4>${getMonthLabel(monthKey)} &nbsp;<span style="color:var(--primary-light)">${fmt(groupTotal)}</span></h4>`;
    monthBills.forEach(bill => {
      group.innerHTML += buildBillItemHTML(bill);
    });
    container.appendChild(group);
  });

  attachBillItemListeners(container);
}

function buildBillItemHTML(bill) {
  const topItems = bill.items.slice(0, 3).map(i => escapeHtml(i.name)).join(', ');
  const photoHTML = bill.photo
    ? `<div class="bill-thumb"><img src="${bill.photo}" alt="Receipt" loading="lazy" /></div>`
    : `<div class="bill-thumb">${CAT_ICONS['Groceries']}</div>`;

  return `
    <div class="bill-item" data-bill-id="${bill.id}">
      ${photoHTML}
      <div class="bill-info">
        <div class="bill-store">${escapeHtml(bill.store)}</div>
        <div class="bill-meta">${formatDate(bill.date)} · ${bill.items.length} item${bill.items.length !== 1 ? 's' : ''}</div>
        <div class="bill-tags">
          ${bill.items.slice(0, 4).map(i => `<span class="bill-tag">${CAT_ICONS[i.category] || '📦'} ${escapeHtml(i.name)}</span>`).join('')}
        </div>
      </div>
      <div class="bill-amount">${fmt(bill.total)}</div>
    </div>
  `;
}

function attachBillItemListeners(container) {
  container.querySelectorAll('.bill-item').forEach(el => {
    el.addEventListener('click', () => openBillModal(el.dataset.billId));
  });
}

// ============================================================
// BILL DETAIL MODAL
// ============================================================
function openBillModal(billId) {
  const bill = state.bills.find(b => b.id === billId);
  if (!bill) return;

  document.getElementById('modal-bill-title').textContent = bill.store;

  const body = document.getElementById('modal-bill-body');
  const photoHTML = bill.photo ? `<img src="${bill.photo}" class="modal-bill-img" alt="Receipt" />` : '';

  body.innerHTML = `
    ${photoHTML}
    <div class="modal-bill-meta">
      <div class="modal-bill-meta-item">📅 <strong>${formatDate(bill.date)}</strong></div>
      <div class="modal-bill-meta-item">📦 <strong>${bill.items.length} items</strong></div>
      <div class="modal-bill-meta-item">💰 <strong>${fmt(bill.total)}</strong></div>
    </div>
    <div class="modal-bill-items">
      ${bill.items.map(item => {
        const hasOriginal = item.nameOriginal && item.nameOriginal.toLowerCase() !== item.name.toLowerCase();
        return `
          <div class="modal-bill-item-row">
            <div class="mbi-name-block">
              <span class="mbi-name">${CAT_ICONS[item.category] || '📦'} ${escapeHtml(item.name)}${item.qty > 1 ? ` ×${item.qty}` : ''}</span>
              ${hasOriginal ? `<span class="mbi-original">🇩🇪 ${escapeHtml(item.nameOriginal)}</span>` : ''}
            </div>
            <span class="mbi-cat">${escapeHtml(item.category)}</span>
            <span class="mbi-price">${fmt(item.price)}</span>
          </div>
        `;
      }).join('')}
    </div>
    <div class="modal-bill-total">
      <span>Total</span>
      <span>${fmt(bill.total)}</span>
    </div>
    ${bill.photo ? `
    <button class="btn btn-outline btn-full mt-sm" id="btn-translate-saved-bill" data-id="${bill.id}">
      🇬🇧 Translate Full Bill to English
    </button>` : ''}
    <button class="btn btn-danger btn-full mt-sm" id="btn-delete-bill" data-id="${bill.id}">🗑️ Delete Bill</button>
  `;

  document.getElementById('btn-delete-bill').addEventListener('click', () => {
    if (confirm('Delete this bill?')) {
      state.bills = state.bills.filter(b => b.id !== bill.id);
      saveState();
      closeModal('modal-bill');
      toast('Bill deleted', 'error');
      navigateTo('bills');
    }
  });

  const translateBtn = document.getElementById('btn-translate-saved-bill');
  if (translateBtn) {
    translateBtn.addEventListener('click', async () => {
      showLoading('🇬🇧 Translating bill to English...');
      try {
        // Extract base64 from stored photo data URL
        const photoDataUrl = bill.photo;
        const parts = photoDataUrl.split(',');
        const mimeMatch = parts[0].match(/data:(.*);base64/);
        const b64 = parts[1];
        const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
        const result = await translateBillFull(b64, mime, bill.store, bill.date);
        openTranslationModal(result);
      } catch (err) {
        console.error(err);
        toast(`Translation failed: ${err.message}`, 'error');
      } finally {
        hideLoading();
      }
    });
  }

  document.getElementById('modal-bill').classList.remove('hidden');
}

// ============================================================
// ITEMS PAGE
// ============================================================
function renderItemsPage(filterSearch) {
  const search = filterSearch || document.getElementById('items-search').value.toLowerCase();
  const cat = document.getElementById('items-filter-cat').value;

  // Build item map: normalized name -> { name, category, purchases: [{date, store, price, billId}] }
  const itemMap = {};
  state.bills.forEach(bill => {
    bill.items.forEach(item => {
      const key = item.name.toLowerCase().trim();
      if (!itemMap[key]) {
        itemMap[key] = {
          name: item.name,
          category: item.category,
          purchases: []
        };
      }
      itemMap[key].purchases.push({
        date: bill.date,
        store: bill.store,
        price: item.price,
        billId: bill.id
      });
    });
  });

  let items = Object.values(itemMap);
  if (search) items = items.filter(i => i.name.toLowerCase().includes(search));
  if (cat) items = items.filter(i => i.category === cat);

  // Sort by purchase count desc
  items.sort((a, b) => b.purchases.length - a.purchases.length);

  const grid = document.getElementById('items-grid');
  
  if (items.length === 0) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">📦</div><h3>No items found</h3><p>Scan bills to track items</p></div>`;
    return;
  }

  grid.innerHTML = items.map(item => {
    const sortedPurchases = [...item.purchases].sort((a, b) => b.date.localeCompare(a.date));
    const latestPrice = sortedPurchases[0]?.price || 0;
    const prevPrice = sortedPurchases[1]?.price;
    
    let trendHTML = '';
    if (prevPrice !== undefined) {
      if (latestPrice > prevPrice) trendHTML = `<div class="item-price-trend trend-up">↑ was ${fmt(prevPrice)}</div>`;
      else if (latestPrice < prevPrice) trendHTML = `<div class="item-price-trend trend-down">↓ was ${fmt(prevPrice)}</div>`;
      else trendHTML = `<div class="item-price-trend trend-same">= same price</div>`;
    }

    return `
      <div class="item-card" data-item-key="${escapeAttr(item.name.toLowerCase())}">
        <div class="item-card-icon">${CAT_ICONS[item.category] || '📦'}</div>
        <div class="item-card-name">${escapeHtml(item.name)}</div>
        <div class="item-card-cat">${escapeHtml(item.category)}</div>
        <div class="item-card-price">${fmt(latestPrice)} <span>latest</span></div>
        ${trendHTML}
        <div class="item-card-count">Bought ${item.purchases.length}× </div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('.item-card').forEach(card => {
    card.addEventListener('click', () => {
      const key = card.dataset.itemKey;
      const item = itemMap[key];
      if (item) openItemModal(item);
    });
  });
}

// ============================================================
// ITEM DETAIL MODAL
// ============================================================
function openItemModal(item) {
  document.getElementById('modal-item-title').textContent = item.name;

  const sortedPurchases = [...item.purchases].sort((a, b) => b.date.localeCompare(a.date));
  const avg = sortedPurchases.reduce((s, p) => s + p.price, 0) / sortedPurchases.length;
  const min = Math.min(...sortedPurchases.map(p => p.price));
  const max = Math.max(...sortedPurchases.map(p => p.price));

  const body = document.getElementById('modal-item-body');
  body.innerHTML = `
    <div class="item-detail-header">
      <div class="item-detail-icon">${CAT_ICONS[item.category] || '📦'}</div>
      <div class="item-detail-info">
        <h2>${escapeHtml(item.name)}</h2>
        <p>${escapeHtml(item.category)} · Bought ${sortedPurchases.length}×</p>
      </div>
    </div>
    <div class="cards-grid" style="margin-bottom:1rem">
      <div class="card card-primary" style="padding:0.7rem">
        <div><div class="card-label" style="font-size:0.65rem">Average</div><div class="card-value" style="font-size:1rem">${fmt(avg)}</div></div>
      </div>
      <div class="card card-green" style="padding:0.7rem">
        <div><div class="card-label" style="font-size:0.65rem">Lowest</div><div class="card-value" style="font-size:1rem">${fmt(min)}</div></div>
      </div>
      <div class="card card-orange" style="padding:0.7rem">
        <div><div class="card-label" style="font-size:0.65rem">Highest</div><div class="card-value" style="font-size:1rem">${fmt(max)}</div></div>
      </div>
      <div class="card card-purple" style="padding:0.7rem">
        <div><div class="card-label" style="font-size:0.65rem">Times Bought</div><div class="card-value" style="font-size:1rem">${sortedPurchases.length}</div></div>
      </div>
    </div>

    <h4 style="font-size:0.8rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:0.6rem">Purchase History</h4>
    <div class="item-history-list">
      ${sortedPurchases.map((p, idx) => {
        const prevP = sortedPurchases[idx + 1];
        let trendIcon = '';
        if (prevP) {
          if (p.price > prevP.price) trendIcon = '<span class="trend-up">↑</span>';
          else if (p.price < prevP.price) trendIcon = '<span class="trend-down">↓</span>';
          else trendIcon = '<span class="trend-same">-</span>';
        }
        return `
          <div class="item-history-row">
            <div class="ihr-left">
              <span class="ihr-date">${formatDate(p.date)}</span>
              <span class="ihr-store">🏪 ${escapeHtml(p.store)}</span>
            </div>
            <span class="ihr-price">${trendIcon} ${fmt(p.price)}</span>
          </div>
        `;
      }).join('')}
    </div>

    <div class="item-chart-container">
      <h4>Price Trend</h4>
      <canvas id="item-price-chart" height="120"></canvas>
    </div>
  `;

  // Render price chart
  const chronoPurchases = [...sortedPurchases].reverse();
  const chartCtx = document.getElementById('item-price-chart').getContext('2d');
  new Chart(chartCtx, {
    type: 'line',
    data: {
      labels: chronoPurchases.map(p => formatDate(p.date)),
      datasets: [{
        data: chronoPurchases.map(p => p.price),
        borderColor: '#6366f1',
        backgroundColor: 'rgba(99,102,241,0.15)',
        tension: 0.3,
        fill: true,
        pointBackgroundColor: '#818cf8',
        pointRadius: 4,
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#8888a8', font: { size: 8 } }, grid: { color: 'rgba(255,255,255,0.05)' } },
        y: { ticks: { color: '#8888a8', font: { size: 8 }, callback: v => `€${v}` }, grid: { color: 'rgba(255,255,255,0.05)' } }
      }
    }
  });

  document.getElementById('modal-item').classList.remove('hidden');
}

// ============================================================
// ADD EXPENSE PAGE
// ============================================================
function initAddExpensePage() {
  document.getElementById('add-date').value = todayStr();
  
  document.getElementById('btn-add-expense').addEventListener('click', () => {
    const desc = document.getElementById('add-desc').value.trim();
    const amount = parseFloat(document.getElementById('add-amount').value);
    const category = document.getElementById('add-category').value;
    const date = document.getElementById('add-date').value;
    const store = document.getElementById('add-store').value.trim();
    const notes = document.getElementById('add-notes').value.trim();

    if (!desc) { toast('Enter a description', 'error'); return; }
    if (!amount || amount <= 0) { toast('Enter a valid amount', 'error'); return; }
    if (!date) { toast('Select a date', 'error'); return; }

    const expense = { id: generateId(), desc, amount, category, date, store, notes, createdAt: new Date().toISOString() };
    state.expenses.unshift(expense);
    saveState();
    
    // Clear form
    document.getElementById('add-desc').value = '';
    document.getElementById('add-amount').value = '';
    document.getElementById('add-store').value = '';
    document.getElementById('add-notes').value = '';
    document.getElementById('add-date').value = todayStr();
    
    toast(`✅ ${fmt(amount)} added!`, 'success');
    navigateTo('dashboard');
  });
}

// ============================================================
// SETTINGS MODAL
// ============================================================
function initSettings() {
  const btn = document.getElementById('btn-settings');
  btn.addEventListener('click', openSettings);
  document.getElementById('modal-settings-backdrop').addEventListener('click', () => closeModal('modal-settings'));
  document.getElementById('modal-settings-close').addEventListener('click', () => closeModal('modal-settings'));
  
  document.getElementById('btn-save-settings').addEventListener('click', () => {
    state.settings.name = document.getElementById('settings-name').value.trim();
    state.settings.budget = parseFloat(document.getElementById('settings-budget').value) || 0;
    const apiKeyInput = document.getElementById('settings-api-key').value.trim();
    state.settings.apiKey = apiKeyInput || DEFAULT_API_KEY;
    state.settings.currency = document.getElementById('settings-currency').value;
    saveState();
    closeModal('modal-settings');
    toast('Settings saved ✅', 'success');
    renderDashboard();
  });

  document.getElementById('btn-clear-data').addEventListener('click', () => {
    if (confirm('This will delete ALL bills and expenses. Are you sure?')) {
      state.bills = [];
      state.expenses = [];
      saveState();
      closeModal('modal-settings');
      toast('All data cleared', 'error');
      renderDashboard();
    }
  });
}

function openSettings() {
  document.getElementById('settings-name').value = state.settings.name || '';
  document.getElementById('settings-budget').value = state.settings.budget || '';
  document.getElementById('settings-api-key').value = state.settings.apiKey === DEFAULT_API_KEY ? '' : (state.settings.apiKey || '');
  document.getElementById('settings-currency').value = state.settings.currency || '€';
  document.getElementById('modal-settings').classList.remove('hidden');
}

// ============================================================
// MODAL HELPERS
// ============================================================
function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

function initModalClosers() {
  document.getElementById('modal-bill-backdrop').addEventListener('click', () => closeModal('modal-bill'));
  document.getElementById('modal-bill-close').addEventListener('click', () => closeModal('modal-bill'));
  document.getElementById('modal-item-backdrop').addEventListener('click', () => closeModal('modal-item'));
  document.getElementById('modal-item-close').addEventListener('click', () => closeModal('modal-item'));
  document.getElementById('modal-translation-backdrop').addEventListener('click', () => closeModal('modal-translation'));
  document.getElementById('modal-translation-close').addEventListener('click', () => closeModal('modal-translation'));
}

// ============================================================
// TRANSLATION MODAL
// ============================================================
function openTranslationModal(data) {
  const CAT_COLORS = {
    Vegetables: '#22c55e', Fruits: '#f97316', Dairy: '#60a5fa', Meat: '#f43f5e',
    Bakery: '#a78bfa', Beverages: '#38bdf8', Snacks: '#fb923c', Frozen: '#67e8f9',
    Household: '#94a3b8', Discount: '#facc15', Deposit: '#6b7280', Other: '#8888a8'
  };

  // Group items by category
  const grouped = {};
  (data.items || []).forEach(item => {
    const cat = item.category || 'Other';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(item);
  });

  const body = document.getElementById('modal-translation-body');
  body.innerHTML = `
    <!-- Store header -->
    <div class="trans-store-header">
      <div class="trans-store-icon">🏪</div>
      <div>
        <div class="trans-store-name">${escapeHtml(data.storeName || 'Unknown Store')}</div>
        ${data.address ? `<div class="trans-store-addr">${escapeHtml(data.address)}</div>` : ''}
        ${data.date ? `<div class="trans-store-addr">📅 ${escapeHtml(data.date)}</div>` : ''}
      </div>
    </div>

    <!-- Items grouped by category -->
    ${Object.entries(grouped).map(([cat, items]) => `
      <div class="trans-cat-group">
        <div class="trans-cat-header" style="border-left:3px solid ${CAT_COLORS[cat] || '#8888a8'}">
          <span>${CAT_ICONS[cat] || '📦'} ${escapeHtml(cat)}</span>
          <span class="trans-cat-total">${fmt(items.reduce((s, i) => s + (parseFloat(i.totalPrice) || 0), 0))}</span>
        </div>
        ${items.map(item => `
          <div class="trans-item-row">
            <div class="trans-item-left">
              <span class="trans-item-en">${escapeHtml(item.nameEnglish || item.nameOriginal)}</span>
              ${item.nameOriginal && item.nameOriginal !== item.nameEnglish
                ? `<span class="trans-item-de">🇩🇪 ${escapeHtml(item.nameOriginal)}</span>`
                : ''}
            </div>
            <div class="trans-item-right">
              ${item.qty > 1 ? `<span class="trans-item-qty">×${item.qty} @ ${fmt(item.unitPrice)}</span>` : ''}
              <span class="trans-item-price" style="color:${cat === 'Discount' ? 'var(--success)' : 'var(--primary-light)'}">${fmt(item.totalPrice)}</span>
            </div>
          </div>
        `).join('')}
      </div>
    `).join('')}

    <!-- Totals -->
    <div class="trans-totals">
      ${data.subtotal ? `<div class="trans-total-row"><span>Subtotal</span><span>${fmt(data.subtotal)}</span></div>` : ''}
      ${data.tax ? `<div class="trans-total-row"><span>Tax (MwSt)</span><span>${fmt(data.tax)}</span></div>` : ''}
      <div class="trans-total-row trans-total-final"><span>Total</span><span>${fmt(data.total)}</span></div>
      ${data.paymentMethod ? `<div class="trans-total-row" style="font-size:0.8rem;color:var(--text-muted)"><span>Payment</span><span>${escapeHtml(data.paymentMethod)}</span></div>` : ''}
    </div>

    ${data.notes ? `<div class="trans-notes"><span>ℹ️</span> ${escapeHtml(data.notes)}</div>` : ''}
  `;

  document.getElementById('modal-translation').classList.remove('hidden');
}

// ============================================================
// SECURITY HELPERS
// ============================================================
function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str) {
  return String(str || '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ============================================================
// INIT
// ============================================================
function init() {
  loadState();
  lucide.createIcons();

  // Nav
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.page));
  });

  // Init pages
  initScanPage();
  initAddExpensePage();
  initSettings();
  initModalClosers();
  initLoadingCancel();

  // Filter listeners for bills
  document.getElementById('bills-search').addEventListener('input', applyBillsFilter);
  document.getElementById('bills-filter-month').addEventListener('change', applyBillsFilter);

  // Filter listeners for items
  document.getElementById('items-search').addEventListener('input', () => renderItemsPage());
  document.getElementById('items-filter-cat').addEventListener('change', () => renderItemsPage());

  // Load dashboard
  renderDashboard();

  // Hide splash
  setTimeout(() => {
    const splash = document.getElementById('splash');
    splash.classList.add('fade-out');
    document.getElementById('app').classList.remove('hidden');
    setTimeout(() => { splash.style.display = 'none'; }, 500);
  }, 1200);
}

document.addEventListener('DOMContentLoaded', init);
