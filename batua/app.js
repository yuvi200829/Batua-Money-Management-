(() => {
  'use strict';

  const STORAGE_KEY = 'batua_offline_wallets_v3';
  const LEGACY_V3_STORAGE_KEY = 'bauta_offline_wallets_v3';
  const V2_STORAGE_KEY = 'bauta_offline_wallets_v2';
  const V1_STORAGE_KEY = 'bauta_money_manager_v1';
  const MEDIA_DB_NAME = 'bauta_media_db';
  const MEDIA_STORE = 'receipts';

  // Offline IndexedDB helper for receipt & payment screenshots
  function openMediaDb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('IndexedDB unavailable')); return; }
      const req = indexedDB.open(MEDIA_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MEDIA_STORE)) db.createObjectStore(MEDIA_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveReceiptBlob(id, blob) {
    const db = await openMediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      tx.objectStore(MEDIA_STORE).put(blob, id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getReceiptBlob(id) {
    const db = await openMediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, 'readonly');
      const req = tx.objectStore(MEDIA_STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteReceiptBlob(id) {
    try {
      const db = await openMediaDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(MEDIA_STORE, 'readwrite');
        tx.objectStore(MEDIA_STORE).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch { return false; }
  }

  async function clearAllReceiptBlobs() {
    try {
      const db = await openMediaDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(MEDIA_STORE, 'readwrite');
        tx.objectStore(MEDIA_STORE).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch { return false; }
  }

  // Compress screenshots/photos cleanly on-device (max 1280px JPEG)
  function compressImageFile(file, maxDim = 1280, quality = 0.78) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) { reject(new Error('Not an image')); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(blob => {
          if (blob) resolve(blob);
          else reject(new Error('Compression failed'));
        }, 'image/jpeg', quality);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read image')); };
      img.src = url;
    });
  }

  const CURRENCIES = {
    INR: { symbol: '₹', locale: 'en-IN', decimals: 0 },
    USD: { symbol: '$', locale: 'en-US', decimals: 2 },
    EUR: { symbol: '€', locale: 'de-DE', decimals: 2 },
    GBP: { symbol: '£', locale: 'en-GB', decimals: 2 },
    JPY: { symbol: '¥', locale: 'ja-JP', decimals: 0 },
    AED: { symbol: 'د.إ', locale: 'en-AE', decimals: 2 },
    CAD: { symbol: 'C$', locale: 'en-CA', decimals: 2 },
    AUD: { symbol: 'A$', locale: 'en-AU', decimals: 2 }
  };

  // Permanent Batua Wallet Logo — users can only customize its background color
  function defaultBrand() {
    return {
      bgMode: 'accent', // 'accent' | 'theme' | 'custom'
      bgHex: '#141220'
    };
  }

  function normalizeBrand(raw) {
    if (!raw || typeof raw !== 'object') return defaultBrand();
    const bgMode = ['accent', 'theme', 'custom'].includes(raw.bgMode)
      ? raw.bgMode
      : (raw.tint === 'theme' ? 'theme' : 'accent');
    const bgHex = /^#[0-9a-fA-F]{6}$/.test(raw.bgHex || '') ? raw.bgHex : '#141220';
    return { bgMode, bgHex };
  }

  const ACCENT_THEMES = [
    { id: 'royal', label: 'Royal Gold', color: '#b4821e' },
    { id: 'purple', label: 'Imperial Purple', color: '#6d28d9' },
    { id: 'blue', label: 'Sapphire', color: '#2563eb' },
    { id: 'emerald', label: 'Emerald', color: '#059669' },
    { id: 'rose', label: 'Ruby', color: '#be123c' },
    { id: 'teal', label: 'Teal', color: '#0d9488' }
  ];

  const BASE_EXPENSE_CATEGORIES = [
    { id: 'food', name: 'Food', icon: '🍽️', color: '#e11d48' },
    { id: 'canteen', name: 'Canteen', icon: '🍱', color: '#f97316' },
    { id: 'tea', name: 'Tea / Snacks', icon: '☕', color: '#ea580c' },
    { id: 'groceries', name: 'Groceries', icon: '🛒', color: '#0d9488' },
    { id: 'transport', name: 'Auto / Metro', icon: '🛺', color: '#2563eb' },
    { id: 'hostel', name: 'Hostel / Mess', icon: '🏠', color: '#7c3aed' },
    { id: 'printouts', name: 'Printouts', icon: '🖨️', color: '#0891b2' },
    { id: 'books', name: 'Books', icon: '📚', color: '#4f46e5' },
    { id: 'bills', name: 'Bills', icon: '💡', color: '#d97706' },
    { id: 'shopping', name: 'Shopping', icon: '🛍️', color: '#db2777' },
    { id: 'health', name: 'Health', icon: '💊', color: '#059669' },
    { id: 'entertainment', name: 'Fun', icon: '🎬', color: '#6366f1' },
    { id: 'other_expense', name: 'Other', icon: '📌', color: '#64748b' }
  ];

  const BASE_INCOME_CATEGORIES = [
    { id: 'allowance', name: 'Allowance', icon: '👛', color: '#0d9488' },
    { id: 'cash_in', name: 'Cash Added', icon: '💵', color: '#059669' },
    { id: 'salary', name: 'Salary', icon: '💼', color: '#2563eb' },
    { id: 'side', name: 'Side Income', icon: '✨', color: '#7c3aed' },
    { id: 'gift', name: 'Gift', icon: '🎁', color: '#d97706' },
    { id: 'other_income', name: 'Other', icon: '🪙', color: '#64748b' }
  ];

  const WALLET_ICONS = ['💵', '👛', '🏠', '🎒', '🐷', '📦', '🪙', '🧳', '🛒', '💼'];
  const CAT_ICONS = ['🏷️', '🍕', '🍜', '🧃', '🏋️', '🧺', '🎧', '🎮', '📱', '🚕', '💊', '📝', '🎓', '🎁', '🛠️'];
  const PALETTE_COLORS = ['#0d9488', '#2563eb', '#7c3aed', '#d97706', '#e11d48', '#059669', '#db2777', '#475569'];

  const VIEW_TITLES = {
    today: 'Today',
    wallets: 'Wallets',
    ious: 'Borrow / Lent',
    history: 'History',
    budgets: 'Budgets',
    analytics: 'Stats',
    settings: 'Settings'
  };

  const VIEW_SUBTITLES = {
    today: 'Every spend, exact time — offline & private',
    wallets: 'Multiple cash wallets, zero bank sync',
    ious: 'Track friends & roommate cash separately',
    history: 'Search logs & explore your spend calendar',
    budgets: 'Daily limits & flexible allowance cycles',
    analytics: 'Category donut, wallets & 6-month trends',
    settings: 'Theme, categories, receipts & local backup'
  };

  // Safe arithmetic expression parser (no eval / no Function)
  function evalMathExpression(input) {
    const cleaned = String(input ?? '')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/,/g, '')
      .replace(/\s+/g, '');

    if (!cleaned) return null;
    if (!/^[0-9+\-*/().]+$/.test(cleaned)) return null;

    let pos = 0;

    function parseExpression() {
      let left = parseTerm();
      while (pos < cleaned.length && (cleaned[pos] === '+' || cleaned[pos] === '-')) {
        const op = cleaned[pos++];
        const right = parseTerm();
        if (left === null || right === null) return null;
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parseFactor();
      while (pos < cleaned.length && (cleaned[pos] === '*' || cleaned[pos] === '/')) {
        const op = cleaned[pos++];
        const right = parseFactor();
        if (left === null || right === null) return null;
        if (op === '/') {
          if (right === 0) return null;
          left = left / right;
        } else {
          left = left * right;
        }
      }
      return left;
    }

    function parseFactor() {
      if (pos < cleaned.length && cleaned[pos] === '+') {
        pos++;
        return parseFactor();
      }
      if (pos < cleaned.length && cleaned[pos] === '-') {
        pos++;
        const v = parseFactor();
        return v === null ? null : -v;
      }
      if (pos < cleaned.length && cleaned[pos] === '(') {
        pos++;
        const v = parseExpression();
        if (cleaned[pos] !== ')') return null;
        pos++;
        return v;
      }
      const match = cleaned.slice(pos).match(/^(?:\d+\.?\d*|\.\d+)/);
      if (!match) return null;
      pos += match[0].length;
      const num = Number(match[0]);
      return Number.isFinite(num) ? num : null;
    }

    const result = parseExpression();
    if (result === null || pos !== cleaned.length || !Number.isFinite(result)) return null;
    return Math.round(result * 100) / 100;
  }

  function hasMathOperator(str) {
    const s = String(str ?? '').trim();
    return /[+\-*/×÷−()]/.test(s.slice(1));
  }

  function dateToStr(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function strToDate(str) {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function todayStr() {
    return dateToStr(new Date());
  }

  function nowTimeStr() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function shiftTime(baseHHMM, deltaMinutes) {
    const [h, m] = (baseHHMM || nowTimeStr()).split(':').map(Number);
    let total = h * 60 + m + deltaMinutes;
    if (total < 0) total = 0;
    if (total > 1439) total = 1439;
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }

  function formatTime12h(hhmm) {
    if (!hhmm || !hhmm.includes(':')) return '--:--';
    const [rawH, rawM] = hhmm.split(':').map(Number);
    const period = rawH >= 12 ? 'PM' : 'AM';
    const h = rawH % 12 === 0 ? 12 : rawH % 12;
    return `${h}:${String(rawM).padStart(2, '0')} ${period}`;
  }

  function makeDateInMonth(year, monthIndex, day) {
    const maxDay = new Date(year, monthIndex + 1, 0).getDate();
    const clamped = Math.min(Math.max(1, day), maxDay);
    return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function defaultWallets() {
    return [
      { id: 'w_pocket', name: 'Cash Pocket', icon: '👛', color: '#0d9488', startingBalance: 2200 },
      { id: 'w_home', name: 'Hostel Drawer', icon: '🏠', color: '#7c3aed', startingBalance: 6500 },
      { id: 'w_travel', name: 'Travel Pouch', icon: '🎒', color: '#2563eb', startingBalance: 900 }
    ];
  }

  function buildSampleData() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = now.getDate();
    const today = todayStr();
    const currentTime = nowTimeStr();
    const prev1 = new Date(y, m - 1, 1);
    const prev2 = new Date(y, m - 2, 1);
    const prev3 = new Date(y, m - 3, 1);

    const wallets = defaultWallets();

    const transactions = [
      { id: uid('tx'), type: 'expense', amount: 25, title: 'Morning Chai', category: 'tea', walletId: 'w_pocket', date: today, time: shiftTime(currentTime, -260), note: '' },
      { id: uid('tx'), type: 'expense', amount: 40, title: 'Auto to Campus', category: 'transport', walletId: 'w_pocket', date: today, time: shiftTime(currentTime, -195), note: '' },
      { id: uid('tx'), type: 'expense', amount: 65, title: 'Canteen Lunch', category: 'canteen', walletId: 'w_pocket', date: today, time: shiftTime(currentTime, -105), note: 'Rajma chawal' },
      { id: uid('tx'), type: 'expense', amount: 30, title: 'Lab Printouts', category: 'printouts', walletId: 'w_pocket', date: today, time: shiftTime(currentTime, -40), note: '15 pages' },

      { id: uid('tx'), type: 'expense', amount: 180, title: 'Groceries', category: 'groceries', walletId: 'w_home', date: makeDateInMonth(y, m, Math.max(1, d - 1)), time: '18:20', note: '' },
      { id: uid('tx'), type: 'expense', amount: 320, title: 'Bus Pass', category: 'transport', walletId: 'w_travel', date: makeDateInMonth(y, m, Math.max(1, d - 2)), time: '09:10', note: '' },
      { id: uid('tx'), type: 'expense', amount: 450, title: 'Reference Book', category: 'books', walletId: 'w_home', date: makeDateInMonth(y, m, Math.max(1, d - 3)), time: '14:15', note: '' },
      { id: uid('tx'), type: 'expense', amount: 260, title: 'Snacks & Juice', category: 'tea', walletId: 'w_pocket', date: makeDateInMonth(y, m, Math.max(1, d - 4)), time: '17:10', note: '' },
      { id: uid('tx'), type: 'income', amount: 5000, title: 'Monthly Allowance', category: 'allowance', walletId: 'w_home', date: makeDateInMonth(y, m, 1), time: '10:00', note: '' },

      { id: uid('tx'), type: 'income', amount: 8000, title: 'Allowance', category: 'allowance', walletId: 'w_home', date: makeDateInMonth(prev1.getFullYear(), prev1.getMonth(), 1), time: '09:30', note: '' },
      { id: uid('tx'), type: 'expense', amount: 5400, title: 'Monthly Expenses', category: 'food', walletId: 'w_pocket', date: makeDateInMonth(prev1.getFullYear(), prev1.getMonth(), 16), time: '19:00', note: '' },
      { id: uid('tx'), type: 'income', amount: 7500, title: 'Allowance', category: 'allowance', walletId: 'w_home', date: makeDateInMonth(prev2.getFullYear(), prev2.getMonth(), 1), time: '09:00', note: '' },
      { id: uid('tx'), type: 'expense', amount: 6100, title: 'Monthly Expenses', category: 'canteen', walletId: 'w_pocket', date: makeDateInMonth(prev2.getFullYear(), prev2.getMonth(), 14), time: '20:10', note: '' },
      { id: uid('tx'), type: 'income', amount: 7000, title: 'Allowance', category: 'allowance', walletId: 'w_home', date: makeDateInMonth(prev3.getFullYear(), prev3.getMonth(), 1), time: '10:00', note: '' },
      { id: uid('tx'), type: 'expense', amount: 4900, title: 'Monthly Expenses', category: 'transport', walletId: 'w_travel', date: makeDateInMonth(prev3.getFullYear(), prev3.getMonth(), 12), time: '14:30', note: '' }
    ];

    const transfers = [
      { id: uid('tr'), fromWalletId: 'w_home', toWalletId: 'w_pocket', amount: 800, date: makeDateInMonth(y, m, Math.max(1, d - 1)), time: '08:45', note: 'Pocket cash refill' }
    ];

    const ious = [
      { id: uid('iou'), type: 'lent', person: 'Rahul', amount: 150, walletId: 'w_pocket', updateWallet: true, date: makeDateInMonth(y, m, Math.max(1, d - 1)), time: '13:15', note: 'Canteen lunch', settled: false, settledAt: null },
      { id: uid('iou'), type: 'borrowed', person: 'Aman', amount: 60, walletId: 'w_pocket', updateWallet: true, date: today, time: shiftTime(currentTime, -140), note: 'Auto share', settled: false, settledAt: null }
    ];

    return {
      currency: 'INR',
      theme: 'system',
      accent: 'royal',
      customAccent: '#b4821e',
      brand: defaultBrand(),
      animations: true,
      isSampleData: true,
      instantTapSave: false,
      dailyBudget: 400,
      monthlyBudget: 8000,
      budgetCycle: 'monthly',
      budgetStartDay: 1,
      categoryBudgets: {
        canteen: 1500,
        tea: 600,
        transport: 1200,
        books: 1000
      },
      customCategories: [],
      expenseCategories: BASE_EXPENSE_CATEGORIES.map(c => ({ ...c })),
      incomeCategories: BASE_INCOME_CATEGORIES.map(c => ({ ...c })),
      lastWalletId: wallets[0].id,
      wallets,
      transactions,
      transfers,
      ious
    };
  }

  function normalizeState(parsed) {
    const wallets = Array.isArray(parsed.wallets) && parsed.wallets.length
      ? parsed.wallets
      : [{ id: 'w_pocket', name: 'Cash Pocket', icon: '👛', color: '#0d9488', startingBalance: 0 }];
    const legacyCustom = Array.isArray(parsed.customCategories) ? parsed.customCategories : [];
    const expenseCategories = Array.isArray(parsed.expenseCategories) && parsed.expenseCategories.length
      ? parsed.expenseCategories
      : [...BASE_EXPENSE_CATEGORIES.map(c => ({ ...c })), ...legacyCustom.filter(c => c.type === 'expense').map(c => ({ ...c }))];
    const incomeCategories = Array.isArray(parsed.incomeCategories) && parsed.incomeCategories.length
      ? parsed.incomeCategories
      : [...BASE_INCOME_CATEGORIES.map(c => ({ ...c })), ...legacyCustom.filter(c => c.type === 'income').map(c => ({ ...c }))];
    // Ensure safe fallback categories always exist
    if (!expenseCategories.some(c => c.id === 'other_expense')) {
      expenseCategories.push({ id: 'other_expense', name: 'Other', icon: '📌', color: '#64748b' });
    }
    if (!incomeCategories.some(c => c.id === 'other_income')) {
      incomeCategories.push({ id: 'other_income', name: 'Other', icon: '🪙', color: '#64748b' });
    }
    return {
      currency: parsed.currency || 'INR',
      theme: ['light', 'dark', 'system'].includes(parsed.theme) ? parsed.theme : 'system',
      accent: parsed.accent === 'custom' || ACCENT_THEMES.some(a => a.id === parsed.accent) ? parsed.accent : 'royal',
      customAccent: /^#[0-9a-fA-F]{6}$/.test(parsed.customAccent || '') ? parsed.customAccent : '#b4821e',
      brand: normalizeBrand(parsed.brand),
      animations: parsed.animations !== false,
      isSampleData: Boolean(parsed.isSampleData),
      instantTapSave: Boolean(parsed.instantTapSave),
      dailyBudget: Number(parsed.dailyBudget) || 0,
      monthlyBudget: Number(parsed.monthlyBudget) || 0,
      budgetCycle: ['monthly', 'weekly', 'custom'].includes(parsed.budgetCycle) ? parsed.budgetCycle : 'monthly',
      budgetStartDay: Math.min(28, Math.max(1, Number(parsed.budgetStartDay) || 1)),
      categoryBudgets: parsed.categoryBudgets || {},
      expenseCategories,
      incomeCategories,
      customCategories: [],
      lastWalletId: wallets.some(w => w.id === parsed.lastWalletId) ? parsed.lastWalletId : wallets[0].id,
      wallets,
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions.map(t => ({
        ...t,
        walletId: t.walletId || wallets[0].id,
        time: t.time || '12:00'
      })) : [],
      transfers: Array.isArray(parsed.transfers) ? parsed.transfers : [],
      ious: Array.isArray(parsed.ious) ? parsed.ious : []
    };
  }

  function loadState() {
    for (const key of [STORAGE_KEY, LEGACY_V3_STORAGE_KEY, V2_STORAGE_KEY, V1_STORAGE_KEY]) {
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.transactions)) {
            const normalized = normalizeState(parsed);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
            return normalized;
          }
        }
      } catch (err) {
        console.warn('Could not read storage key', key, err);
      }
    }
    const sample = buildSampleData();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sample));
    return sample;
  }

  let state = loadState();
  let activeView = 'today';
  let selectedYear = new Date().getFullYear();
  let selectedMonth = new Date().getMonth();
  let historyMode = 'list';
  let calendarSelectedDate = todayStr();
  let iouFilter = 'borrowed';
  let quickCategoryId = BASE_EXPENSE_CATEGORIES[0].id;
  let pendingConfirmAction = null;
  let lastDeletedTx = null;
  let deferredInstallPrompt = null;
  let draftQuickReceipt = null; // { blob, name, url }
  let draftModalReceipt = null; // { blob, name, url }
  let modalExistingReceiptId = null;
  let modalRemoveExistingReceipt = false;
  let activeViewerUrl = null;

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast('Storage full — export a JSON backup.');
    }
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function getExpenseCategories() {
    return Array.isArray(state.expenseCategories) && state.expenseCategories.length
      ? state.expenseCategories
      : BASE_EXPENSE_CATEGORIES;
  }

  function getIncomeCategories() {
    return Array.isArray(state.incomeCategories) && state.incomeCategories.length
      ? state.incomeCategories
      : BASE_INCOME_CATEGORIES;
  }

  function getAllCategories() {
    return [...getExpenseCategories(), ...getIncomeCategories()];
  }

  function getCategory(id) {
    return getAllCategories().find(c => c.id === id) || { id: 'other_expense', name: 'Other', icon: '📌', color: '#64748b' };
  }

  function getWallet(id) {
    return state.wallets.find(w => w.id === id) || state.wallets[0] || { id: 'w_fallback', name: 'Wallet', icon: '👛', color: '#64748b', startingBalance: 0 };
  }

  function getCurrencyMeta() {
    return CURRENCIES[state.currency] || CURRENCIES.INR;
  }

  function formatMoney(value, { signed = false, compact = false } = {}) {
    const meta = getCurrencyMeta();
    const num = Number(value) || 0;
    const abs = Math.abs(num);
    const hasCents = abs % 1 !== 0;

    let formatted;
    if (compact && abs >= 1000) {
      formatted = new Intl.NumberFormat(meta.locale, { notation: 'compact', maximumFractionDigits: 1 }).format(abs);
    } else {
      formatted = new Intl.NumberFormat(meta.locale, {
        minimumFractionDigits: hasCents ? 2 : 0,
        maximumFractionDigits: 2
      }).format(abs);
    }
    const prefix = signed ? (num < 0 ? '−' : '+') : (num < 0 ? '−' : '');
    return `${prefix}${meta.symbol}${formatted}`;
  }

  function computeWalletStats(walletId) {
    const w = getWallet(walletId);
    const today = todayStr();
    let totalIn = 0, totalOut = 0, spentToday = 0, transferNet = 0, iouNet = 0;

    for (const tx of state.transactions) {
      if (tx.walletId !== walletId) continue;
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') totalIn += amt;
      else {
        totalOut += amt;
        if (tx.date === today) spentToday += amt;
      }
    }

    for (const tr of state.transfers) {
      const amt = Number(tr.amount) || 0;
      if (tr.fromWalletId === walletId) transferNet -= amt;
      if (tr.toWalletId === walletId) transferNet += amt;
    }

    for (const iou of state.ious) {
      if (!iou.updateWallet || iou.settled || iou.walletId !== walletId) continue;
      const amt = Number(iou.amount) || 0;
      iouNet += iou.type === 'lent' ? -amt : amt;
    }

    const balance = (Number(w.startingBalance) || 0) + totalIn - totalOut + transferNet + iouNet;
    return { balance, totalIn, totalOut, spentToday, transferNet, iouNet };
  }

  function getTotalWalletsBalance() {
    return state.wallets.reduce((sum, w) => sum + computeWalletStats(w.id).balance, 0);
  }

  function computeCashRunway() {
    const balance = getTotalWalletsBalance();
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
    const startStr = dateToStr(start);
    const endStr = dateToStr(today);

    let spent7 = 0;
    const activeDays = new Set();
    for (const tx of state.transactions) {
      if (tx.type !== 'expense') continue;
      if (tx.date >= startStr && tx.date <= endStr) {
        spent7 += Number(tx.amount) || 0;
        activeDays.add(tx.date);
      }
    }

    if (balance <= 0) return { label: '0 days', sub: 'Wallets empty' };
    if (spent7 <= 0) return { label: '—', sub: 'No 7-day spend' };

    const divisor = activeDays.size >= 3 ? 7 : Math.max(1, activeDays.size);
    const avgPerDay = spent7 / divisor;
    const days = Math.floor(balance / avgPerDay);
    return {
      label: days > 99 ? '99+ days' : `~${days} ${days === 1 ? 'day' : 'days'}`,
      sub: `${formatMoney(avgPerDay)}/day pace`
    };
  }

  // Flexible Budget Cycle Window
  function getActiveCycleRange() {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    if (state.budgetCycle === 'weekly') {
      const dow = (today.getDay() + 6) % 7; // Mon=0..Sun=6
      const start = new Date(today);
      start.setDate(today.getDate() - dow);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return { start, end, startStr: dateToStr(start), endStr: dateToStr(end) };
    }

    if (state.budgetCycle === 'custom') {
      const sd = Math.min(28, Math.max(1, Number(state.budgetStartDay) || 1));
      let start;
      if (today.getDate() >= sd) {
        start = new Date(today.getFullYear(), today.getMonth(), sd);
      } else {
        start = new Date(today.getFullYear(), today.getMonth() - 1, sd);
      }
      const end = new Date(start.getFullYear(), start.getMonth() + 1, sd - 1);
      return { start, end, startStr: dateToStr(start), endStr: dateToStr(end) };
    }

    // Monthly (selectedYear, selectedMonth)
    const start = new Date(selectedYear, selectedMonth, 1);
    const end = new Date(selectedYear, selectedMonth + 1, 0);
    return { start, end, startStr: dateToStr(start), endStr: dateToStr(end) };
  }

  function formatShortDate(d) {
    return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  }

  function monthKey(year, monthIndex) {
    return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  }

  function formatMonthLabel(year, monthIndex) {
    return new Date(year, monthIndex, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  }

  function formatDateHeading(dateStr) {
    const today = todayStr();
    const dt = strToDate(dateStr);
    const yest = new Date();
    yest.setDate(yest.getDate() - 1);
    if (dateStr === today) return 'Today';
    if (dateStr === dateToStr(yest)) return 'Yesterday';
    return dt.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', year: dt.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
  }

  function sortByDateTimeDesc(a, b) {
    const dCmp = (b.date || '').localeCompare(a.date || '');
    if (dCmp !== 0) return dCmp;
    const tCmp = (b.time || '00:00').localeCompare(a.time || '00:00');
    if (tCmp !== 0) return tCmp;
    return (b.id || '').localeCompare(a.id || '');
  }

  function getMonthTransactions(year = selectedYear, monthIndex = selectedMonth) {
    const prefix = monthKey(year, monthIndex);
    return state.transactions.filter(t => (t.date || '').startsWith(prefix));
  }

  function getTodayTransactions() {
    const today = todayStr();
    return state.transactions.filter(t => t.date === today).sort(sortByDateTimeDesc);
  }

  function summarize(list) {
    let income = 0, expense = 0;
    for (const tx of list) {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') income += amt;
      else expense += amt;
    }
    return { income, expense, balance: income - expense };
  }

  const systemDarkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  function resolveTheme(mode = state.theme) {
    if (mode === 'dark' || mode === 'light') return mode;
    return systemDarkQuery.matches ? 'dark' : 'light';
  }

  function hexToRgb(hex) {
    const clean = String(hex || '').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { r: 180, g: 130, b: 30 };
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16)
    };
  }

  function applyAppearance() {
    const mode = ['light', 'dark', 'system'].includes(state.theme) ? state.theme : 'system';
    const resolved = resolveTheme(mode);
    const rootEl = document.documentElement;
    rootEl.setAttribute('data-theme', resolved);
    rootEl.setAttribute('data-accent', state.accent || 'royal');
    rootEl.setAttribute('data-motion', state.animations === false ? 'off' : 'on');

    if (state.accent === 'custom' && /^#[0-9a-fA-F]{6}$/.test(state.customAccent || '')) {
      const { r, g, b } = hexToRgb(state.customAccent);
      const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      rootEl.style.setProperty('--accent', state.customAccent);
      rootEl.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, ${resolved === 'dark' ? '0.2' : '0.14'})`);
      rootEl.style.setProperty('--accent-fg', luminance > 0.62 ? '#12101a' : '#ffffff');
    } else {
      rootEl.style.removeProperty('--accent');
      rootEl.style.removeProperty('--accent-soft');
      rootEl.style.removeProperty('--accent-fg');
    }

    const motionInput = document.getElementById('motionToggle');
    const motionLabel = document.getElementById('motionToggleLabel');
    if (motionInput) motionInput.checked = state.animations !== false;
    if (motionLabel) motionLabel.textContent = state.animations === false ? 'Off' : 'On';

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', resolved === 'dark' ? '#0b0a12' : '#f7f4ee');

    const toggleBtn = document.getElementById('themeToggle');
    if (toggleBtn) {
      const label = mode === 'system'
        ? `Theme: System (${resolved === 'dark' ? 'Dark' : 'Light'})`
        : `Theme: ${mode === 'dark' ? 'Dark' : 'Light'}`;
      toggleBtn.title = label;
      toggleBtn.setAttribute('aria-label', label);
    }

    document.querySelectorAll('[data-theme-mode]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.themeMode === mode);
    });

    const desc = document.getElementById('themeDescText');
    if (desc) {
      desc.textContent = mode === 'system'
        ? `Follows your device (${resolved === 'dark' ? 'Dark' : 'Light'} right now)`
        : `Always using ${mode === 'dark' ? 'Dark' : 'Light'} mode`;
    }

    applyBrandLogo();
  }

  function getLogoColors() {
    const b = normalizeBrand(state.brand);
    const resolvedTheme = resolveTheme();
    if (b.bgMode === 'custom') {
      const { r, g, b: bl } = hexToRgb(b.bgHex);
      const lum = (0.299 * r + 0.587 * g + 0.114 * bl) / 255;
      return {
        bg: b.bgHex,
        fg: lum > 0.62 ? '#12101a' : '#f7f4ee',
        depth: lum > 0.62 ? '#474156' : 'rgba(247, 244, 238, 0.34)',
        border: lum > 0.88 ? 'rgba(26, 22, 37, 0.14)' : 'transparent'
      };
    }
    if (b.bgMode === 'theme') {
      return resolvedTheme === 'dark'
        ? { bg: '#f0d78c', fg: '#141220', depth: 'rgba(20, 18, 32, 0.35)', border: 'transparent' }
        : { bg: '#141220', fg: '#f6f1e6', depth: 'rgba(246, 241, 230, 0.32)', border: 'transparent' };
    }
    // Match active accent color
    return {
      bg: 'var(--accent)',
      fg: state.accent === 'custom' ? 'var(--accent-fg, #ffffff)' : (resolvedTheme === 'dark' ? '#12101a' : '#ffffff'),
      depth: state.accent === 'custom' ? 'var(--accent-fg, #ffffff)' : (resolvedTheme === 'dark' ? 'rgba(18, 16, 26, 0.42)' : 'rgba(255, 255, 255, 0.42)'),
      border: 'transparent'
    };
  }

  function buildLogoMarkup() {
    const { bg, fg, depth, border } = getLogoColors();
    // Permanent 3D-outline minimalist wallet mark matching uploaded brand icon
    return `
      <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="0.5" y="0.5" width="39" height="39" rx="10.5" fill="${bg}" stroke="${border}" stroke-width="1" />
        <rect x="9.6" y="9.4" width="18" height="5" rx="2.3" stroke="${depth}" stroke-width="2" opacity="0.5" />
        <rect x="8.2" y="12.9" width="23" height="19.2" rx="3.7" stroke="${depth}" stroke-width="2.1" opacity="0.45" />
        <rect x="8.4" y="8.2" width="18" height="5" rx="2.3" stroke="${fg}" stroke-width="2" />
        <rect x="7" y="11.8" width="23" height="19.4" rx="3.7" fill="${bg}" stroke="${fg}" stroke-width="2.25" />
        <rect x="23" y="18.1" width="10.2" height="7" rx="3.5" fill="${bg}" stroke="${fg}" stroke-width="2.15" />
        <circle cx="26.9" cy="21.6" r="1.45" fill="${fg}" />
      </svg>
    `;
  }

  function applyBrandLogo() {
    state.brand = normalizeBrand(state.brand);
    const svg = buildLogoMarkup();
    const sideMark = document.getElementById('sidebarBrandMark');
    const mobMark = document.getElementById('mobileBrandMark');
    const prevBox = document.getElementById('logoPreviewBox');
    if (sideMark) sideMark.innerHTML = svg;
    if (mobMark) mobMark.innerHTML = svg;
    if (prevBox) prevBox.innerHTML = svg;

    // Website name stays permanently locked to "Batua"
    const sideName = document.getElementById('sidebarBrandName');
    const mobName = document.getElementById('mobileBrandName');
    if (sideName) sideName.textContent = 'Batua';
    if (mobName) mobName.textContent = 'Batua';
    document.title = 'Batua — Offline Wallet & Daily Expense Tracker';
    const footerTitle = document.querySelector('.footer-title');
    if (footerTitle) footerTitle.innerHTML = 'Batua <span class="footer-version">v1.0</span>';
  }

  function renderLogoEditor() {
    const b = normalizeBrand(state.brand);
    document.querySelectorAll('[data-logo-bg]').forEach(btn => {
      const val = btn.dataset.logoBg;
      const active = (val === 'accent' && b.bgMode === 'accent')
        || (val === 'theme' && b.bgMode === 'theme')
        || (b.bgMode === 'custom' && b.bgHex.toLowerCase() === val.toLowerCase());
      btn.classList.toggle('active', active);
    });

    const isCustom = b.bgMode === 'custom';
    const label = document.getElementById('logoCustomBgLabel');
    const dot = document.getElementById('logoCustomBgDot');
    const txt = document.getElementById('logoCustomBgText');
    const input = document.getElementById('logoCustomBgInput');
    if (input) input.value = b.bgHex;
    if (label) label.classList.toggle('active', isCustom);
    if (dot) dot.style.background = isCustom ? b.bgHex : '';
    if (txt) txt.textContent = isCustom ? b.bgHex.toUpperCase() : 'Custom Background';

    applyBrandLogo();
  }

  function updateCurrencySymbols() {
    const sym = getCurrencyMeta().symbol;
    document.querySelectorAll('.currency-symbol').forEach(el => { el.textContent = sym; });
  }

  function updateIouBadges() {
    const openCount = state.ious.filter(i => !i.settled).length;
    const badge = document.getElementById('navIouBadge');
    badge.textContent = String(openCount);
    badge.classList.toggle('hidden', openCount === 0);

    const todayShortcut = document.getElementById('todayIouShortcut');
    if (todayShortcut) todayShortcut.textContent = openCount > 0 ? `Borrow / Lent (${openCount})` : 'Borrow / Lent';
  }

  function showToast(message, undoCallback = null) {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = 'toast';
    const text = document.createElement('span');
    text.textContent = message;
    toast.appendChild(text);
    if (undoCallback) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-undo';
      btn.textContent = 'Undo';
      btn.addEventListener('click', () => { undoCallback(); toast.remove(); });
      toast.appendChild(btn);
    }
    container.appendChild(toast);
    setTimeout(() => toast.remove(), undoCallback ? 5000 : 2500);
  }

  function openConfirm(title, message, onConfirm) {
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    pendingConfirmAction = onConfirm;
    document.getElementById('confirmModal').classList.remove('hidden');
  }

  function closeConfirm() {
    document.getElementById('confirmModal').classList.add('hidden');
    pendingConfirmAction = null;
  }

  function switchView(view) {
    if (!VIEW_TITLES[view]) return;
    activeView = view;
    document.getElementById('pageTitle').textContent = VIEW_TITLES[view];
    const subEl = document.getElementById('pageSubtitle');
    if (subEl) subEl.textContent = VIEW_SUBTITLES[view] || '';
    const showMonth = view === 'history' || view === 'analytics' || (view === 'budgets' && state.budgetCycle === 'monthly');
    document.getElementById('monthSwitcher').classList.toggle('hidden', !showMonth);
    document.querySelectorAll('.view').forEach(el => el.classList.toggle('active', el.id === `view-${view}`));
    document.querySelectorAll('.nav-item, .bottom-nav-item').forEach(btn => btn.classList.toggle('active', btn.dataset.view === view));
    renderCurrentView();
  }

  function populateWalletSelect(selectEl, selectedId = '') {
    selectEl.innerHTML = state.wallets.map(w => `<option value="${escapeHtml(w.id)}">${w.icon} ${escapeHtml(w.name)}</option>`).join('');
    if (selectedId && state.wallets.some(w => w.id === selectedId)) selectEl.value = selectedId;
    else if (state.lastWalletId) selectEl.value = state.lastWalletId;
  }

  function populateCategorySelect(selectEl, type, selectedValue = '') {
    const cats = type === 'income' ? getIncomeCategories() : getExpenseCategories();
    selectEl.innerHTML = cats.map(c => `<option value="${escapeHtml(c.id)}">${c.icon} ${escapeHtml(c.name)}</option>`).join('');
    if (selectedValue && cats.some(c => c.id === selectedValue)) selectEl.value = selectedValue;
  }

  function populateFilterDropdowns() {
    const walletFilter = document.getElementById('txWalletFilter');
    const prevW = walletFilter.value;
    walletFilter.innerHTML = `<option value="all">All wallets</option>` +
      state.wallets.map(w => `<option value="${escapeHtml(w.id)}">${w.icon} ${escapeHtml(w.name)}</option>`).join('');
    if ([...walletFilter.options].some(o => o.value === prevW)) walletFilter.value = prevW;

    const catFilter = document.getElementById('txCategoryFilter');
    const prevC = catFilter.value;
    catFilter.innerHTML = `<option value="all">All categories</option>` +
      `<optgroup label="Expenses">${getExpenseCategories().map(c => `<option value="${escapeHtml(c.id)}">${c.icon} ${escapeHtml(c.name)}</option>`).join('')}</optgroup>` +
      `<optgroup label="Cash Added">${getIncomeCategories().map(c => `<option value="${escapeHtml(c.id)}">${c.icon} ${escapeHtml(c.name)}</option>`).join('')}</optgroup>`;
    if ([...catFilter.options].some(o => o.value === prevC)) catFilter.value = prevC;
  }

  function updateCalcPreview(inputEl, previewEl) {
    const val = inputEl.value.trim();
    if (val && hasMathOperator(val)) {
      const res = evalMathExpression(val);
      if (res !== null) {
        previewEl.textContent = `= ${formatMoney(res)}`;
        previewEl.classList.remove('hidden');
        return;
      }
    }
    previewEl.classList.add('hidden');
  }

  // Row Renderer
  function renderTxRowHtml(tx) {
    const cat = getCategory(tx.category);
    const wallet = getWallet(tx.walletId);
    const isInc = tx.type === 'income';
    return `
      <div class="tx-row" data-tx-id="${escapeHtml(tx.id)}">
        <div class="tx-time-badge">${escapeHtml(formatTime12h(tx.time))}</div>
        <div class="tx-icon" aria-hidden="true">${cat.icon}</div>
        <div class="tx-info">
          <div class="tx-title">${escapeHtml(tx.title)}</div>
          <div class="tx-meta">
            <span class="tx-pill">
              <span class="tx-wallet-dot" style="background:${escapeHtml(wallet.color)}"></span>
              ${escapeHtml(wallet.name)}
            </span>
            <span>${escapeHtml(cat.name)}</span>
            ${tx.note ? `<span>&middot; ${escapeHtml(tx.note)}</span>` : ''}
            ${tx.receiptId ? `<button type="button" class="tx-receipt-btn" data-action="receipt" data-id="${escapeHtml(tx.id)}" title="View screenshot / receipt">🧾 Receipt</button>` : ''}
          </div>
        </div>
        <div class="tx-amount tabular ${isInc ? 'text-income' : 'text-expense'}">
          ${formatMoney(isInc ? tx.amount : -tx.amount, { signed: true })}
        </div>
        <div class="tx-actions">
          <button class="icon-btn" type="button" data-action="edit" data-id="${escapeHtml(tx.id)}" title="Edit" aria-label="Edit">
            <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="icon-btn" type="button" data-action="delete" data-id="${escapeHtml(tx.id)}" title="Delete" aria-label="Delete">
            <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
          </button>
        </div>
      </div>
    `;
  }

  function renderGroupedTransactionsHtml(list) {
    if (!list.length) {
      return `<div class="empty-state"><div class="empty-state-icon">📝</div><p>No entries match this view.</p></div>`;
    }
    const grouped = new Map();
    for (const tx of list) {
      const key = tx.date || todayStr();
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(tx);
    }
    let html = '';
    for (const [date, items] of grouped) {
      const dayExpense = items.reduce((s, t) => s + (t.type === 'expense' ? (Number(t.amount) || 0) : 0), 0);
      html += `
        <div class="tx-group-header">
          <span>${escapeHtml(formatDateHeading(date))}</span>
          ${dayExpense > 0 ? `<span class="tx-group-total tabular">Spent ${formatMoney(dayExpense)}</span>` : ''}
        </div>
      `;
      html += items.map(renderTxRowHtml).join('');
    }
    return html;
  }

  function attachTxActionListeners(container) {
    container.querySelectorAll('[data-action="receipt"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tx = state.transactions.find(t => t.id === btn.dataset.id);
        if (tx && tx.receiptId) openReceiptViewer(tx);
      });
    });
    container.querySelectorAll('[data-action="edit"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tx = state.transactions.find(t => t.id === btn.dataset.id);
        if (tx) openTxModal(tx);
      });
    });
    container.querySelectorAll('[data-action="delete"]').forEach(btn => {
      btn.addEventListener('click', () => deleteTransaction(btn.dataset.id));
    });
  }

  function deleteTransaction(id) {
    const idx = state.transactions.findIndex(t => t.id === id);
    if (idx === -1) return;
    lastDeletedTx = { tx: state.transactions[idx], idx };
    state.transactions.splice(idx, 1);
    saveState();
    renderAll();
    showToast('Entry deleted', () => {
      if (lastDeletedTx) {
        state.transactions.splice(Math.min(lastDeletedTx.idx, state.transactions.length), 0, lastDeletedTx.tx);
        lastDeletedTx = null;
        saveState();
        renderAll();
      }
    });
  }

  async function openReceiptViewer(tx) {
    const blob = await getReceiptBlob(tx.receiptId);
    if (!blob) {
      showToast('Receipt image not found on this device.');
      return;
    }
    if (activeViewerUrl) URL.revokeObjectURL(activeViewerUrl);
    activeViewerUrl = URL.createObjectURL(blob);
    document.getElementById('receiptViewerTitle').textContent = tx.title || 'Receipt';
    document.getElementById('receiptViewerImg').src = activeViewerUrl;
    const dl = document.getElementById('receiptDownloadLink');
    dl.href = activeViewerUrl;
    dl.download = (tx.receiptName || `batua-${tx.date || todayStr()}.jpg`).replace(/[^a-zA-Z0-9._-]/g, '_');
    const kb = Math.round(blob.size / 1024);
    document.getElementById('receiptViewerMeta').textContent = `${formatDateHeading(tx.date)} · ${formatTime12h(tx.time)} · ${formatMoney(tx.amount)} · ${kb} KB (offline)`;
    document.getElementById('receiptViewerModal').classList.remove('hidden');
  }

  function closeReceiptViewer() {
    document.getElementById('receiptViewerModal').classList.add('hidden');
    document.getElementById('receiptViewerImg').removeAttribute('src');
    if (activeViewerUrl) { URL.revokeObjectURL(activeViewerUrl); activeViewerUrl = null; }
  }

  function clearDraftQuickReceipt() {
    if (draftQuickReceipt?.url) URL.revokeObjectURL(draftQuickReceipt.url);
    draftQuickReceipt = null;
    document.getElementById('quickReceiptInput').value = '';
    document.getElementById('quickReceiptPreview').classList.add('hidden');
  }

  function clearDraftModalReceipt() {
    if (draftModalReceipt?.url) URL.revokeObjectURL(draftModalReceipt.url);
    draftModalReceipt = null;
    document.getElementById('txReceiptInput').value = '';
    document.getElementById('txReceiptPreview').classList.add('hidden');
  }

  async function logQuickEntry(catId) {
    const type = document.getElementById('quickType').value;
    const rawAmount = document.getElementById('quickAmount').value;
    const amount = evalMathExpression(rawAmount);
    const time = document.getElementById('quickTime').value || nowTimeStr();
    const note = document.getElementById('quickNote').value.trim();
    const cat = getCategory(catId);

    if (amount === null || amount <= 0) {
      document.getElementById('quickAmount').focus();
      showToast('Enter an amount first');
      return;
    }

    let receiptId = null;
    let receiptName = '';
    if (draftQuickReceipt) {
      receiptId = uid('rcp');
      receiptName = draftQuickReceipt.name || 'receipt.jpg';
      try {
        await saveReceiptBlob(receiptId, draftQuickReceipt.blob);
      } catch {
        showToast('Could not store receipt image locally.');
        receiptId = null;
        receiptName = '';
      }
    }

    state.transactions.push({
      id: uid('tx'),
      type,
      amount,
      title: note || cat.name,
      category: cat.id,
      walletId: state.lastWalletId,
      date: todayStr(),
      time,
      note: '',
      ...(receiptId ? { receiptId, receiptName } : {})
    });
    saveState();

    document.getElementById('quickAmount').value = '';
    document.getElementById('quickNote').value = '';
    document.getElementById('quickTime').value = nowTimeStr();
    document.getElementById('quickCalcPreview').classList.add('hidden');
    clearDraftQuickReceipt();
    renderAll();
    showToast(`${cat.icon} ${type === 'income' ? 'Added' : 'Logged'} ${formatMoney(amount)} at ${formatTime12h(time)}`);
  }

  // Smooth real-time number roll-up counter
  const lastAnimatedValues = new Map();
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function animateMoneyElement(el, targetVal, opts = {}) {
    if (!el) return;
    const target = Number(targetVal) || 0;
    const key = el.id;
    const from = lastAnimatedValues.has(key) ? lastAnimatedValues.get(key) : target;
    lastAnimatedValues.set(key, target);

    if (state.animations === false || prefersReducedMotion.matches || Math.abs(target - from) < 0.01) {
      el.textContent = formatMoney(target, opts);
      return;
    }

    const duration = 380;
    const start = performance.now();
    function tick(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = formatMoney(from + (target - from) * eased, opts);
      if (t < 1) requestAnimationFrame(tick);
      else el.textContent = formatMoney(target, opts);
    }
    requestAnimationFrame(tick);
  }

  // Real-time 3D perspective tilt + live specular light sheen
  function attachTiltEffect(el, maxDeg = 5) {
    if (!el || el.dataset.tiltBound === '1') return;
    el.dataset.tiltBound = '1';
    el.classList.add('rt-tilt');

    const update = (clientX, clientY) => {
      if (state.animations === false || prefersReducedMotion.matches) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const px = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
      const py = Math.min(1, Math.max(0, (clientY - r.top) / r.height));
      el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
      el.style.setProperty('--ry', `${((px - 0.5) * maxDeg * 2).toFixed(2)}deg`);
      el.style.setProperty('--rx', `${((0.5 - py) * maxDeg * 2).toFixed(2)}deg`);
      el.style.setProperty('--sheen-o', '1');
    };

    const reset = () => {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
      el.style.setProperty('--sheen-o', '0');
    };

    el.addEventListener('pointermove', e => update(e.clientX, e.clientY));
    el.addEventListener('pointerleave', reset);
    el.addEventListener('pointercancel', reset);
    el.addEventListener('pointerup', reset);
  }

  function applyStaggeredRows(container) {
    if (!container) return;
    container.querySelectorAll('.tx-row').forEach((row, idx) => {
      row.style.animationDelay = `${Math.min(idx, 10) * 32}ms`;
    });
  }

  // TODAY VIEW
  function renderToday() {
    const now = new Date();
    document.getElementById('todayDateLabel').textContent = now.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' });

    const todayList = getTodayTransactions();
    const todaySum = summarize(todayList);
    animateMoneyElement(document.getElementById('todaySpentTotal'), todaySum.expense);
    animateMoneyElement(document.getElementById('todayIncomeTotal'), todaySum.income, { signed: true });
    animateMoneyElement(document.getElementById('todayAllWalletsBalance'), getTotalWalletsBalance());
    attachTiltEffect(document.querySelector('.today-hero'), 3.2);

    const runway = computeCashRunway();
    document.getElementById('todayRunwayValue').textContent = runway.label;
    document.getElementById('todayRunwaySub').textContent = runway.sub;

    // Daily budget bar
    const dailyLimit = Number(state.dailyBudget) || 0;
    const budgetWrap = document.getElementById('todayBudgetWrap');
    if (dailyLimit > 0) {
      budgetWrap.classList.remove('hidden');
      const pct = Math.round((todaySum.expense / dailyLimit) * 100);
      const bar = document.getElementById('todayBudgetBar');
      bar.style.width = `${Math.min(100, pct)}%`;
      bar.className = 'progress-fill' + (pct > 100 ? ' over' : pct >= 80 ? ' warn' : '');
      document.getElementById('todayBudgetPct').textContent = `${pct}%`;
      document.getElementById('todayBudgetText').textContent = todaySum.expense <= dailyLimit
        ? `${formatMoney(dailyLimit - todaySum.expense)} left of ${formatMoney(dailyLimit)} daily limit`
        : `${formatMoney(todaySum.expense - dailyLimit)} over daily limit (${formatMoney(dailyLimit)})`;
    } else {
      budgetWrap.classList.add('hidden');
    }

    // Wallet strip
    const strip = document.getElementById('todayWalletStrip');
    strip.innerHTML = state.wallets.map(w => {
      const stats = computeWalletStats(w.id);
      const active = w.id === state.lastWalletId;
      return `
        <button type="button" class="wallet-chip-card ${active ? 'active' : ''}" data-pick-wallet="${escapeHtml(w.id)}">
          <div class="wallet-chip-top">
            <span class="wallet-chip-name">${w.icon} ${escapeHtml(w.name)}</span>
            <span class="wallet-chip-dot" style="background:${escapeHtml(w.color)}"></span>
          </div>
          <div class="wallet-chip-bal tabular">${formatMoney(stats.balance)}</div>
          <div class="wallet-chip-today tabular">${stats.spentToday > 0 ? `${formatMoney(stats.spentToday)} today` : 'No spend today'}</div>
        </button>
      `;
    }).join('');
    strip.querySelectorAll('[data-pick-wallet]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.lastWalletId = btn.dataset.pickWallet;
        saveState();
        renderToday();
      });
    });

    document.getElementById('instantSaveToggle').checked = Boolean(state.instantTapSave);
    renderQuickFormPickers();

    document.getElementById('todayCountSub').textContent = todayList.length
      ? `${todayList.length} ${todayList.length === 1 ? 'entry' : 'entries'} logged today`
      : 'Exact time & wallet for each entry';

    const timeline = document.getElementById('todayTimeline');
    if (!todayList.length) {
      timeline.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⏱️</div><p>No entries logged today yet. Enter an amount (or math like <code>20+30</code>) and tap a category.</p></div>`;
    } else {
      timeline.innerHTML = todayList.map(renderTxRowHtml).join('');
      attachTxActionListeners(timeline);
      applyStaggeredRows(timeline);
    }
  }

  function renderQuickFormPickers() {
    const type = document.getElementById('quickType').value;
    const cats = type === 'income' ? getIncomeCategories() : getExpenseCategories();
    if (!cats.some(c => c.id === quickCategoryId)) quickCategoryId = cats[0].id;

    const wPills = document.getElementById('quickWalletPills');
    wPills.innerHTML = state.wallets.map(w => `
      <button type="button" class="choice-pill ${w.id === state.lastWalletId ? 'active' : ''}" data-q-wallet="${escapeHtml(w.id)}">
        <span>${w.icon}</span><span>${escapeHtml(w.name)}</span>
      </button>
    `).join('');
    wPills.querySelectorAll('[data-q-wallet]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.lastWalletId = btn.dataset.qWallet;
        saveState();
        renderToday();
      });
    });

    const cPills = document.getElementById('quickCategoryPills');
    cPills.innerHTML = cats.map(c => `
      <button type="button" class="choice-pill ${c.id === quickCategoryId ? 'active' : ''}" data-q-cat="${escapeHtml(c.id)}">
        <span>${c.icon}</span><span>${escapeHtml(c.name)}</span>
      </button>
    `).join('') + `<button type="button" class="choice-pill add-cat" id="quickAddCatPill">+ Custom</button>`;

    cPills.querySelectorAll('[data-q-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        quickCategoryId = btn.dataset.qCat;
        const val = evalMathExpression(document.getElementById('quickAmount').value);
        if (state.instantTapSave && val !== null && val > 0) {
          logQuickEntry(quickCategoryId);
        } else {
          renderQuickFormPickers();
        }
      });
    });

    document.getElementById('quickAddCatPill')?.addEventListener('click', () => openCatModal(type));
    document.getElementById('quickSubmitBtn').textContent = type === 'income' ? 'Add Cash to Wallet' : 'Log Expense';
  }

  function updateQuickClock() {
    const preview = document.getElementById('quickClockPreview');
    if (preview) preview.textContent = `Now · ${formatTime12h(nowTimeStr())}`;
  }

  // WALLETS VIEW
  function renderWallets() {
    document.getElementById('walletsTotalBalance').textContent = formatMoney(getTotalWalletsBalance());
    document.getElementById('walletsCountSub').textContent = `${state.wallets.length} offline ${state.wallets.length === 1 ? 'wallet' : 'wallets'} · manual cash only`;

    const grid = document.getElementById('walletsGrid');
    grid.innerHTML = state.wallets.map(w => {
      const stats = computeWalletStats(w.id);
      return `
        <article class="wallet-card" style="border-top-color:${escapeHtml(w.color)}">
          <div class="wallet-card-head">
            <div class="wallet-card-title">
              <span class="wallet-card-emoji">${w.icon}</span>
              <span>${escapeHtml(w.name)}</span>
            </div>
            <div style="display:flex;gap:2px;">
              <button class="icon-btn" type="button" data-w-edit="${escapeHtml(w.id)}" title="Edit wallet" aria-label="Edit wallet">
                <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>
              ${state.wallets.length > 1 ? `
              <button class="icon-btn" type="button" data-w-del="${escapeHtml(w.id)}" title="Delete wallet" aria-label="Delete wallet">
                <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
              </button>` : ''}
            </div>
          </div>
          <div class="wallet-card-balance tabular">${formatMoney(stats.balance)}</div>
          <div class="wallet-stats-row">
            <div class="wallet-stat"><span>Today</span><span class="tabular text-expense">${formatMoney(stats.spentToday)}</span></div>
            <div class="wallet-stat"><span>Added</span><span class="tabular text-income">${formatMoney(stats.totalIn)}</span></div>
            <div class="wallet-stat"><span>Spent</span><span class="tabular">${formatMoney(stats.totalOut)}</span></div>
          </div>
          <div class="wallet-card-actions">
            <button class="btn btn-primary btn-sm flex-1" type="button" data-w-spend="${escapeHtml(w.id)}">+ Log Spend</button>
            <button class="btn btn-secondary btn-sm" type="button" data-w-history="${escapeHtml(w.id)}">History</button>
          </div>
        </article>
      `;
    }).join('');

    grid.querySelectorAll('.wallet-card').forEach(card => attachTiltEffect(card, 4.5));
    grid.querySelectorAll('[data-w-edit]').forEach(btn => btn.addEventListener('click', () => openWalletModal(getWallet(btn.dataset.wEdit))));
    grid.querySelectorAll('[data-w-del]').forEach(btn => btn.addEventListener('click', () => {
      const w = getWallet(btn.dataset.wDel);
      openConfirm(`Delete "${w.name}"?`, 'Entries and IOUs linked to this wallet will move to your primary wallet.', () => {
        const fallback = state.wallets.find(x => x.id !== w.id);
        if (!fallback) return;
        state.transactions.forEach(t => { if (t.walletId === w.id) t.walletId = fallback.id; });
        state.ious.forEach(i => { if (i.walletId === w.id) i.walletId = fallback.id; });
        state.transfers = state.transfers.filter(tr => tr.fromWalletId !== w.id && tr.toWalletId !== w.id);
        state.wallets = state.wallets.filter(x => x.id !== w.id);
        if (state.lastWalletId === w.id) state.lastWalletId = fallback.id;
        saveState();
        renderAll();
        showToast(`Deleted "${w.name}"`);
      });
    }));
    grid.querySelectorAll('[data-w-spend]').forEach(btn => btn.addEventListener('click', () => {
      state.lastWalletId = btn.dataset.wSpend;
      saveState();
      openTxModal(null, btn.dataset.wSpend);
    }));
    grid.querySelectorAll('[data-w-history]').forEach(btn => btn.addEventListener('click', () => {
      populateFilterDropdowns();
      document.getElementById('txWalletFilter').value = btn.dataset.wHistory;
      switchView('history');
    }));

    const trEl = document.getElementById('transfersList');
    const sortedTr = [...state.transfers].sort(sortByDateTimeDesc);
    if (!sortedTr.length) {
      trEl.innerHTML = `<div class="empty-state" style="padding:20px 0;"><p>No transfers yet. Move cash between wallets anytime without affecting expense stats.</p></div>`;
    } else {
      trEl.innerHTML = sortedTr.map(tr => {
        const from = getWallet(tr.fromWalletId);
        const to = getWallet(tr.toWalletId);
        return `
          <div class="tx-row">
            <div class="tx-time-badge">${escapeHtml(formatTime12h(tr.time))}</div>
            <div class="tx-icon">🔁</div>
            <div class="tx-info">
              <div class="tx-title">${escapeHtml(from.name)} → ${escapeHtml(to.name)}</div>
              <div class="tx-meta"><span>${escapeHtml(formatDateHeading(tr.date))}</span>${tr.note ? `<span>&middot; ${escapeHtml(tr.note)}</span>` : ''}</div>
            </div>
            <div class="tx-amount tabular">${formatMoney(tr.amount)}</div>
            <div class="tx-actions">
              <button class="icon-btn" type="button" data-tr-del="${escapeHtml(tr.id)}" title="Delete transfer" aria-label="Delete transfer">
                <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
          </div>
        `;
      }).join('');
      trEl.querySelectorAll('[data-tr-del]').forEach(btn => btn.addEventListener('click', () => {
        state.transfers = state.transfers.filter(t => t.id !== btn.dataset.trDel);
        saveState();
        renderAll();
        showToast('Transfer removed');
      }));
    }
  }

  // BORROW / LENT VIEW (Friends & Roommates)
  function renderIous() {
    const open = state.ious.filter(i => !i.settled);
    const owedToMe = open.filter(i => i.type === 'lent').reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const iOwe = open.filter(i => i.type === 'borrowed').reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const lentCnt = open.filter(i => i.type === 'lent').length;
    const borCnt = open.filter(i => i.type === 'borrowed').length;

    document.getElementById('iouOwedToMe').textContent = formatMoney(owedToMe);
    document.getElementById('iouLentCount').textContent = `${lentCnt} open`;
    document.getElementById('iouIOwe').textContent = formatMoney(iOwe);
    document.getElementById('iouBorrowedCount').textContent = `${borCnt} open`;
    document.getElementById('iouNetBalance').textContent = formatMoney(owedToMe - iOwe, { signed: true });

    document.querySelectorAll('[data-iou-filter]').forEach(btn => btn.classList.toggle('active', btn.dataset.iouFilter === iouFilter));

    const el = document.getElementById('iousList');

    // Grouped by person view
    if (iouFilter === 'people') {
      const map = new Map();
      for (const iou of open) {
        const key = (iou.person || 'Unknown').trim().toLowerCase();
        if (!map.has(key)) map.set(key, { name: iou.person.trim(), net: 0, count: 0, ids: [] });
        const entry = map.get(key);
        entry.net += iou.type === 'lent' ? (Number(iou.amount) || 0) : -(Number(iou.amount) || 0);
        entry.count++;
        entry.ids.push(iou.id);
      }
      const people = [...map.values()].sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
      if (!people.length) {
        el.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🤝</div><p>No open friend balances right now.</p></div>`;
        return;
      }
      el.innerHTML = people.map(p => {
        const owesMe = p.net > 0;
        const even = p.net === 0;
        const status = even ? 'Settled up' : (owesMe ? 'Owes you' : 'You owe');
        return `
          <div class="tx-row">
            <div class="tx-icon">👤</div>
            <div class="tx-info">
              <div class="tx-title">${escapeHtml(p.name)}</div>
              <div class="tx-meta"><span>${status}</span><span>&middot; ${p.count} open ${p.count === 1 ? 'record' : 'records'}</span></div>
            </div>
            <div class="tx-amount tabular ${even ? '' : (owesMe ? 'text-income' : 'text-expense')}">${even ? formatMoney(0) : formatMoney(Math.abs(p.net))}</div>
            <div class="tx-actions" style="opacity:1;">
              <button class="btn btn-secondary btn-sm iou-settle-btn" type="button" data-person-settle="${escapeHtml(p.name)}">Settle All</button>
            </div>
          </div>
        `;
      }).join('');
      el.querySelectorAll('[data-person-settle]').forEach(btn => btn.addEventListener('click', () => {
        const target = btn.dataset.personSettle.trim().toLowerCase();
        const nowIso = new Date().toISOString();
        state.ious.forEach(i => {
          if (!i.settled && (i.person || '').trim().toLowerCase() === target) {
            i.settled = true;
            i.settledAt = nowIso;
          }
        });
        saveState();
        renderAll();
        showToast(`Settled all with ${btn.dataset.personSettle}`);
      }));
      return;
    }

    let list = [...state.ious];
    if (iouFilter === 'borrowed') list = list.filter(i => !i.settled && i.type === 'borrowed');
    else if (iouFilter === 'lent') list = list.filter(i => !i.settled && i.type === 'lent');
    else if (iouFilter === 'settled') list = list.filter(i => i.settled);
    list.sort(sortByDateTimeDesc);

    if (!list.length) {
      const emptyMsg = iouFilter === 'borrowed'
        ? 'No open borrowed money right now. Tap <strong>+ I Borrowed</strong> to log cash taken from a friend.'
        : iouFilter === 'lent'
          ? 'No open lent money right now. Tap <strong>+ I Lent</strong> when you give cash to someone.'
          : 'No entries found here.';
      el.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🤝</div><p>${emptyMsg}</p></div>`;
      return;
    }

    el.innerHTML = list.map(iou => {
      const w = getWallet(iou.walletId);
      const isLent = iou.type === 'lent';
      return `
        <div class="tx-row">
          <div class="tx-time-badge">${escapeHtml(formatTime12h(iou.time))}</div>
          <div class="tx-icon">${isLent ? '↗️' : '↙️'}</div>
          <div class="tx-info">
            <div class="tx-title">${isLent ? `Lent to ${escapeHtml(iou.person)}` : `Borrowed from ${escapeHtml(iou.person)}`}</div>
            <div class="tx-meta">
              <span>${escapeHtml(formatDateHeading(iou.date))}</span>
              ${iou.updateWallet ? `<span class="tx-pill"><span class="tx-wallet-dot" style="background:${escapeHtml(w.color)}"></span>${escapeHtml(w.name)}</span>` : ''}
              ${iou.note ? `<span>&middot; ${escapeHtml(iou.note)}</span>` : ''}
              ${iou.settled ? `<span class="status-chip done">Settled</span>` : ''}
            </div>
          </div>
          <div class="tx-amount tabular ${isLent ? 'text-income' : 'text-expense'}">${formatMoney(iou.amount)}</div>
          <div class="tx-actions" style="opacity:1;">
            <button class="btn ${iou.settled ? 'btn-ghost' : 'btn-secondary'} btn-sm iou-settle-btn" type="button" data-iou-toggle="${escapeHtml(iou.id)}">
              ${iou.settled ? 'Reopen' : 'Settle'}
            </button>
            <button class="icon-btn" type="button" data-iou-del="${escapeHtml(iou.id)}" title="Delete" aria-label="Delete">
              <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
        </div>
      `;
    }).join('');

    el.querySelectorAll('[data-iou-toggle]').forEach(btn => btn.addEventListener('click', () => {
      const iou = state.ious.find(i => i.id === btn.dataset.iouToggle);
      if (!iou) return;
      iou.settled = !iou.settled;
      iou.settledAt = iou.settled ? new Date().toISOString() : null;
      saveState();
      renderAll();
      showToast(iou.settled ? `Settled with ${iou.person}` : `Reopened IOU with ${iou.person}`);
    }));

    el.querySelectorAll('[data-iou-del]').forEach(btn => btn.addEventListener('click', () => {
      state.ious = state.ious.filter(i => i.id !== btn.dataset.iouDel);
      saveState();
      renderAll();
      showToast('IOU deleted');
    }));
  }

  // HISTORY VIEW (List + Calendar)
  function getFilteredTransactions() {
    const query = (document.getElementById('txSearch').value || '').trim().toLowerCase();
    const typeFilter = document.getElementById('txTypeFilter').value;
    const walletFilter = document.getElementById('txWalletFilter').value;
    const catFilter = document.getElementById('txCategoryFilter').value;
    const sortMode = document.getElementById('txSortFilter').value;

    let list = getMonthTransactions();
    if (typeFilter !== 'all') list = list.filter(t => t.type === typeFilter);
    if (walletFilter !== 'all') list = list.filter(t => t.walletId === walletFilter);
    if (catFilter !== 'all') list = list.filter(t => t.category === catFilter);
    if (query) {
      list = list.filter(t => {
        const cat = getCategory(t.category).name.toLowerCase();
        const w = getWallet(t.walletId).name.toLowerCase();
        return (t.title || '').toLowerCase().includes(query)
          || (t.note || '').toLowerCase().includes(query)
          || cat.includes(query)
          || w.includes(query);
      });
    }

    list = [...list].sort((a, b) => {
      if (sortMode === 'date-asc') return -sortByDateTimeDesc(a, b);
      if (sortMode === 'amount-desc') return (Number(b.amount) || 0) - (Number(a.amount) || 0);
      if (sortMode === 'amount-asc') return (Number(a.amount) || 0) - (Number(b.amount) || 0);
      return sortByDateTimeDesc(a, b);
    });
    return list;
  }

  function renderHistory() {
    document.querySelectorAll('[data-history-mode]').forEach(btn => btn.classList.toggle('active', btn.dataset.historyMode === historyMode));

    const query = document.getElementById('txSearch').value.trim();
    const typeFilter = document.getElementById('txTypeFilter').value;
    const walletFilter = document.getElementById('txWalletFilter').value;
    const catFilter = document.getElementById('txCategoryFilter').value;
    document.getElementById('clearFiltersBtn').classList.toggle(
      'hidden',
      !query && typeFilter === 'all' && walletFilter === 'all' && catFilter === 'all'
    );

    const list = getFilteredTransactions();
    const sum = summarize(list);
    document.getElementById('txSummaryBar').innerHTML = `
      <span><strong>${list.length}</strong> ${list.length === 1 ? 'entry' : 'entries'}</span>
      <span>Added: <strong class="tabular text-income">${formatMoney(sum.income)}</strong></span>
      <span>Spent: <strong class="tabular text-expense">${formatMoney(sum.expense)}</strong></span>
      <span>Net: <strong class="tabular">${formatMoney(sum.balance, { signed: true })}</strong></span>
    `;

    const calPanel = document.getElementById('historyCalendarPanel');
    const fullList = document.getElementById('txFullList');

    if (historyMode === 'calendar') {
      calPanel.classList.remove('hidden');
      renderHistoryCalendar(list);

      const selPrefix = monthKey(selectedYear, selectedMonth);
      if (!calendarSelectedDate.startsWith(selPrefix)) {
        calendarSelectedDate = todayStr().startsWith(selPrefix) ? todayStr() : makeDateInMonth(selectedYear, selectedMonth, 1);
      }
      const dayItems = list.filter(t => t.date === calendarSelectedDate).sort(sortByDateTimeDesc);
      const dayExp = dayItems.reduce((s, t) => s + (t.type === 'expense' ? Number(t.amount) : 0), 0);
      document.getElementById('calendarDayHeader').innerHTML = `
        <span>${escapeHtml(formatDateHeading(calendarSelectedDate))} (${calendarSelectedDate})</span>
        <span class="tabular text-expense">${dayExp > 0 ? `Spent ${formatMoney(dayExp)}` : 'No spend'}</span>
      `;
      fullList.innerHTML = dayItems.length
        ? dayItems.map(renderTxRowHtml).join('')
        : `<div class="empty-state" style="padding:22px 0;"><p>No entries logged on this day.</p></div>`;
      attachTxActionListeners(fullList);
    } else {
      calPanel.classList.add('hidden');
      fullList.innerHTML = renderGroupedTransactionsHtml(list);
      attachTxActionListeners(fullList);
    }
  }

  function renderHistoryCalendar(list) {
    const grid = document.getElementById('historyCalendarGrid');
    const first = new Date(selectedYear, selectedMonth, 1);
    const startOffset = (first.getDay() + 6) % 7; // Mon=0
    const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const today = todayStr();

    const daySpent = new Map();
    const dayInc = new Map();
    let maxSpend = 0;
    for (const tx of list) {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'expense') {
        const next = (daySpent.get(tx.date) || 0) + amt;
        daySpent.set(tx.date, next);
        if (next > maxSpend) maxSpend = next;
      } else {
        dayInc.set(tx.date, (dayInc.get(tx.date) || 0) + amt);
      }
    }

    let cells = '';
    for (let i = 0; i < startOffset; i++) {
      cells += `<div class="cal-cell empty"></div>`;
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = makeDateInMonth(selectedYear, selectedMonth, day);
      const sp = daySpent.get(dateStr) || 0;
      const inc = dayInc.get(dateStr) || 0;
      let heat = '';
      if (sp > 0 && maxSpend > 0) {
        const ratio = sp / maxSpend;
        heat = ratio >= 0.66 ? 'spend-high' : ratio >= 0.3 ? 'spend-mid' : 'spend-low';
      }
      const cls = `cal-cell ${heat} ${dateStr === today ? 'today' : ''} ${dateStr === calendarSelectedDate ? 'selected' : ''}`;
      cells += `
        <button type="button" class="${cls}" data-cal-date="${dateStr}">
          <span class="cal-day-num">${day}</span>
          ${sp > 0 ? `<span class="cal-day-spend">${escapeHtml(formatMoney(sp, { compact: sp >= 10000 }))}</span>` : '<span></span>'}
          ${inc > 0 ? `<span class="cal-day-inc">+${escapeHtml(formatMoney(inc, { compact: inc >= 1000 }))}</span>` : ''}
        </button>
      `;
    }
    grid.innerHTML = cells;
    grid.querySelectorAll('[data-cal-date]').forEach(btn => {
      btn.addEventListener('click', () => {
        calendarSelectedDate = btn.dataset.calDate;
        renderHistory();
      });
    });
  }

  // BUDGETS VIEW (Daily + Flexible Cycle + Category Envelopes)
  function renderBudgets() {
    const todaySum = summarize(getTodayTransactions());
    const dailyLimit = Number(state.dailyBudget) || 0;
    document.getElementById('dailyBudgetInput').value = dailyLimit > 0 ? dailyLimit : '';
    document.getElementById('dailyBudgetSpentLabel').textContent = `${formatMoney(todaySum.expense)} today`;
    document.getElementById('dailyBudgetRemLabel').textContent = dailyLimit > 0
      ? (todaySum.expense <= dailyLimit ? `${formatMoney(dailyLimit - todaySum.expense)} left` : `${formatMoney(todaySum.expense - dailyLimit)} over`)
      : 'No daily limit';
    const dPct = dailyLimit > 0 ? Math.round((todaySum.expense / dailyLimit) * 100) : 0;
    const dBar = document.getElementById('dailyBudgetBar');
    dBar.style.width = `${Math.min(100, dPct)}%`;
    dBar.className = 'progress-fill' + (dPct > 100 ? ' over' : dPct >= 80 ? ' warn' : '');

    // Allowance cycle controls
    document.getElementById('budgetCycleSelect').value = state.budgetCycle;
    const startDayEl = document.getElementById('budgetStartDayInput');
    startDayEl.classList.toggle('hidden', state.budgetCycle !== 'custom');
    startDayEl.value = state.budgetStartDay;

    const cycle = getActiveCycleRange();
    document.getElementById('cycleRangeLabel').textContent = `${formatShortDate(cycle.start)} – ${formatShortDate(cycle.end)}`;
    const cycleTxs = state.transactions.filter(t => t.date >= cycle.startStr && t.date <= cycle.endStr);
    const sum = summarize(cycleTxs);
    const totalBudget = Number(state.monthlyBudget) || 0;

    document.getElementById('totalBudgetInput').value = totalBudget > 0 ? totalBudget : '';
    document.getElementById('totalBudgetSpentLabel').textContent = `${formatMoney(sum.expense)} spent`;
    document.getElementById('totalBudgetRemLabel').textContent = totalBudget > 0
      ? (sum.expense <= totalBudget ? `${formatMoney(totalBudget - sum.expense)} left` : `${formatMoney(sum.expense - totalBudget)} over`)
      : 'No cycle target';
    const totalPct = totalBudget > 0 ? Math.round((sum.expense / totalBudget) * 100) : 0;
    const totalBar = document.getElementById('totalBudgetBar');
    totalBar.style.width = `${Math.min(100, totalPct)}%`;
    totalBar.className = 'progress-fill' + (totalPct > 100 ? ' over' : totalPct >= 80 ? ' warn' : '');

    const today = new Date();
    const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const msPerDay = 86400000;
    const daysLeft = Math.max(0, Math.round((cycle.end - todayMid) / msPerDay) + 1);
    const safeEl = document.getElementById('cycleSafeLabel');
    if (totalBudget > 0 && daysLeft > 0 && cycle.start <= todayMid && cycle.end >= todayMid) {
      const rem = totalBudget - sum.expense;
      safeEl.textContent = rem >= 0
        ? `Safe to spend ${formatMoney(rem / daysLeft)}/day for the next ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`
        : `Cycle exceeded by ${formatMoney(Math.abs(rem))}`;
    } else {
      safeEl.textContent = '';
    }

    const spentByCat = new Map();
    for (const tx of cycleTxs) {
      if (tx.type !== 'expense') continue;
      spentByCat.set(tx.category, (spentByCat.get(tx.category) || 0) + (Number(tx.amount) || 0));
    }

    const sym = getCurrencyMeta().symbol;
    const grid = document.getElementById('categoryBudgetsGrid');
    grid.innerHTML = getExpenseCategories().map(cat => {
      const spent = spentByCat.get(cat.id) || 0;
      const limit = Number(state.categoryBudgets[cat.id]) || 0;
      const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
      const cls = pct > 100 ? 'over' : pct >= 80 ? 'warn' : '';
      return `
        <div class="budget-item">
          <div class="budget-item-head">
            <div class="budget-item-title"><span>${cat.icon}</span><span>${escapeHtml(cat.name)}</span></div>
            <span class="tabular strong" style="font-size:0.86rem;">${formatMoney(spent)}</span>
          </div>
          <div class="progress-track"><div class="progress-fill ${cls}" style="width:${limit > 0 ? Math.min(100, pct) : 0}%"></div></div>
          <div style="display:flex;justify-content:space-between;font-size:0.76rem;color:var(--text-muted);">
            <span>${limit > 0 ? `${pct}% used` : 'No cap'}</span>
            <span>${limit > 0 ? (spent <= limit ? `${formatMoney(limit - spent)} left` : `Over by ${formatMoney(spent - limit)}`) : 'Optional'}</span>
          </div>
          <div class="input-with-prefix">
            <span class="prefix">${escapeHtml(sym)}</span>
            <input class="budget-item-input" type="number" inputmode="decimal" min="0" step="any" placeholder="Cycle cap" value="${limit > 0 ? limit : ''}" data-cat-budget="${escapeHtml(cat.id)}" />
          </div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('[data-cat-budget]').forEach(input => {
      input.addEventListener('change', () => {
        const val = Math.max(0, Number(input.value) || 0);
        if (val > 0) state.categoryBudgets[input.dataset.catBudget] = val;
        else delete state.categoryBudgets[input.dataset.catBudget];
        saveState();
        renderBudgets();
        showToast('Category cap updated');
      });
    });
  }

  // ANALYTICS VIEW
  function computeCategoryTotals(list, type = 'expense') {
    const map = new Map();
    for (const tx of list) {
      if (tx.type !== type) continue;
      map.set(tx.category, (map.get(tx.category) || 0) + (Number(tx.amount) || 0));
    }
    return [...map.entries()].map(([catId, total]) => ({ cat: getCategory(catId), total })).sort((a, b) => b.total - a.total);
  }

  function renderAnalytics() {
    const list = getMonthTransactions();
    const catTotals = computeCategoryTotals(list, 'expense');
    const totalExpense = catTotals.reduce((acc, x) => acc + x.total, 0);

    const donutWrap = document.getElementById('donutChart');
    const donutLegend = document.getElementById('donutLegend');
    if (!catTotals.length || totalExpense === 0) {
      donutWrap.innerHTML = `<div class="empty-state" style="padding:40px 10px;"><p>No expenses this month.</p></div>`;
      donutLegend.innerHTML = '';
    } else {
      const r = 74, cx = 105, cy = 105, circ = 2 * Math.PI * r;
      let offset = 0;
      const slices = catTotals.map(({ cat, total }) => {
        const frac = total / totalExpense;
        const len = frac * circ;
        const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${cat.color}" stroke-width="26" stroke-dasharray="${len.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"><title>${escapeHtml(cat.name)}: ${formatMoney(total)} (${Math.round(frac * 100)}%)</title></circle>`;
        offset += len;
        return seg;
      }).join('');
      donutWrap.innerHTML = `
        <svg viewBox="0 0 210 210" width="210" height="210" role="img" aria-label="Spending by category">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--bg-subtle)" stroke-width="26" />
          ${slices}
          <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="11" fill="var(--text-muted)">Spent</text>
          <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="16" font-weight="800" fill="var(--text-primary)">${escapeHtml(formatMoney(totalExpense, { compact: totalExpense >= 100000 }))}</text>
        </svg>
      `;
      donutLegend.innerHTML = catTotals.map(({ cat, total }) => {
        const pct = Math.round((total / totalExpense) * 100);
        return `
          <div class="legend-item">
            <div class="legend-item-left"><span class="cat-swatch" style="background:${cat.color}"></span><span class="legend-item-name">${cat.icon} ${escapeHtml(cat.name)}</span></div>
            <div class="legend-item-right"><span class="tabular strong">${formatMoney(total)}</span><span class="legend-pct tabular">${pct}%</span></div>
          </div>
        `;
      }).join('');
    }

    const walletMap = new Map();
    for (const tx of list) {
      if (tx.type !== 'expense') continue;
      walletMap.set(tx.walletId, (walletMap.get(tx.walletId) || 0) + (Number(tx.amount) || 0));
    }
    const walletRows = [...walletMap.entries()].sort((a, b) => b[1] - a[1]);
    const wEl = document.getElementById('walletBreakdown');
    if (!walletRows.length) {
      wEl.innerHTML = `<div class="empty-state" style="padding:28px 0;"><p>No wallet spending this month.</p></div>`;
    } else {
      const denom = Math.max(1, totalExpense);
      wEl.innerHTML = walletRows.map(([wId, amt]) => {
        const w = getWallet(wId);
        const pct = Math.round((amt / denom) * 100);
        return `
          <div class="breakdown-row">
            <div class="breakdown-top"><span class="strong">${w.icon} ${escapeHtml(w.name)}</span><span class="tabular">${formatMoney(amt)} <span class="muted">(${pct}%)</span></span></div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:${escapeHtml(w.color)}"></div></div>
          </div>
        `;
      }).join('');
    }

    renderTrendChart();
  }

  function renderTrendChart() {
    const container = document.getElementById('trendChart');
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(selectedYear, selectedMonth - i, 1);
      const sum = summarize(getMonthTransactions(d.getFullYear(), d.getMonth()));
      months.push({ label: d.toLocaleDateString('en-US', { month: 'short' }), income: sum.income, expense: sum.expense });
    }
    const maxVal = Math.max(...months.flatMap(m => [m.income, m.expense]), 1);
    const w = 720, h = 230, padL = 56, padR = 16, padT = 18, padB = 34;
    const chartW = w - padL - padR, chartH = h - padT - padB, groupW = chartW / months.length;
    const barW = Math.min(28, groupW * 0.28);

    const gridLines = [0, 0.5, 1].map(f => {
      const y = padT + chartH - f * chartH;
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="${f === 0 ? 'none' : '4 4'}" /><text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="var(--text-muted)">${escapeHtml(formatMoney(maxVal * f, { compact: true }))}</text>`;
    }).join('');

    const groups = months.map((m, i) => {
      const cx = padL + i * groupW + groupW / 2;
      const incH = m.income > 0 ? Math.max(4, (m.income / maxVal) * chartH) : 2;
      const expH = m.expense > 0 ? Math.max(4, (m.expense / maxVal) * chartH) : 2;
      return `
        <g>
          <rect class="chart-bar-rect" x="${(cx - barW - 3).toFixed(1)}" y="${(padT + chartH - incH).toFixed(1)}" width="${barW.toFixed(1)}" height="${incH.toFixed(1)}" rx="4" fill="var(--income)"><title>${m.label} Added: ${formatMoney(m.income)}</title></rect>
          <rect class="chart-bar-rect" x="${(cx + 3).toFixed(1)}" y="${(padT + chartH - expH).toFixed(1)}" width="${barW.toFixed(1)}" height="${expH.toFixed(1)}" rx="4" fill="var(--expense)"><title>${m.label} Spent: ${formatMoney(m.expense)}</title></rect>
          <text x="${cx.toFixed(1)}" y="${h - 10}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--text-secondary)">${m.label}</text>
        </g>
      `;
    }).join('');
    container.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="6-month trend">${gridLines}${groups}</svg>`;
  }

  // SETTINGS VIEW
  function renderSettings() {
    document.getElementById('currencySelect').value = state.currency;

    const accentEl = document.getElementById('accentPicker');
    const isCustomAccent = state.accent === 'custom';
    const customHex = /^#[0-9a-fA-F]{6}$/.test(state.customAccent || '') ? state.customAccent : '#b4821e';
    accentEl.innerHTML = ACCENT_THEMES.map(a => `
      <button type="button" class="accent-swatch ${state.accent === a.id ? 'active' : ''}" data-set-accent="${a.id}" style="background:${a.color}" title="${a.label}" aria-label="${a.label} accent"></button>
    `).join('') + `
      <label class="custom-accent-label ${isCustomAccent ? 'active' : ''}" for="customAccentInput" title="Pick your own custom accent color">
        <span class="custom-accent-dot" style="${isCustomAccent ? `background:${escapeHtml(customHex)}` : ''}"></span>
        <span>${isCustomAccent ? escapeHtml(customHex.toUpperCase()) : 'Custom'}</span>
        <input id="customAccentInput" type="color" value="${escapeHtml(customHex)}" hidden />
      </label>
    `;
    accentEl.querySelectorAll('[data-set-accent]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.accent = btn.dataset.setAccent;
        saveState();
        applyAppearance();
        renderSettings();
      });
    });
    const customAccentInput = document.getElementById('customAccentInput');
    if (customAccentInput) {
      customAccentInput.addEventListener('input', e => {
        state.accent = 'custom';
        state.customAccent = e.target.value;
        applyAppearance();
        const label = customAccentInput.closest('.custom-accent-label');
        const dot = label?.querySelector('.custom-accent-dot');
        const txt = label?.querySelector('span:nth-child(2)');
        if (label) {
          accentEl.querySelectorAll('.accent-swatch').forEach(s => s.classList.remove('active'));
          label.classList.add('active');
        }
        if (dot) dot.style.background = e.target.value;
        if (txt) txt.textContent = e.target.value.toUpperCase();
      });
      customAccentInput.addEventListener('change', e => {
        state.accent = 'custom';
        state.customAccent = e.target.value;
        saveState();
        showToast(`Custom color saved (${e.target.value.toUpperCase()})`);
      });
    }

    const catList = document.getElementById('customCategoriesList');
    const renderCatGroup = (label, cats, type) => `
      <div>
        <div class="cat-group-label">${label}</div>
        <div class="custom-cat-list">
          ${cats.map(c => {
            const isProtected = c.id === 'other_expense' || c.id === 'other_income';
            return `
              <span class="custom-cat-chip">
                <span class="cat-swatch" style="background:${escapeHtml(c.color)}"></span>
                <span>${c.icon} ${escapeHtml(c.name)}</span>
                <button type="button" class="custom-cat-edit" data-edit-cat="${escapeHtml(c.id)}" data-edit-cat-type="${type}" title="Edit ${escapeHtml(c.name)}" aria-label="Edit ${escapeHtml(c.name)}">✎</button>
                ${isProtected ? '' : `<button type="button" class="custom-cat-del" data-del-cat="${escapeHtml(c.id)}" data-del-cat-type="${type}" title="Remove ${escapeHtml(c.name)}" aria-label="Remove ${escapeHtml(c.name)}">×</button>`}
              </span>
            `;
          }).join('')}
        </div>
      </div>
    `;
    catList.innerHTML =
      renderCatGroup('Expense Categories', getExpenseCategories(), 'expense') +
      renderCatGroup('Cash Added Categories', getIncomeCategories(), 'income');

    catList.querySelectorAll('[data-edit-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.editCatType;
        const list = type === 'income' ? state.incomeCategories : state.expenseCategories;
        const cat = list.find(c => c.id === btn.dataset.editCat);
        if (cat) openCatModal(type, cat);
      });
    });

    catList.querySelectorAll('[data-del-cat]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.delCat;
        const type = btn.dataset.delCatType;
        const list = type === 'income' ? state.incomeCategories : state.expenseCategories;
        const cat = list.find(c => c.id === id);
        if (!cat) return;
        const fallback = type === 'income' ? 'other_income' : 'other_expense';
        const usedCount = state.transactions.filter(t => t.category === id).length;
        const msg = usedCount > 0
          ? `Remove "${cat.name}"? ${usedCount} existing ${usedCount === 1 ? 'entry' : 'entries'} will move to "Other". You can restore defaults anytime.`
          : `Remove "${cat.name}" from your category list? You can restore defaults anytime.`;
        openConfirm(`Remove "${cat.name}"?`, msg, () => {
          state.transactions.forEach(t => { if (t.category === id) t.category = fallback; });
          delete state.categoryBudgets[id];
          if (type === 'income') state.incomeCategories = state.incomeCategories.filter(c => c.id !== id);
          else state.expenseCategories = state.expenseCategories.filter(c => c.id !== id);
          if (quickCategoryId === id) quickCategoryId = fallback;
          saveState();
          renderAll();
          showToast(`Removed "${cat.name}"`);
        });
      });
    });

    renderLogoEditor();
    updatePwaUi();
  }

  function updatePwaUi() {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const chip = document.getElementById('pwaStatusChip');
    const guide = document.getElementById('installGuideText');
    const canPrompt = Boolean(deferredInstallPrompt) && !isStandalone;

    document.getElementById('sidebarInstallBtn').classList.toggle('hidden', !canPrompt);
    document.getElementById('headerInstallBtn').classList.toggle('hidden', !canPrompt);
    document.getElementById('settingsInstallBtn').classList.toggle('hidden', !canPrompt);

    if (isStandalone) {
      chip.textContent = 'Installed';
      chip.className = 'status-chip done';
      guide.textContent = 'Batua is installed on your device and works offline. All wallets, IOUs, and entries stay privately in local storage.';
    } else if (canPrompt) {
      chip.textContent = 'Ready to Install';
      chip.className = 'status-chip done';
      guide.textContent = 'Tap below to install Batua onto your home screen for one-tap offline tracking.';
    } else {
      chip.textContent = 'Offline Web App';
      chip.className = 'status-chip due';
    }

    const offlineText = document.getElementById('offlineStatusText');
    if (offlineText) offlineText.textContent = navigator.onLine ? 'Offline Ready' : 'Offline Mode';
  }

  function renderCurrentView() {
    if (activeView === 'today') renderToday();
    else if (activeView === 'wallets') renderWallets();
    else if (activeView === 'ious') renderIous();
    else if (activeView === 'history') renderHistory();
    else if (activeView === 'budgets') renderBudgets();
    else if (activeView === 'analytics') renderAnalytics();
    else if (activeView === 'settings') renderSettings();
  }

  function renderAll() {
    applyAppearance();
    updateCurrencySymbols();
    populateFilterDropdowns();
    updateIouBadges();
    document.getElementById('currentMonthLabel').textContent = formatMonthLabel(selectedYear, selectedMonth);
    document.getElementById('sampleBanner').classList.toggle('hidden', !state.isSampleData);
    renderCurrentView();
    updatePwaUi();
  }

  // MODALS
  function setTxType(type, preferredCat = '') {
    document.getElementById('txType').value = type;
    document.querySelectorAll('[data-tx-type]').forEach(btn => btn.classList.toggle('active', btn.dataset.txType === type));
    populateCategorySelect(document.getElementById('txCategory'), type, preferredCat);
  }

  function openTxModal(existing = null, preferredWalletId = '') {
    const isEdit = Boolean(existing);
    document.getElementById('txModalTitle').textContent = isEdit ? 'Edit Entry' : 'Quick Log Entry';
    document.getElementById('txSubmitBtn').textContent = isEdit ? 'Update' : 'Save Entry';
    document.getElementById('txId').value = isEdit ? existing.id : '';
    clearDraftModalReceipt();
    modalExistingReceiptId = isEdit && existing.receiptId ? existing.receiptId : null;
    modalRemoveExistingReceipt = false;
    if (isEdit) {
      setTxType(existing.type, existing.category);
      populateWalletSelect(document.getElementById('txWallet'), existing.walletId);
      document.getElementById('txAmount').value = existing.amount;
      document.getElementById('txTitle').value = existing.title;
      document.getElementById('txDate').value = existing.date || todayStr();
      document.getElementById('txTime').value = existing.time || nowTimeStr();
      document.getElementById('txNote').value = existing.note || '';
      if (modalExistingReceiptId) {
        getReceiptBlob(modalExistingReceiptId).then(blob => {
          if (blob && modalExistingReceiptId === existing.receiptId) {
            const url = URL.createObjectURL(blob);
            document.getElementById('txReceiptThumb').src = url;
            document.getElementById('txReceiptName').textContent = existing.receiptName || 'Attached receipt';
            document.getElementById('txReceiptPreview').classList.remove('hidden');
          }
        }).catch(() => {});
      }
    } else {
      setTxType('expense');
      populateWalletSelect(document.getElementById('txWallet'), preferredWalletId || state.lastWalletId);
      document.getElementById('txAmount').value = '';
      document.getElementById('txTitle').value = '';
      document.getElementById('txDate').value = todayStr();
      document.getElementById('txTime').value = nowTimeStr();
      document.getElementById('txNote').value = '';
    }
    document.getElementById('txCalcPreview').classList.add('hidden');
    document.getElementById('txModal').classList.remove('hidden');
    setTimeout(() => document.getElementById('txAmount').focus(), 40);
  }

  function closeTxModal() { document.getElementById('txModal').classList.add('hidden'); }

  function renderIconColorPickers(iconContainerId, colorContainerId, iconInputId, colorInputId, icons) {
    const currentIcon = document.getElementById(iconInputId).value;
    const ip = document.getElementById(iconContainerId);
    ip.innerHTML = icons.map(ic => `<button type="button" class="emoji-btn ${ic === currentIcon ? 'active' : ''}" data-pick-ic="${ic}">${ic}</button>`).join('');
    ip.querySelectorAll('[data-pick-ic]').forEach(btn => btn.addEventListener('click', () => {
      document.getElementById(iconInputId).value = btn.dataset.pickIc;
      renderIconColorPickers(iconContainerId, colorContainerId, iconInputId, colorInputId, icons);
    }));

    const currentColor = document.getElementById(colorInputId).value;
    const cp = document.getElementById(colorContainerId);
    cp.innerHTML = PALETTE_COLORS.map(col => `<button type="button" class="color-btn ${col === currentColor ? 'active' : ''}" data-pick-col="${col}" style="background:${col}" aria-label="Color ${col}"></button>`).join('');
    cp.querySelectorAll('[data-pick-col]').forEach(btn => btn.addEventListener('click', () => {
      document.getElementById(colorInputId).value = btn.dataset.pickCol;
      renderIconColorPickers(iconContainerId, colorContainerId, iconInputId, colorInputId, icons);
    }));
  }

  function openWalletModal(existing = null) {
    const isEdit = Boolean(existing);
    document.getElementById('walletModalTitle').textContent = isEdit ? 'Edit Wallet' : 'New Wallet';
    document.getElementById('walletId').value = isEdit ? existing.id : '';
    document.getElementById('walletName').value = isEdit ? existing.name : '';
    document.getElementById('walletStarting').value = isEdit ? (existing.startingBalance || 0) : 0;
    document.getElementById('walletIcon').value = isEdit ? existing.icon : '💵';
    document.getElementById('walletColor').value = isEdit ? existing.color : '#0d9488';
    renderIconColorPickers('walletIconPicker', 'walletColorPicker', 'walletIcon', 'walletColor', WALLET_ICONS);
    document.getElementById('walletModal').classList.remove('hidden');
    setTimeout(() => document.getElementById('walletName').focus(), 40);
  }
  function closeWalletModal() { document.getElementById('walletModal').classList.add('hidden'); }

  function openTransferModal() {
    if (state.wallets.length < 2) {
      showToast('Create at least 2 wallets to transfer cash.');
      return;
    }
    populateWalletSelect(document.getElementById('transferFrom'), state.wallets[0].id);
    populateWalletSelect(document.getElementById('transferTo'), state.wallets[1].id);
    document.getElementById('transferAmount').value = '';
    document.getElementById('transferDate').value = todayStr();
    document.getElementById('transferTime').value = nowTimeStr();
    document.getElementById('transferNote').value = '';
    document.getElementById('transferModal').classList.remove('hidden');
    setTimeout(() => document.getElementById('transferAmount').focus(), 40);
  }
  function closeTransferModal() { document.getElementById('transferModal').classList.add('hidden'); }

  function openIouModal(defaultType = 'borrowed') {
    document.getElementById('iouModalTitle').textContent = defaultType === 'lent' ? 'I Lent Money' : 'I Borrowed Money';
    document.getElementById('iouType').value = defaultType;
    document.querySelectorAll('[data-iou-type]').forEach(b => b.classList.toggle('active', b.dataset.iouType === defaultType));
    document.getElementById('iouPerson').value = '';
    document.getElementById('iouAmount').value = '';
    populateWalletSelect(document.getElementById('iouWallet'), state.lastWalletId);
    document.getElementById('iouUpdateWallet').checked = true;
    document.getElementById('iouDate').value = todayStr();
    document.getElementById('iouTime').value = nowTimeStr();
    document.getElementById('iouNote').value = '';
    document.getElementById('iouModal').classList.remove('hidden');
    setTimeout(() => document.getElementById('iouPerson').focus(), 40);
  }
  function closeIouModal() { document.getElementById('iouModal').classList.add('hidden'); }

  function openCatModal(defaultType = 'expense', existing = null) {
    const isEdit = Boolean(existing);
    document.getElementById('catModalTitle').textContent = isEdit ? 'Edit Category' : 'New Category';
    document.getElementById('catSubmitBtn').textContent = isEdit ? 'Save Changes' : 'Add Category';
    document.getElementById('catId').value = isEdit ? existing.id : '';
    document.getElementById('catType').value = defaultType;
    document.getElementById('catTypeSeg').classList.toggle('hidden', isEdit);
    document.querySelectorAll('[data-cat-type]').forEach(b => b.classList.toggle('active', b.dataset.catType === defaultType));
    document.getElementById('catName').value = isEdit ? existing.name : '';
    document.getElementById('catIcon').value = isEdit ? existing.icon : '🏷️';
    document.getElementById('catColor').value = isEdit ? existing.color : '#0d9488';
    renderIconColorPickers('catIconPicker', 'catColorPicker', 'catIcon', 'catColor', CAT_ICONS);
    document.getElementById('catModal').classList.remove('hidden');
    setTimeout(() => document.getElementById('catName').focus(), 40);
  }
  function closeCatModal() { document.getElementById('catModal').classList.add('hidden'); }

  // Export / Import
  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportCsv() {
    if (!state.transactions.length) { showToast('No entries to export yet.'); return; }
    const headers = ['Date', 'Time', 'Type', 'Wallet', 'Category', 'Title', 'Amount', 'Note'];
    const escCsv = val => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = [...state.transactions].sort(sortByDateTimeDesc).map(t => [
      t.date, t.time || '', t.type, getWallet(t.walletId).name, getCategory(t.category).name,
      t.title, t.type === 'expense' ? -Math.abs(Number(t.amount)) : Math.abs(Number(t.amount)), t.note || ''
    ].map(escCsv).join(','));
    downloadBlob([headers.join(','), ...rows].join('\n'), `batua-expenses-${todayStr()}.csv`, 'text/csv;charset=utf-8');
    showToast('CSV exported');
  }

  function exportJson() {
    downloadBlob(JSON.stringify(state, null, 2), `batua-backup-${todayStr()}.json`, 'application/json');
    showToast('JSON backup saved');
  }

  function importJson(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.transactions)) throw new Error('Invalid');
        state = normalizeState({ ...parsed, isSampleData: false });
        saveState();
        renderAll();
        showToast('Backup restored');
      } catch {
        showToast('Invalid JSON backup file.');
      }
    };
    reader.readAsText(file);
  }

  function triggerInstall() {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    deferredInstallPrompt.userChoice.then(choice => {
      if (choice.outcome === 'accepted') showToast('Installing Batua...');
      deferredInstallPrompt = null;
      updatePwaUi();
    });
  }

  function clearAllData(message = 'This removes all entries, IOUs, transfers, and demo wallets and leaves one clean Cash Pocket wallet.') {
    openConfirm('Start fresh?', message, () => {
      const freshWallet = { id: 'w_pocket', name: 'Cash Pocket', icon: '👛', color: '#0d9488', startingBalance: 0 };
      state = {
        currency: state.currency,
        theme: state.theme,
        accent: state.accent,
        customAccent: state.customAccent,
        brand: normalizeBrand(state.brand),
        animations: state.animations,
        isSampleData: false,
        instantTapSave: state.instantTapSave,
        dailyBudget: 0,
        monthlyBudget: 0,
        budgetCycle: 'monthly',
        budgetStartDay: 1,
        categoryBudgets: {},
        customCategories: [],
        expenseCategories: BASE_EXPENSE_CATEGORIES.map(c => ({ ...c })),
        incomeCategories: BASE_INCOME_CATEGORIES.map(c => ({ ...c })),
        lastWalletId: freshWallet.id,
        wallets: [freshWallet],
        transactions: [],
        transfers: [],
        ious: []
      };
      saveState();
      clearAllReceiptBlobs();
      renderAll();
      showToast('Fresh start ready!');
    });
  }

  function bindEvents() {
    document.querySelectorAll('[data-view]').forEach(btn => btn.addEventListener('click', () => switchView(btn.dataset.view)));
    document.querySelectorAll('[data-goto]').forEach(btn => btn.addEventListener('click', () => switchView(btn.dataset.goto)));

    document.getElementById('prevMonth').addEventListener('click', () => {
      selectedMonth--;
      if (selectedMonth < 0) { selectedMonth = 11; selectedYear--; }
      renderAll();
    });
    document.getElementById('nextMonth').addEventListener('click', () => {
      selectedMonth++;
      if (selectedMonth > 11) { selectedMonth = 0; selectedYear++; }
      renderAll();
    });
    document.getElementById('currentMonthLabel').addEventListener('click', () => {
      const now = new Date();
      selectedYear = now.getFullYear();
      selectedMonth = now.getMonth();
      calendarSelectedDate = todayStr();
      renderAll();
    });

    // Theme mode controls (Light / Dark / System)
    const setThemeMode = mode => {
      state.theme = ['light', 'dark', 'system'].includes(mode) ? mode : 'system';
      saveState();
      applyAppearance();
    };
    document.getElementById('themeToggle').addEventListener('click', () => {
      const order = ['light', 'dark', 'system'];
      const idx = order.indexOf(state.theme);
      const next = order[(idx + 1) % order.length];
      setThemeMode(next);
      showToast(next === 'system' ? `Theme: System (${resolveTheme('system')})` : `Theme: ${next === 'dark' ? 'Dark' : 'Light'}`);
    });
    document.querySelectorAll('[data-theme-mode]').forEach(btn => {
      btn.addEventListener('click', () => setThemeMode(btn.dataset.themeMode));
    });
    if (systemDarkQuery.addEventListener) {
      systemDarkQuery.addEventListener('change', () => {
        if (state.theme === 'system') applyAppearance();
      });
    } else if (systemDarkQuery.addListener) {
      systemDarkQuery.addListener(() => {
        if (state.theme === 'system') applyAppearance();
      });
    }

    document.getElementById('motionToggle').addEventListener('change', e => {
      state.animations = e.target.checked;
      saveState();
      applyAppearance();
      showToast(state.animations ? 'Real-time motion ON' : 'Real-time motion OFF');
    });

    // Permanent Logo — Background Color Only
    document.querySelectorAll('[data-logo-bg]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.logoBg;
        if (val === 'accent' || val === 'theme') {
          state.brand.bgMode = val;
        } else {
          state.brand.bgMode = 'custom';
          state.brand.bgHex = val;
        }
        saveState();
        renderLogoEditor();
      });
    });
    document.getElementById('logoCustomBgInput').addEventListener('input', e => {
      state.brand.bgMode = 'custom';
      state.brand.bgHex = e.target.value;
      renderLogoEditor();
    });
    document.getElementById('logoCustomBgInput').addEventListener('change', e => {
      state.brand.bgMode = 'custom';
      state.brand.bgHex = e.target.value;
      saveState();
      showToast(`Logo background updated (${e.target.value.toUpperCase()})`);
    });
    document.getElementById('resetLogoBtn').addEventListener('click', () => {
      state.brand = defaultBrand();
      saveState();
      renderLogoEditor();
      showToast('Logo background reset');
    });

    ['sidebarInstallBtn', 'headerInstallBtn', 'settingsInstallBtn'].forEach(id => {
      document.getElementById(id).addEventListener('click', triggerInstall);
    });

    // Quick Log calculator & controls
    const quickAmt = document.getElementById('quickAmount');
    const quickPrev = document.getElementById('quickCalcPreview');
    quickAmt.addEventListener('input', () => updateCalcPreview(quickAmt, quickPrev));

    document.getElementById('quickTime').value = nowTimeStr();
    document.getElementById('quickNowBtn').addEventListener('click', () => {
      document.getElementById('quickTime').value = nowTimeStr();
      updateQuickClock();
      showToast('Time set to now');
    });

    document.getElementById('instantSaveToggle').addEventListener('change', e => {
      state.instantTapSave = e.target.checked;
      saveState();
      showToast(state.instantTapSave ? 'Tap-to-save ON: enter amount, tap category' : 'Tap-to-save OFF');
    });

    document.querySelectorAll('[data-quick-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.quickType;
        document.getElementById('quickType').value = type;
        document.querySelectorAll('[data-quick-type]').forEach(b => b.classList.toggle('active', b.dataset.quickType === type));
        quickCategoryId = (type === 'income' ? getIncomeCategories() : getExpenseCategories())[0].id;
        renderQuickFormPickers();
      });
    });

    document.querySelectorAll('[data-quick-add]').forEach(chip => {
      chip.addEventListener('click', () => {
        const add = Number(chip.dataset.quickAdd);
        const currentVal = evalMathExpression(quickAmt.value);
        quickAmt.value = currentVal !== null ? String(currentVal + add) : String(add);
        updateCalcPreview(quickAmt, quickPrev);
        quickAmt.focus();
      });
    });

    document.querySelectorAll('[data-quick-op]').forEach(chip => {
      chip.addEventListener('click', () => {
        const op = chip.dataset.quickOp;
        const cur = quickAmt.value.trim();
        if (!cur) return;
        quickAmt.value = /[+\-*/×÷−]$/.test(cur) ? cur.slice(0, -1) + op : cur + op;
        updateCalcPreview(quickAmt, quickPrev);
        quickAmt.focus();
      });
    });

    document.querySelectorAll('[data-quick-clear]').forEach(chip => {
      chip.addEventListener('click', () => {
        quickAmt.value = '';
        updateCalcPreview(quickAmt, quickPrev);
        quickAmt.focus();
      });
    });

    document.getElementById('quickForm').addEventListener('submit', e => {
      e.preventDefault();
      logQuickEntry(quickCategoryId);
    });

    // Global Quick Log modal
    document.getElementById('addTransactionBtn').addEventListener('click', () => openTxModal());
    document.getElementById('fabAddBtn').addEventListener('click', () => openTxModal());
    document.getElementById('txCloseBtn').addEventListener('click', closeTxModal);
    document.getElementById('txCancelBtn').addEventListener('click', closeTxModal);
    document.getElementById('txModal').addEventListener('click', e => { if (e.target.id === 'txModal') closeTxModal(); });
    document.querySelectorAll('[data-tx-type]').forEach(btn => btn.addEventListener('click', () => setTxType(btn.dataset.txType)));

    const txAmt = document.getElementById('txAmount');
    const txPrev = document.getElementById('txCalcPreview');
    txAmt.addEventListener('input', () => updateCalcPreview(txAmt, txPrev));
    document.querySelectorAll('[data-modal-add]').forEach(chip => {
      chip.addEventListener('click', () => {
        const cur = evalMathExpression(txAmt.value);
        txAmt.value = String((cur || 0) + Number(chip.dataset.modalAdd));
        updateCalcPreview(txAmt, txPrev);
        txAmt.focus();
      });
    });

    // Receipt attachment handlers (Quick Log + Modal + Viewer)
    document.getElementById('quickReceiptInput').addEventListener('change', async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const blob = await compressImageFile(file);
        if (draftQuickReceipt?.url) URL.revokeObjectURL(draftQuickReceipt.url);
        const url = URL.createObjectURL(blob);
        draftQuickReceipt = { blob, name: file.name || 'receipt.jpg', url };
        document.getElementById('quickReceiptThumb').src = url;
        document.getElementById('quickReceiptName').textContent = `${file.name} (${Math.round(blob.size / 1024)} KB)`;
        document.getElementById('quickReceiptPreview').classList.remove('hidden');
      } catch {
        showToast('Could not attach image. Try a JPG or PNG.');
      }
    });
    document.getElementById('quickReceiptClearBtn').addEventListener('click', clearDraftQuickReceipt);

    document.getElementById('txReceiptInput').addEventListener('change', async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const blob = await compressImageFile(file);
        if (draftModalReceipt?.url) URL.revokeObjectURL(draftModalReceipt.url);
        const url = URL.createObjectURL(blob);
        draftModalReceipt = { blob, name: file.name || 'receipt.jpg', url };
        modalRemoveExistingReceipt = false;
        document.getElementById('txReceiptThumb').src = url;
        document.getElementById('txReceiptName').textContent = `${file.name} (${Math.round(blob.size / 1024)} KB)`;
        document.getElementById('txReceiptPreview').classList.remove('hidden');
      } catch {
        showToast('Could not attach image. Try a JPG or PNG.');
      }
    });
    document.getElementById('txReceiptClearBtn').addEventListener('click', () => {
      clearDraftModalReceipt();
      if (modalExistingReceiptId) modalRemoveExistingReceipt = true;
    });

    document.getElementById('receiptViewerCloseBtn').addEventListener('click', closeReceiptViewer);
    document.getElementById('receiptViewerModal').addEventListener('click', e => {
      if (e.target.id === 'receiptViewerModal') closeReceiptViewer();
    });

    document.getElementById('txForm').addEventListener('submit', async e => {
      e.preventDefault();
      const id = document.getElementById('txId').value;
      const type = document.getElementById('txType').value;
      const amount = evalMathExpression(txAmt.value);
      const walletId = document.getElementById('txWallet').value;
      const category = document.getElementById('txCategory').value;
      const date = document.getElementById('txDate').value || todayStr();
      const time = document.getElementById('txTime').value || nowTimeStr();
      const title = document.getElementById('txTitle').value.trim() || getCategory(category).name;
      const note = document.getElementById('txNote').value.trim();

      if (amount === null || amount <= 0) {
        txAmt.focus();
        showToast('Enter a valid amount');
        return;
      }

      let receiptFields = {};
      if (draftModalReceipt) {
        const newReceiptId = uid('rcp');
        try {
          await saveReceiptBlob(newReceiptId, draftModalReceipt.blob);
          if (modalExistingReceiptId) deleteReceiptBlob(modalExistingReceiptId);
          receiptFields = { receiptId: newReceiptId, receiptName: draftModalReceipt.name };
        } catch {
          showToast('Could not store receipt locally.');
        }
      } else if (modalRemoveExistingReceipt && modalExistingReceiptId) {
        deleteReceiptBlob(modalExistingReceiptId);
        receiptFields = { receiptId: null, receiptName: '' };
      }

      state.lastWalletId = walletId;
      if (id) {
        const idx = state.transactions.findIndex(t => t.id === id);
        if (idx !== -1) {
          state.transactions[idx] = { ...state.transactions[idx], type, amount, walletId, category, date, time, title, note, ...receiptFields };
          showToast('Entry updated');
        }
      } else {
        state.transactions.push({ id: uid('tx'), type, amount, walletId, category, date, time, title, note, ...(receiptFields.receiptId ? receiptFields : {}) });
        showToast(`${type === 'income' ? 'Added' : 'Logged'} ${formatMoney(amount)} at ${formatTime12h(time)}`);
      }
      clearDraftModalReceipt();
      saveState();
      closeTxModal();
      renderAll();
    });

    // Wallet & Transfer modals
    document.getElementById('addWalletBtn').addEventListener('click', () => openWalletModal());
    document.getElementById('walletCloseBtn').addEventListener('click', closeWalletModal);
    document.getElementById('walletCancelBtn').addEventListener('click', closeWalletModal);
    document.getElementById('walletModal').addEventListener('click', e => { if (e.target.id === 'walletModal') closeWalletModal(); });
    document.getElementById('walletForm').addEventListener('submit', e => {
      e.preventDefault();
      const id = document.getElementById('walletId').value;
      const name = document.getElementById('walletName').value.trim();
      const startingBalance = Number(document.getElementById('walletStarting').value) || 0;
      const icon = document.getElementById('walletIcon').value || '💵';
      const color = document.getElementById('walletColor').value || '#0d9488';
      if (!name) return;
      if (id) {
        const w = state.wallets.find(x => x.id === id);
        if (w) { w.name = name; w.startingBalance = startingBalance; w.icon = icon; w.color = color; showToast('Wallet updated'); }
      } else {
        const newW = { id: uid('w'), name, startingBalance, icon, color };
        state.wallets.push(newW);
        state.lastWalletId = newW.id;
        showToast(`Created "${name}"`);
      }
      saveState();
      closeWalletModal();
      renderAll();
    });

    document.getElementById('openTransferBtn').addEventListener('click', openTransferModal);
    document.getElementById('transferCloseBtn').addEventListener('click', closeTransferModal);
    document.getElementById('transferCancelBtn').addEventListener('click', closeTransferModal);
    document.getElementById('transferModal').addEventListener('click', e => { if (e.target.id === 'transferModal') closeTransferModal(); });
    document.getElementById('transferForm').addEventListener('submit', e => {
      e.preventDefault();
      const fromWalletId = document.getElementById('transferFrom').value;
      const toWalletId = document.getElementById('transferTo').value;
      const amount = Number(document.getElementById('transferAmount').value);
      const date = document.getElementById('transferDate').value || todayStr();
      const time = document.getElementById('transferTime').value || nowTimeStr();
      const note = document.getElementById('transferNote').value.trim();
      if (fromWalletId === toWalletId) { showToast('Choose two different wallets.'); return; }
      if (!amount || amount <= 0) return;
      state.transfers.push({ id: uid('tr'), fromWalletId, toWalletId, amount, date, time, note });
      saveState();
      closeTransferModal();
      renderAll();
      showToast(`Moved ${formatMoney(amount)}`);
    });

    // Borrow / Lent modal & filters
    document.getElementById('addBorrowedBtn').addEventListener('click', () => openIouModal('borrowed'));
    document.getElementById('addLentBtn').addEventListener('click', () => openIouModal('lent'));
    document.getElementById('iouCloseBtn').addEventListener('click', closeIouModal);
    document.getElementById('iouCancelBtn').addEventListener('click', closeIouModal);
    document.getElementById('iouModal').addEventListener('click', e => { if (e.target.id === 'iouModal') closeIouModal(); });
    document.querySelectorAll('[data-iou-type]').forEach(btn => btn.addEventListener('click', () => {
      document.getElementById('iouType').value = btn.dataset.iouType;
      document.getElementById('iouModalTitle').textContent = btn.dataset.iouType === 'lent' ? 'I Lent Money' : 'I Borrowed Money';
      document.querySelectorAll('[data-iou-type]').forEach(b => b.classList.toggle('active', b.dataset.iouType === btn.dataset.iouType));
    }));
    document.querySelectorAll('[data-iou-filter]').forEach(btn => btn.addEventListener('click', () => {
      iouFilter = btn.dataset.iouFilter;
      renderIous();
    }));
    document.getElementById('iouForm').addEventListener('submit', e => {
      e.preventDefault();
      const type = document.getElementById('iouType').value;
      const person = document.getElementById('iouPerson').value.trim();
      const amount = Number(document.getElementById('iouAmount').value);
      const walletId = document.getElementById('iouWallet').value;
      const updateWallet = document.getElementById('iouUpdateWallet').checked;
      const date = document.getElementById('iouDate').value || todayStr();
      const time = document.getElementById('iouTime').value || nowTimeStr();
      const note = document.getElementById('iouNote').value.trim();
      if (!person || !amount || amount <= 0) return;
      state.ious.push({ id: uid('iou'), type, person, amount, walletId, updateWallet, date, time, note, settled: false, settledAt: null });
      saveState();
      closeIouModal();
      renderAll();
      showToast(type === 'lent' ? `Logged: lent ${formatMoney(amount)} to ${person}` : `Logged: borrowed ${formatMoney(amount)} from ${person}`);
    });

    // Category manager modal & restore defaults
    document.getElementById('addCustomCatBtn').addEventListener('click', () => openCatModal('expense'));
    document.getElementById('resetCatsBtn').addEventListener('click', () => {
      openConfirm('Restore default categories?', 'Any removed default presets (like Hostel / Mess, Canteen, Printouts) will be added back. Your custom categories and entries stay untouched.', () => {
        for (const def of BASE_EXPENSE_CATEGORIES) {
          if (!state.expenseCategories.some(c => c.id === def.id)) state.expenseCategories.push({ ...def });
        }
        for (const def of BASE_INCOME_CATEGORIES) {
          if (!state.incomeCategories.some(c => c.id === def.id)) state.incomeCategories.push({ ...def });
        }
        saveState();
        renderAll();
        showToast('Default categories restored');
      });
    });
    document.getElementById('catCloseBtn').addEventListener('click', closeCatModal);
    document.getElementById('catCancelBtn').addEventListener('click', closeCatModal);
    document.getElementById('catModal').addEventListener('click', e => { if (e.target.id === 'catModal') closeCatModal(); });
    document.querySelectorAll('[data-cat-type]').forEach(btn => btn.addEventListener('click', () => {
      document.getElementById('catType').value = btn.dataset.catType;
      document.querySelectorAll('[data-cat-type]').forEach(b => b.classList.toggle('active', b.dataset.catType === btn.dataset.catType));
    }));
    document.getElementById('catForm').addEventListener('submit', e => {
      e.preventDefault();
      const id = document.getElementById('catId').value;
      const type = document.getElementById('catType').value;
      const name = document.getElementById('catName').value.trim();
      const icon = document.getElementById('catIcon').value || '🏷️';
      const color = document.getElementById('catColor').value || '#0d9488';
      if (!name) return;
      const targetList = type === 'income' ? state.incomeCategories : state.expenseCategories;
      if (id) {
        const existing = targetList.find(c => c.id === id);
        if (existing) {
          existing.name = name;
          existing.icon = icon;
          existing.color = color;
          showToast(`Updated "${name}"`);
        }
      } else {
        const newCat = { id: uid('cat'), type, name, icon, color };
        targetList.push(newCat);
        if (type === document.getElementById('quickType').value) quickCategoryId = newCat.id;
        showToast(`Added "${name}"`);
      }
      saveState();
      closeCatModal();
      renderAll();
    });

    // History list/calendar toggle & filters
    document.querySelectorAll('[data-history-mode]').forEach(btn => btn.addEventListener('click', () => {
      historyMode = btn.dataset.historyMode;
      renderHistory();
    }));
    ['txSearch', 'txTypeFilter', 'txWalletFilter', 'txCategoryFilter', 'txSortFilter'].forEach(id => {
      document.getElementById(id).addEventListener(id === 'txSearch' ? 'input' : 'change', renderHistory);
    });
    document.getElementById('clearFiltersBtn').addEventListener('click', () => {
      document.getElementById('txSearch').value = '';
      document.getElementById('txTypeFilter').value = 'all';
      document.getElementById('txWalletFilter').value = 'all';
      document.getElementById('txCategoryFilter').value = 'all';
      document.getElementById('txSortFilter').value = 'date-desc';
      renderHistory();
    });

    // Budgets
    document.getElementById('dailyBudgetForm').addEventListener('submit', e => {
      e.preventDefault();
      state.dailyBudget = Math.max(0, Number(document.getElementById('dailyBudgetInput').value) || 0);
      saveState();
      renderAll();
      showToast('Daily limit saved');
    });
    document.getElementById('budgetCycleSelect').addEventListener('change', e => {
      state.budgetCycle = e.target.value;
      saveState();
      switchView('budgets');
    });
    document.getElementById('budgetStartDayInput').addEventListener('change', e => {
      state.budgetStartDay = Math.min(28, Math.max(1, Number(e.target.value) || 1));
      saveState();
      renderBudgets();
    });
    document.getElementById('totalBudgetForm').addEventListener('submit', e => {
      e.preventDefault();
      state.monthlyBudget = Math.max(0, Number(document.getElementById('totalBudgetInput').value) || 0);
      saveState();
      renderAll();
      showToast('Cycle budget saved');
    });

    // Settings
    document.getElementById('currencySelect').addEventListener('change', e => {
      state.currency = e.target.value;
      saveState();
      renderAll();
      showToast(`Currency set to ${state.currency}`);
    });
    document.getElementById('exportCsvBtn').addEventListener('click', exportCsv);
    document.getElementById('footerExportBtn').addEventListener('click', exportCsv);
    document.getElementById('exportJsonBtn').addEventListener('click', exportJson);
    document.getElementById('importJsonInput').addEventListener('change', e => {
      const file = e.target.files?.[0];
      if (file) importJson(file);
      e.target.value = '';
    });
    document.getElementById('loadSampleBtn').addEventListener('click', () => {
      openConfirm('Load sample data?', 'Replaces current entries, wallets, and IOUs with demo student cash data.', () => {
        const { theme, currency, accent } = state;
        state = buildSampleData();
        state.theme = theme;
        state.currency = currency;
        state.accent = accent;
        saveState();
        renderAll();
        showToast('Sample data loaded');
      });
    });
    document.getElementById('clearSampleBtn').addEventListener('click', () => clearAllData('Remove demo data and start tracking your own cash wallets?'));
    document.getElementById('clearAllBtn').addEventListener('click', () => clearAllData());

    document.getElementById('confirmCancelBtn').addEventListener('click', closeConfirm);
    document.getElementById('confirmOkBtn').addEventListener('click', () => {
      const fn = pendingConfirmAction;
      closeConfirm();
      if (fn) fn();
    });
    document.getElementById('confirmModal').addEventListener('click', e => { if (e.target.id === 'confirmModal') closeConfirm(); });

    // Keyboard shortcuts
    document.addEventListener('keydown', e => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';
      if (e.key === 'Escape') {
        closeTxModal(); closeWalletModal(); closeTransferModal(); closeIouModal(); closeCatModal(); closeReceiptViewer(); closeConfirm();
        return;
      }
      if (isTyping) return;
      if (e.key.toLowerCase() === 'n') { e.preventDefault(); openTxModal(); }
      else if (e.key === '/') { e.preventDefault(); switchView('history'); setTimeout(() => document.getElementById('txSearch').focus(), 40); }
    });

    window.addEventListener('online', updatePwaUi);
    window.addEventListener('offline', updatePwaUi);
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      deferredInstallPrompt = e;
      updatePwaUi();
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      updatePwaUi();
      showToast('Batua installed!');
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(err => console.warn('SW skipped:', err));
    }
  }

  // Init
  bindEvents();
  updateQuickClock();
  setInterval(updateQuickClock, 30000);
  renderAll();
  registerServiceWorker();

  if (new URLSearchParams(location.search).get('quick') === '1') {
    setTimeout(() => document.getElementById('quickAmount')?.focus(), 120);
  }
})();
