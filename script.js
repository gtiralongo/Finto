// ===== DOM ELEMENTS =====
const balance = document.getElementById('balance');
const money_plus = document.getElementById('money-plus');
const money_minus = document.getElementById('money-minus');
const savingsRate = document.getElementById('savings-rate');
const incomeCount = document.getElementById('income-count');
const expenseCount = document.getElementById('expense-count');
const savingsLabel = document.getElementById('savings-label');

const list = document.getElementById('list');                 // History list
const recentList = document.getElementById('recent-list');   // Dashboard mini list
const emptyMsg = document.getElementById('empty-msg');

const navItems = document.querySelectorAll('.nav-item, .mobile-nav-item, .mobile-nav-center, .btn-link');
const viewSections = document.querySelectorAll('.view-section');
const viewTitle = document.getElementById('view-title');
const headerSubtitle = document.getElementById('header-subtitle');

const filterYear = document.getElementById('filter-year');
const filterMonth = document.getElementById('filter-month');
const dashboardFilters = document.getElementById('dashboard-filters');

const incomeForm = document.getElementById('income-form');
const expenseForm = document.getElementById('expense-form');
const incomeList = document.getElementById('income-list');
const expenseList = document.getElementById('expense-list');

const searchInput = document.getElementById('search-input');
const savingsSearchInput = document.getElementById('savings-search-input');

// ===== STATE =====
var transactions = JSON.parse(localStorage.getItem('transactions')) || [];
var savings = JSON.parse(localStorage.getItem('savings')) || [];
var closedTrades = JSON.parse(localStorage.getItem('closedTrades')) || [];
var platforms = JSON.parse(localStorage.getItem('platforms')) || [
  { id: 1, name: 'Efectivo', initialBalance: 0 },
  { id: 2, name: 'Mercado Pago', initialBalance: 0 },
  { id: 3, name: 'Banco', initialBalance: 0 }
];
var amortizations = JSON.parse(localStorage.getItem('amortizations')) || [];
var coupons = JSON.parse(localStorage.getItem('coupons')) || [];
var cauciones = JSON.parse(localStorage.getItem('cauciones')) || [];
var archivedPlatforms = JSON.parse(localStorage.getItem('archivedPlatforms')) || [];
var descriptionCatalog = (function () {
  try {
    const parsed = JSON.parse(localStorage.getItem('descriptionCatalog') || 'null');
    if (parsed && typeof parsed === 'object') {
      return {
        expense: Array.isArray(parsed.expense) ? parsed.expense : [],
        income: Array.isArray(parsed.income) ? parsed.income : [],
        hidden: Array.isArray(parsed.hidden) ? parsed.hidden : []
      };
    }
  } catch (e) {}
  return { expense: [], income: [], hidden: [] };
})();
let currentPrices = JSON.parse(localStorage.getItem('latest_prices')) || {};

async function refreshMarketPrices() {
  if (typeof fetchAllMarketPrices !== 'function') return;
  try {
    const cryptoSymbols = [...new Set(
      savings.filter(s => s.category === 'crypto-ars').map(s => s.asset)
    )];
    const argentinaTickers = [...new Set(
      savings.filter(s => ['acciones', 'cedears'].includes(s.category)).map(s => `BCBA:${s.asset}`)
    )];
    const bondTickers = [...new Set(
      savings.filter(s => ['bonos', 'on', 'letras'].includes(s.category)).map(s => `BCBA:${s.asset}`)
    )];
    const prices = await fetchAllMarketPrices(cryptoSymbols, argentinaTickers, bondTickers);
    currentPrices = prices;
    localStorage.setItem('latest_prices', JSON.stringify(prices));
  } catch (e) {
    console.warn('Error fetching market prices:', e);
  }
  if (document.getElementById('savings-view')?.style.display !== 'none') {
    updateSavingsUI();
  }
}
let currentFilter = 'all';
let currentSearchQuery = '';
let transactionsFilterPlatform = '';
let savingsSearchQuery = '';
let tradesSearchQuery = '';
let savingsFilterPlatform = '';
let savingsFilterCategory = '';
let platformViewMode = localStorage.getItem('platformViewMode') || 'cards';
let platformSortColumn = localStorage.getItem('platformSortColumn') || 'name';
let platformSortDirection = parseInt(localStorage.getItem('platformSortDirection')) || 1;

// Chart Instances
let monthlyChartInstance = null;
let salaryDonutChartInstance = null;
let dashSalaryDonutChartInstance = null;
let topDescExpenseChartInstance = null;
let topPlatExpenseChartInstance = null;
let historyChartMode = 'expense';

// ===== HELPERS =====
function fmt(amount) {
  const formatted = Math.abs(amount).toLocaleString('es-AR', { minimumFractionDigits: 2 });
  return amount < 0 ? `-$${formatted}` : `$${formatted}`;
}

function fmtDate(dateStr) {
  if (!dateStr) return '---';
  // Handle DD/MM/YYYY
  if (dateStr.includes('/')) {
    const parts = dateStr.split('/');
    if (parts.length === 3) {
      if (parts[0].length === 4) return new Date(parts.join('-') + 'T12:00:00').toLocaleDateString('es-AR');
      return new Date(parts[2], parts[1] - 1, parts[0]).toLocaleDateString('es-AR');
    }
  }
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('es-AR');
}

function parseCSVNumber(val) {
  if (!val) return 0;
  // Remove currency symbols and non-numeric except , and .
  let clean = val.replace(/[^\d,.-]/g, '');

  // Detect if it uses comma as decimal: e.g. "1.234,56" or "1234,56"
  if (clean.includes(',') && (!clean.includes('.') || clean.indexOf('.') < clean.indexOf(','))) {
    clean = clean.replace(/\./g, '').replace(',', '.');
  } else {
    // Standard format/plain dots e.g. "1,234.56" or "1234.56"
    clean = clean.replace(/,/g, '');
  }
  return parseFloat(clean) || 0;
}

function generateID() {
  return Math.floor(Math.random() * 100000000);
}

function animateButtonLoading(btn, successText, originalHTML, callback) {
  if (!btn) return;
  btn.disabled = true;
  btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;animation:spin 1s linear infinite;"><circle cx="12" cy="12" r="10" stroke-opacity="0.25"/><path d="M12 2a10 10 0 0 1 10 10"/></svg> Procesando...';
  
  setTimeout(() => {
    callback();
    btn.innerText = `✓ ${successText}`;
    setTimeout(() => {
      btn.innerHTML = originalHTML;
      btn.disabled = false;
    }, 2000);
  }, 600);
}

// ===== NAVIGATION =====
const viewTitles = {
  'dashboard': ['Panel', 'Resumen financiero'],
  'transactions-form': ['Movimientos', 'Registrar ingresos y gastos'],
  'history': ['Historial', 'Todos los movimientos'],
  'savings': ['Ahorros', 'Gestión de activos y capital'],
  'platforms': ['Cuentas', 'Mis cuentas y balances']
};

navItems.forEach(item => {
  item.addEventListener('click', (e) => {
    e.preventDefault();
    const view = item.getAttribute('data-view');
    if (!view) return;
    switchView(view);
  });
});

function switchView(view) {
  // Update active nav
  navItems.forEach(nav => nav.classList.remove('active'));
  document.querySelectorAll(`[data-view="${view}"]`).forEach(nav => nav.classList.add('active'));

  // Switch sections
  viewSections.forEach(section => section.style.display = 'none');
  const targetView = document.getElementById(`${view}-view`);
  if (targetView) targetView.style.display = 'block';

  // Update title
  const titles = viewTitles[view] || [view, ''];
  viewTitle.innerText = titles[0];
  if (headerSubtitle) headerSubtitle.innerText = titles[1];

  // Toggle dashboard filters
  if (dashboardFilters) {
    dashboardFilters.style.display = view === 'dashboard' ? 'flex' : 'none';
  }

  if (view === 'dashboard') {
    populateYearFilter();
    updateDashboard();
    initDashboardSalaryMini();
  }

  if (view === 'transactions-form') {
    updateFormSideStats();
  }

  if (view === 'savings') {
    updateSavingsUI();
    refreshMarketPrices();
  }

  if (view === 'platforms') {
    updatePlatformsUI();
  }
}

// ===== FORM TABS =====
// User Menu Toggle
const userMenuToggle = document.getElementById('user-menu-toggle');
const userDropdown = document.getElementById('user-dropdown');
const logoutBtnMobile = document.getElementById('logout-btn-mobile');

if (userMenuToggle && userDropdown) {
  userMenuToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    userDropdown.classList.toggle('show');
  });

  document.addEventListener('click', () => {
    userDropdown.classList.remove('show');
  });
}

if (logoutBtnMobile) {
  logoutBtnMobile.addEventListener('click', () => auth.signOut());
}

// Sync Mobile Filters
const mobileYearFilter = document.getElementById('filter-year-mobile');
const mobileMonthFilter = document.getElementById('filter-month-mobile');
const desktopYearFilter = document.getElementById('filter-year');
const desktopMonthFilter = document.getElementById('filter-month');

if (mobileYearFilter && desktopYearFilter) {
  mobileYearFilter.addEventListener('change', (e) => {
    desktopYearFilter.value = e.target.value;
    updateDashboard();
  });
}

if (mobileMonthFilter && desktopMonthFilter) {
  mobileMonthFilter.addEventListener('change', (e) => {
    desktopMonthFilter.value = e.target.value;
    updateDashboard();
  });
}

// Sync Desktop to Mobile (optional, but good for consistency)
if (desktopYearFilter && mobileYearFilter) {
  desktopYearFilter.addEventListener('change', () => {
    mobileYearFilter.value = desktopYearFilter.value;
  });
}
if (desktopMonthFilter && mobileMonthFilter) {
  desktopMonthFilter.addEventListener('change', () => {
    mobileMonthFilter.value = desktopMonthFilter.value;
  });
}

// Tabs Logic (Restored)
const formTabs = document.querySelectorAll('.form-tab');
formTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    formTabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');

    const tabName = tab.getAttribute('data-tab');
    document.getElementById('expense-panel').style.display = tabName === 'expense' ? 'grid' : 'none';
    document.getElementById('income-panel').style.display = tabName === 'income' ? 'grid' : 'none';
    const transferPanel = document.getElementById('transfer-panel');
    if (transferPanel) transferPanel.style.display = tabName === 'transfer' ? 'grid' : 'none';
    const investmentPanel = document.getElementById('investment-panel');
    if (investmentPanel) investmentPanel.style.display = tabName === 'investment' ? 'grid' : 'none';
    const accountPanel = document.getElementById('account-panel');
    if (accountPanel) accountPanel.style.display = tabName === 'account' ? 'grid' : 'none';

    // Refresh gastos por plataforma when switching to Gasto tab
    if (tabName === 'expense') {
      setTimeout(() => {
        const now = new Date();
        const thisMonth = now.getMonth();
        const thisYear = now.getFullYear();
        const sorted = [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date));
        const allExpenses = sorted.filter(t => t.amount < 0 && !t.isTransfer && !t.isInvestment);
        const expMonth = allExpenses.filter(t => {
          const d = new Date(t.date + 'T00:00:00');
          return d.getMonth() === thisMonth && d.getFullYear() === thisYear;
        });
        updateSpendByPlatformChartForm(expMonth);
      }, 50);
    }
  });
});

// Internal Tabs (Investments)
const internalTabs = document.querySelectorAll('[data-tab-internal]');
internalTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    internalTabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');

    const panelName = tab.getAttribute('data-tab-internal');
    document.getElementById('portfolio-panel').style.display = panelName === 'portfolio' ? 'block' : 'none';
    document.getElementById('trades-panel').style.display = panelName === 'trades' ? 'block' : 'none';
    document.getElementById('payments-panel').style.display = panelName === 'payments' ? 'block' : 'none';

    // Ensure data is refreshed on tab switch
  if (typeof updateSavingsUI === 'function') updateSavingsUI();
  if (panelName === 'portfolio') refreshMarketPrices();
  if (panelName === 'payments') renderPaymentsList();
  });
});

// ===== FILTER HELPERS =====
function getDashboardFilteredTransactions() {
  return transactions.filter(t => {
    const tDate = new Date(t.date + 'T00:00:00');
    const tYear = tDate.getFullYear().toString();
    const tMonth = (tDate.getMonth() + 1).toString().padStart(2, '0');
    const yearMatch = filterYear.value === 'all' || tYear === filterYear.value;
    const monthMatch = filterMonth.value === 'all' || tMonth === filterMonth.value;
    return yearMatch && monthMatch;
  });
}

function getDashboardFilteredSavings() {
  return savings.filter(s => {
    const sDate = new Date(s.date + 'T00:00:00');
    const sYear = sDate.getFullYear().toString();
    const sMonth = (sDate.getMonth() + 1).toString().padStart(2, '0');
    const yearMatch = filterYear.value === 'all' || sYear === filterYear.value;
    const monthMatch = filterMonth.value === 'all' || sMonth === filterMonth.value;
    return yearMatch && monthMatch;
  });
}

function getDashboardFilteredTrades() {
  return closedTrades.filter(t => {
    const tDate = new Date(t.date + 'T00:00:00');
    const tYear = tDate.getFullYear().toString();
    const tMonth = (tDate.getMonth() + 1).toString().padStart(2, '0');
    const yearMatch = filterYear.value === 'all' || tYear === filterYear.value;
    const monthMatch = filterMonth.value === 'all' || tMonth === filterMonth.value;
    return yearMatch && monthMatch;
  });
}

function populateYearFilter() {
  const allDates = [
    ...transactions.map(t => t.date),
    ...savings.map(s => s.date),
    ...closedTrades.map(t => t.date)
  ].filter(d => d);
  const years = [...new Set(allDates.map(d => new Date(d + 'T00:00:00').getFullYear()))].sort((a, b) => b - a);

  const filterYear = document.getElementById('filter-year');
  const filterYearMobile = document.getElementById('filter-year-mobile');

  if (filterYear) {
    const currentSelection = filterYear.value;
    filterYear.innerHTML = '<option value="all">Todos los años</option>';
    years.forEach(year => {
      const option = document.createElement('option');
      option.value = year;
      option.textContent = year;
      filterYear.appendChild(option);
    });
    if (years.includes(parseInt(currentSelection))) filterYear.value = currentSelection;
  }

  if (filterYearMobile) {
    const currentSelection = filterYearMobile.value;
    filterYearMobile.innerHTML = '<option value="all">Año: Todos</option>';
    years.forEach(year => {
      const option = document.createElement('option');
      option.value = year;
      option.textContent = year;
      filterYearMobile.appendChild(option);
    });
    if (years.includes(parseInt(currentSelection))) filterYearMobile.value = currentSelection;
  }
}


// ===== KPI UPDATE =====
function updateKPIs(displayTransactions, displaySavings, displayTrades) {
  // Available Cash (Transactions) - ALWAYS use all transactions to show REAL TOTAL
  const initialARS = platforms.reduce((acc, p) => acc + (parseFloat(p.initialBalance) || 0), 0);
  const initialUSD = platforms.reduce((acc, p) => acc + (parseFloat(p.initialBalanceUSD) || 0), 0);

  const allTransactionsARS = transactions.filter(t => (t.currency || 'ARS') === 'ARS');
  const allTransactionsUSD = transactions.filter(t => (t.currency || 'ARS') === 'USD');

  const totalARS = initialARS + allTransactionsARS.reduce((acc, t) => acc + t.amount, 0);
  const totalUSD = initialUSD + allTransactionsUSD.reduce((acc, t) => acc + t.amount, 0);

  // For generic Income/Expense KPIs, we use FILTERED transactions (of the selected period)
  const transactionsARS = displayTransactions.filter(t => (t.currency || 'ARS') === 'ARS');
  const incomeARS = transactionsARS.filter(t => t.amount > 0 && !t.isTransfer && !t.isInvestment).reduce((acc, t) => acc + t.amount, 0);
  const expenseARS = Math.abs(transactionsARS.filter(t => t.amount < 0 && !t.isTransfer && !t.isInvestment).reduce((acc, t) => acc + t.amount, 0));

  balance.innerText = fmt(totalARS);
  balance.style.color = totalARS >= 0 ? 'var(--income-light)' : 'var(--expense-light)';

  const balanceUsdEl = document.getElementById('balance-usd');
  const balanceUsdContainer = document.getElementById('balance-usd-container');
  if (balanceUsdEl && balanceUsdContainer) {
    if (totalUSD !== 0) {
      balanceUsdEl.innerText = `$${totalUSD.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`;
      balanceUsdContainer.style.display = 'flex';
    } else {
      balanceUsdContainer.style.display = 'none';
    }
  }

  money_plus.innerText = '+' + fmt(incomeARS);
  money_minus.innerText = '-' + fmt(expenseARS);

  if (incomeCount) incomeCount.innerText = `${transactionsARS.filter(t => t.amount > 0 && !t.isTransfer && !t.isInvestment).length} mov. ARS`;
  if (expenseCount) expenseCount.innerText = `${transactionsARS.filter(t => t.amount < 0 && !t.isTransfer && !t.isInvestment).length} mov. ARS`;

  // USD income/expense for dashboard hero
  const transactionsUSD = displayTransactions.filter(t => (t.currency || 'ARS') === 'USD');
  const incomeUSD = transactionsUSD.filter(t => t.amount > 0 && !t.isTransfer && !t.isInvestment).reduce((acc, t) => acc + t.amount, 0);
  const expenseUSD = Math.abs(transactionsUSD.filter(t => t.amount < 0 && !t.isTransfer && !t.isInvestment).reduce((acc, t) => acc + t.amount, 0));
  const dashIncomeUsd = document.getElementById('dash-income-usd');
  const dashExpenseUsd = document.getElementById('dash-expense-usd');
  if (dashIncomeUsd) {
    dashIncomeUsd.innerText = incomeUSD > 0 ? `U$D +${incomeUSD.toLocaleString('es-AR', { minimumFractionDigits: 2 })}` : '';
    dashIncomeUsd.style.color = incomeUSD > 0 ? 'var(--income-light)' : 'var(--text-muted)';
  }
  if (dashExpenseUsd) {
    dashExpenseUsd.innerText = expenseUSD > 0 ? `U$D ${expenseUSD.toLocaleString('es-AR', { minimumFractionDigits: 2 })}` : '';
    dashExpenseUsd.style.color = expenseUSD > 0 ? 'var(--expense-light)' : 'var(--text-muted)';
  }

  const fmtSav = (val, symbol) => `${symbol}${val.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`;

  // ── Portfolio Market Value & Return per Currency ──
  const rate = currentPrices?.arsUsdRate || 1;
  const mkByCur = {};
  const costByCur = {};
  (displaySavings || savings).forEach(s => {
    const cur = (s.currency || 'ARS').toUpperCase();
    const cost = parseFloat(s.price) || 0;
    costByCur[cur] = (costByCur[cur] || 0) + cost;
    const cat = s.category || '';
    const mult = (typeof UNIT_MULTIPLIER !== 'undefined' && UNIT_MULTIPLIER[cat]) || 1;
    const raw = typeof getPrice === 'function' ? getPrice(s.asset, cat, currentPrices) : null;
    let curPrice = raw;
    if (raw != null && cur === 'USD' && ['bonos','on','letras'].includes(cat) && rate > 0) {
      curPrice = raw / rate;
    }
    if (curPrice != null) {
      mkByCur[cur] = (mkByCur[cur] || 0) + s.quantity * curPrice * mult;
    } else {
      mkByCur[cur] = (mkByCur[cur] || 0) + cost;
    }
  });
  // ARS
  const costArs = costByCur['ARS'] || 0;
  const mkArs = mkByCur['ARS'] || 0;
  const retArs = costArs > 0 ? ((mkArs - costArs) / costArs) * 100 : 0;
  const mkArsEl = document.getElementById('savings-ars-market-val');
  const costArsEl = document.getElementById('savings-ars-cost');
  const retArsEl = document.getElementById('savings-ars-return');
  if (mkArsEl) mkArsEl.innerText = mkArs > 0 ? fmtSav(mkArs, '$') : '$0,00';
  if (costArsEl) {
    costArsEl.innerText = `Invertido: ${fmtSav(costArs, '$')}`;
    costArsEl.style.display = costArs > 0 ? 'block' : 'none';
  }
  if (retArsEl) {
    if (costArs > 0) {
      retArsEl.innerText = `Retorno: ${retArs >= 0 ? '+' : ''}${retArs.toFixed(2)}%`;
      retArsEl.style.color = retArs >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
      retArsEl.style.display = 'block';
    } else {
      retArsEl.style.display = 'none';
    }
  }
  // USD
  const costUsd = (costByCur['USD'] || 0) + (costByCur['USDT'] || 0);
  const mkUsd = (mkByCur['USD'] || 0) + (mkByCur['USDT'] || 0);
  const retUsd = costUsd > 0 ? ((mkUsd - costUsd) / costUsd) * 100 : 0;
  const mkUsdEl = document.getElementById('savings-usd-market-val');
  const costUsdEl = document.getElementById('savings-usd-cost');
  const retUsdEl = document.getElementById('savings-usd-return');
  if (mkUsdEl) mkUsdEl.innerText = mkUsd > 0 ? fmtSav(mkUsd, 'U$D ') : 'U$D 0,00';
  if (costUsdEl) {
    costUsdEl.innerText = `Invertido: ${fmtSav(costUsd, 'U$D ')}`;
    costUsdEl.style.display = costUsd > 0 ? 'block' : 'none';
  }
  if (retUsdEl) {
    if (costUsd > 0) {
      retUsdEl.innerText = `Retorno: ${retUsd >= 0 ? '+' : ''}${retUsd.toFixed(2)}%`;
      retUsdEl.style.color = retUsd >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
      retUsdEl.style.display = 'block';
    } else {
      retUsdEl.style.display = 'none';
    }
  }

  // ── Realized P&L (Dashboard KPIs) ──
  const tradesARS = (displayTrades || []).filter(t => (t.currency || 'ARS') === 'ARS');
  const pnlARS = tradesARS.reduce((acc, t) => acc + (t.pnl || 0), 0);
  const costARS = tradesARS.reduce((acc, t) => acc + (t.costBasis || 0), 0);
  const pnlPctARS = costARS > 0 ? (pnlARS / costARS) * 100 : 0;
  const pnlArsEl = document.getElementById('pnl-realized-ars');
  const pnlPctArsEl = document.getElementById('pnl-percent-ars');
  if (pnlArsEl) {
    pnlArsEl.innerText = fmt(pnlARS);
    pnlArsEl.style.color = pnlARS >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
  }
  if (pnlPctArsEl) {
    pnlPctArsEl.innerText = `${pnlPctARS >= 0 ? '+' : ''}${pnlPctARS.toFixed(2)}% pnl`;
    pnlPctArsEl.style.color = pnlPctARS >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
  }
  const tradesUSD = (displayTrades || []).filter(t => (t.currency || 'ARS') === 'USD' || (t.currency || 'ARS') === 'USDT');
  const pnlUSD = tradesUSD.reduce((acc, t) => acc + (t.pnl || 0), 0);
  const costUSD = tradesUSD.reduce((acc, t) => acc + (t.costBasis || 0), 0);
  const pnlPctUSD = costUSD > 0 ? (pnlUSD / costUSD) * 100 : 0;
  const pnlUsdEl = document.getElementById('pnl-realized-usd');
  const pnlPctUsdEl = document.getElementById('pnl-percent-usd');
  if (pnlUsdEl) {
    pnlUsdEl.innerText = `U$D ${pnlUSD.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`;
    pnlUsdEl.style.color = pnlUSD >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
  }
  if (pnlPctUsdEl) {
    pnlPctUsdEl.innerText = `${pnlPctUSD >= 0 ? '+' : ''}${pnlPctUSD.toFixed(2)}% pnl`;
    pnlPctUsdEl.style.color = pnlPctUSD >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
  }

  // ── Dashboard Hero Portfolio cards + Rendimiento ──
  const dashPortArs = document.getElementById('dash-portfolio-ars');
  const dashPortArsCost = document.getElementById('dash-portfolio-ars-cost');
  const dashPortArsRet = document.getElementById('dash-portfolio-ars-return');
  const dashPortUsd = document.getElementById('dash-portfolio-usd');
  const dashPortUsdCost = document.getElementById('dash-portfolio-usd-cost');
  const dashPortUsdRet = document.getElementById('dash-portfolio-usd-return');

  if (dashPortArs) dashPortArs.innerText = mkArs > 0 ? fmtSav(mkArs, '$') : '$0,00';
  if (dashPortArsCost) {
    dashPortArsCost.innerText = `Invertido: ${fmtSav(costArs, '$')}`;
    dashPortArsCost.style.display = costArs > 0 ? 'inline' : 'none';
  }
  if (dashPortArsRet) {
    if (costArs > 0) {
      dashPortArsRet.innerText = `Retorno: ${retArs >= 0 ? '+' : ''}${retArs.toFixed(2)}%`;
      dashPortArsRet.style.color = retArs >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
      dashPortArsRet.style.display = 'inline';
    } else {
      dashPortArsRet.style.display = 'none';
    }
  }

  if (dashPortUsd) dashPortUsd.innerText = mkUsd > 0 ? fmtSav(mkUsd, 'U$D ') : 'U$D 0,00';
  if (dashPortUsdCost) {
    dashPortUsdCost.innerText = `Invertido: ${fmtSav(costUsd, 'U$D ')}`;
    dashPortUsdCost.style.display = costUsd > 0 ? 'inline' : 'none';
  }
  if (dashPortUsdRet) {
    if (costUsd > 0) {
      dashPortUsdRet.innerText = `Retorno: ${retUsd >= 0 ? '+' : ''}${retUsd.toFixed(2)}%`;
      dashPortUsdRet.style.color = retUsd >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
      dashPortUsdRet.style.display = 'inline';
    } else {
      dashPortUsdRet.style.display = 'none';
    }
  }
}

// ===== CHARTS =====
let balanceEvolutionChartInstance = null;
let dashSavingsChartInstance = null;
let dashSavingsQtyChartInstance = null;
let pnlByAssetChartInstance = null;

function updateCharts(displayTransactions, displaySavings) {
  const monthlyCanvas = document.getElementById('monthlyChart');
  const dashSavingsCanvas = document.getElementById('dashSavingsChart');
  const dashSavingsQtyCanvas = document.getElementById('dashSavingsQtyChart');

  if (!monthlyCanvas) return;
  const palette = ['#7c3aed', '#10b981', '#f43f5e', '#f59e0b', '#06b6d4', '#ec4899', '#8b5cf6', '#14b8a6'];

  // Monthly Bar Chart
  const monthlyData = {};
  displayTransactions.forEach(t => {
    if (t.isTransfer || t.isInvestment) return;
    const month = t.date.substring(0, 7);
    if (!monthlyData[month]) monthlyData[month] = { income: 0, expense: 0 };
    if (t.amount > 0) monthlyData[month].income += t.amount;
    else monthlyData[month].expense += Math.abs(t.amount);
  });

  const sortedMonths = Object.keys(monthlyData).sort();
  const monthLabels = sortedMonths.map(m => {
    const [year, month] = m.split('-');
    return new Date(year, month - 1).toLocaleString('es-ES', {
      month: 'short',
      year: filterYear.value === 'all' ? '2-digit' : undefined
    });
  });

  if (monthlyChartInstance) monthlyChartInstance.destroy();
  if (sortedMonths.length > 0) {
    monthlyChartInstance = new Chart(monthlyCanvas, {
      type: 'bar',
      data: {
        labels: monthLabels,
        datasets: [
          {
            label: 'Ingresos',
            data: sortedMonths.map(m => monthlyData[m].income),
            backgroundColor: 'rgba(16, 185, 129, 0.8)',
            borderRadius: 8,
            borderSkipped: false
          },
          {
            label: 'Gastos',
            data: sortedMonths.map(m => monthlyData[m].expense),
            backgroundColor: 'rgba(244, 63, 94, 0.8)',
            borderRadius: 8,
            borderSkipped: false
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(6,9,20,0.95)',
            titleColor: '#f1f5f9',
            bodyColor: '#94a3b8',
            padding: 14,
            cornerRadius: 12,
            displayColors: true,
            callbacks: {
              label: (ctx) => ` ${ctx.dataset.label}: $${ctx.parsed.y.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
            }
          }
        },
        scales: {
          x: {
            ticks: { color: '#64748b', font: { size: 11, family: 'Inter' } },
            grid: { display: false },
            border: { display: false }
          },
          y: {
            beginAtZero: true,
            ticks: {
              color: '#64748b',
              font: { size: 10, family: 'Inter' },
              callback: (v) => '$' + v.toLocaleString('es-AR', { maximumFractionDigits: 0 })
            },
            grid: { color: 'rgba(255,255,255,0.04)', drawBorder: false },
            border: { display: false }
          }
        },
        interaction: { intersect: false, mode: 'index' },
        datasets: { bar: { maxBarThickness: 36, categoryPercentage: 0.6, barPercentage: 0.85 } }
      }
    });
  }

  // ── Rendimiento por Activo (% ganancia no realizada) ──
  if (dashSavingsCanvas) {
    const rate = currentPrices?.arsUsdRate || 1;
    const assetAgg = {};
    (displaySavings || savings).forEach(s => {
      const cost = parseFloat(s.price) || 0;
      const cat = s.category || '';
      const mult = (typeof UNIT_MULTIPLIER !== 'undefined' && UNIT_MULTIPLIER[cat]) || 1;
      const cur = (s.currency || 'ARS').toUpperCase();
      const raw = typeof getPrice === 'function' ? getPrice(s.asset, cat, currentPrices) : null;
      let curPrice = raw;
      if (raw != null && cur === 'USD' && ['bonos','on','letras'].includes(cat) && rate > 0) {
        curPrice = raw / rate;
      }
      if (!assetAgg[s.asset]) assetAgg[s.asset] = { cost: 0, mktVal: 0 };
      assetAgg[s.asset].cost += cost;
      if (curPrice != null) {
        assetAgg[s.asset].mktVal += s.quantity * curPrice * mult;
      } else {
        assetAgg[s.asset].mktVal += cost;
      }
    });

    if (dashSavingsChartInstance) dashSavingsChartInstance.destroy();

    const entries = Object.entries(assetAgg).map(([asset, d]) => ({
      asset,
      val: d.mktVal - d.cost,
      pct: d.cost > 0 ? ((d.mktVal - d.cost) / d.cost) * 100 : 0
    })).filter(e => e.val !== 0);
    const labels = entries.map(e => `${e.asset} (${e.pct >= 0 ? '+' : ''}${e.pct.toFixed(1)}%)`);
    const values = entries.map(e => Math.abs(e.val));
    const barColors = entries.map(e => e.val >= 0 ? 'rgba(16, 185, 129, 0.8)' : 'rgba(244, 63, 94, 0.8)');

    if (labels.length > 0) {
      dashSavingsChartInstance = new Chart(dashSavingsCanvas, {
        type: 'doughnut',
        data: {
          labels,
          datasets: [{
            data: values,
            backgroundColor: barColors,
            borderWidth: 0,
            hoverOffset: 4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: 'rgba(6,9,20,0.95)',
              callbacks: {
                label: (ctx) => ` ${ctx.label}`
              }
            }
          },
          cutout: '72%'
        }
      });
    }
  }

  // Portfolio Distribution by Asset Type (%)
  if (dashSavingsQtyCanvas) {
    const categoryNames = {
      'crypto-ars': 'Crypto (ARS)',
      'acciones': 'Acciones',
      'bonos': 'Bonos',
      'fondos': 'Fondos',
      'crypto-global': 'Crypto Global'
    };

    const categoryData = {};
    (displaySavings || savings).forEach(s => {
      const val = parseFloat(s.price) || 0;
      categoryData[s.category] = (categoryData[s.category] || 0) + val;
    });

    const labels = Object.keys(categoryData).map(c => categoryNames[c] || c);
    const values = Object.values(categoryData);
    const total = values.reduce((a, b) => a + b, 0);
    const percentages = total > 0 ? values.map(v => ((v / total) * 100).toFixed(1)) : values.map(() => '0');

    if (dashSavingsQtyChartInstance) dashSavingsQtyChartInstance.destroy();

    if (labels.length > 0) {
      dashSavingsQtyChartInstance = new Chart(dashSavingsQtyCanvas, {
        type: 'doughnut',
        data: {
          labels: labels,
          datasets: [{
            data: percentages,
            backgroundColor: palette,
            borderWidth: 0,
            hoverOffset: 4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: 'rgba(6,9,20,0.95)',
              callbacks: {
                label: (ctx) => ` ${ctx.label}: ${ctx.parsed}%`
              }
            }
          },
          cutout: '72%'
        }
      });
    }
  }
}

// ===== GASTOS POR PLATAFORMA CHART =====
const spendByPlatformChart = { instance: null };
const spendByPlatformChartForm = { instance: null };

function computeSpendByPlatform(displayTransactions) {
  // Filtrar solo gastos ARS, sin transferencias ni inversiones
  const expenses = displayTransactions.filter(t => {
    const isExpense = t.amount < 0 && !t.isTransfer && !t.isInvestment;
    const currency = (t.currency || 'ARS').toUpperCase();
    return isExpense && currency === 'ARS';
  });

  const spendByPlatform = {};
  expenses.forEach(t => {
    const platform = t.platform || 'Sin plataforma';
    const amt = Math.abs(t.amount);
    spendByPlatform[platform] = (spendByPlatform[platform] || 0) + amt;
  });

  // Personal Pay KPI - case-insensitive match
  const personalPayKey = Object.keys(spendByPlatform).find(k => k.toLowerCase().replace(/\s+/g,'') === 'personalpay') || 'Personal Pay';
  const personalPaySpent = spendByPlatform[personalPayKey] || 0;
  const personalPayTarget = 300000;
  const personalPayPercent = Math.min(100, Math.max(0, (personalPaySpent / personalPayTarget) * 100));

  const entries = Object.entries(spendByPlatform).sort((a,b) => b[1] - a[1]);
  const labels = entries.map(e => e[0]);
  const values = entries.map(e => e[1]);

  return { spendByPlatform, personalPayKey, personalPaySpent, personalPayPercent, labels, values };
}

function renderSpendByPlatformChart(canvas, chartObj, data, personalPayKey, personalPaySpent, personalPayPercent, spentElId, progressBarId, progressTextId) {
  if (!canvas) return;
  if (typeof Chart === 'undefined') return;

  try {
    // Update Personal Pay KPI
    const spentEl = document.getElementById(spentElId);
    const progressBar = document.getElementById(progressBarId);
    const progressText = document.getElementById(progressTextId);
    if (spentEl) spentEl.innerText = fmt(personalPaySpent);
    if (progressBar) {
      progressBar.style.width = personalPayPercent + '%';
      progressBar.style.background = personalPayPercent >= 100 ? 'var(--expense-light)' : personalPayPercent >= 80 ? 'var(--savings)' : 'var(--income-light)';
    }
    if (progressText) progressText.innerText = personalPayPercent.toFixed(1) + '%';

    if (data.labels.length === 0) {
      if (chartObj.instance) { chartObj.instance.destroy(); chartObj.instance = null; }
      return;
    }

    // Check if canvas is visible (has size)
    if (canvas.offsetWidth === 0 || canvas.offsetHeight === 0) {
      return; // Canvas not visible yet (collapsible closed), skip render
    }

    if (chartObj.instance) chartObj.instance.destroy();

    chartObj.instance = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: data.labels,
        datasets: [{
          label: 'Gastos ARS',
          data: data.values,
          backgroundColor: data.labels.map(l => l === personalPayKey ? 'rgba(244, 63, 94, 0.9)' : 'rgba(124, 58, 237, 0.8)'),
          borderRadius: 6,
          borderSkipped: false
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(6,9,20,0.95)',
            titleColor: '#f1f5f9',
            bodyColor: '#94a3b8',
            padding: 12,
            callbacks: {
              label: (ctx) => ` ${ctx.dataset.label}: $${ctx.parsed.y.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
            }
          }
        },
        scales: {
          x: {
            ticks: { color: '#64748b', font: { size: 10, family: 'Inter' } },
            grid: { display: false },
            border: { display: false }
          },
          y: {
            beginAtZero: true,
            ticks: {
              color: '#64748b',
              font: { size: 9, family: 'Inter' },
              callback: (v) => '$' + v.toLocaleString('es-AR', { maximumFractionDigits: 0 })
            },
            grid: { color: 'rgba(255,255,255,0.04)', drawBorder: false },
            border: { display: false }
          }
        },
        datasets: { bar: { maxBarThickness: 36, categoryPercentage: 0.8, barPercentage: 0.9 } }
      }
    });
  } catch (e) {
    console.warn('Error rendering spend by platform chart:', e);
  }
}

function updateSpendByPlatformChart(displayTransactions) {
  const canvas = document.getElementById('spendByPlatformChart');
  if (!canvas) return;
  const data = computeSpendByPlatform(displayTransactions);
  renderSpendByPlatformChart(canvas, spendByPlatformChart, data, data.personalPayKey, data.personalPaySpent, data.personalPayPercent,
    'personal-pay-spent', 'personal-pay-progress-bar', 'personal-pay-progress-text');
}

function updateSpendByPlatformChartForm(displayTransactions) {
  const canvas = document.getElementById('spendByPlatformChartForm');
  if (!canvas) return;
  const data = computeSpendByPlatform(displayTransactions);
  renderSpendByPlatformChart(canvas, spendByPlatformChartForm, data, data.personalPayKey, data.personalPaySpent, data.personalPayPercent,
    'personal-pay-spent-form', 'personal-pay-progress-bar-form', 'personal-pay-progress-text-form');
}

// ===== P&L POR ACTIVO CHART =====

function updatePnLByAssetChart(displayTrades) {
  const canvas = document.getElementById('pnlByAssetChart');
  if (!canvas) return;
  if (pnlByAssetChartInstance) pnlByAssetChartInstance.destroy();

  const trades = displayTrades || [];
  if (trades.length === 0) {
    if (pnlByAssetChartInstance) pnlByAssetChartInstance.destroy();
    return;
  }

  const pnlByAsset = {};
  trades.forEach(t => {
    const asset = t.asset || 'S/T';
    pnlByAsset[asset] = (pnlByAsset[asset] || 0) + (t.pnl || 0);
  });

  let entries = Object.entries(pnlByAsset).sort((a, b) => a[1] - b[1]);
  const labels = entries.map(e => e[0]);
  const values = entries.map(e => e[1]);

  pnlByAssetChartInstance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: values.map(v => v >= 0 ? 'rgba(16, 185, 129, 0.8)' : 'rgba(244, 63, 94, 0.8)'),
        borderRadius: 4,
        borderSkipped: false
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(6,9,20,0.95)',
          padding: 14,
          cornerRadius: 12,
          callbacks: {
            label: (ctx) => ` $${ctx.parsed.x.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
          }
        }
      },
      scales: {
        x: {
          ticks: {
            color: '#64748b',
            font: { size: 10, family: 'Inter' },
            callback: (v) => '$' + v.toLocaleString('es-AR', { maximumFractionDigits: 0 })
          },
          grid: { color: 'rgba(255,255,255,0.04)', drawBorder: false },
          border: { display: false }
        },
        y: {
          ticks: { color: '#94a3b8', font: { size: 11, family: 'Inter' } },
          grid: { display: false },
          border: { display: false }
        }
      },
      datasets: { bar: { maxBarThickness: 24 } }
    }
  });
}

// ===== BALANCE EVOLUTION CHART =====
function updateBalanceEvolutionChart(displayTransactions) {
  const canvas = document.getElementById('balanceEvolutionChart');
  if (!canvas) return;

  // Determine date range based on filters
  let startDate = null;
  let endDate = null;

  if (filterYear.value !== 'all') {
    const year = parseInt(filterYear.value);
    if (filterMonth.value !== 'all') {
      const month = parseInt(filterMonth.value) - 1;
      startDate = new Date(year, month, 1, 0, 0, 0);
      endDate = new Date(year, month + 1, 0, 23, 59, 59);
    } else {
      startDate = new Date(year, 0, 1, 0, 0, 0);
      endDate = new Date(year, 11, 31, 23, 59, 59);
    }
  } else if (filterMonth.value !== 'all') {
    const month = parseInt(filterMonth.value) - 1;
    const year = new Date().getFullYear();
    startDate = new Date(year, month, 1, 0, 0, 0);
    endDate = new Date(year, month + 1, 0, 23, 59, 59);
  } else {
    // No filter: use all transactions
    startDate = new Date('2000-01-01');
    endDate = new Date();
  }

  // Filter transactions within date range
  const history = transactions
    .filter(t => {
      const tDate = new Date(t.date + 'T00:00:00');
      return tDate >= startDate && tDate <= endDate;
    })
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  if (history.length === 0) {
    if (balanceEvolutionChartInstance) balanceEvolutionChartInstance.destroy();
    return;
  }

  // Build evolution data
  const evolution = {};
  let runningBalance = 0;
  history.forEach(t => {
    runningBalance += t.amount;
    evolution[t.date] = runningBalance;
  });

  const labels = Object.keys(evolution);
  const data = Object.values(evolution);

  if (balanceEvolutionChartInstance) balanceEvolutionChartInstance.destroy();
  if (labels.length > 0) {
    balanceEvolutionChartInstance = new Chart(canvas, {
      type: 'line',
      data: {
        labels: labels.map(d => fmtDate(d)),
        datasets: [{
          label: 'Evolución de Saldo',
          data: data,
          borderColor: '#8b5cf6',
          backgroundColor: 'rgba(139, 92, 246, 0.1)',
          fill: true,
          tension: 0.4,
          pointRadius: 0,
          pointHitRadius: 10,
          borderWidth: 3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: {
          padding: {
            left: 0,
            right: 0,
            top: 10,
            bottom: 0
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(6,9,20,0.95)',
            titleColor: '#f1f5f9',
            bodyColor: '#94a3b8',
            padding: 12,
            cornerRadius: 10,
            callbacks: {
              label: (ctx) => ` Saldo: $${ctx.parsed.y.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
            }
          }
        },
        scales: {
          x: {
            display: false,
            grid: { display: false }
          },
          y: {
            ticks: {
              color: '#64748b',
              font: { size: 10 },
              callback: (v) => '$' + v.toLocaleString('es-AR', { maximumFractionDigits: 0 })
            },
            grid: { color: 'rgba(255,255,255,0.04)' },
            border: { display: false }
          }
        }
      }
    });
  }
}


// ===== SAVINGS LOGIC =====
const saveForm = document.getElementById('savings-form');
const saveAsset = document.getElementById('savings-asset');
const savePlatform = document.getElementById('savings-platform-select');
const saveQuantity = document.getElementById('savings-quantity');
const saveAmount = document.getElementById('savings-amount');
const saveDate = document.getElementById('savings-date');
const savePriceDisplay = document.getElementById('savings-price-display');
const saveTableBody = document.querySelector('tbody'); // We'll find it by context if multiple
let savingsAssetChartInstance = null;
let savingsQtyChartInstance = null;
let savingsAssetDonutInstance = null;
let selectedSavingsIds = [];

if (saveQuantity && saveAmount) {
  [saveQuantity, saveAmount].forEach(input => {
    input.addEventListener('input', () => {
      const q = parseFloat(saveQuantity.value) || 0;
      const a = parseFloat(saveAmount.value) || 0;
      const p = q > 0 ? a / q : 0;
      savePriceDisplay.value = fmt(p);
    });
  });
}

// FCI search
const saveCategory = document.getElementById('savings-category');
const btnSearchFci = document.getElementById('btn-search-fci');
const fciResults = document.getElementById('fci-search-results');
let allFciData = null;

function toggleFciSearchBtn() {
  if (btnSearchFci) {
    btnSearchFci.style.display = saveCategory?.value === 'fondos' ? 'inline-block' : 'none';
  }
  if (fciResults) fciResults.style.display = 'none';
}

if (saveCategory) {
  saveCategory.addEventListener('change', toggleFciSearchBtn);
}

if (btnSearchFci) {
  btnSearchFci.addEventListener('click', async () => {
    if (!fciResults) return;
    fciResults.innerHTML = '<div style="padding:8px;color:var(--text-muted);font-size:0.8rem;text-align:center;">Cargando...</div>';
    fciResults.style.display = 'block';
    try {
      if (!allFciData) {
        if (typeof fetchAllFci === 'function') {
          allFciData = await fetchAllFci();
        }
      }
      if (!allFciData || allFciData.length === 0) {
        fciResults.innerHTML = '<div style="padding:8px;color:var(--expense-light);font-size:0.8rem;text-align:center;">Sin datos disponibles</div>';
        return;
      }
      const names = allFciData.map(f => f.fondo).filter(Boolean);
      renderFciResults(names, '');
    } catch (e) {
      fciResults.innerHTML = '<div style="padding:8px;color:var(--expense-light);font-size:0.8rem;text-align:center;">Error al obtener datos</div>';
    }
  });
}

function renderFciResults(names, filter) {
  if (!fciResults) return;
  const q = filter.toLowerCase().trim();
  const filtered = q ? names.filter(n => n.toLowerCase().includes(q)) : names;

  // Build filter bar only once
  if (!fciResults.querySelector('#fci-filter-input')) {
    const bar = document.createElement('div');
    bar.style.cssText = 'padding:4px 0;border-bottom:1px solid var(--border);margin-bottom:4px;';
    bar.innerHTML = '<input type="text" id="fci-filter-input" placeholder="Filtrar fondos..." style="width:100%;padding:6px 8px;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--bg);color:var(--text);font-size:0.8rem;box-sizing:border-box;">';
    fciResults.prepend(bar);
    bar.querySelector('#fci-filter-input').addEventListener('input', (e) => {
      renderFciResults(names, e.target.value);
    });
    bar.querySelector('#fci-filter-input').focus();
  }

  // Build results list
  const listContainer = document.createElement('div');
  listContainer.className = 'fci-list';
  if (filtered.length === 0) {
    listContainer.innerHTML = '<div style="padding:8px;color:var(--text-muted);font-size:0.8rem;text-align:center;">Sin resultados</div>';
  } else {
    const max = 80;
    const list = filtered.slice(0, max);
    for (const name of list) {
      const display = name.length > 60 ? name.substring(0, 57) + '...' : name;
      const el = document.createElement('div');
      el.className = 'fci-result-item';
      el.dataset.name = name;
      el.textContent = display;
      el.style.cssText = 'padding:6px 8px;cursor:pointer;border-radius:4px;font-size:0.8rem;color:var(--text);';
      el.addEventListener('click', () => {
        if (saveAsset) saveAsset.value = el.dataset.name;
        fciResults.style.display = 'none';
      });
      el.addEventListener('mouseenter', () => el.style.background = 'rgba(255,255,255,0.05)');
      el.addEventListener('mouseleave', () => el.style.background = 'transparent');
      listContainer.appendChild(el);
    }
    if (filtered.length > max) {
      const more = document.createElement('div');
      more.style.cssText = 'padding:6px 8px;font-size:0.7rem;color:var(--text-muted);text-align:center;';
      more.textContent = `... y ${filtered.length - max} más`;
      listContainer.appendChild(more);
    }
  }

  // Replace old list
  const oldList = fciResults.querySelector('.fci-list');
  if (oldList) oldList.remove();
  fciResults.appendChild(listContainer);
}

// Also toggle on page load
toggleFciSearchBtn();

// ── Edit form FCI search ──
const editCategory = document.getElementById('edit-savings-category');
const btnEditSearchFci = document.getElementById('btn-edit-search-fci');
const editFciResults = document.getElementById('edit-fci-search-results');

function toggleEditFciSearchBtn() {
  if (btnEditSearchFci) {
    btnEditSearchFci.style.display = editCategory?.value === 'fondos' ? 'inline-block' : 'none';
  }
  if (editFciResults) editFciResults.style.display = 'none';
}

if (editCategory) {
  editCategory.addEventListener('change', toggleEditFciSearchBtn);
}

if (btnEditSearchFci) {
  btnEditSearchFci.addEventListener('click', async () => {
    if (!editFciResults) return;
    editFciResults.innerHTML = '<div style="padding:8px;color:var(--text-muted);font-size:0.8rem;text-align:center;">Cargando...</div>';
    editFciResults.style.display = 'block';
    try {
      if (!allFciData) {
        if (typeof fetchAllFci === 'function') {
          allFciData = await fetchAllFci();
        }
      }
      if (!allFciData || allFciData.length === 0) {
        editFciResults.innerHTML = '<div style="padding:8px;color:var(--expense-light);font-size:0.8rem;text-align:center;">Sin datos disponibles</div>';
        return;
      }
      const names = allFciData.map(f => f.fondo).filter(Boolean);
      renderEditFciResults(names, '');
    } catch (e) {
      editFciResults.innerHTML = '<div style="padding:8px;color:var(--expense-light);font-size:0.8rem;text-align:center;">Error al obtener datos</div>';
    }
  });
}

function renderEditFciResults(names, filter) {
  if (!editFciResults) return;
  const q = filter.toLowerCase().trim();
  const filtered = q ? names.filter(n => n.toLowerCase().includes(q)) : names;

  if (!editFciResults.querySelector('#edit-fci-filter-input')) {
    const bar = document.createElement('div');
    bar.style.cssText = 'padding:4px 0;border-bottom:1px solid var(--border);margin-bottom:4px;';
    bar.innerHTML = '<input type="text" id="edit-fci-filter-input" placeholder="Filtrar fondos..." style="width:100%;padding:6px 8px;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--bg);color:var(--text);font-size:0.8rem;box-sizing:border-box;">';
    editFciResults.prepend(bar);
    bar.querySelector('#edit-fci-filter-input').addEventListener('input', (e) => {
      renderEditFciResults(names, e.target.value);
    });
    bar.querySelector('#edit-fci-filter-input').focus();
  }

  const listContainer = document.createElement('div');
  listContainer.className = 'edit-fci-list';
  if (filtered.length === 0) {
    listContainer.innerHTML = '<div style="padding:8px;color:var(--text-muted);font-size:0.8rem;text-align:center;">Sin resultados</div>';
  } else {
    const max = 80;
    const list = filtered.slice(0, max);
    for (const name of list) {
      const display = name.length > 60 ? name.substring(0, 57) + '...' : name;
      const el = document.createElement('div');
      el.className = 'edit-fci-result-item';
      el.dataset.name = name;
      el.textContent = display;
      el.style.cssText = 'padding:6px 8px;cursor:pointer;border-radius:4px;font-size:0.8rem;color:var(--text);';
      el.addEventListener('click', () => {
        const editAsset = document.getElementById('edit-savings-asset');
        if (editAsset) editAsset.value = el.dataset.name;
        editFciResults.style.display = 'none';
      });
      el.addEventListener('mouseenter', () => el.style.background = 'rgba(255,255,255,0.05)');
      el.addEventListener('mouseleave', () => el.style.background = 'transparent');
      listContainer.appendChild(el);
    }
    if (filtered.length > max) {
      const more = document.createElement('div');
      more.style.cssText = 'padding:6px 8px;font-size:0.7rem;color:var(--text-muted);text-align:center;';
      more.textContent = `... y ${filtered.length - max} más`;
      listContainer.appendChild(more);
    }
  }

  const oldList = editFciResults.querySelector('.edit-fci-list');
  if (oldList) oldList.remove();
  editFciResults.appendChild(listContainer);
}

// Patch openEditModal to toggle search btn after setting category
const origOpenEditModal = openEditModal;
openEditModal = function(id) {
  origOpenEditModal(id);
  // Use a small delay to let the DOM update
  setTimeout(toggleEditFciSearchBtn, 0);
};

// Sale Modal Preview Logic
const saleQtyInput = document.getElementById('sale-savings-quantity');
const saleAmountInput = document.getElementById('sale-savings-amount');
const saleCurrencySelect = document.getElementById('sale-savings-currency');
const pnlPreview = document.getElementById('pnl-preview');
const pnlAmountDisplay = document.getElementById('pnl-amount-display');
const pnlPercentDisplay = document.getElementById('pnl-percent-display');

function updateSalePNL() {
  const id = parseInt(document.getElementById('sale-savings-id').value);
  const item = savings.find(s => s.id === id);
  if (!item) return;

  const sellQty = parseFloat(saleQtyInput.value) || 0;
  const sellAmount = parseFloat(saleAmountInput.value) || 0;

  if (sellQty > 0 && sellAmount > 0) {
    const costBasisPerUnit = item.price / item.quantity;
    const costOfSoldPortion = costBasisPerUnit * sellQty;
    const pnl = sellAmount - costOfSoldPortion;
    const pnlPercent = (pnl / costOfSoldPortion) * 100;

    pnlPreview.style.display = 'block';
    pnlAmountDisplay.innerText = fmt(pnl);
    pnlPercentDisplay.innerText = (pnl >= 0 ? '+' : '') + pnlPercent.toFixed(2) + '%';

    const color = pnl >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
    pnlAmountDisplay.style.color = color;
    pnlPercentDisplay.style.color = color;
    pnlPreview.style.borderColor = pnl >= 0 ? 'var(--income)' : 'var(--expense)';
    pnlPreview.style.background = pnl >= 0 ? 'rgba(16, 185, 129, 0.1)' : 'rgba(244, 63, 94, 0.1)';
  } else {
    pnlPreview.style.display = 'none';
  }
}

if (saleQtyInput && saleAmountInput) {
  [saleQtyInput, saleAmountInput].forEach(input => {
    input.addEventListener('input', updateSalePNL);
  });
}

if (saveForm) {
  saveForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = parseFloat(saveQuantity.value) || 0;
    const a = parseFloat(saveAmount.value) || 0;
    const p = q > 0 ? a / q : 0;

    const btn = saveForm.querySelector('.btn-submit');
    const originalText = btn.innerHTML;
    
    animateButtonLoading(btn, 'Inversión registrada', originalText, () => {
      const item = {
        id: generateID(),
        asset: saveAsset.value.toUpperCase(),
        platform: document.getElementById('savings-platform-select').value,
        category: document.getElementById('savings-category').value,
        quantity: q,
        price: a, // now stores Total Amount
        currency: document.getElementById('savings-currency').value || 'ARS',
        date: saveDate.value
      };
      savings.push(item);

      // Create expense transaction to deduct from available balance
      const expenseTransaction = {
        id: generateID(),
        text: `Inversión en ${saveAsset.value.toUpperCase()}`,
        amount: -a, // Negative amount for expense
        date: saveDate.value,
        platform: document.getElementById('savings-platform-select').value,
        currency: document.getElementById('savings-currency').value || 'ARS',
        isInvestment: true
      };
      transactions.push(expenseTransaction);

      updateLocalStorage();
      saveForm.reset();
      saveDate.valueAsDate = new Date();
      savePriceDisplay.value = '$0,00';
      updateSavingsUI();
      updateDashboard();
      updatePlatformsUI();
    });
  });
}

// ===== Transactions Tab Investment & Account Form Handlers =====
const savingsFormTrans = document.getElementById('savings-form-in-transactions');
if (savingsFormTrans) {
  const savingsAssetTrans = document.getElementById('savings-asset-trans');
  const savingsQuantityTrans = document.getElementById('savings-quantity-trans');
  const savingsAmountTrans = document.getElementById('savings-amount-trans');
  const savingsPriceDisplayTrans = document.getElementById('savings-price-display-trans');
  // Auto calculate price display
  [savingsQuantityTrans, savingsAmountTrans].forEach(input => {
    if (input) input.addEventListener('input', () => {
      const q = parseFloat(savingsQuantityTrans?.value) || 0;
      const a = parseFloat(savingsAmountTrans?.value) || 0;
      const p = q > 0 ? a / q : 0;
      if (savingsPriceDisplayTrans) savingsPriceDisplayTrans.value = fmt(p);
    });
  });

  savingsFormTrans.addEventListener('submit', (e) => {
    e.preventDefault();
    const asset = savingsAssetTrans?.value.trim().toUpperCase() || '';
    const platform = document.getElementById('savings-platform-trans').value;
    const q = parseFloat(savingsQuantityTrans?.value) || 0;
    const a = parseFloat(savingsAmountTrans?.value) || 0;
    const currency = document.getElementById('savings-currency-trans').value || 'ARS';
    const fecha = document.getElementById('savings-date-trans').value;
    const category = document.getElementById('savings-category-trans').value;
    if (!asset || !platform || q <= 0 || a <= 0 || !fecha || !category) return;

    const btn = savingsFormTrans.querySelector('.btn-submit');
    const originalText = btn.innerHTML;
    animateButtonLoading(btn, 'Inversión registrada', originalText, () => {
      const item = {
        id: generateID(),
        asset,
        platform,
        category,
        quantity: q,
        price: a,
        currency,
        date: fecha
      };
      savings.push(item);
      transactions.push({
        id: generateID(),
        text: `Inversión en ${asset}`,
        amount: -a,
        date: fecha,
        platform,
        currency,
        isInvestment: true
      });
      updateLocalStorage();
      savingsFormTrans.reset();
      if (savingsPriceDisplayTrans) savingsPriceDisplayTrans.value = '$0,00';
      updateSavingsUI();
      updateDashboard();
      updatePlatformsUI();
    });
  });
}

const platformFormTrans = document.getElementById('platform-form-in-transactions');
if (platformFormTrans) {
  platformFormTrans.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('platform-name-trans').value.trim();
    const initialBalance = parseFloat(document.getElementById('platform-initial-balance-trans').value) || 0;
    const initialBalanceUSD = parseFloat(document.getElementById('platform-initial-balance-usd-trans').value) || 0;
    if (!name) return;
    const exists = platforms.some(p => p.name.toLowerCase() === name.toLowerCase());
    if (exists) {
      alert('Plataforma ya existe');
      return;
    }
    const btn = platformFormTrans.querySelector('.btn-submit');
    const originalText = btn.innerHTML;
    animateButtonLoading(btn, 'Plataforma guardada', originalText, () => {
      platforms.push({
        id: generateID(),
        name,
        initialBalance,
        initialBalanceUSD
      });
      updateLocalStorage();
      platformFormTrans.reset();
      updatePlatformsUI();
      updateDashboard();
    });
  });
}

function openSaleModal(id) {
  const item = savings.find(s => s.id === id);
  if (!item) return;

  document.getElementById('sale-savings-id').value = item.id;
  document.getElementById('sale-asset-name').innerText = item.asset;
  document.getElementById('sale-max-qty').innerText = `${item.quantity} uds.`;

  const costBasis = item.price / item.quantity;
  document.getElementById('sale-cost-basis').innerText = `${fmt(costBasis)} (${item.currency})`;

  document.getElementById('sale-savings-quantity').value = item.quantity;
  document.getElementById('sale-savings-amount').value = '';
  document.getElementById('sale-savings-currency').value = item.currency;
  document.getElementById('sale-savings-date').valueAsDate = new Date();

  document.getElementById('pnl-preview').style.display = 'none';
  document.getElementById('sale-savings-modal').style.display = 'flex';
}

function closeSaleModal() {
  document.getElementById('sale-savings-modal').style.display = 'none';
}

// ===== PAYMENT MODAL (Amortization + Coupon) =====
const PAYMENT_CATEGORIES = ['bonos', 'on', 'letras', 'acciones', 'cedears'];
const AMORTIZATION_CATEGORIES = ['bonos', 'on', 'letras'];

function openPaymentModal(id) {
  const item = savings.find(s => s.id === id);
  if (!item) return;

  document.getElementById('payment-savings-id').value = item.id;
  document.getElementById('payment-asset-name').innerText = item.asset;
  document.getElementById('payment-cost-basis').innerText = `${fmt(item.price)} (${item.currency})`;

  const typeSelect = document.getElementById('payment-type');
  if (AMORTIZATION_CATEGORIES.includes(item.category)) {
    typeSelect.innerHTML = `
      <option value="amortization">Amortización</option>
      <option value="coupon">Cupón / Dividendo</option>`;
    typeSelect.disabled = false;
  } else {
    typeSelect.innerHTML = `<option value="coupon">Cupón / Dividendo</option>`;
    typeSelect.disabled = true;
  }

  document.getElementById('payment-amount').value = '';
  document.getElementById('payment-currency').value = item.currency || 'ARS';
  document.getElementById('payment-date').valueAsDate = new Date();
  document.getElementById('payment-validation-msg').style.display = 'none';

  const platformSelect = document.getElementById('payment-platform');
  platformSelect.innerHTML = '<option value="" disabled selected>Seleccionar...</option>';
  platforms.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.name;
    opt.textContent = p.name;
    if (p.name === item.platform) opt.selected = true;
    platformSelect.appendChild(opt);
  });

  document.getElementById('payment-modal').style.display = 'flex';
}

function closePaymentModal() {
  document.getElementById('payment-modal').style.display = 'none';
}

const paymentForm = document.getElementById('payment-form');
if (paymentForm) {
  paymentForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = parseInt(document.getElementById('payment-savings-id').value);
    const type = document.getElementById('payment-type').value;
    const amount = parseFloat(document.getElementById('payment-amount').value);
    const currency = document.getElementById('payment-currency').value;
    const date = document.getElementById('payment-date').value;
    const platform = document.getElementById('payment-platform').value;
    const msgEl = document.getElementById('payment-validation-msg');

    if (!amount || amount <= 0) {
      msgEl.textContent = 'El monto debe ser mayor a 0.';
      msgEl.style.display = 'block';
      return;
    }

    const index = savings.findIndex(s => s.id === id);
    if (index === -1) return;
    const item = savings[index];

    if (type === 'amortization') {
      if (amount > item.price) {
        msgEl.textContent = `El monto no puede exceder el costo actual (${fmt(item.price)}).`;
        msgEl.style.display = 'block';
        return;
      }

      item.price = item.price - amount;

      transactions.push({
        id: generateID(),
        text: `Amortización - ${item.asset}`,
        amount: amount,
        date: date,
        platform: platform,
        currency: currency,
        isInvestment: true
      });

      amortizations.push({
        id: generateID(),
        asset: item.asset,
        amount: amount,
        date: date,
        platform: platform,
        currency: currency
      });
    } else {
      transactions.push({
        id: generateID(),
        text: `Cupón - ${item.asset}`,
        amount: amount,
        date: date,
        platform: platform,
        currency: currency
      });

      coupons.push({
        id: generateID(),
        asset: item.asset,
        amount: amount,
        date: date,
        platform: platform,
        currency: currency
      });
    }

    updateLocalStorage();
    closePaymentModal();
    updateSavingsUI();
    updateDashboard();
    updatePlatformsUI();
  });
}

// ===== BULK PAYMENTS (Amortization + Coupon mass import) =====
let bulkPaymentsData = [];

function findSavingsByAsset(ticker) {
  const t = ticker.toUpperCase().trim();
  let match = savings.find(s => s.asset.toUpperCase() === t);
  if (match) return match;
  match = savings.find(s => s.asset.toUpperCase().includes(t) || t.includes(s.asset.toUpperCase()));
  if (match) return match;
  match = savings.find(s => s.asset.toUpperCase().replace(/D$/, '') === t.replace(/D$/, ''));
  if (match) return match;
  match = savings.find(s => s.asset.toUpperCase().replace(/D$/, '').includes(t.replace(/D$/, '')));
  return match || null;
}

function openBulkPaymentsModal() {
  document.getElementById('bulk-payments-text').value = '';
  document.getElementById('bulk-payments-filename').innerText = '';
  document.getElementById('bulk-payments-preview').style.display = 'none';
  document.getElementById('bulk-payments-errors').style.display = 'none';
  document.getElementById('btn-bulk-payments-import').disabled = true;
  document.getElementById('bulk-payments-file').value = '';
  bulkPaymentsData = [];
  document.getElementById('bulk-payments-modal').style.display = 'flex';
}

function closeBulkPaymentsModal() {
  document.getElementById('bulk-payments-modal').style.display = 'none';
}

function parseBulkPaymentsInput(text) {
  if (!text || !text.trim()) return [];

  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length === 0) return [];

  const firstLine = lines[0];
  const separator = firstLine.includes('\t') ? '\t' : firstLine.includes(';') ? ';' : ',';

  const isHeader = (line) => {
    const upper = line.toUpperCase();
    return upper.includes('ACTIVO') || upper.includes('TIPO') || upper.includes('TICKER');
  };

  let startIdx = 0;
  let headers = null;
  if (isHeader(lines[0])) {
    headers = lines[0].split(separator).map(h => h.trim().replace(/^["']|["']$/g, '').toUpperCase());
    startIdx = 1;
  } else {
    headers = ['ACTIVO', 'TIPO', 'MONTO', 'FECHA', 'PLATAFORMA', 'MONEDA'];
  }

  const getCol = (row, keys) => {
    const idx = headers.findIndex(h => keys.some(k => h.includes(k)));
    return idx >= 0 ? (row[idx] || '').trim().replace(/^["']|["']$/g, '') : '';
  };

  const parseSmart = (val) => {
    if (!val || val === '') return 0;
    let n = val.toString().trim().replace(/[^\d,.-]/g, '');
    if (n.includes(',') && n.includes('.')) {
      if (n.indexOf('.') < n.indexOf(',')) n = n.replace(/\./g, '').replace(',', '.');
      else n = n.replace(/,/g, '');
    } else if (n.includes(',')) {
      n = n.replace(',', '.');
    }
    if (n.split('.').length > 2) n = n.replace(/\./g, '');
    return parseFloat(n) || 0;
  };

  const results = [];
  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(separator).map(v => v.trim().replace(/^["']|["']$/g, ''));
    if (cols.length < 3) continue;

    const asset = getCol(cols, ['ACTIVO', 'TICKER', 'INSTRUMENTO']).toUpperCase();
    const tipoRaw = getCol(cols, ['TIPO', 'TYPE', 'KIND']).toLowerCase();
    const monto = parseSmart(getCol(cols, ['MONTO', 'IMPORTE', 'AMOUNT', 'TOTAL', 'RECIBIDO']));
    const fecha = getCol(cols, ['FECHA', 'DATE']);
    const platform = getCol(cols, ['PLATAFORMA', 'BROKER', 'CUENTA', 'PLATFORM']) || (platforms.length > 0 ? platforms[0].name : '');
    const currency = getCol(cols, ['MONEDA', 'CURRENCY', 'MONEDA_PAGO']).toUpperCase();

    let type = '';
    if (tipoRaw.includes('amort')) type = 'amortization';
    else if (tipoRaw.includes('cup') || tipoRaw.includes('div') || tipoRaw.includes('rent')) type = 'coupon';
    else if (tipoRaw.includes('caucion')) type = 'caucion';
    else type = tipoRaw;

    const validCurrency = currency === 'USD' || currency === 'ARSt' ? currency === 'ARSt' ? 'ARS' : 'USD' : (currency || 'ARS');
    const fixedCurrency = validCurrency === 'ARSt' ? 'ARS' : validCurrency;

    results.push({ asset, type, monto, fecha, platform, currency: fixedCurrency, valid: true, error: '' });
  }

  return results;
}

function validateBulkPayments(data) {
  const errors = [];
  data.forEach((row, i) => {
    if (!row.asset) { row.valid = false; row.error = 'Sin activo'; errors.push(`Fila ${i + 1}: sin activo`); return; }
    if (!['amortization', 'coupon', 'caucion'].includes(row.type)) { row.valid = false; row.error = 'Tipo inválido'; errors.push(`Fila ${i + 1}: tipo "${row.type}" inválido (usar "Amortización", "Cupón" o "Caución")`); return; }
    if (!row.monto || row.monto <= 0) { row.valid = false; row.error = 'Monto inválido'; errors.push(`Fila ${i + 1}: monto inválido`); return; }
    if (!row.fecha || !row.fecha.match(/^\d{4}-\d{2}-\d{2}$/)) { row.valid = false; row.error = 'Fecha (usar YYYY-MM-DD)'; errors.push(`Fila ${i + 1}: fecha inválida (usar YYYY-MM-DD)`); return; }
    if (row.type === 'amortization') {
      const savingsItem = findSavingsByAsset(row.asset);
      if (savingsItem) row._matchedAsset = savingsItem.asset;
      if (savingsItem && row.monto > savingsItem.price) { row.valid = false; row.error = `Excede costo (${fmt(savingsItem.price)})`; errors.push(`Fila ${i + 1}: ${row.asset} monto ${fmt(row.monto)} excede costo ${fmt(savingsItem.price)}`); return; }
      if (!savingsItem) { row.warning = 'Activo no está en portafolio'; }
    }
    row.valid = true;
    row.error = '';
  });
  return errors;
}

function renderBulkPaymentsPreview(data) {
  const tbody = document.getElementById('bulk-payments-tbody');
  tbody.innerHTML = '';
  let validCount = 0;

  data.forEach(row => {
    if (row.valid) validCount++;
    const tr = document.createElement('tr');
    tr.style.borderBottom = '1px solid var(--border)';
    const typeLabel = row.type === 'amortization' ? 'Amortización' : row.type === 'caucion' ? 'Caución' : 'Cupón';
    tr.innerHTML = `
      <td style="padding:0.4rem 0.5rem;font-weight:600;color:${row.valid ? (row.warning ? '#f59e0b' : 'var(--primary-light)') : 'var(--expense-light)'};">${row.asset || '---'}${row.warning ? ' ⚠' : ''}</td>
      <td style="padding:0.4rem 0.5rem;">${typeLabel}</td>
      <td style="padding:0.4rem 0.5rem;text-align:right;">${row.monto ? fmt(row.monto) : '---'}</td>
      <td style="padding:0.4rem 0.5rem;">${row.fecha || '---'}</td>
      <td style="padding:0.4rem 0.5rem;">${row.platform || '---'}</td>
      <td style="padding:0.4rem 0.5rem;">${row.currency}</td>
      <td style="padding:0.4rem 0.5rem;text-align:center;">${row.valid ? '<span style="color:var(--income-light);">✓</span>' : `<span style="color:var(--expense-light);font-size:0.7rem;" title="${row.error}">✕</span>`}</td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById('bulk-payments-count').innerText = `${validCount}/${data.length} válidos`;
  document.getElementById('bulk-payments-preview').style.display = 'block';
  document.getElementById('btn-bulk-payments-import').disabled = validCount === 0;
}

function processBulkPayments() {
  let addedAmort = 0;
  let addedCoupon = 0;
  let addedCaucion = 0;

  bulkPaymentsData.forEach(row => {
    if (!row.valid) return;

    if (row.type === 'amortization') {
      const item = findSavingsByAsset(row.asset);
      if (item) {
        item.price = Math.max(0, item.price - row.monto);
      }
      const assetLabel = (item ? item.asset : row.asset).toUpperCase();
      transactions.push({
        id: generateID(),
        text: `Amortización - ${assetLabel}`,
        amount: row.monto,
        date: row.fecha,
        platform: row.platform,
        currency: row.currency,
        isInvestment: true
      });
      amortizations.push({
        id: generateID(),
        asset: assetLabel,
        amount: row.monto,
        date: row.fecha,
        platform: row.platform,
        currency: row.currency
      });
      addedAmort++;
    } else if (row.type === 'caucion') {
      transactions.push({
        id: generateID(),
        text: `Caución - ${row.asset}`,
        amount: row.monto,
        date: row.fecha,
        platform: row.platform,
        currency: row.currency
      });
      cauciones.push({
        id: generateID(),
        asset: row.asset,
        amount: row.monto,
        date: row.fecha,
        platform: row.platform,
        currency: row.currency
      });
      addedCaucion++;
    } else {
      transactions.push({
        id: generateID(),
        text: `Cupón - ${row.asset}`,
        amount: row.monto,
        date: row.fecha,
        platform: row.platform,
        currency: row.currency
      });
      coupons.push({
        id: generateID(),
        asset: row.asset,
        amount: row.monto,
        date: row.fecha,
        platform: row.platform,
        currency: row.currency
      });
      addedCoupon++;
    }
  });

  updateLocalStorage();
  closeBulkPaymentsModal();
  updateSavingsUI();
  updateDashboard();
  updatePlatformsUI();

  const msg = [];
  if (addedAmort > 0) msg.push(`${addedAmort} amortización(es)`);
  if (addedCoupon > 0) msg.push(`${addedCoupon} cupón(es)`);
  if (addedCaucion > 0) msg.push(`${addedCaucion} caución(es)`);
  if (msg.length > 0) alert(`Importados: ${msg.join(' y ')}`);
}

// Bulk payments button
const btnBulkPayments = document.getElementById('btn-bulk-payments');
if (btnBulkPayments) {
  btnBulkPayments.addEventListener('click', openBulkPaymentsModal);
}

// Bulk payments button in payments tab
const btnBulkPayments2 = document.getElementById('btn-bulk-payments2');
if (btnBulkPayments2) {
  btnBulkPayments2.addEventListener('click', openBulkPaymentsModal);
}

// New payment button in payments tab
const btnNewPayment = document.getElementById('btn-new-payment');
if (btnNewPayment) {
  btnNewPayment.addEventListener('click', () => {
    const sorted = [...savings].sort((a, b) => new Date(b.date) - new Date(a.date));
    if (sorted.length > 0) {
      openPaymentModal(sorted[0].id);
    } else {
      alert('No hay activos en el portafolio para registrar un pago.');
    }
  });
}

// ===== RENDER PAYMENTS LIST =====
function renderPaymentsList() {
  const container = document.getElementById('payments-list');
  const emptyMsg = document.getElementById('payments-empty');
  if (!container) return;
  container.innerHTML = '';

  const allPayments = [
    ...amortizations.map(a => ({ ...a, type: 'amortization', typeLabel: 'Amortización' })),
    ...coupons.map(c => ({ ...c, type: 'coupon', typeLabel: 'Dividendo / Cupón' })),
    ...cauciones.map(c => ({ ...c, type: 'caucion', typeLabel: 'Caución' }))
  ].sort((a, b) => new Date(b.date) - new Date(a.date));

  if (allPayments.length === 0) {
    if (emptyMsg) emptyMsg.style.display = 'block';
    return;
  }
  if (emptyMsg) emptyMsg.style.display = 'none';

  allPayments.forEach(p => {
    const isAmort = p.type === 'amortization';
    const color = isAmort ? 'var(--income-light)' : 'var(--primary-light)';
    const symbol = (p.currency === 'USD') ? 'U$D ' : '$';
    const icon = isAmort
      ? '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>'
      : '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>';

    const li = document.createElement('div');
    li.className = 'payment-list-item';
    li.style.cssText = 'display:flex; align-items:center; gap:1rem; padding:0.75rem 1rem; background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-md); border-left: 3px solid ' + color + ';';

    li.innerHTML = `
      <div style="width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;background:${isAmort ? 'var(--income-bg)' : 'var(--primary-bg)'};color:${color};">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:18px;height:18px;">${icon}</svg>
      </div>
      <div style="flex:1;min-width:0;">
        <div style="font-size:0.85rem;font-weight:600;color:var(--text);">${p.asset}</div>
        <div style="font-size:0.75rem;color:var(--text-soft);">${p.typeLabel} &middot; ${fmtDate(p.date)} &middot; ${p.platform || 'S/P'}</div>
      </div>
      <span style="font-size:0.9rem;font-weight:700;color:${color};white-space:nowrap;">+${symbol}${p.amount.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span>
    `;
    container.appendChild(li);
  });
}

// Bulk payments file upload
const btnBulkPaymentsFile = document.getElementById('btn-bulk-payments-file');
const bulkPaymentsFileInput = document.getElementById('bulk-payments-file');
if (btnBulkPaymentsFile && bulkPaymentsFileInput) {
  btnBulkPaymentsFile.addEventListener('click', () => bulkPaymentsFileInput.click());
  bulkPaymentsFileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    document.getElementById('bulk-payments-filename').innerText = file.name;
    const reader = new FileReader();
    reader.onload = (event) => {
      document.getElementById('bulk-payments-text').value = event.target.result;
      bulkPaymentsData = parseBulkPaymentsInput(event.target.result);
      validateBulkPayments(bulkPaymentsData);
      renderBulkPaymentsPreview(bulkPaymentsData);
      const errs = bulkPaymentsData.filter(r => !r.valid);
      const errEl = document.getElementById('bulk-payments-errors');
      if (errs.length > 0) {
        errEl.innerHTML = errs.map(e => `<div>• Fila: ${e.error}</div>`).join('');
        errEl.style.display = 'block';
      } else {
        errEl.style.display = 'none';
      }
    };
    reader.readAsText(file);
    bulkPaymentsFileInput.value = '';
  });
}

// Bulk payments textarea - parse on paste
const bulkPaymentsText = document.getElementById('bulk-payments-text');
if (bulkPaymentsText) {
  bulkPaymentsText.addEventListener('input', () => {
    const text = bulkPaymentsText.value;
    if (!text.trim()) {
      document.getElementById('bulk-payments-preview').style.display = 'none';
      document.getElementById('bulk-payments-errors').style.display = 'none';
      document.getElementById('btn-bulk-payments-import').disabled = true;
      return;
    }
    bulkPaymentsData = parseBulkPaymentsInput(text);
    validateBulkPayments(bulkPaymentsData);
    renderBulkPaymentsPreview(bulkPaymentsData);
    const errs = bulkPaymentsData.filter(r => !r.valid);
    const errEl = document.getElementById('bulk-payments-errors');
    if (errs.length > 0) {
      errEl.innerHTML = errs.map(e => `<div>• Fila ${bulkPaymentsData.indexOf(e) + 1}: ${e.error}</div>`).join('');
      errEl.style.display = 'block';
    } else {
      errEl.style.display = 'none';
    }
  });
}

// Bulk payments import button
const btnBulkPaymentsImport = document.getElementById('btn-bulk-payments-import');
if (btnBulkPaymentsImport) {
  btnBulkPaymentsImport.addEventListener('click', processBulkPayments);
}

const saleForm = document.getElementById('sale-savings-form');
if (saleForm) {
  saleForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = parseInt(document.getElementById('sale-savings-id').value);
    const sellQty = parseFloat(document.getElementById('sale-savings-quantity').value);
    const sellAmount = parseFloat(document.getElementById('sale-savings-amount').value);
    const sellDate = document.getElementById('sale-savings-date').value;
    const sellCurrency = document.getElementById('sale-savings-currency').value;

    const index = savings.findIndex(s => s.id === id);
    if (index === -1) return;

    const item = savings[index];

    // Calculate PNL for history text
    const costBasisPerUnit = item.price / item.quantity;
    const costOfSoldPortion = costBasisPerUnit * sellQty;
    const pnl = sellAmount - costOfSoldPortion;
    const pnlPercent = (pnl / costOfSoldPortion) * 100;

    // 1. Record the Sale as a Closed Trade (NOT as general income)
    const closedTrade = {
      id: generateID(),
      asset: item.asset,
      quantitySold: sellQty,
      receivedAmount: sellAmount,
      costBasis: costOfSoldPortion,
      pnl: pnl,
      pnlPercent: pnlPercent,
      date: sellDate,
      platform: item.platform,
      currency: item.currency, // Use original purchase currency
      purchaseDate: item.date
    };
    closedTrades.push(closedTrade);

    // 2. Record capital return (cost basis) + realized gain/loss
    transactions.push({
      id: generateID(),
      text: `Retorno capital - ${item.asset}`,
      amount: costOfSoldPortion,
      date: sellDate,
      platform: item.platform,
      currency: sellCurrency,
      isInvestment: true
    });
    if (pnl !== 0) {
      transactions.push({
        id: generateID(),
        text: pnl > 0 ? `Ganancia venta ${item.asset}` : `Pérdida venta ${item.asset}`,
        amount: pnl,
        date: sellDate,
        platform: item.platform,
        currency: sellCurrency
      });
    }

    // 3. Update Savings (Active Portfolio)
    if (sellQty >= item.quantity) {
      savings.splice(index, 1);
    } else {
      const remainingRatio = (item.quantity - sellQty) / item.quantity;
      item.price = item.price * remainingRatio;
      item.quantity = item.quantity - sellQty;
    }

    updateLocalStorage();
    updateSavingsUI();
    updateDashboard();
    updatePlatformsUI();
    closeSaleModal();
  });
}


function updateSavingsUI() {
  const tableBody = document.getElementById('inv-table-body'); // Still using this ID from template
  if (!tableBody) return;
  tableBody.innerHTML = '';

  let sorted = [...savings].sort((a, b) => new Date(b.date) - new Date(a.date));

  sorted = applySavingsFilters(sorted);

  // Populate platform filter dropdown with real data
  updateSavingsFilterPlatformDropdown();

  let totalValueByCurrency = {};
  const assetsData = {};
  const assetsQtyData = {};
  const assetsCurrencyData = {};
  const assetsCategoryData = {};

  sorted.forEach(s => {
    const costTotal = parseFloat(s.price) || 0;
    const cur = (s.currency || 'ARS').toUpperCase();

    totalValueByCurrency[cur] = (totalValueByCurrency[cur] || 0) + costTotal;
    assetsData[s.asset] = (assetsData[s.asset] || 0) + costTotal;
    assetsQtyData[s.asset] = (assetsQtyData[s.asset] || 0) + s.quantity;
    assetsCurrencyData[s.asset] = cur;
    assetsCategoryData[s.asset] = s.category || '';

    const category = s.category || '';
    const mult = (typeof UNIT_MULTIPLIER !== 'undefined' && UNIT_MULTIPLIER[category]) || 1;
    const rawPrice = currentPrices && typeof getPrice === 'function' ? getPrice(s.asset, category, currentPrices) : null;
    const currentPrice = rawPrice != null && s.currency === 'USD' && ['bonos','on','letras'].includes(category) && currentPrices?.arsUsdRate
      ? rawPrice / currentPrices.arsUsdRate : rawPrice;
    const currentValue = currentPrice != null ? s.quantity * currentPrice * mult : null;
    const gainLoss = (currentValue != null && costTotal) ? currentValue - costTotal : null;

    const priceDecimals = category === 'fondos' ? 4 : 2;
    const priceFmt = currentPrice != null
      ? `$${currentPrice.toLocaleString('es-AR', { minimumFractionDigits: priceDecimals, maximumFractionDigits: priceDecimals })}`
      : '<span style="color:var(--text-muted)">—</span>';
    const valueFmt = currentValue != null ? fmt(currentValue) : '<span style="color:var(--text-muted)">—</span>';
    const gainPct = (gainLoss != null && costTotal > 0) ? (gainLoss / costTotal) * 100 : null;
    const gainColor = gainLoss != null ? (gainLoss >= 0 ? 'var(--income-light)' : 'var(--expense-light)') : 'var(--text-muted)';
    const gainSign = gainLoss != null ? (gainLoss >= 0 ? '+' : '') : '';
    const gainFmt = gainLoss != null
      ? `<span style="color:${gainColor};font-weight:600;">${gainSign}${fmt(gainLoss)}</span><br><span style="color:${gainColor};font-size:0.7rem;">${gainPct != null ? `${gainSign}${gainPct.toLocaleString('es-AR', {minimumFractionDigits:2,maximumFractionDigits:2})}%` : ''}</span><span style="font-size:0.5rem;font-weight:700;padding:1px 3px;border-radius:2px;margin-left:3px;${(s.currency || 'ARS') === 'USD' ? 'background:rgba(16,185,129,0.15);color:var(--income-light);' : 'background:rgba(99,102,241,0.15);color:#818cf8;'}">${(s.currency || 'ARS') === 'USD' ? 'USD' : 'ARS'}</span>`
      : '<span style="color:var(--text-muted)">—</span>';

    const tr = document.createElement('tr');
    tr.style.borderBottom = '1px solid var(--border)';

    // Category Badge
    const catLabel = s.category ? s.category.replace('-', ' ') : 'S/T';
    const catClass = s.category ? '' : 'warning';

    const isSelected = selectedSavingsIds.includes(s.id);
    if (isSelected) tr.classList.add('selected');

    const days = getDaysHeld(s.date);
    const daysColor = getDaysColor(days);
    const daysDisplay = days >= 0
      ? `<span style="font-size:0.65rem;color:${daysColor};font-weight:700;margin-left:4px;">${days}d</span>`
      : '';

    tr.innerHTML = `
            <td style="padding: 1rem;">
                <input type="checkbox" class="custom-checkbox row-checkbox" data-id="${s.id}" ${isSelected ? 'checked' : ''}>
            </td>
            <td style="padding: 1rem; white-space: nowrap;">${fmtDate(s.date)}${daysDisplay}</td>
            <td style="padding: 1rem; font-weight: 700; color: var(--primary-light);">${s.asset}</td>
            <td style="padding: 1rem;">
                <div style="display:flex; flex-direction:column; gap:4px;">
                    <span class="category-badge ${catClass}" style="width:fit-content;">${catLabel}</span>
                    <span style="font-size:0.75rem; color:var(--text-soft); font-weight:600;">${s.platform || 'S/P'}</span>
                </div>
            </td>
            <td style="padding: 1rem; text-align: right;">${s.quantity}</td>
            <td style="padding: 1rem; text-align: right; font-weight: 700;">${fmt(costTotal)}</td>
            <td style="padding: 1rem; text-align: right;">${priceFmt}</td>
            <td style="padding: 1rem; text-align: right;">${valueFmt}</td>
            <td style="padding: 1rem; text-align: right;">${gainFmt}</td>
            <td style="padding: 1.25rem 1rem; display: flex; gap: 8px; align-items: center; justify-content: flex-end;">
                ${PAYMENT_CATEGORIES.includes(s.category) ? `
                <button class="btn-icon btn-payment" style="color: var(--primary-light);" onclick="openPaymentModal(${s.id})" title="Registrar Pago">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px; height:14px;">
                        <line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
                    </svg>
                </button>` : ''}
                <button class="btn-icon" style="color: var(--income-light);" onclick="openSaleModal(${s.id})" title="Informar Venta">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px; height:14px;">
                        <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                    </svg>
                </button>
                <button class="btn-icon" onclick="openEditModal(${s.id})">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px; height:14px;">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                    </svg>
                </button>
                <button class="delete-table-btn" onclick="removeSavings(${s.id})">✕</button>
            </td>
        `;

    // Add checkbox listener
    const cb = tr.querySelector('.row-checkbox');
    cb.addEventListener('change', (e) => {
      const id = parseInt(e.target.dataset.id);
      if (e.target.checked) {
        if (!selectedSavingsIds.includes(id)) selectedSavingsIds.push(id);
      } else {
        selectedSavingsIds = selectedSavingsIds.filter(sid => sid !== id);
      }
      updateBulkToolbar();
      updateSavingsUI(); // Refresh to update "Select All" state if needed
    });

    tableBody.appendChild(tr);
  });

  updateBulkToolbar();

  // Aggregate stats strings for currency separation
  const fmtCurrencyMap = (map) => {
    const entries = Object.entries(map);
    if (entries.length === 0) return '$0,00';
    return entries.map(([cur, val]) => {
      const symbol = cur === 'USD' ? 'U$D ' : '$';
      return `${symbol}${val.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`;
    }).join(' / ');
  };

  const fmtSimple = (val, symbol) => `${symbol}${val.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`;

  // Populate New KPI Cards
  const kpiTotalArs = document.getElementById('savings-kpi-total-ars');
  const kpiTotalUsd = document.getElementById('savings-kpi-total-usd');
  const kpiActualArs = document.getElementById('savings-kpi-actual-ars');
  const kpiActualUsd = document.getElementById('savings-kpi-actual-usd');
  const kpiPnlArs = document.getElementById('savings-kpi-pnl-ars');
  const kpiPnlUsd = document.getElementById('savings-kpi-pnl-usd');
  const kpiCount = document.getElementById('savings-kpi-count');

  // Build filtered savings/trades for hero banner (respects dashboard year/month filters + savings table filters)
  const dashFilterYear = document.getElementById('filter-year');
  const dashFilterMonth = document.getElementById('filter-month');
  const filteredSavings = applySavingsFilters([...savings]).filter(s => {
    if (!dashFilterYear || !dashFilterMonth) return true;
    const sDate = new Date(s.date + 'T00:00:00');
    const sYear = sDate.getFullYear().toString();
    const sMonth = (sDate.getMonth() + 1).toString().padStart(2, '0');
    const yearMatch = dashFilterYear.value === 'all' || sYear === dashFilterYear.value;
    const monthMatch = dashFilterMonth.value === 'all' || sMonth === dashFilterMonth.value;
    return yearMatch && monthMatch;
  });

  // Total Invertido (filter-aware)
  if (kpiTotalArs) {
    const filteredTotalArs = filteredSavings.reduce((acc, s) => acc + (parseFloat(s.price) || 0), 0);
    const totalArs = totalValueByCurrency['ARS'] || 0;
    kpiTotalArs.innerText = fmtSimple(dashFilterYear?.value !== 'all' ? filteredTotalArs : totalArs, '$');
  }
  if (kpiTotalUsd) {
    const filteredTotalUsd = filteredSavings.reduce((acc, s) => {
      const cur = (s.currency || 'ARS').toUpperCase();
      return cur === 'USD' || cur === 'USDT' ? acc + (parseFloat(s.price) || 0) : acc;
    }, 0);
    const totalUsd = totalValueByCurrency['USD'] || 0;
    kpiTotalUsd.innerText = fmtSimple(dashFilterYear?.value !== 'all' ? filteredTotalUsd : totalUsd, 'U$D ');
  }

  // Valor Actual (market value) — filtered by dashboard filters
  let actualByCurrency = {};
  filteredSavings.forEach(s => {
    const cur = (s.currency || 'ARS').toUpperCase();
    const costTotal = parseFloat(s.price) || 0;
    const category = s.category || '';
    const mult = (typeof UNIT_MULTIPLIER !== 'undefined' && UNIT_MULTIPLIER[category]) || 1;
    const rawPrice = currentPrices && typeof getPrice === 'function' ? getPrice(s.asset, category, currentPrices) : null;
    const currentPrice = rawPrice != null && cur === 'USD' && ['bonos','on','letras'].includes(category) && currentPrices?.arsUsdRate
      ? rawPrice / currentPrices.arsUsdRate : rawPrice;
    if (currentPrice != null) {
      const currentValue = s.quantity * currentPrice * mult;
      actualByCurrency[cur] = (actualByCurrency[cur] || 0) + currentValue;
    } else {
      actualByCurrency[cur] = (actualByCurrency[cur] || 0) + costTotal;
    }
  });
  if (kpiActualArs) kpiActualArs.innerText = fmtSimple(actualByCurrency['ARS'] || 0, '$');
  if (kpiActualUsd) kpiActualUsd.innerText = fmtSimple(actualByCurrency['USD'] || 0, 'U$D ');

  if (kpiCount) {
    const uniqueAssets = [...new Set(filteredSavings.map(s => s.asset))];
    kpiCount.innerText = uniqueAssets.length;
  }

  if (kpiPnlArs || kpiPnlUsd) {
    const closedFiltered = closedTrades.filter(t => {
      if (!dashFilterYear || !dashFilterMonth) return true;
      const tDate = new Date(t.date + 'T00:00:00');
      const tYear = tDate.getFullYear().toString();
      const tMonth = (tDate.getMonth() + 1).toString().padStart(2, '0');
      const yearMatch = dashFilterYear.value === 'all' || tYear === dashFilterYear.value;
      const monthMatch = dashFilterMonth.value === 'all' || tMonth === dashFilterMonth.value;
      return yearMatch && monthMatch;
    });
    const pnlByCurrencyTotal = {};
    closedFiltered.forEach(t => {
      const cur = (t.currency || 'ARS').toUpperCase();
      const pVal = parseFloat(t.pnl) || 0;
      pnlByCurrencyTotal[cur] = (pnlByCurrencyTotal[cur] || 0) + pVal;
    });

    if (kpiPnlArs) {
      const v = pnlByCurrencyTotal['ARS'] || 0;
      kpiPnlArs.innerText = fmtSimple(v, '$');
      kpiPnlArs.style.color = v >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
    }
    if (kpiPnlUsd) {
      const v = pnlByCurrencyTotal['USD'] || 0;
      kpiPnlUsd.innerText = fmtSimple(v, 'U$D ');
      kpiPnlUsd.style.color = v >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
    }
  }

  // Unrealized P&L
  const kpiUnrealizedArs = document.getElementById('savings-kpi-unrealized-ars');
  const kpiUnrealizedUsd = document.getElementById('savings-kpi-unrealized-usd');
  const kpiReturnArs = document.getElementById('savings-kpi-return-ars');
  const kpiReturnUsd = document.getElementById('savings-kpi-return-usd');

  let unrealizedByCurrency = {};
  let totalCostByCurrency = {};
  filteredSavings.forEach(s => {
    const cur = (s.currency || 'ARS').toUpperCase();
    const costTotal = parseFloat(s.price) || 0;
    const category = s.category || '';
    const mult = (typeof UNIT_MULTIPLIER !== 'undefined' && UNIT_MULTIPLIER[category]) || 1;
    const rawPrice = currentPrices && typeof getPrice === 'function' ? getPrice(s.asset, category, currentPrices) : null;
    const currentPrice = rawPrice != null && cur === 'USD' && ['bonos','on','letras'].includes(category) && currentPrices?.arsUsdRate
      ? rawPrice / currentPrices.arsUsdRate : rawPrice;
    if (currentPrice != null) {
      const currentValue = s.quantity * currentPrice * mult;
      const gain = currentValue - costTotal;
      unrealizedByCurrency[cur] = (unrealizedByCurrency[cur] || 0) + gain;
    }
    totalCostByCurrency[cur] = (totalCostByCurrency[cur] || 0) + costTotal;
  });

  if (kpiUnrealizedArs) {
    const v = unrealizedByCurrency['ARS'] || 0;
    kpiUnrealizedArs.innerText = fmtSimple(v, '$');
    kpiUnrealizedArs.style.color = v >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
  }
  if (kpiUnrealizedUsd) {
    const v = unrealizedByCurrency['USD'] || 0;
    kpiUnrealizedUsd.innerText = fmtSimple(v, 'U$D ');
    kpiUnrealizedUsd.style.color = v >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
  }
  function fmtPct(pct) {
    if (pct == null) return '—';
    return `${pct >= 0 ? '+' : ''}${pct.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
  }
  function setPctEl(el, pct, prefix) {
    if (!el) return;
    if (pct != null) {
      el.innerText = prefix + fmtPct(pct);
      el.style.color = pct >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
    } else {
      el.innerText = '—';
      el.style.color = 'var(--text-muted)';
    }
  }
  const costArs = totalCostByCurrency['ARS'] || 0;
  const costUsd = totalCostByCurrency['USD'] || 0;
  const unrlArs = unrealizedByCurrency['ARS'] || 0;
  const unrlUsd = unrealizedByCurrency['USD'] || 0;
  setPctEl(kpiReturnArs, costArs > 0 ? (unrlArs / costArs) * 100 : null, '');
  setPctEl(kpiReturnUsd, costUsd > 0 ? (unrlUsd / costUsd) * 100 : null, 'U$D ');

  // Summary List
  const summaryEl = document.getElementById('savings-asset-summary');
  const countBadge = document.getElementById('asset-count-badge');

  if (summaryEl) {
    summaryEl.innerHTML = '';
    const assetsEntries = Object.entries(assetsData).sort((a, b) => b[1] - a[1]);

    if (countBadge) countBadge.innerText = `${assetsEntries.length} activo${assetsEntries.length !== 1 ? 's' : ''}`;

    assetsEntries.forEach(([asset, val]) => {
      const qty = assetsQtyData[asset] || 0;
      const cur = assetsCurrencyData[asset] || 'ARS';
      const category = assetsCategoryData[asset] || '';
      const mult = (typeof UNIT_MULTIPLIER !== 'undefined' && UNIT_MULTIPLIER[category]) || 1;
      const rawPrice = currentPrices && typeof getPrice === 'function' ? getPrice(asset, category, currentPrices) : null;
      const currentPrice = rawPrice != null && cur === 'USD' && ['bonos','on','letras'].includes(category) && currentPrices?.arsUsdRate
        ? rawPrice / currentPrices.arsUsdRate : rawPrice;
      const currentValue = currentPrice != null ? qty * currentPrice * mult : null;
      const gainLoss = currentValue != null ? currentValue - val : null;
      const gainPct = gainLoss != null && val > 0 ? (gainLoss / val) * 100 : null;
      const gainColor = gainLoss != null ? (gainLoss >= 0 ? 'var(--income-light)' : 'var(--expense-light)') : 'var(--text-muted)';
      const gainSign = gainLoss != null ? (gainLoss >= 0 ? '+' : '') : '';
      const symbol = cur === 'USD' ? 'U$D ' : '$';

      const item = document.createElement('div');
      item.style.cssText = 'display:flex; justify-content:space-between; padding:10px 14px; background:rgba(255,255,255,0.03); border-radius:12px; align-items:center; border: 1px solid rgba(255,255,255,0.05);';
      item.innerHTML = `
          <div style="display:flex; flex-direction:column; gap: 2px;">
            <span style="font-weight:700; color: var(--text); font-size: 0.9rem;">${asset}</span>
            <span style="font-size:0.7rem; color:var(--primary-light); background: rgba(124, 58, 237, 0.1); padding: 1px 6px; border-radius: 4px; width: fit-content;">
                ${qty.toLocaleString('es-AR', { maximumFractionDigits: 4 })} uds.
            </span>
          </div>
          <div style="text-align: right;">
            <span style="font-weight:800; font-size: 0.75rem; color: var(--text-soft); display: block;">${symbol}${val.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span>
            ${gainPct != null
              ? `<span style="font-size:0.8rem;font-weight:700;color:${gainColor};">${gainSign}${gainPct.toLocaleString('es-AR', {minimumFractionDigits:2,maximumFractionDigits:2})}%</span>`
              : '<span style="font-size:0.7rem;color:var(--text-muted)">—</span>'}
          </div>
        `;
      summaryEl.appendChild(item);
    });
  }

  // Render Closed Trades Table
  renderClosedTradesTable();

  // Visual Charts
  updateSavingsAssetChart(assetsData);
  updateSavingsQtyChart(assetsQtyData);
}

function renderClosedTradesTable() {
  const tableBody = document.getElementById('closed-trades-body');
  if (!tableBody) return;
  tableBody.innerHTML = '';

  let filtered = [...closedTrades];
  if (tradesSearchQuery) {
    filtered = filtered.filter(t =>
      t.asset.toLowerCase().includes(tradesSearchQuery) ||
      (t.platform || '').toLowerCase().includes(tradesSearchQuery)
    );
  }
  const sorted = filtered.sort((a, b) => new Date(b.date) - new Date(a.date));
  let totalCashARS = 0;
  let totalCashUSD = 0;

  sorted.forEach(t => {
    const isUSD = (t.currency === 'USD');
    if (isUSD) totalCashUSD += t.receivedAmount;
    else totalCashARS += t.receivedAmount;

    const daysHeld = t.purchaseDate
      ? Math.floor((new Date(t.date) - new Date(t.purchaseDate)) / (1000 * 60 * 60 * 24))
      : -1;
    const daysColor = getDaysColor(daysHeld);
    const daysDisplay = daysHeld >= 0
      ? `<span style="font-size:0.65rem;color:${daysColor};font-weight:700;margin-left:4px;">${daysHeld}d</span>`
      : '';

    const tr = document.createElement('tr');
    tr.style.borderBottom = '1px solid var(--border)';
    const pnlColor = t.pnl >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
    const symbol = isUSD ? 'U$D ' : '$';

    const unitPriceSold = t.quantitySold > 0 ? t.receivedAmount / t.quantitySold : 0;
    const unitPriceBought = t.quantitySold > 0 && t.costBasis ? t.costBasis / t.quantitySold : 0;

    tr.innerHTML = `
      <td style="padding: 1rem; white-space: nowrap;">${fmtDate(t.date)}${daysDisplay}</td>
      <td style="padding: 1rem; font-weight: 700;">${t.asset}</td>
      <td style="padding: 1rem; text-align: right;">${t.quantitySold.toLocaleString('es-AR')}</td>
      <td style="padding: 1rem; text-align: right;">${symbol}${unitPriceBought.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</td>
      <td style="padding: 1rem; text-align: right;">${symbol}${unitPriceSold.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</td>
      <td style="padding: 1rem; text-align: right;">${symbol}${t.receivedAmount.toLocaleString('es-AR', { minimumFractionDigits: 2 })}</td>
      <td style="padding: 1rem; text-align: right; color: ${pnlColor}; font-weight: 700;">
        ${t.pnl >= 0 ? '+' : '-'}${symbol}${Math.abs(t.pnl).toLocaleString('es-AR', { minimumFractionDigits: 2 })} (${t.pnlPercent ? t.pnlPercent.toFixed(2) : '---'}%)
      </td>
      <td style="padding: 1rem; text-align: right;">
        <button class="delete-table-btn" onclick="removeClosedTrade(${t.id})">✕</button>
      </td>
    `;
    tableBody.appendChild(tr);
  });

  const countEl = document.getElementById('closed-trades-count');
  const totalCount = closedTrades.length;
  const shownCount = sorted.length;
  if (countEl) countEl.innerText = tradesSearchQuery ? `${shownCount} de ${totalCount} operacion${totalCount !== 1 ? 'es' : ''}` : `${totalCount} operacion${totalCount !== 1 ? 'es' : ''}`;

  const cashEl = document.getElementById('investment-cash-total');
  if (cashEl) {
    const cashByCur = {};
    closedTrades.forEach(t => {
      const cur = (t.currency || 'ARS').toUpperCase();
      cashByCur[cur] = (cashByCur[cur] || 0) + (parseFloat(t.receivedAmount) || 0);
    });

    const cashParts = Object.entries(cashByCur).map(([cur, val]) => {
      const symbol = (cur === 'USD' || cur === 'USDT') ? 'U$D ' : '$';
      return `${symbol}${val.toLocaleString('es-AR')}`;
    });

    cashEl.innerText = cashParts.length > 0 ? cashParts.join(' / ') : '$0,00';
  }

  const emptyEl = document.getElementById('closed-trades-empty');
  if (emptyEl) {
    emptyEl.style.display = sorted.length === 0 ? 'block' : 'none';
    if (tradesSearchQuery && closedTrades.length > 0) {
      emptyEl.innerText = `No se encontraron operaciones para "${tradesSearchQuery}"`;
    } else {
      emptyEl.innerText = 'No hay ventas registradas en el historial.';
    }
  }
}

function removeClosedTrade(id) {
  if (confirm('¿Eliminar este registro de venta del historial?')) {
    closedTrades = closedTrades.filter(t => t.id !== id);
    updateLocalStorage();
    updateSavingsUI();
  }
}

function updateSavingsAssetChart(assetsData) {
  const canvas = document.getElementById('savingsAssetChart');
  if (!canvas) return;

  const labels = Object.keys(assetsData);
  const values = Object.values(assetsData);
  const colors = ['#7c3aed', '#10b981', '#f43f5e', '#f59e0b', '#06b6d4', '#ec4899', '#8b5cf6', '#14b8a6'];

  if (savingsAssetChartInstance) savingsAssetChartInstance.destroy();

  if (labels.length > 0) {
    savingsAssetChartInstance = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: values,
          backgroundColor: colors,
          borderWidth: 0,
          hoverOffset: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(6,9,20,0.95)',
            padding: 10,
            callbacks: {
              label: (ctx) => ` ${ctx.label}: $${ctx.parsed.toLocaleString('es-AR')}`
            }
          }
        },
        cutout: '75%'
      }
    });
  }
}

function updateSavingsQtyChart(assetsQtyData) {
  const canvas = document.getElementById('savingsQtyChart');
  if (!canvas) return;

  const labels = Object.keys(assetsQtyData);
  const values = Object.values(assetsQtyData);
  const colors = ['#f59e0b', '#06b6d4', '#ec4899', '#8b5cf6', '#14b8a6', '#7c3aed', '#10b981', '#f43f5e'];

  if (savingsQtyChartInstance) savingsQtyChartInstance.destroy();

  if (labels.length > 0) {
    savingsQtyChartInstance = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: values,
          backgroundColor: colors,
          borderWidth: 0,
          hoverOffset: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(6,9,20,0.95)',
            padding: 10,
            callbacks: {
              label: (ctx) => ` ${ctx.label}: ${ctx.parsed.toLocaleString('es-AR', { minimumFractionDigits: 8, maximumFractionDigits: 8 })} uds.`
            }
          }
        },
        cutout: '75%'
      }
    });
  }
}

function removeSavings(id) {
  if (confirm('¿Estás seguro de eliminar este registro?')) {
    savings = savings.filter(s => s.id !== id);
    updateLocalStorage();
    updateSavingsUI();
    updateDashboard();
  }
}

// Modal Logic
function openEditModal(id) {
  const item = savings.find(s => s.id === id);
  if (!item) return;

  document.getElementById('edit-savings-id').value = item.id;
  document.getElementById('edit-savings-asset').value = item.ticker || item.asset;
  document.getElementById('edit-savings-platform-select').value = item.platform;
  document.getElementById('edit-savings-quantity').value = item.quantity;
  document.getElementById('edit-savings-amount').value = (item.price || item.amount || 0).toFixed(2);
  document.getElementById('edit-savings-date').value = item.date;
  document.getElementById('edit-savings-category').value = item.category || 'acciones';
  document.getElementById('edit-savings-currency').value = item.currency || 'ARS';

  document.getElementById('edit-savings-modal').style.display = 'flex';
}

function closeEditModal() {
  document.getElementById('edit-savings-modal').style.display = 'none';
  document.getElementById('edit-savings-form').reset();
}

const cancelEditBtn = document.getElementById('cancel-edit-savings');
if (cancelEditBtn) cancelEditBtn.addEventListener('click', closeEditModal);

const cancelSaleBtn = document.getElementById('cancel-sale-savings');
if (cancelSaleBtn) cancelSaleBtn.addEventListener('click', closeSaleModal);

const editSavingsForm = document.getElementById('edit-savings-form');
if (editSavingsForm) {
  editSavingsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = parseInt(document.getElementById('edit-savings-id').value);
    const index = savings.findIndex(s => s.id === id);

    if (index !== -1) {
      const q = parseFloat(document.getElementById('edit-savings-quantity').value) || 0;
      const a = parseFloat(document.getElementById('edit-savings-amount').value) || 0;
      savings[index] = {
        id: id,
        asset: document.getElementById('edit-savings-asset').value.toUpperCase(),
        platform: document.getElementById('edit-savings-platform-select').value,
        category: document.getElementById('edit-savings-category').value,
        quantity: q,
        price: a,
        currency: document.getElementById('edit-savings-currency').value,
        date: document.getElementById('edit-savings-date').value
      };
      updateLocalStorage();
      updateSavingsUI();
      updateDashboard();
      closeEditModal();
    }
  });
}


// Central savings filter helper — used by both updateSavingsUI and getVisibleSavingsInTable
function applySavingsFilters(list) {
  let result = list;
  if (savingsSearchQuery) {
    result = result.filter(s =>
      s.asset.toLowerCase().includes(savingsSearchQuery) ||
      (s.platform || '').toLowerCase().includes(savingsSearchQuery)
    );
  }
  if (savingsFilterPlatform) {
    result = result.filter(s => (s.platform || '') === savingsFilterPlatform);
  }
  if (savingsFilterCategory) {
    result = result.filter(s => (s.category || '') === savingsFilterCategory);
  }
  return result;
}

function getVisibleSavingsInTable() {
  let sorted = [...savings].sort((a, b) => new Date(b.date) - new Date(a.date));
  return applySavingsFilters(sorted);
}

function updateSavingsFilterPlatformDropdown() {
  const sel = document.getElementById('savings-filter-platform');
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = '<option value="">Todas las cuentas</option>';
  const used = [...new Set(savings.map(s => s.platform).filter(Boolean))].sort();
  used.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p;
    opt.textContent = p;
    if (p === current) opt.selected = true;
    sel.appendChild(opt);
  });
}

function updateTransactionsFilterPlatformDropdown() {
  const sel = document.getElementById('transactions-filter-platform');
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = '<option value="">Todas las cuentas</option>';
  const known = new Set(platforms.map(p => p.name));
  const used = [...new Set(transactions.map(t => t.platform).filter(Boolean))].sort();
  // Cuentas registradas primero
  platforms.map(p => p.name).sort().forEach(p => {
    const opt = document.createElement('option');
    opt.value = p;
    opt.textContent = p;
    if (p === current) opt.selected = true;
    sel.appendChild(opt);
  });
  // Cuentas usadas en movimientos pero no registradas
  used.filter(p => !known.has(p)).forEach(p => {
    const opt = document.createElement('option');
    opt.value = p;
    opt.textContent = `${p} (sin registrar)`;
    if (p === current) opt.selected = true;
    sel.appendChild(opt);
  });
  // Movimientos sin cuenta
  const hasNoPlatform = transactions.some(t => !t.platform);
  if (hasNoPlatform) {
    const opt = document.createElement('option');
    opt.value = '__none__';
    opt.textContent = 'Sin cuenta';
    if (current === '__none__') opt.selected = true;
    sel.appendChild(opt);
  }
}

function updateSavingsFilterClearBtn() {
  const btn = document.getElementById('savings-filter-clear');
  if (!btn) return;
  const hasFilter = savingsSearchQuery || savingsFilterPlatform || savingsFilterCategory;
  btn.style.display = hasFilter ? 'inline-flex' : 'none';
}

function getDaysHeld(dateStr) {
  const bought = new Date(dateStr);
  const now = new Date();
  const diff = now - bought;
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

function getDaysColor(days) {
  if (days < 30) return 'var(--income)';
  if (days < 90) return 'var(--savings)';
  if (days < 180) return '#f97316';
  return 'var(--expense)';
}

// BULK ACTIONS LOGIC
function updateBulkToolbar() {
  const toolbar = document.getElementById('bulk-actions-toolbar');
  const countEl = document.getElementById('selected-count');
  const selectAllCb = document.getElementById('select-all-savings');

  if (!toolbar) return;

  const count = selectedSavingsIds.length;
  if (count > 0) {
    toolbar.style.display = 'flex';
    if (countEl) countEl.innerText = count;
  } else {
    toolbar.style.display = 'none';
  }

  // Update Select All checkbox state
  if (selectAllCb) {
    const visibleIds = getVisibleSavingsInTable().map(s => s.id);
    selectAllCb.checked = visibleIds.length > 0 && visibleIds.every(id => selectedSavingsIds.includes(id));
  }
}

// Select All functionality
const selectAllCb = document.getElementById('select-all-savings');
if (selectAllCb) {
  selectAllCb.addEventListener('change', (e) => {
    const visibleIds = getVisibleSavingsInTable().map(s => s.id);
    if (e.target.checked) {
      visibleIds.forEach(id => {
        if (!selectedSavingsIds.includes(id)) selectedSavingsIds.push(id);
      });
    } else {
      selectedSavingsIds = selectedSavingsIds.filter(id => !visibleIds.includes(id));
    }
    updateSavingsUI();
  });
}

// Toolbar Buttons
const btnBulkCancel = document.getElementById('btn-bulk-cancel');
if (btnBulkCancel) {
  btnBulkCancel.addEventListener('click', () => {
    selectedSavingsIds = [];
    updateSavingsUI();
  });
}

const btnBulkDelete = document.getElementById('btn-bulk-delete');
if (btnBulkDelete) {
  btnBulkDelete.addEventListener('click', () => {
    if (confirm(`¿Estás seguro de eliminar ${selectedSavingsIds.length} registros?`)) {
      savings = savings.filter(s => !selectedSavingsIds.includes(s.id));
      selectedSavingsIds = [];
      updateLocalStorage();
      updateSavingsUI();
      updateDashboard();
    }
  });
}

const btnBulkEdit = document.getElementById('btn-bulk-edit');
const bulkEditModal = document.getElementById('bulk-edit-modal');
if (btnBulkEdit) {
  btnBulkEdit.addEventListener('click', () => {
    document.getElementById('bulk-edit-count').innerText = selectedSavingsIds.length;
    bulkEditModal.style.display = 'flex';
  });
}

// Bulk Modal Logic
const closeBulkEdit = document.getElementById('close-bulk-edit');
const cancelBulkEdit = document.getElementById('cancel-bulk-edit');
const bulkEditForm = document.getElementById('bulk-edit-form');

const hideBulkEdit = () => { if (bulkEditModal) bulkEditModal.style.display = 'none'; };
if (closeBulkEdit) closeBulkEdit.addEventListener('click', hideBulkEdit);
if (cancelBulkEdit) cancelBulkEdit.addEventListener('click', hideBulkEdit);

if (bulkEditForm) {
  bulkEditForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const newPlatform = document.getElementById('bulk-platform-select').value;
    const newCategory = document.getElementById('bulk-category-select').value;
    const newAsset = document.getElementById('bulk-asset-name').value.trim();
    const findText = document.getElementById('bulk-find-text').value;
    const replaceText = document.getElementById('bulk-replace-text').value;

    savings.forEach(s => {
      if (selectedSavingsIds.includes(s.id)) {
        if (newPlatform !== 'no-change') s.platform = newPlatform;
        if (newCategory !== 'no-change') s.category = newCategory;
        if (newAsset) s.asset = newAsset.toUpperCase();
        else if (findText) {
          s.asset = s.asset.replaceAll(findText, replaceText);
        }
      }
    });

    updateLocalStorage();
    selectedSavingsIds = [];
    updateSavingsUI();
    updateDashboard();
    hideBulkEdit();
    bulkEditForm.reset();
  });
}

// Bulk rename preview
document.getElementById('btn-bulk-rename-preview')?.addEventListener('click', () => {
  const previewEl = document.getElementById('bulk-rename-preview');
  if (!previewEl) return;
  const findText = document.getElementById('bulk-find-text').value;
  const replaceText = document.getElementById('bulk-replace-text').value;
  const newAsset = document.getElementById('bulk-asset-name').value.trim();

  const selected = savings.filter(s => selectedSavingsIds.includes(s.id));
  if (selected.length === 0) {
    previewEl.innerHTML = '<div style="padding:4px;color:var(--text-muted);font-size:0.75rem;">Sin registros seleccionados</div>';
    previewEl.style.display = 'block';
    return;
  }

  let html = '';
  for (const s of selected) {
    let newName;
    if (newAsset) newName = newAsset.toUpperCase();
    else if (findText) newName = s.asset.replaceAll(findText, replaceText);
    else newName = s.asset;

    if (newName !== s.asset) {
      html += `<div style="padding:3px 6px;font-size:0.75rem;border-bottom:1px solid var(--border);">
        <span style="color:var(--text-muted);text-decoration:line-through;">${s.asset}</span>
        <span style="color:var(--income-light);"> → ${newName}</span>
      </div>`;
    }
  }

  if (!html) {
    html = '<div style="padding:4px;color:var(--text-muted);font-size:0.75rem;">Ningún cambio</div>';
  }
  previewEl.innerHTML = html;
  previewEl.style.display = 'block';
});

// BULK SALE LOGIC
const btnBulkSell = document.getElementById('btn-bulk-sell');
const bulkSaleModal = document.getElementById('bulk-sale-modal');
const bulkSaleForm = document.getElementById('bulk-sale-form');
const bulkSaleAmount = document.getElementById('bulk-sale-amount');
const bulkSaleCurrency = document.getElementById('bulk-sale-currency');
const bulkSaleDate = document.getElementById('bulk-sale-date');
const bulkPnlPreview = document.getElementById('bulk-pnl-preview');
const bulkPnlAmount = document.getElementById('bulk-pnl-amount');
const bulkPnlPercent = document.getElementById('bulk-pnl-percent');

function openBulkSaleModal() {
  const selected = savings.filter(s => selectedSavingsIds.includes(s.id));
  if (selected.length === 0) return;

  document.getElementById('bulk-sale-count').innerText = selected.length;

  const totalCostBasis = selected.reduce((sum, s) => sum + (parseFloat(s.price) || 0), 0);
  const summaryEl = document.getElementById('bulk-sale-summary');
  summaryEl.innerHTML = selected.map(s =>
    `<div style="display:flex;justify-content:space-between;padding:2px 0;font-size:0.8rem;">
      <span><strong style="color:var(--primary-light);">${s.asset}</strong> <span style="color:var(--text-soft);">× ${s.quantity}</span></span>
      <span style="font-weight:600;">${fmt(s.price)}</span>
    </div>`
  ).join('') +
    `<div style="display:flex;justify-content:space-between;padding:6px 0 0;margin-top:4px;border-top:1px solid var(--border);font-size:0.85rem;">
    <span style="font-weight:700;">Costo Total</span>
    <span style="font-weight:800;">${fmt(totalCostBasis)}</span>
  </div>`;

  // Determine common currency or default to ARS
  const currencies = [...new Set(selected.map(s => s.currency || 'ARS'))];
  bulkSaleCurrency.value = currencies.length === 1 ? currencies[0] : 'ARS';

  bulkSaleAmount.value = '';
  bulkPnlPreview.style.display = 'none';
  bulkSaleDate.valueAsDate = new Date();
  bulkSaleModal.style.display = 'flex';
}

function closeBulkSaleModal() {
  bulkSaleModal.style.display = 'none';
}

function updateBulkSalePNL() {
  const selected = savings.filter(s => selectedSavingsIds.includes(s.id));
  const totalAmount = parseFloat(bulkSaleAmount.value) || 0;
  const totalCostBasis = selected.reduce((sum, s) => sum + (parseFloat(s.price) || 0), 0);

  if (totalAmount > 0 && totalCostBasis > 0) {
    const pnl = totalAmount - totalCostBasis;
    const pnlPerc = (pnl / totalCostBasis) * 100;

    bulkPnlPreview.style.display = 'block';
    bulkPnlAmount.innerText = fmt(pnl);
    bulkPnlPercent.innerText = (pnl >= 0 ? '+' : '') + pnlPerc.toFixed(2) + '%';

    const color = pnl >= 0 ? 'var(--income-light)' : 'var(--expense-light)';
    bulkPnlAmount.style.color = color;
    bulkPnlPercent.style.color = color;
    bulkPnlPreview.style.borderColor = pnl >= 0 ? 'var(--income)' : 'var(--expense)';
    bulkPnlPreview.style.background = pnl >= 0 ? 'rgba(16, 185, 129, 0.1)' : 'rgba(244, 63, 94, 0.1)';
  } else {
    bulkPnlPreview.style.display = 'none';
  }
}

if (btnBulkSell) {
  btnBulkSell.addEventListener('click', openBulkSaleModal);
}

if (bulkSaleAmount) {
  bulkSaleAmount.addEventListener('input', updateBulkSalePNL);
}

// Close bulk sale modal
['close-bulk-sale', 'cancel-bulk-sale'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', closeBulkSaleModal);
});

if (bulkSaleForm) {
  bulkSaleForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const totalAmount = parseFloat(bulkSaleAmount.value);
    const currency = bulkSaleCurrency.value;
    const saleDate = bulkSaleDate.value;

    if (!totalAmount || totalAmount <= 0) return;

    const selected = savings.filter(s => selectedSavingsIds.includes(s.id));
    const totalCostBasis = selected.reduce((sum, s) => sum + (parseFloat(s.price) || 0), 0);

    selected.forEach((item) => {
      const proportion = totalCostBasis > 0 ? (parseFloat(item.price) || 0) / totalCostBasis : 1 / selected.length;
      const receivedAmount = totalAmount * proportion;
      const costBasis = parseFloat(item.price) || 0;
      const pnl = receivedAmount - costBasis;
      const pnlPercent = costBasis > 0 ? (pnl / costBasis) * 100 : 0;

      closedTrades.push({
        id: generateID(),
        asset: item.asset,
        quantitySold: item.quantity,
        receivedAmount: receivedAmount,
        costBasis: costBasis,
        pnl: pnl,
        pnlPercent: pnlPercent,
        date: saleDate,
        platform: item.platform,
        currency: item.currency,
        purchaseDate: item.date
      });
    });

    // Record capital return + realized gain/loss
    const first = selected[0];
    const totalPnl = totalAmount - totalCostBasis;
    const assetNames = selected.map(s => s.asset).join(', ');
    transactions.push({
      id: generateID(),
      text: `Retorno capital - ${assetNames}`,
      amount: totalCostBasis,
      date: saleDate,
      platform: first ? first.platform : '',
      currency: currency,
      isInvestment: true
    });
    if (totalPnl !== 0) {
      transactions.push({
        id: generateID(),
        text: totalPnl > 0 ? `Ganancia venta ${assetNames}` : `Pérdida venta ${assetNames}`,
        amount: totalPnl,
        date: saleDate,
        platform: first ? first.platform : '',
        currency: currency
      });
    }

    // Remove all sold items from savings
    savings = savings.filter(s => !selectedSavingsIds.includes(s.id));
    selectedSavingsIds = [];

    updateLocalStorage();
    closeBulkSaleModal();
    updateSavingsUI();
    updateDashboard();
  });
}

// Set initial date
if (saveDate) saveDate.valueAsDate = new Date();

// ===== RECENT LIST =====
function updateRecentList(displayTransactions) {
  if (!recentList) return;
  recentList.innerHTML = '';
  const sorted = [...displayTransactions].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 6);

  if (sorted.length === 0) {
    recentList.innerHTML = '<li style="color: var(--text-muted); font-size: 0.85rem; padding: 1rem; text-align:center;">Sin movimientos</li>';
    return;
  }

  sorted.forEach(t => {
    const sign = t.amount < 0 ? 'minus' : 'plus';
    const li = document.createElement('li');
    li.innerHTML = `
      <span class="mini-dot ${sign}"></span>
      <div class="mini-info">
        <div class="mini-desc">${t.text}</div>
        <div class="mini-date">${fmtDate(t.date)} · ${t.platform}</div>
      </div>
      <span class="mini-amount ${sign}">${t.amount > 0 ? '+' : ''}${fmt(t.amount)}</span>
    `;
    recentList.appendChild(li);
  });
}

function updateDashboard() {
  const displayTransactions = getDashboardFilteredTransactions();
  const displaySavings = getDashboardFilteredSavings();
  const displayTrades = getDashboardFilteredTrades();
  updateKPIs(displayTransactions, displaySavings, displayTrades);
  updateCharts(displayTransactions, displaySavings);
  updatePnLByAssetChart(displayTrades);
  updateBalanceEvolutionChart(displayTransactions);
  updateRecentList(displayTransactions);
  updateSavingsUI();
  updateSpendByPlatformChart(displayTransactions);
}

// ===== HISTORY LIST =====

// ===== HISTORY QUICK STATS =====
function updateTopExpenseCharts(items, mode='expense') {
  const descCanvas = document.getElementById('top-desc-expense-chart');
  const platCanvas = document.getElementById('top-plat-expense-chart');
  if (!descCanvas || !platCanvas) return;

  const buildTop = (items, key, limit=10) => {
    const map = {};
    items.forEach(t => {
      const k = t[key] || 'Sin dato';
      if (!map[k]) map[k] = {count:0, total:0};
      map[k].count++;
      map[k].total += Math.abs(t.amount);
    });
    return Object.entries(map).sort((a,b)=>b[1].total - a[1].total).slice(0, limit);
  };

  const descTop = buildTop(items, 'text', 10);
  const platTop = buildTop(items, 'platform', 10);

  // Update titles
  const descCard = descCanvas.closest('div');
  const platCard = platCanvas.closest('div');
  if (descCard) {
    const h4 = descCard.querySelector('h4');
    if (h4) h4.textContent = `Top Descripciones ${mode === 'income' ? 'Ingreso' : 'Gasto'}`;
  }
  if (platCard) {
    const h4 = platCard.querySelector('h4');
    if (h4) h4.textContent = `Top Plataformas ${mode === 'income' ? 'Ingreso' : 'Gasto'}`;
  }

  const color = mode === 'income' ? '#27ae60' : '#e74c3c';

  const commonOptions = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    barThickness: 16,
    plugins: {
      legend: {display:false},
      tooltip: {
        callbacks: {
          label: ctx => `$${Number(ctx.raw).toLocaleString('es-AR', {minimumFractionDigits:2})}`
        }
      }
    },
    scales: {
      x: {
        ticks: {
          callback: v => `$${Number(v).toLocaleString('es-AR', {maximumFractionDigits:0})}`,
          font: {size:11}
        }
      },
      y: {
        ticks:{autoSkip:false, font:{size:11}},
        grid:{display:false}
      }
    }
  };

  const createBarChart = (canvas, labels, data, instanceRef) => {
    if (instanceRef) {
      instanceRef.destroy();
    }
    return new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: mode === 'income' ? 'Ingreso' : 'Gasto',
          data,
          backgroundColor: color
        }]
      },
      options: commonOptions
    });
  };

  topDescExpenseChartInstance = createBarChart(
    descCanvas,
    descTop.map(([n])=>n),
    descTop.map(([,d])=>d.total),
    topDescExpenseChartInstance
  );

  topPlatExpenseChartInstance = createBarChart(
    platCanvas,
    platTop.map(([n])=>n),
    platTop.map(([,d])=>d.total),
    topPlatExpenseChartInstance
  );
}

function updateHistoryQuickStats(filtered) {
  const qsCount = document.getElementById('qs-count');
  const qsIncome = document.getElementById('qs-income');
  const qsExpense = document.getElementById('qs-expense');
  const qsNet = document.getElementById('qs-net');
  const qsAvg = document.getElementById('qs-avg');

  if (!qsCount) return;

  const count = filtered.length;
  const incomeTx = filtered.filter(t => t.amount > 0 && !t.isTransfer && !t.isInvestment);
  const expenseTx = filtered.filter(t => t.amount < 0 && !t.isTransfer && !t.isInvestment);

  const incomeTotal = incomeTx.reduce((a,t)=>a+t.amount,0);
  const expenseTotal = Math.abs(expenseTx.reduce((a,t)=>a+t.amount,0));
  const netTotal = incomeTotal - expenseTotal;
  const totalAbs = filtered.reduce((a,t)=>a+Math.abs(t.amount),0);
  const avgTicket = count ? totalAbs / count : 0;

  qsCount.textContent = count;
  qsIncome.textContent = fmt(incomeTotal);
  qsExpense.textContent = fmt(expenseTotal);
  qsNet.textContent = fmt(netTotal);
  qsNet.style.color = netTotal >=0 ? 'var(--income-light)' : 'var(--expense-light)';
  qsAvg.textContent = fmt(avgTicket);

  const items = historyChartMode === 'income' ? incomeTx : expenseTx;
  updateTopExpenseCharts(items, historyChartMode);
}

function renderHistoryList() {
  if (!list) return;
  list.innerHTML = '';
  updateTransactionsFilterPlatformDropdown();

  let filtered = [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date));

  if (currentFilter === 'income') filtered = filtered.filter(t => t.amount > 0);
  if (currentFilter === 'expense') filtered = filtered.filter(t => t.amount < 0);

  if (currentSearchQuery) {
    const q = currentSearchQuery.toLowerCase();
    filtered = filtered.filter(t =>
      t.text.toLowerCase().includes(q) ||
      t.platform.toLowerCase().includes(q)
    );
  }

  if (transactionsFilterPlatform === '__none__') {
    filtered = filtered.filter(t => !t.platform);
  } else if (transactionsFilterPlatform) {
    filtered = filtered.filter(t => (t.platform || '') === transactionsFilterPlatform);
  }

  const yearEl = document.getElementById('history-year');
  const monthEl = document.getElementById('history-month');
  const year = yearEl?.value;
  const month = monthEl?.value;
  if (year) {
    filtered = filtered.filter(t => new Date(t.date).getFullYear() == Number(year));
  }
  if (month) {
    filtered = filtered.filter(t => (new Date(t.date).getMonth() + 1) == Number(month));
  }

  // Update summary
  const historyCount = document.getElementById('history-count');
  const historyTotal = document.getElementById('history-total');
  if (historyCount) historyCount.innerText = `${filtered.length} movimiento${filtered.length !== 1 ? 's' : ''}`;
  if (historyTotal) {
    const total = filtered.reduce((acc, t) => acc + t.amount, 0);
    historyTotal.innerText = `Total: ${total >= 0 ? '+' : ''}${fmt(total)}`;
    historyTotal.style.color = total >= 0 ? 'var(--income-light)' : 'var(--expense-light)';

  // Update quick stats
  updateHistoryQuickStats(filtered);
  }

  if (filtered.length === 0) {
    if (emptyMsg) emptyMsg.style.display = 'block';
    return;
  }
  if (emptyMsg) emptyMsg.style.display = 'none';

  filtered.forEach(t => addTransactionToHistory(t));
}

function addTransactionToHistory(t) {
  const sign = t.amount < 0 ? 'minus' : 'plus';
  const li = document.createElement('li');
  li.classList.add(sign);
  if (t.isTransfer) li.classList.add('transfer');
  const icon = t.isTransfer ? '↔' : t.amount < 0 ? '↓' : '↑';
  // Marca las cuentas que no están registradas en el panel de Cuentas
  const known = platforms.some(p => p.name === t.platform);
  const platformLabel = t.platform
    ? (known ? t.platform : `${t.platform} <span style="color:#f0a020;font-size:0.7rem;">(sin registrar)</span>`)
    : '<span style="color:#f0a020;font-size:0.7rem;">(sin cuenta)</span>';
  li.innerHTML = `
    <div class="tx-type-dot ${sign}${t.isTransfer ? ' transfer' : ''}">${icon}</div>
    <div class="tx-info">
      <div class="tx-desc">${t.text}</div>
      <div class="tx-meta">
        <span class="tx-date">${fmtDate(t.date)}</span>
        <span class="tx-platform">${platformLabel}</span>
      </div>
    </div>
    <span class="tx-amount ${sign}${t.isTransfer ? ' transfer' : ''}">${t.amount > 0 ? '+' : ''}${fmt(t.amount)}</span>
    <button class="delete-btn" onclick="removeTransaction(${t.id})">✕</button>
  `;
  list.appendChild(li);
}

// ===== FORM SIDE STATS =====
function updateFormSideStats() {
  const now = new Date();
  const thisMonth = now.getMonth();
  const thisYear = now.getFullYear();

  const sorted = [...transactions].sort((a, b) => new Date(b.date) - new Date(a.date));

  // Expenses
  const allExpenses = sorted.filter(t => t.amount < 0 && !t.isTransfer && !t.isInvestment);
  const expMonth = allExpenses.filter(t => {
    const d = new Date(t.date + 'T00:00:00');
    return d.getMonth() === thisMonth && d.getFullYear() === thisYear;
  });
  const expYear = allExpenses.filter(t => new Date(t.date + 'T00:00:00').getFullYear() === thisYear);

  const expMonthTotal = expMonth.reduce((acc, t) => acc + Math.abs(t.amount), 0);
  const expYearTotal = expYear.reduce((acc, t) => acc + Math.abs(t.amount), 0);
  const expMonthsCount = [...new Set(allExpenses.map(t => t.date.substring(0, 7)))].length || 1;
  const expAvg = allExpenses.reduce((acc, t) => acc + Math.abs(t.amount), 0) / expMonthsCount;

  const fmtEl = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = fmt(val); };
  fmtEl('form-expense-month', expMonthTotal);
  fmtEl('form-expense-year', expYearTotal);
  fmtEl('form-expense-avg', expAvg);

  // Gastos por plataforma (para el chart en la pestaña Gasto)
  updateSpendByPlatformChartForm(expMonth);

  // Incomes
  const allIncomes = sorted.filter(t => t.amount > 0 && !t.isTransfer && !t.isInvestment);
  const incMonth = allIncomes.filter(t => {
    const d = new Date(t.date + 'T00:00:00');
    return d.getMonth() === thisMonth && d.getFullYear() === thisYear;
  });
  const incYear = allIncomes.filter(t => new Date(t.date + 'T00:00:00').getFullYear() === thisYear);

  const incMonthTotal = incMonth.reduce((acc, t) => acc + t.amount, 0);
  const incYearTotal = incYear.reduce((acc, t) => acc + t.amount, 0);
  const incMonthsCount = [...new Set(allIncomes.map(t => t.date.substring(0, 7)))].length || 1;
  const incAvg = allIncomes.reduce((acc, t) => acc + t.amount, 0) / incMonthsCount;

  fmtEl('form-income-month', incMonthTotal);
  fmtEl('form-income-year', incYearTotal);

  const transferCountEl = document.getElementById('transfer-platforms-count');
  if (transferCountEl) transferCountEl.innerText = platforms.length;
  // Mini lists
  if (expenseList) {
    expenseList.innerHTML = '';
    allExpenses.slice(0, 5).forEach(t => {
      const li = document.createElement('li');
      li.innerHTML = `
          <span class="mini-dot minus"></span>
          <div class="mini-info"><div class="mini-desc">${t.text}</div><div class="mini-date">${fmtDate(t.date)}</div></div>
          <span class="mini-amount minus">${fmt(t.amount)}</span>
        `;
      expenseList.appendChild(li);
    });
  }

  if (incomeList) {
    incomeList.innerHTML = '';
    allIncomes.slice(0, 5).forEach(t => {
      const li = document.createElement('li');
      li.innerHTML = `
          <span class="mini-dot plus"></span>
          <div class="mini-info"><div class="mini-desc">${t.text}</div><div class="mini-date">${fmtDate(t.date)}</div></div>
          <span class="mini-amount plus">+${fmt(t.amount)}</span>
        `;
      incomeList.appendChild(li);
    });
  }
}


// ===== ADD TRANSACTION =====
function createTransactionFromForm(textVal, amountVal, sign, dateVal, platformVal, isSaving = false, isDeposit = false, qty = 1, targetPlatform = '', assetTicker = '', currency = 'ARS', category = 'acciones', mainCurrency = 'ARS') {
  const amount = sign * Math.abs(+amountVal);
  const transaction = {
    id: generateID(),
    text: textVal,
    amount: amount,
    date: dateVal,
    platform: platformVal,
    currency: mainCurrency // Apply main currency to available balance
  };
  if (isSaving && amount < 0) transaction.isInvestment = true;
  transactions.push(transaction);

  // Auto-savings
  if (isSaving && amount < 0) {
    const assetName = assetTicker || (textVal && textVal.includes('BTC') ? 'BTC' : (textVal || 'Activo'));
    savings.push({
      id: generateID(),
      asset: assetName.toUpperCase(),
      platform: platformVal || 'Binance',
      category: category,
      quantity: qty || 1,
      price: Math.abs(amount), // Store Total Amount
      currency: currency,
      date: dateVal
    });
    updateSavingsUI();
  }

  updateLocalStorage();
  updateFormSideStats();
  updateDashboard();
  renderHistoryList();
}


// ===== REMOVE TRANSACTION =====
function removeTransaction(id) {
  transactions = transactions.filter(t => t.id !== id);
  updateLocalStorage();
  renderHistoryList();
  updateDashboard();
  updateFormSideStats();
}

// ===== FIREBASE SYNC =====
// updateLocalStorage is defined in firebase-config.js

if (expenseForm) {
  // Toggle conditional fields
  const isSavingCheck = document.getElementById('expense-is-saving');
  const savingField = document.getElementById('expense-saving-field');

  if (isSavingCheck) {
    const savingField = document.getElementById('expense-saving-field');
    const qtyField = document.getElementById('expense-qty-field');
    const currencyField = document.getElementById('expense-currency-field');

    isSavingCheck.addEventListener('change', () => {
      const show = isSavingCheck.checked ? 'block' : 'none';
      if (savingField) savingField.style.display = show;
      if (qtyField) qtyField.style.display = show;
      if (currencyField) currencyField.style.display = show;
    });
  }

  expenseForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = document.getElementById('expense-text').value;
    const amount = document.getElementById('expense-amount').value;
    const date = document.getElementById('expense-date').value;
    const platform = document.getElementById('expense-platform-select').value;
    const isSaving = isSavingCheck ? isSavingCheck.checked : false;
    const qty = document.getElementById('expense-qty') ? (parseFloat(document.getElementById('expense-qty').value) || 1) : 1;
    const assetTicker = document.getElementById('expense-asset-ticker') ? document.getElementById('expense-asset-ticker').value : '';
    const category = document.getElementById('expense-savings-category') ? document.getElementById('expense-savings-category').value : 'acciones';
    const currency = document.getElementById('expense-currency') ? document.getElementById('expense-currency').value : 'ARS';

    const mainCurrency = document.getElementById('expense-main-currency').value;

    if (!text || !amount || !date || !platform) return;
    
    const btn = expenseForm.querySelector('.btn-submit');
    const originalHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12l7 7 7-7"/></svg> Confirmar Gasto';
    
    animateButtonLoading(btn, 'Gasto registrado', originalHTML, () => {
      createTransactionFromForm(text, amount, -1, date, platform, isSaving, false, qty, '', assetTicker, currency, category, mainCurrency);
      expenseForm.reset();
      document.getElementById('expense-date').valueAsDate = new Date();
    });
  });
}

if (incomeForm) {
  incomeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = document.getElementById('income-text').value;
    const amount = document.getElementById('income-amount').value;
    const date = document.getElementById('income-date').value;
    const platform = document.getElementById('income-platform-select').value;
    const mainCurrency = document.getElementById('income-main-currency').value;
    if (!text || !amount || !date || !platform) return;

    const btn = incomeForm.querySelector('.btn-submit');
    const originalHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19V5M5 12l7-7 7 7"/></svg> Confirmar Ingreso';
    
    animateButtonLoading(btn, 'Ingreso registrado', originalHTML, () => {
      createTransactionFromForm(text, amount, 1, date, platform, false, false, 1, '', '', 'ARS', 'acciones', mainCurrency);
      incomeForm.reset();
      document.getElementById('income-date').valueAsDate = new Date();
    });
  });
}

// ===== FILTER PILLS (History) =====
const filterPills = document.querySelectorAll('.pill');
filterPills.forEach(pill => {
  pill.addEventListener('click', () => {
    filterPills.forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    currentFilter = pill.dataset.filter;
    renderHistoryList();
  });
});

// ===== SEARCH =====
if (searchInput) {
  searchInput.addEventListener('input', () => {
    currentSearchQuery = searchInput.value.trim();
    renderHistoryList();
  });
}

const transactionsFilterPlatformEl = document.getElementById('transactions-filter-platform');
if (transactionsFilterPlatformEl) {
  transactionsFilterPlatformEl.addEventListener('change', () => {
    transactionsFilterPlatform = transactionsFilterPlatformEl.value;
    renderHistoryList();
  });
}

const historyYearEl = document.getElementById('history-year');
const historyMonthEl = document.getElementById('history-month');
if (historyYearEl) {
  historyYearEl.addEventListener('change', renderHistoryList);
}
if (historyMonthEl) {
  historyMonthEl.addEventListener('change', renderHistoryList);
}

function populateHistoryYearMonth() {
  const yearEl = document.getElementById('history-year');
  const monthEl = document.getElementById('history-month');
  if (!yearEl || !monthEl) return;
  const years = [...new Set(transactions.map(t => new Date(t.date).getFullYear()))].sort((a,b)=>b-a);
  yearEl.innerHTML = '<option value="">Todos los años</option>' + years.map(y=>`<option value="${y}">${y}</option>`).join('');
  const months = [...new Set(transactions.map(t => new Date(t.date).getMonth()+1))].sort((a,b)=>a-b);
  const monthNames = ['','Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  monthEl.innerHTML = '<option value="">Todos los meses</option>' + months.map(m=>`<option value="${m}">${monthNames[m]}</option>`).join('');
}
populateHistoryYearMonth();

// Buscador reutilizable para los selects de descripciones
let descSearchExpense = null;
let descSearchIncome = null;
let descSearchFrom = null;
let descSearchTo = null;

function normalizeDescText(value) {
  return (value || '').toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function setupDescriptionSearch(select, input, alwaysVisible = []) {
  if (!select || !input) return null;

  const applyFilter = () => {
    const query = normalizeDescText(input.value);
    Array.from(select.options).forEach(option => {
      const keep = alwaysVisible.includes(option.value) ||
        !query ||
        normalizeDescText(option.textContent).includes(query);
      option.hidden = !keep;
      option.disabled = !keep && !option.selected;
    });
  };

  const reset = () => {
    input.value = '';
    applyFilter();
  };

  input.addEventListener('input', applyFilter);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      reset();
    } else if (e.key === 'Enter' && input.value.trim()) {
      const candidate = Array.from(select.options).find(o => !o.hidden && o.value !== '__new__');
      if (candidate) {
        select.value = candidate.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      e.preventDefault();
    }
  });
  select.addEventListener('change', reset);

  const form = select.closest('form');
  if (form) form.addEventListener('reset', () => setTimeout(reset, 0));

  return { reset };
}

// Description catalog for forms
function normalizeDescriptionCatalog(catalog) {
  const src = catalog && typeof catalog === 'object' ? catalog : {};
  return {
    expense: Array.isArray(src.expense) ? src.expense : [],
    income: Array.isArray(src.income) ? src.income : [],
    hidden: Array.isArray(src.hidden) ? src.hidden : []
  };
}
function loadDescriptionCatalog() {
  if (window.descriptionCatalog) {
    return normalizeDescriptionCatalog(window.descriptionCatalog);
  }
  let parsed = null;
  const raw = localStorage.getItem('descriptionCatalog');
  if (raw) {
    try { parsed = JSON.parse(raw); } catch {}
  }
  window.descriptionCatalog = normalizeDescriptionCatalog(parsed);
  return window.descriptionCatalog;
}
function saveDescriptionCatalog(catalog) {
  const normalized = normalizeDescriptionCatalog(catalog);
  window.descriptionCatalog = normalized;
  localStorage.setItem('descriptionCatalog', JSON.stringify(normalized));
  // Sincroniza con la nube (igual que el resto de los datos)
  if (typeof updateLocalStorage === 'function') updateLocalStorage();
}
function populateDescriptionSelects() {
  const expenseSelect = document.getElementById('expense-text');
  const incomeSelect = document.getElementById('income-text');
  if (!expenseSelect || !incomeSelect) return;
  const catalog = loadDescriptionCatalog();
  const hidden = new Set(catalog.hidden);
  // Fill from catalog or from transactions if empty
  const expenseDescs = new Set([...catalog.expense]);
  transactions.filter(t => t.amount < 0 && !t.isTransfer && !t.isInvestment).forEach(t => expenseDescs.add(t.text));
  const incomeDescs = new Set([...catalog.income]);
  transactions.filter(t => t.amount > 0 && !t.isTransfer && !t.isInvestment).forEach(t => incomeDescs.add(t.text));
  const clean = set => [...set].filter(d => d && !hidden.has(d)).sort();
  const expenseOptions = clean(expenseDescs).map(d => `<option value="${d}">${d}</option>`).join('') + '<option value="__new__">+ Nueva descripción...</option>';
  const incomeOptions = clean(incomeDescs).map(d => `<option value="${d}">${d}</option>`).join('') + '<option value="__new__">+ Nueva descripción...</option>';
  const prevExpense = expenseSelect.value;
  const prevIncome = incomeSelect.value;
  expenseSelect.innerHTML = expenseOptions;
  incomeSelect.innerHTML = incomeOptions;
  if (prevExpense && [...expenseSelect.options].some(o => o.value === prevExpense)) expenseSelect.value = prevExpense;
  if (prevIncome && [...incomeSelect.options].some(o => o.value === prevIncome)) incomeSelect.value = prevIncome;
  // Handler for new description
  const handleNew = (select, type) => {
    select.onchange = () => {
      if (select.value === '__new__') {
        const newDesc = prompt('Nueva descripción:');
        if (newDesc && newDesc.trim()) {
          const cat = loadDescriptionCatalog();
          if (!cat[type].includes(newDesc.trim())) {
            cat[type].push(newDesc.trim());
            saveDescriptionCatalog(cat);
          }
          populateDescriptionSelects();
          select.value = newDesc.trim();
        } else {
          // revert
          populateDescriptionSelects();
        }
      }
    };
  };
  handleNew(expenseSelect, 'expense');
  handleNew(incomeSelect, 'income');
  if (descSearchExpense) descSearchExpense.reset();
  if (descSearchIncome) descSearchIncome.reset();
}
populateDescriptionSelects();

descSearchExpense = setupDescriptionSearch(document.getElementById('expense-text'), document.getElementById('expense-text-search'), ['__new__']);
descSearchIncome = setupDescriptionSearch(document.getElementById('income-text'), document.getElementById('income-text-search'), ['__new__']);

const chartModeExpenseBtn = document.getElementById('chart-mode-expense');
const chartModeIncomeBtn = document.getElementById('chart-mode-income');
if (chartModeExpenseBtn) {
  chartModeExpenseBtn.addEventListener('click', () => {
    historyChartMode = 'expense';
    chartModeExpenseBtn.classList.add('active');
    chartModeIncomeBtn.classList.remove('active');
    renderHistoryList();
  });
}
if (chartModeIncomeBtn) {
  chartModeIncomeBtn.addEventListener('click', () => {
    historyChartMode = 'income';
    chartModeIncomeBtn.classList.add('active');
    chartModeExpenseBtn.classList.remove('active');
    renderHistoryList();
  });
}

// Unificar descripciones
const btnUnifyDesc = document.getElementById('btn-unify-desc');
const btnManageDesc = document.getElementById('btn-manage-descriptions');
const modalUnifyDesc = document.getElementById('modal-unify-desc');
const selectFrom = document.getElementById('unify-desc-from');
const selectTo = document.getElementById('unify-desc-to');
const btnUnifyCancel = document.getElementById('unify-desc-cancel');
const btnUnifyConfirm = document.getElementById('unify-desc-confirm');

descSearchFrom = setupDescriptionSearch(selectFrom, document.getElementById('unify-desc-from-search'));
descSearchTo = setupDescriptionSearch(selectTo, document.getElementById('unify-desc-to-search'));

function openUnifyModal() {
  if (!modalUnifyDesc) return;
  const descSet = [...new Set(transactions.map(t => t.text).filter(Boolean))].sort();
  const options = descSet.map(d => `<option value="${d}">${d}</option>`).join('');
  if (selectFrom) selectFrom.innerHTML = options;
  if (selectTo) selectTo.innerHTML = options;
  // Populate list with counts and actions, split by type
  const descListEl = document.getElementById('desc-list');
  if (descListEl) {
    const catalog = loadDescriptionCatalog();
    const hiddenSet = new Set(catalog.hidden);
    const countsExpense = {};
    const countsIncome = {};
    const expenseSet = new Set();
    const incomeSet = new Set();
    transactions.forEach(t => {
      const d = t.text || 'Sin descripción';
      if (t.amount < 0 && !t.isTransfer && !t.isInvestment) {
        expenseSet.add(d);
        countsExpense[d] = (countsExpense[d] || 0) + 1;
      } else if (t.amount > 0 && !t.isTransfer && !t.isInvestment) {
        incomeSet.add(d);
        countsIncome[d] = (countsIncome[d] || 0) + 1;
      }
    });
    // El catálogo puede contener descripciones sin movimientos todavía
    catalog.expense.forEach(d => expenseSet.add(d));
    catalog.income.forEach(d => incomeSet.add(d));
    expenseSet.forEach(d => { if (hiddenSet.has(d)) { expenseSet.delete(d); incomeSet.delete(d); } });
    incomeSet.forEach(d => { if (hiddenSet.has(d)) { expenseSet.delete(d); incomeSet.delete(d); } });

    const renderSection = (title, set, counts) => {
      const items = [...set].filter(Boolean).sort();
      if (items.length === 0) return '';
      return `<div style="margin-bottom:1rem;">
        <h5 style="margin:0 0 0.5rem 0;font-size:0.85rem;color:var(--text-muted);">${title}</h5>
        ${items.map(d => `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;padding:0.4rem 0.5rem;border:1px solid var(--border);border-radius:var(--radius-sm);background:#222;margin-bottom:0.35rem;width:100%;box-sizing:border-box;">
            <div style="min-width:0;overflow-wrap:anywhere;">
              <div style="font-weight:600;">${d}</div>
              <div style="font-size:0.75rem;color:var(--text-muted);">${counts[d]||0} movimiento(s)</div>
            </div>
            <div style="display:flex;gap:0.35rem;flex:0 0 auto;">
              <button data-desc="${d}" class="btn-edit-desc" style="padding:0.3rem 0.6rem;border:1px solid var(--border);border-radius:var(--radius-sm);background:transparent;color:#8ab4f8;cursor:pointer;font-size:0.75rem;">Editar</button>
              <button data-desc="${d}" class="btn-hide-desc" style="padding:0.3rem 0.6rem;border:1px solid var(--border);border-radius:var(--radius-sm);background:transparent;color:var(--expense-light);cursor:pointer;font-size:0.75rem;">Ocultar</button>
            </div>
          </div>
        `).join('')}
      </div>`;
    };

    const hiddenItems = [...hiddenSet].filter(Boolean).sort();
    const renderHidden = hiddenItems.length === 0 ? '' : `
      <div style="margin-bottom:1rem;">
        <h5 style="margin:0 0 0.5rem 0;font-size:0.85rem;color:var(--text-muted);">Ocultas (no se muestran en los desplegables, los movimientos se conservan)</h5>
        ${hiddenItems.map(d => `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;padding:0.4rem 0.5rem;border:1px solid var(--border);border-radius:var(--radius-sm);background:#1c1c1c;margin-bottom:0.35rem;opacity:.8;width:100%;box-sizing:border-box;">
            <div style="font-weight:600;min-width:0;overflow-wrap:anywhere;">${d}</div>
            <button data-desc="${d}" class="btn-restore-desc" style="padding:0.3rem 0.6rem;border:1px solid var(--border);border-radius:var(--radius-sm);background:transparent;color:#27ae60;cursor:pointer;font-size:0.75rem;white-space:nowrap;flex:0 0 auto;">Restaurar</button>
          </div>
        `).join('')}
      </div>`;

    descListEl.innerHTML = renderSection('Gastos', expenseSet, countsExpense) + renderSection('Ingresos', incomeSet, countsIncome) + renderHidden;

    // Ocultar (no borra movimientos)
    descListEl.querySelectorAll('.btn-hide-desc').forEach(btn => {
      btn.addEventListener('click', () => {
        const d = btn.getAttribute('data-desc');
        if (!confirm(`¿Ocultar "${d}" de los desplegables?\nLos movimientos NO se eliminan, solo deja de ofrecerse como descripción nueva.`)) return;
        const cat = loadDescriptionCatalog();
        if (!cat.hidden.includes(d)) cat.hidden.push(d);
        cat.expense = cat.expense.filter(x => x !== d);
        cat.income = cat.income.filter(x => x !== d);
        saveDescriptionCatalog(cat);
        populateDescriptionSelects();
        openUnifyModal();
        renderHistoryList();
      });
    });
    // Restaurar descripción oculta
    descListEl.querySelectorAll('.btn-restore-desc').forEach(btn => {
      btn.addEventListener('click', () => {
        const d = btn.getAttribute('data-desc');
        const cat = loadDescriptionCatalog();
        cat.hidden = cat.hidden.filter(x => x !== d);
        const isExpense = transactions.some(t => t.text === d && t.amount < 0);
        const isIncome = transactions.some(t => t.text === d && t.amount > 0);
        if (isExpense && !cat.expense.includes(d)) cat.expense.push(d);
        if (isIncome && !cat.income.includes(d)) cat.income.push(d);
        if (!isExpense && !isIncome && !cat.expense.includes(d)) cat.expense.push(d);
        saveDescriptionCatalog(cat);
        populateDescriptionSelects();
        openUnifyModal();
      });
    });
    // Attach edit handlers
    descListEl.querySelectorAll('.btn-edit-desc').forEach(btn => {
      btn.addEventListener('click', () => {
        const oldD = btn.getAttribute('data-desc');
        const newD = prompt('Editar descripción:', oldD);
        if (!newD || !newD.trim() || newD.trim() === oldD) return;
        if (!confirm(`¿Renombrar "${oldD}" a "${newD.trim()}" en todos los movimientos?`)) return;
        let changed = 0;
        transactions.forEach(t => {
          if (t.text === oldD) { t.text = newD.trim(); changed++; }
        });
        // Update description catalog
        const cat = loadDescriptionCatalog();
        for (const type of ['expense','income']) {
          const idx = cat[type].indexOf(oldD);
          if (idx !== -1) {
            cat[type][idx] = newD.trim();
          }
          if (!cat[type].includes(newD.trim())) {
            cat[type].push(newD.trim());
          }
        }
        cat.hidden = cat.hidden.filter(x => x !== oldD);
        saveDescriptionCatalog(cat);
        populateDescriptionSelects();
        openUnifyModal();
        renderHistoryList();
        alert(`Se renombraron ${changed} movimiento(s).`);
      });
    });
  }
  // Add description handler
  const addBtn = document.getElementById('add-desc-btn');
  const newDescInput = document.getElementById('new-desc-input');
  const newDescType = document.getElementById('new-desc-type');
  if (addBtn && newDescInput && newDescType) {
    addBtn.onclick = () => {
      const val = newDescInput.value.trim();
      if (!val) return alert('Ingresá una descripción.');
      const cat = loadDescriptionCatalog();
      const type = newDescType.value;
      if (!cat[type].includes(val)) {
        cat[type].push(val);
        saveDescriptionCatalog(cat);
        populateDescriptionSelects();
        alert('Descripción agregada al catálogo.');
        newDescInput.value = '';
        openUnifyModal();
      } else {
        alert('Descripción ya existe en el catálogo.');
      }
    };
  }
  if (descSearchFrom) descSearchFrom.reset();
  if (descSearchTo) descSearchTo.reset();
  modalUnifyDesc.style.display = 'flex';
}
function closeUnifyModal() {
  if (modalUnifyDesc) modalUnifyDesc.style.display = 'none';
}
if (btnUnifyDesc) btnUnifyDesc.addEventListener('click', openUnifyModal);
if (btnManageDesc) btnManageDesc.addEventListener('click', openUnifyModal);
if (btnUnifyCancel) btnUnifyCancel.addEventListener('click', closeUnifyModal);
if (btnUnifyConfirm) btnUnifyConfirm.addEventListener('click', () => {
  const from = selectFrom?.value;
  const to = selectTo?.value;
  if (!from || !to || from === to) {
    alert('Seleccioná dos descripciones distintas.');
    return;
  }
  if (!confirm(`¿Unificar ${from} en ${to}? Esta acción afecta a todos los movimientos.`)) return;
  let changed = 0;
  transactions.forEach(t => {
    if (t.text === from) {
      t.text = to;
      changed++;
    }
  });
  // Mantener el catálogo de descripciones sincronizado
  const cat = loadDescriptionCatalog();
  for (const type of ['expense', 'income']) {
    cat[type] = cat[type].filter(d => d !== from);
    if (!cat[type].includes(to)) cat[type].push(to);
  }
  cat.hidden = cat.hidden.filter(d => d !== from);
  // saveDescriptionCatalog sincroniza con la nube (incluye los movimientos renombrados)
  saveDescriptionCatalog(cat);
  populateDescriptionSelects();
  closeUnifyModal();
  renderHistoryList();
  alert(`Unificados ${changed} movimiento(s).`);
});

if (savingsSearchInput) {
  savingsSearchInput.addEventListener('input', () => {
    savingsSearchQuery = savingsSearchInput.value.trim().toLowerCase();
    updateSavingsFilterClearBtn();
    updateSavingsUI();
  });
}

const tradesSearchInput = document.getElementById('trades-search-input');
if (tradesSearchInput) {
  tradesSearchInput.addEventListener('input', () => {
    tradesSearchQuery = tradesSearchInput.value.trim().toLowerCase();
    renderClosedTradesTable();
  });
}

const savingsFilterPlatformEl = document.getElementById('savings-filter-platform');
if (savingsFilterPlatformEl) {
  savingsFilterPlatformEl.addEventListener('change', () => {
    savingsFilterPlatform = savingsFilterPlatformEl.value;
    updateSavingsFilterClearBtn();
    updateSavingsUI();
  });
}

const savingsFilterCategoryEl = document.getElementById('savings-filter-category');
if (savingsFilterCategoryEl) {
  savingsFilterCategoryEl.addEventListener('change', () => {
    savingsFilterCategory = savingsFilterCategoryEl.value;
    updateSavingsFilterClearBtn();
    updateSavingsUI();
  });
}

const savingsFilterClearBtn = document.getElementById('savings-filter-clear');
if (savingsFilterClearBtn) {
  savingsFilterClearBtn.addEventListener('click', () => {
    savingsSearchQuery = '';
    savingsFilterPlatform = '';
    savingsFilterCategory = '';
    if (savingsSearchInput) savingsSearchInput.value = '';
    if (savingsFilterPlatformEl) savingsFilterPlatformEl.value = '';
    if (savingsFilterCategoryEl) savingsFilterCategoryEl.value = '';
    updateSavingsFilterClearBtn();
    updateSavingsUI();
  });
}

// ===== DASHBOARD FILTERS =====
filterYear.addEventListener('change', () => updateDashboard());
filterMonth.addEventListener('change', () => updateDashboard());

// ===== SET DEFAULT DATES =====
const expDateEl = document.getElementById('expense-date');
const incDateEl = document.getElementById('income-date');
if (expDateEl) expDateEl.valueAsDate = new Date();
if (incDateEl) incDateEl.valueAsDate = new Date();

// ===== SETTINGS LOGIC =====
const sidebarUserInfo = document.getElementById('sidebar-user-info');
const settingsPopover = document.getElementById('settings-popover');
const closeSettingsBtn = document.getElementById('close-settings');
const darkModeToggle = document.getElementById('dark-mode-toggle');
const settingsNameInput = document.getElementById('settings-name');
const saveSettingsNameBtn = document.getElementById('save-settings-name');
const logoutSettingsBtn = document.getElementById('logout-settings');

// Toggle Popover
sidebarUserInfo.addEventListener('click', (e) => {
  // Prevent toggle if clicking inside the popover itself (unless it's the close button)
  if (e.target.closest('.settings-popover') && !e.target.closest('.close-popover')) {
    return;
  }
  settingsPopover.classList.toggle('active');

  // Pre-fill name if available
  const currentName = document.getElementById('sidebar-email').innerText;
  if (currentName && !currentName.includes('@')) {
    settingsNameInput.value = currentName;
  }
});

// Close Button
closeSettingsBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  settingsPopover.classList.remove('active');
});

// Click Outside to close
document.addEventListener('click', (e) => {
  if (!sidebarUserInfo.contains(e.target)) {
    settingsPopover.classList.remove('active');
  }
});

// Dark Mode Logic
const isDarkMode = localStorage.getItem('theme') !== 'light';
darkModeToggle.checked = !isDarkMode; // Switch is "Dark Mode Toggle", but logic is often inverted or straightforward
// Wait, the toggle label is "Tema Oscuro". If checked, it should be dark.
// But the app is dark by default. So if checked = Dark, unchecked = Light.
darkModeToggle.checked = isDarkMode;
if (!isDarkMode) document.body.classList.add('light-mode');

darkModeToggle.addEventListener('change', () => {
  if (darkModeToggle.checked) {
    document.body.classList.remove('light-mode');
    localStorage.setItem('theme', 'dark');
  } else {
    document.body.classList.add('light-mode');
    localStorage.setItem('theme', 'light');
  }
});

// Save Name Logic
saveSettingsNameBtn.addEventListener('click', () => {
  const newName = settingsNameInput.value.trim();
  if (!newName) return;

  const user = auth.currentUser;
  if (user) {
    user.updateProfile({
      displayName: newName
    }).then(() => {
      // Update UI
      document.getElementById('sidebar-email').innerText = newName;
      document.getElementById('sidebar-avatar').innerText = newName[0].toUpperCase();

      // Visual feedback
      saveSettingsNameBtn.innerText = '✓';
      setTimeout(() => { saveSettingsNameBtn.innerText = 'Guardar Nombre'; }, 2000); // Revert text
    }).catch(err => alert(err.message));
  }
});

// Logout from settings
logoutSettingsBtn.addEventListener('click', () => {
  auth.signOut();
});

// ===== BULK IMPORT (Modal) =====
const btnBulkImport = document.getElementById('btn-bulk-import');
const bulkImportModal = document.getElementById('bulk-import-modal');
const bulkImportText = document.getElementById('bulk-import-text');
const bulkImportFile = document.getElementById('bulk-import-file');
const btnBulkImportFile = document.getElementById('btn-bulk-import-file');
const btnBulkImportConfirm = document.getElementById('btn-bulk-import-confirm');
const closeBulkImport = document.getElementById('close-bulk-import');
const cancelBulkImport = document.getElementById('cancel-bulk-import');

let bulkImportData = [];

function openBulkImportModal() {
  if (!bulkImportModal) return;
  bulkImportText.value = '';
  document.getElementById('bulk-import-filename').innerText = '';
  document.getElementById('bulk-import-preview').style.display = 'none';
  document.getElementById('bulk-import-errors').style.display = 'none';
  btnBulkImportConfirm.disabled = true;
  bulkImportFile.value = '';
  bulkImportData = [];
  bulkImportModal.style.display = 'flex';
}

function closeBulkImportModal() {
  if (bulkImportModal) bulkImportModal.style.display = 'none';
}

if (btnBulkImport) {
  btnBulkImport.addEventListener('click', openBulkImportModal);
}

if (btnBulkImportFile && bulkImportFile) {
  btnBulkImportFile.addEventListener('click', () => bulkImportFile.click());
  bulkImportFile.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    document.getElementById('bulk-import-filename').innerText = file.name;
    const reader = new FileReader();
    reader.onload = (event) => {
      bulkImportText.value = event.target.result;
      bulkImportData = parseBulkImportInput(event.target.result);
      validateBulkImport(bulkImportData);
      renderBulkImportPreview(bulkImportData);
      const errs = bulkImportData.filter(r => !r.valid);
      const errEl = document.getElementById('bulk-import-errors');
      if (errs.length > 0) {
        errEl.innerHTML = errs.map(e => `<div>• Fila ${bulkImportData.indexOf(e) + 1}: ${e.error}</div>`).join('');
        errEl.style.display = 'block';
      } else {
        errEl.style.display = 'none';
      }
    };
    reader.readAsText(file);
    bulkImportFile.value = '';
  });
}

if (bulkImportText) {
  bulkImportText.addEventListener('input', () => {
    const text = bulkImportText.value;
    if (!text.trim()) {
      document.getElementById('bulk-import-preview').style.display = 'none';
      document.getElementById('bulk-import-errors').style.display = 'none';
      btnBulkImportConfirm.disabled = true;
      return;
    }
    bulkImportData = parseBulkImportInput(text);
    validateBulkImport(bulkImportData);
    renderBulkImportPreview(bulkImportData);
    const errs = bulkImportData.filter(r => !r.valid);
    const errEl = document.getElementById('bulk-import-errors');
    if (errs.length > 0) {
      errEl.innerHTML = errs.map((e, i) => `<div>• Fila ${i + 1}: ${e.error}</div>`).join('');
      errEl.style.display = 'block';
    } else {
      errEl.style.display = 'none';
    }
  });
}

if (btnBulkImportConfirm) {
  btnBulkImportConfirm.addEventListener('click', processBulkImport);
}

[closeBulkImport, cancelBulkImport].forEach(el => {
  if (el) el.addEventListener('click', closeBulkImportModal);
});

function parseBulkImportInput(text) {
  if (!text || !text.trim()) return [];

  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length < 2) return [];

  const firstLine = lines[0];
  const separator = firstLine.includes('\t') ? '\t' : firstLine.includes(';') ? ';' : ',';

  const isHeader = (line) => {
    const upper = line.toUpperCase();
    return upper.includes('ACTIVO') || upper.includes('TIPO') || upper.includes('TICKER');
  };

  let startIdx = 0;
  let headers = null;
  if (isHeader(lines[0])) {
    headers = lines[0].split(separator).map(h => h.trim().replace(/^["']|["']$/g, '').toUpperCase());
    startIdx = 1;
  } else {
    headers = ['ACTIVO', 'TIPO', 'CANTIDAD', 'MONTO_TOTAL', 'COSTO_TOTAL', 'PRECIO_COMPRA', 'PLATAFORMA', 'MONEDA', 'FECHA'];
  }

  const getCol = (row, keys) => {
    const idx = headers.findIndex(h => keys.some(k => h.includes(k)));
    return idx >= 0 ? (row[idx] || '').trim().replace(/^["']|["']$/g, '') : '';
  };

  const parseSmart = (val) => {
    if (!val || val === '') return 0;
    let n = val.toString().trim().replace(/[^\d,.-]/g, '');
    if (n.includes(',') && n.includes('.')) {
      if (n.indexOf('.') < n.indexOf(',')) n = n.replace(/\./g, '').replace(',', '.');
      else n = n.replace(/,/g, '');
    } else if (n.includes(',')) {
      n = n.replace(',', '.');
    }
    if (n.split('.').length > 2) n = n.replace(/\./g, '');
    return parseFloat(n) || 0;
  };

  const results = [];
  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(separator).map(v => v.trim().replace(/^["']|["']$/g, ''));
    if (cols.length < 3) continue;

    const asset = getCol(cols, ['ACTIVO', 'TICKER', 'INSTRUMENTO', 'SYMBOL']).toUpperCase();
    const tipoRaw = getCol(cols, ['TIPO', 'TYPE', 'KIND']).toLowerCase();
    const qty = parseSmart(getCol(cols, ['CANTIDAD', 'CANT.', 'QUANTITY', 'QTY']));
    const amount = parseSmart(getCol(cols, ['MONTO_TOTAL', 'MONTO_VENTA', 'TOTAL_VENTA', 'TOTAL', 'IMPORTE', 'RECIBIDO']));
    const costTotal = parseSmart(getCol(cols, ['COSTO_TOTAL', 'TOTAL_COMPRA', 'INVERSION_TOTAL', 'PURCHASE_TOTAL', 'MONTO_COMPRA']));
    const unitCost = parseSmart(getCol(cols, ['PRECIO_COMPRA', 'COSTO_ORIGINAL', 'COSTO_COMPRA', 'P_COMPRA', 'UNIT_COST', 'COSTO_UNITARIO', 'P.COMPRA']));
    const platform = getCol(cols, ['PLATAFORMA', 'BROKER', 'ORIGEN', 'PLATFORM']) || 'Importado';
    let currency = (getCol(cols, ['MONEDA']) || 'ARS').replace(/[^a-zA-Z]/g, '').toUpperCase().substring(0, 3);
    if (currency.length < 2) currency = 'ARS';
    let rawDate = getCol(cols, ['FECHA']) || new Date().toISOString().split('T')[0];
    if (rawDate.includes('/')) {
      const p = rawDate.split('/');
      if (p.length === 3) {
        if (p[2].length === 4) rawDate = `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`;
        else if (p[0].length === 4) rawDate = `${p[0]}-${p[1].padStart(2, '0')}-${p[2].padStart(2, '0')}`;
      }
    }

    let tipo = '';
    if (tipoRaw.includes('venta')) tipo = 'Venta';
    else if (tipoRaw.includes('compra') || tipoRaw.includes('buy')) tipo = 'Compra';
    else tipo = tipoRaw;

    results.push({ asset, tipo, qty, amount, costTotal, unitCost, platform, currency, rawDate, valid: true, error: '' });
  }
  return results;
}

function validateBulkImport(data) {
  const errors = [];
  data.forEach((row, i) => {
    if (!row.asset) { row.valid = false; row.error = 'Sin activo'; errors.push(`Fila ${i + 1}: sin activo`); return; }
    if (!['compra', 'venta'].includes(row.tipo.toLowerCase())) { row.valid = false; row.error = 'Tipo inválido (Compra/Venta)'; errors.push(`Fila ${i + 1}: tipo "${row.tipo}" inválido`); return; }
    if (!row.qty || row.qty <= 0) { row.valid = false; row.error = 'Cantidad inválida'; errors.push(`Fila ${i + 1}: cantidad inválida`); return; }
    if (!row.amount || row.amount <= 0) { row.valid = false; row.error = 'Monto inválido'; errors.push(`Fila ${i + 1}: monto inválido`); return; }
    if (!row.rawDate || !row.rawDate.match(/^\d{4}-\d{2}-\d{2}$/)) { row.valid = false; row.error = 'Fecha inválida (YYYY-MM-DD)'; errors.push(`Fila ${i + 1}: fecha inválida`); return; }
    if (row.tipo.toLowerCase() === 'venta') {
      if (!row.costTotal && !row.unitCost) { row.valid = false; row.error = 'Venta requiere COSTO_TOTAL o PRECIO_COMPRA'; errors.push(`Fila ${i + 1}: venta sin costo`); return; }
    }
    row.valid = true;
    row.error = '';
  });
  return errors;
}

function renderBulkImportPreview(data) {
  const tbody = document.getElementById('bulk-import-tbody');
  tbody.innerHTML = '';
  let validCount = 0;

  data.forEach(row => {
    if (row.valid) validCount++;
    const tr = document.createElement('tr');
    tr.style.borderBottom = '1px solid var(--border)';
    const tipoLabel = row.tipo.toLowerCase() === 'venta' ? 'Venta' : 'Compra';
    const tipoColor = row.tipo.toLowerCase() === 'venta' ? 'var(--expense-light)' : 'var(--income-light)';
    const costDisplay = row.costTotal > 0 ? fmt(row.costTotal) : (row.unitCost > 0 ? fmt(row.unitCost) + ' x ' + row.qty : '—');
    const unitPrice = row.costTotal > 0 && row.qty > 0 ? row.costTotal / row.qty : (row.unitCost || 0);
    tr.innerHTML = `
      <td style="padding:0.4rem 0.5rem;font-weight:600;color:${row.valid ? (row.tipo.toLowerCase() === 'venta' ? 'var(--expense-light)' : 'var(--income-light)') : 'var(--expense-light)'};">${row.asset || '---'}</td>
      <td style="padding:0.4rem 0.5rem;color:${tipoColor};font-weight:600;">${tipoLabel}</td>
      <td style="padding:0.4rem 0.5rem;text-align:right;">${row.qty.toLocaleString('es-AR')}</td>
      <td style="padding:0.4rem 0.5rem;text-align:right;">${fmt(row.amount)}</td>
      <td style="padding:0.4rem 0.5rem;text-align:right;">${costDisplay}</td>
      <td style="padding:0.4rem 0.5rem;text-align:right;">${unitPrice > 0 ? fmt(unitPrice) : '—'}</td>
      <td style="padding:0.4rem 0.5rem;">${row.platform || '---'}</td>
      <td style="padding:0.4rem 0.5rem;">${row.currency}</td>
      <td style="padding:0.4rem 0.5rem;">${row.rawDate || '---'}</td>
      <td style="padding:0.4rem 0.5rem;text-align:center;">${row.valid ? '<span style="color:var(--income-light);">✓</span>' : `<span style="color:var(--expense-light);font-size:0.7rem;" title="${row.error}">✕</span>`}</td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById('bulk-import-count').innerText = `${validCount}/${data.length} válidos`;
  document.getElementById('bulk-import-preview').style.display = 'block';
  btnBulkImportConfirm.disabled = validCount === 0;
}

function processBulkImport() {
  let addedSavings = 0;
  let addedTrades = 0;

  bulkImportData.forEach(row => {
    if (!row.valid) return;

    const isVenta = row.tipo.toLowerCase() === 'venta';
    const asset = row.asset.toUpperCase();
    const platform = row.platform;
    const currency = row.currency;
    const date = row.rawDate;
    const qty = row.qty;
    const amount = row.amount;

    if (isVenta) {
      let totalCostBasis = 0;
      if (row.costTotal > 0) {
        totalCostBasis = row.costTotal;
      } else if (row.unitCost > 0) {
        totalCostBasis = row.unitCost * qty;
      }

      const pnl = totalCostBasis > 0 ? (amount - totalCostBasis) : 0;
      const pnlPerc = totalCostBasis > 0 ? (pnl / totalCostBasis) * 100 : 0;

      closedTrades.push({
        id: generateID(),
        asset: asset,
        quantitySold: qty,
        receivedAmount: amount,
        costBasis: totalCostBasis,
        pnl: pnl,
        pnlPercent: pnlPerc,
        date: date,
        platform: platform,
        currency: currency
      });
      addedTrades++;
    } else {
      savings.push({
        id: generateID(),
        asset: asset,
        platform: platform,
        quantity: qty,
        price: amount,
        currency: currency,
        date: date
      });
      addedSavings++;
    }
  });

  updateLocalStorage();
  closeBulkImportModal();
  updateSavingsUI();
  updateDashboard();
  updatePlatformsUI();

  const msg = [];
  if (addedSavings > 0) msg.push(`${addedSavings} compra${addedSavings !== 1 ? 's' : ''}`);
  if (addedTrades > 0) msg.push(`${addedTrades} venta${addedTrades !== 1 ? 's' : ''}`);
  if (msg.length > 0) alert(`Importados: ${msg.join(' y ')}`);
}


function seedPersonalSavings() {
  const seedData = [{ "id": 37158155, "asset": "SPY", "platform": "IOL", "quantity": 1.0, "price": 49500.0, "date": "2026-03-17" }, { "id": 21140851, "asset": "FSLR", "platform": "IOL", "quantity": 12.0, "price": 191400.0, "date": "2026-03-10" }, { "id": 25501307, "asset": "GOOGL", "platform": "IOL", "quantity": 25.0, "price": 193750.0, "date": "2026-02-13" }, { "id": 75846083, "asset": "FXI", "platform": "IOL", "quantity": 12.0, "price": 144000.0, "date": "2026-01-30" }, { "id": 70934678, "asset": "F", "platform": "IOL", "quantity": 7.0, "price": 143780.0, "date": "2026-01-27" }, { "id": 81669968, "asset": "SHOP", "platform": "IOL", "quantity": 75.0, "price": 145200.0, "date": "2026-01-26" }, { "id": 10377480, "asset": "SPY", "platform": "IOL", "quantity": 6.0, "price": 315600.0, "date": "2026-01-26" }, { "id": 68914973, "asset": "QCOM", "platform": "IOL", "quantity": 6.0, "price": 129900.0, "date": "2026-01-22" }, { "id": 20287443, "asset": "PYPL", "platform": "IOL", "quantity": 16.0, "price": 168000.0, "date": "2026-01-20" }, { "id": 77122218, "asset": "MA", "platform": "IOL", "quantity": 6.0, "price": 150000.0, "date": "2026-01-15" }, { "id": 76759041, "asset": "NIOD", "platform": "IOL", "quantity": 120.0, "price": 150.0, "date": "2026-01-13" }, { "id": 15153854, "asset": "SONY", "platform": "IOL", "quantity": 22.0, "price": 105380.0, "date": "2026-01-12" }, { "id": 48835800, "asset": "AAPL", "platform": "IOL", "quantity": 10.0, "price": 197000.0, "date": "2026-01-09" }, { "id": 71805320, "asset": "AVGO", "platform": "IOL", "quantity": 20.0, "price": 268800.0, "date": "2026-01-07" }, { "id": 73637071, "asset": "TSLA", "platform": "IOL", "quantity": 4.0, "price": 178000.0, "date": "2026-01-07" }, { "id": 19935659, "asset": "TXAR", "platform": "IOL", "quantity": 42.0, "price": 31710.0, "date": "2026-01-07" }, { "id": 80575966, "asset": "NKE", "platform": "IOL", "quantity": 5.0, "price": 36850.0, "date": "2025-12-23" }, { "id": 66279136, "asset": "BABA", "platform": "IOL", "quantity": 8.0, "price": 207360.0, "date": "2025-12-22" }, { "id": 43673307, "asset": "OZC7O", "platform": "IOL", "quantity": 157000.0, "price": 157000.0, "date": "2025-12-18" }, { "id": 54662699, "asset": "TXAR", "platform": "IOL", "quantity": 275.0, "price": 203500.0, "date": "2025-12-18" }, { "id": 83747445, "asset": "AMZN", "platform": "IOL", "quantity": 30.0, "price": 72450.0, "date": "2025-12-17" }, { "id": 15877896, "asset": "MSFT", "platform": "IOL", "quantity": 6.0, "price": 147600.0, "date": "2025-12-17" }, { "id": 84615107, "asset": "GLD", "platform": "IOL", "quantity": 10.0, "price": 118500.0, "date": "2025-12-12" }, { "id": 78463327, "asset": "FXI", "platform": "IOL", "quantity": 10.0, "price": 118100.0, "date": "2025-12-11" }, { "id": 80282313, "asset": "NFLX", "platform": "IOL", "quantity": 35.0, "price": 105000.0, "date": "2025-12-09" }, { "id": 33857992, "asset": "SPOT", "platform": "IOL", "quantity": 2.0, "price": 62920.0, "date": "2025-12-09" }, { "id": 89955360, "asset": "XLU", "platform": "IOL", "quantity": 10.0, "price": 42800.0, "date": "2025-12-09" }, { "id": 55696975, "asset": "NVDA", "platform": "IOL", "quantity": 20.0, "price": 228400.0, "date": "2025-11-26" }, { "id": 91703308, "asset": "ARKK", "platform": "IOL", "quantity": 10.0, "price": 116000.0, "date": "2025-11-13" }, { "id": 64690175, "asset": "XROX", "platform": "IOL", "quantity": 30.0, "price": 127800.0, "date": "2025-11-13" }, { "id": 14562534, "asset": "IBIT", "platform": "IOL", "quantity": 24.0, "price": 211680.0, "date": "2025-11-05" }, { "id": 86357220, "asset": "YM41D", "platform": "IOL", "quantity": 150.0, "price": 150.0, "date": "2025-10-08" }, { "id": 86030994, "asset": "MELI", "platform": "IOL", "quantity": 7.0, "price": 197960.0, "date": "2025-10-03" }, { "id": 82971779, "asset": "RVS1O", "platform": "IOL", "quantity": 45956.0, "price": 44990.92, "date": "2025-04-30" }, { "id": 83475356, "asset": "IBIT", "platform": "IOL", "quantity": 8.0, "price": 49440.0, "date": "2025-03-21" }, { "id": 24504051, "asset": "PAMP", "platform": "IOL", "quantity": 1.0, "price": 4250.0, "date": "2025-03-21" }, { "id": 57179668, "asset": "COME", "platform": "IOL", "quantity": 240.0, "price": 39960.0, "date": "2025-03-10" }, { "id": 63911217, "asset": "IBIT", "platform": "IOL", "quantity": 20.0, "price": 109800.0, "date": "2025-03-10" }, { "id": 67815354, "asset": "HSAT", "platform": "IOL", "quantity": 43.0, "price": 9374.0, "date": "2025-01-20" }, { "id": 79717201, "asset": "IBIT", "platform": "IOL", "quantity": 13.0, "price": 99710.0, "date": "2025-01-20" }, { "id": 91136652, "asset": "PRPEDOB", "platform": "IOL", "quantity": 7.368, "price": 10.86, "date": "2025-01-16" }, { "id": 28937829, "asset": "HSAT", "platform": "IOL", "quantity": 135.0, "price": 30341.25, "date": "2025-01-14" }, { "id": 33255164, "asset": "ALUA", "platform": "IOL", "quantity": 2.0, "price": 1786.0, "date": "2025-01-13" }, { "id": 96823732, "asset": "IBIT", "platform": "IOL", "quantity": 2.0, "price": 12500.0, "date": "2025-01-13" }, { "id": 39865311, "asset": "ALUA", "platform": "IOL", "quantity": 3.0, "price": 2772.0, "date": "2025-01-10" }, { "id": 88546013, "asset": "PRPEDOB", "platform": "IOL", "quantity": 3.878, "price": 5.77, "date": "2025-01-10" }, { "id": 41389524, "asset": "PRPEDOB", "platform": "IOL", "quantity": 8.214, "price": 12.3, "date": "2025-01-09" }, { "id": 21855569, "asset": "PRPEDOB", "platform": "IOL", "quantity": 4.241, "price": 6.35, "date": "2025-01-09" }, { "id": 99322015, "asset": "ALUA", "platform": "IOL", "quantity": 1.0, "price": 900.0, "date": "2025-01-03" }, { "id": 81195895, "asset": "IBIT", "platform": "IOL", "quantity": 2.0, "price": 13100.0, "date": "2025-01-03" }, { "id": 26452636, "asset": "DGCU2", "platform": "IOL", "quantity": 51.0, "price": 99450.0, "date": "2025-01-02" }, { "id": 32646666, "asset": "IBIT", "platform": "IOL", "quantity": 2.0, "price": 12640.0, "date": "2024-12-30" }, { "id": 11134897, "asset": "ALUA", "platform": "IOL", "quantity": 3.0, "price": 2715.0, "date": "2024-12-27" }, { "id": 91386113, "asset": "CELU", "platform": "IOL", "quantity": 30.0, "price": 28950.0, "date": "2024-12-27" }, { "id": 15446318, "asset": "IBIT", "platform": "IOL", "quantity": 5.0, "price": 32600.0, "date": "2024-12-27" }, { "id": 71773270, "asset": "AL29", "platform": "IOL", "quantity": 55.0, "price": 50957.5, "date": "2024-12-20" }, { "id": 94885458, "asset": "EAC3D", "platform": "IOL", "quantity": 140.0, "price": 140.0, "date": "2024-12-20" }, { "id": 62197670, "asset": "IBIT", "platform": "IOL", "quantity": 14.0, "price": 94500.0, "date": "2024-12-19" }, { "id": 55021853, "asset": "TZXD7", "platform": "IOL", "quantity": 70931.0, "price": 101040.6, "date": "2024-12-19" }, { "id": 75630623, "asset": "ETHA", "platform": "IOL", "quantity": 1.0, "price": 6900.0, "date": "2024-12-17" }, { "id": 67534775, "asset": "IBIT", "platform": "IOL", "quantity": 2.0, "price": 13920.0, "date": "2024-12-17" }, { "id": 66100888, "asset": "PRERMDB", "platform": "IOL", "quantity": 5.298, "price": 5.0, "date": "2024-12-16" }, { "id": 60433398, "asset": "AL30", "platform": "IOL", "quantity": 12.0, "price": 9370.8, "date": "2024-12-13" }, { "id": 41128322, "asset": "GD30", "platform": "IOL", "quantity": 76.0, "price": 59637.2, "date": "2024-12-13" }, { "id": 51685635, "asset": "TX26", "platform": "IOL", "quantity": 3169.0, "price": 52177.59, "date": "2024-12-06" }, { "id": 13136996, "asset": "COME", "platform": "IOL", "quantity": 371.0, "price": 88390.75, "date": "2024-12-03" }, { "id": 64998073, "asset": "YMCIO", "platform": "IOL", "quantity": 46.0, "price": 54178.8, "date": "2024-12-02" }, { "id": 77072917, "asset": "IOLDOLD", "platform": "IOL", "quantity": 494.209, "price": 500.0, "date": "2024-11-21" }, { "id": 60019627, "asset": "IOLDOLD", "platform": "IOL", "quantity": 16.255, "price": 16.43, "date": "2024-11-14" }, { "id": 28533498, "asset": "PRERMDB", "platform": "IOL", "quantity": 11.554, "price": 10.99, "date": "2024-11-14" }, { "id": 18102557, "asset": "PRPEDOB", "platform": "IOL", "quantity": 23.455, "price": 32.95, "date": "2024-11-14" }, { "id": 42609578, "asset": "IOLDOLD", "platform": "IOL", "quantity": 182.072, "price": 183.34, "date": "2024-11-12" }, { "id": 12418074, "asset": "QCOM", "platform": "IOL", "quantity": 5.0, "price": 94125.0, "date": "2024-10-17" }, { "id": 79055745, "asset": "CARP", "platform": "IOL", "quantity": 17.0, "price": 202640.0, "date": "2024-10-07" }, { "id": 92696541, "asset": "VIST", "platform": "IOL", "quantity": 5.0, "price": 96375.0, "date": "2024-10-02" }, { "id": 62286185, "asset": "YMCOO", "platform": "IOL", "quantity": 38.0, "price": 36191.2, "date": "2024-09-11" }, { "id": 86018516, "asset": "KO", "platform": "IOL", "quantity": 2.0, "price": 35650.0, "date": "2024-08-19" }, { "id": 56921102, "asset": "BP", "platform": "IOL", "quantity": 2.0, "price": 17560.0, "date": "2024-08-16" }, { "id": 33269928, "asset": "PFE", "platform": "IOL", "quantity": 2.0, "price": 18120.0, "date": "2024-08-16" }, { "id": 90763576, "asset": "AL30", "platform": "IOL", "quantity": 100.0, "price": 71500.0, "date": "2024-07-12" }, { "id": 41188748, "asset": "MGCEO", "platform": "IOL", "quantity": 58.0, "price": 54050.2, "date": "2024-07-10" }, { "id": 42906252, "asset": "PRERMDB", "platform": "IOL", "quantity": 62.185, "price": 50.0, "date": "2024-07-03" }, { "id": 67997162, "asset": "PRPEDOB", "platform": "IOL", "quantity": 48.474, "price": 50.0, "date": "2024-07-03" }, { "id": 76468123, "asset": "TZXD7", "platform": "IOL", "quantity": 17818.0, "price": 24588.84, "date": "2024-07-01" }, { "id": 92094085, "asset": "GLOB", "platform": "IOL", "quantity": 1.0, "price": 10887.0, "date": "2024-05-16" }, { "id": 76767331, "asset": "GLOB", "platform": "IOL", "quantity": 2.0, "price": 23111.0, "date": "2024-05-03" }, { "id": 36192085, "asset": "MELI", "platform": "IOL", "quantity": 2.0, "price": 30820.0, "date": "2024-05-03" }];

  // Combine with existing, add defaults for missing fields
  savings = [...savings, ...seedData.map(s => ({ ...s, category: s.category || 'cedears', currency: s.currency || 'ARS' }))];

  // Update store and UI
  updateLocalStorage();
  updateSavingsUI();
  updateDashboard();
}

// ===== INIT =====
function init() {
  populateYearFilter();
  updateDashboard();
  if (typeof initDashboardSalaryMini === 'function') initDashboardSalaryMini();
  renderHistoryList();
  updateFormSideStats();
  initPlatformTableSorting();
  updatePlatformsUI();
  if (typeof populateDescriptionSelects === 'function') populateDescriptionSelects();
  if (typeof updateOrphanPlatformsBadge === 'function') updateOrphanPlatformsBadge();

  if (typeof updateSavingsUI === 'function') updateSavingsUI();

  refreshMarketPrices();

  // Savings filter platform dropdown initial population
  updateSavingsFilterPlatformDropdown();
  updateTransactionsFilterPlatformDropdown();

  // One-time seed for user data
  if (!localStorage.getItem('finto_savings_imported_v2')) {
    seedPersonalSavings();
    localStorage.setItem('finto_savings_imported_v2', 'true');
  }
}


// Ensure chart resizes
window.addEventListener('resize', () => {
});

// ===== PLATFORMS LOGIC =====
function calculatePlatformBalance(platformName, currency = 'ARS') {
  const platformObj = platforms.find(p => p.name === platformName);
  let initial = 0;

  if (platformObj) {
    if (currency === 'ARS') initial = parseFloat(platformObj.initialBalance) || 0;
    else if (currency === 'USD') initial = parseFloat(platformObj.initialBalanceUSD) || 0;
  }

  const platformTransactions = transactions.filter(t => t.platform === platformName && (t.currency || 'ARS') === currency);
  const movementTotal = platformTransactions.reduce((acc, t) => acc + t.amount, 0);

  return initial + movementTotal;
}

function updatePlatformsUI() {
  renderPlatformsList();
  renderPlatformsCards();
  populatePlatformsDropdowns();
  updateViewToggleUI();
}

function updateViewToggleUI() {
  const cardsBtn = document.getElementById('view-cards-btn');
  const tableBtn = document.getElementById('view-table-btn');
  const cardsContainer = document.getElementById('platforms-cards-container');
  const tableContainer = document.getElementById('platforms-table-container');

  if (!cardsBtn || !tableBtn) return;

  if (platformViewMode === 'cards') {
    cardsBtn.classList.add('active');
    tableBtn.classList.remove('active');
    if (cardsContainer) cardsContainer.style.display = 'grid';
    if (tableContainer) tableContainer.style.display = 'none';
  } else {
    cardsBtn.classList.remove('active');
    tableBtn.classList.add('active');
    if (cardsContainer) cardsContainer.style.display = 'none';
    if (tableContainer) tableContainer.style.display = 'block';
  }
}

// Toggle event listeners
document.addEventListener('click', (e) => {
  if (e.target.closest('#view-cards-btn')) {
    platformViewMode = 'cards';
    localStorage.setItem('platformViewMode', 'cards');
    updateViewToggleUI();
  }
  if (e.target.closest('#view-table-btn')) {
    platformViewMode = 'table';
    localStorage.setItem('platformViewMode', 'table');
    updateViewToggleUI();
  }
});

function renderPlatformsCards() {
  const container = document.getElementById('platforms-cards-container');
  if (!container) return;
  container.innerHTML = '';

  platforms.forEach(p => {
    const availableARS = calculatePlatformBalance(p.name, 'ARS');
    const availableUSD = calculatePlatformBalance(p.name, 'USD');
    const investmentBalances = calculatePlatformInvestmentBalances(p.name);
    const totalARS = availableARS + (investmentBalances['ARS'] || 0);

    const card = document.createElement('div');
    card.className = 'platform-card';
    card.innerHTML = `
      <div class="platform-card-header">
        <div class="platform-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="2" y="5" width="20" height="14" rx="2" />
            <line x1="2" y1="10" x2="22" y2="10" />
          </svg>
        </div>
        <div class="platform-card-actions">
          <button class="btn-icon" onclick="editPlatform(${p.id})">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
            </svg>
          </button>
          <button class="btn-icon" style="color: var(--expense-light);" onclick="deletePlatform(${p.id})">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;">
              <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </svg>
          </button>
        </div>
      </div>
      <div>
        <div class="platform-card-name">${p.name}</div>
        <div class="platform-balance-wrap" style="margin-top: 1rem;">
          <div class="platform-balance-row">
            <span class="platform-balance-label">Disponible ARS</span>
            <span class="platform-balance-value ${availableARS >= 0 ? 'income-color' : 'expense-color'}">${fmt(availableARS)}</span>
          </div>
          <div class="platform-balance-row">
            <span class="platform-balance-label">Disponible USD</span>
            <span class="platform-balance-value ${availableUSD >= 0 ? 'income-color' : 'expense-color'}">${availableUSD !== 0 ? 'U$D ' + availableUSD.toLocaleString('es-AR', { minimumFractionDigits: 2 }) : '-'}</span>
          </div>
          <div class="platform-balance-row">
            <span class="platform-balance-label">Inversión</span>
            <span class="platform-balance-value" style="font-size: 0.75rem;">
              ${investmentBalances['ARS'] ? '$' + investmentBalances['ARS'].toLocaleString('es-AR', { minimumFractionDigits: 2 }) : ''}
              ${investmentBalances['ARS'] && investmentBalances['USD'] ? ' / ' : ''}
              ${investmentBalances['USD'] ? 'U$D ' + investmentBalances['USD'].toLocaleString('es-AR', { minimumFractionDigits: 2 }) : ''}
              ${!investmentBalances['ARS'] && !investmentBalances['USD'] ? '-' : ''}
            </span>
          </div>
        </div>
      </div>
      <div class="platform-total-row">
        <span class="platform-total-label">Balance Total</span>
        <span class="platform-total-value">${fmt(totalARS)}</span>
      </div>
    `;
    container.appendChild(card);
  });
}

function calculatePlatformInvestmentBalances(platformName) {
  const platformSavings = savings.filter(s => s.platform === platformName);
  const balances = {};
  platformSavings.forEach(s => {
    const cur = (s.currency || 'ARS').toUpperCase();
    balances[cur] = (balances[cur] || 0) + (parseFloat(s.price) || 0);
  });
  return balances;
}

function getPlatformSortData(p) {
  const availableARS = calculatePlatformBalance(p.name, 'ARS');
  const availableUSD = calculatePlatformBalance(p.name, 'USD');
  const invBalances = calculatePlatformInvestmentBalances(p.name);
  const invARS = invBalances['ARS'] || 0;
  const invUSD = invBalances['USD'] || 0;
  const totalARS = availableARS + invARS;
  return { availableARS, availableUSD, invARS, invUSD, totalARS };
}

function renderPlatformsList() {
  const platformsTable = document.getElementById('platforms-list');
  if (!platformsTable) return;
  const tbody = platformsTable.querySelector('tbody');
  if (!tbody) return;
  tbody.innerHTML = '';

  updatePlatformSortIndicators();

  const sorted = [...platforms].sort((a, b) => {
    const aData = getPlatformSortData(a);
    const bData = getPlatformSortData(b);
    let valA, valB;
    switch (platformSortColumn) {
      case 'name': valA = a.name.toLowerCase(); valB = b.name.toLowerCase(); break;
      case 'availableARS': valA = aData.availableARS; valB = bData.availableARS; break;
      case 'availableUSD': valA = aData.availableUSD; valB = bData.availableUSD; break;
      case 'invARS': valA = aData.invARS; valB = bData.invARS; break;
      case 'invUSD': valA = aData.invUSD; valB = bData.invUSD; break;
      case 'totalARS': valA = aData.totalARS; valB = bData.totalARS; break;
      default: valA = a.name.toLowerCase(); valB = b.name.toLowerCase();
    }
    if (typeof valA === 'string') return valA.localeCompare(valB) * platformSortDirection;
    return (valA - valB) * platformSortDirection;
  });

  sorted.forEach(p => {
    const availableARS = calculatePlatformBalance(p.name, 'ARS');
    const availableUSD = calculatePlatformBalance(p.name, 'USD');
    const investmentBalances = calculatePlatformInvestmentBalances(p.name);
    const totalARS = availableARS + (investmentBalances['ARS'] || 0);
    const invARS = investmentBalances['ARS'] ? '$' + investmentBalances['ARS'].toLocaleString('es-AR', { minimumFractionDigits: 2 }) : '-';
    const invUSD = investmentBalances['USD'] ? 'U$D ' + investmentBalances['USD'].toLocaleString('es-AR', { minimumFractionDigits: 2 }) : '-';

    const row = document.createElement('tr');
    row.innerHTML = `
      <td>
        <div style="display:flex;align-items:center;gap:0.75rem;">
          <div class="platform-icon" style="width:36px;height:36px;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <line x1="2" y1="10" x2="22" y2="10" />
            </svg>
          </div>
          <strong>${p.name}</strong>
        </div>
      </td>
      <td class="${availableARS >= 0 ? 'income-color' : 'expense-color'}" style="font-weight:600;">${fmt(availableARS)}</td>
      <td class="${availableUSD >= 0 ? 'income-color' : 'expense-color'}" style="font-weight:600;">${availableUSD !== 0 ? 'U$D ' + availableUSD.toLocaleString('es-AR', { minimumFractionDigits: 2 }) : '-'}</td>
      <td style="font-weight:600;">${invARS}</td>
      <td style="font-weight:600;">${invUSD}</td>
      <td class="platform-total-value" style="font-weight:800;">${fmt(totalARS)}</td>
      <td>
        <div style="display:flex;gap:0.5rem;">
          <button class="btn-icon" onclick="editPlatform(${p.id})">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
            </svg>
          </button>
          <button class="delete-table-btn" onclick="deletePlatform(${p.id})">✕</button>
        </div>
      </td>
    `;
    tbody.appendChild(row);
  });
}

function updatePlatformSortIndicators() {
  const ths = document.querySelectorAll('#platforms-list thead th.sortable');
  ths.forEach(th => {
    const col = th.dataset.sort;
    th.classList.remove('sort-asc', 'sort-desc');
    if (col === platformSortColumn) {
      th.classList.add(platformSortDirection === 1 ? 'sort-asc' : 'sort-desc');
    }
  });
}

function initPlatformTableSorting() {
  document.querySelectorAll('#platforms-list thead th.sortable').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.sort;
      if (platformSortColumn === col) {
        platformSortDirection *= -1;
      } else {
        platformSortColumn = col;
        platformSortDirection = 1;
      }
      localStorage.setItem('platformSortColumn', platformSortColumn);
      localStorage.setItem('platformSortDirection', platformSortDirection);
      renderPlatformsList();
    });
  });
}

function populatePlatformsDropdowns() {
  const dropdowns = [
    'expense-platform-select',
    'income-platform-select',
    'transfer-from',
    'transfer-to',
    'savings-platform-select',
    'savings-platform-trans',
    'edit-savings-platform-select',
    'bulk-platform-select'
  ];

  dropdowns.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;

    const currentVal = el.value;
    el.innerHTML = '<option value="" disabled selected>Seleccionar...</option>';

    platforms.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.name;

      const balARS = calculatePlatformBalance(p.name, 'ARS');
      const balUSD = calculatePlatformBalance(p.name, 'USD');
      const fmt = (n) => n.toLocaleString('es-AR', { minimumFractionDigits: 0 });

      if (balUSD !== 0) {
        opt.textContent = `${p.name}  ($${fmt(balARS)} / U$D ${fmt(balUSD)})`;
      } else {
        opt.textContent = `${p.name}  ($${fmt(balARS)})`;
      }

      el.appendChild(opt);
    });

    if (currentVal && platforms.some(p => p.name === currentVal)) {
      el.value = currentVal;
    }
  });
}

// Platform Form Logic
const platformForm = document.getElementById('platform-form');
const cancelPlatformEditBtn = document.getElementById('cancel-platform-edit');

// Migra todas las referencias a una cuenta (nombre) en todas las colecciones.
// No borra nada: solo reasigna el nombre.
function migratePlatformReferences(fromName, toName) {
  if (!fromName || !toName || fromName === toName) return 0;
  let moved = 0;
  const apply = (arr) => {
    if (!Array.isArray(arr)) return;
    arr.forEach(item => {
      if (item && item.platform === fromName) {
        item.platform = toName;
        moved++;
      }
    });
  };
  apply(transactions);
  apply(savings);
  apply(closedTrades);
  apply(amortizations);
  apply(coupons);
  apply(cauciones);
  return moved;
}

if (platformForm) {
  platformForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = document.getElementById('platform-id').value;
    const name = document.getElementById('platform-name').value.trim();
    const initialBalance = parseFloat(document.getElementById('platform-initial-balance').value) || 0;
    const initialBalanceUSD = parseFloat(document.getElementById('platform-initial-balance-usd').value) || 0;

    if (!name) return;

    if (id) {
      // Edit
      const index = platforms.findIndex(p => p.id == id);
      if (index !== -1) {
        const oldName = platforms[index].name;
        if (oldName !== name) {
          // Renombrar una cuenta debe migrar sus movimientos, si no quedan huérfanos
          const moved = migratePlatformReferences(oldName, name);
          if (moved > 0) {
            showToast(`Se actualizaron ${moved} referencias de "${oldName}"`);
          }
        }
        platforms[index].name = name;
        platforms[index].initialBalance = initialBalance;
        platforms[index].initialBalanceUSD = initialBalanceUSD;
      }
    } else {
      // Add
      if (platforms.some(p => p.name.toLowerCase() === name.toLowerCase())) {
        alert('Ya existe una plataforma con ese nombre');
        return;
      }
      platforms.push({
        id: generateID(),
        name: name,
        initialBalance: initialBalance,
        initialBalanceUSD: initialBalanceUSD
      });
    }

    updateLocalStorage();
    resetPlatformForm();
    updatePlatformsUI();
    updateDashboard();
    renderHistoryList();
    updateOrphanPlatformsBadge();
  });
}

if (cancelPlatformEditBtn) {
  cancelPlatformEditBtn.addEventListener('click', resetPlatformForm);
}

function resetPlatformForm() {
  if (!platformForm) return;
  platformForm.reset();
  const idEl = document.getElementById('platform-id');
  const titleEl = document.getElementById('platform-form-title');
  if (idEl) idEl.value = '';
  if (titleEl) titleEl.innerText = 'Nueva Plataforma';
  if (cancelPlatformEditBtn) cancelPlatformEditBtn.style.display = 'none';
}

function editPlatform(id) {
  const p = platforms.find(plat => plat.id === id);
  if (!p) return;

  document.getElementById('platform-id').value = p.id;
  document.getElementById('platform-name').value = p.name;
  document.getElementById('platform-initial-balance').value = p.initialBalance || 0;
  document.getElementById('platform-initial-balance-usd').value = p.initialBalanceUSD || 0;

  document.getElementById('platform-form-title').innerText = 'Editar Plataforma';
  if (cancelPlatformEditBtn) cancelPlatformEditBtn.style.display = 'block';

  platformForm.scrollIntoView({ behavior: 'smooth' });
}

// Cuántas referencias tiene una cuenta en todas las colecciones
function countPlatformUsage(name) {
  let total = 0;
  const count = (arr) => {
    if (!Array.isArray(arr)) return;
    total += arr.filter(item => item && item.platform === name).length;
  };
  count(transactions);
  count(savings);
  count(closedTrades);
  count(amortizations);
  count(coupons);
  count(cauciones);
  return total;
}

// Archiva una cuenta (no se borra: queda guardada y se puede recuperar)
function archivePlatform(platformObj) {
  if (!platformObj) return;
  platforms = platforms.filter(plat => plat.id !== platformObj.id);
  const existing = archivedPlatforms.find(plat => plat.id === platformObj.id);
  if (!existing) {
    archivedPlatforms.push({ ...platformObj, archivedAt: Date.now() });
  }
}

function deletePlatform(id) {
  const p = platforms.find(plat => plat.id === id);
  if (!p) return;

  const usage = countPlatformUsage(p.name);
  const others = platforms.filter(x => x.id !== id);

  if (usage > 0) {
    if (others.length === 0) {
      alert(`La cuenta "${p.name}" tiene ${usage} movimientos asociados y no hay otras cuentas a las que reasignarlos.\nNo se modificó nada.`);
      return;
    }
    const list = others.map(x => x.name).join('\n');
    const dest = prompt(
      `La cuenta "${p.name}" tiene ${usage} referencias asociadas.\n\n` +
      `Nada se borra: la cuenta se archiva y sus referencias se reasignan a otra cuenta existente.\n\n` +
      `Cuentas disponibles:\n${list}\n\nEscribí el nombre exacto de la cuenta destino:`,
      others[0].name
    );
    if (dest === null) return;
    const destName = dest.trim();
    const target = others.find(x => x.name === destName);
    if (!target) {
      alert('Cuenta destino no válida. No se modificó nada.');
      return;
    }
    if (!confirm(`¿Archivar "${p.name}" y mover sus ${usage} referencias a "${destName}"?\n\nLa cuenta queda guardada (no se borra) y podés recuperarla después.`)) return;
    migratePlatformReferences(p.name, destName);
    archivePlatform(p);
  } else {
    if (!confirm(`¿Archivar la cuenta "${p.name}"?\n\nNo tiene movimientos asociados. Queda guardada y podés recuperarla después.`)) return;
    archivePlatform(p);
  }

  updateLocalStorage();
  updatePlatformsUI();
  updateDashboard();
  renderHistoryList();
  updateOrphanPlatformsBadge();
  showToast(`Cuenta "${p.name}" archivada`);
}

// ===== MERGE PLATFORMS =====
const mergePlatformsModal = document.getElementById('merge-platforms-modal');
const mergeFromSelect = document.getElementById('merge-from-platform');
const mergeToSelect = document.getElementById('merge-to-platform');
const mergePreview = document.getElementById('merge-preview');
const mergePreviewList = document.getElementById('merge-preview-list');
const confirmMergeBtn = document.getElementById('confirm-merge-platforms');
const closeMergeBtn = document.getElementById('close-merge-platforms');
const cancelMergeBtn = document.getElementById('cancel-merge-platforms');
const btnMergePlatforms = document.getElementById('btn-merge-platforms');

function openMergePlatformsModal() {
  if (!mergePlatformsModal) return;
  
  // Populate selects
  const populate = (select, excludeName = null) => {
    const current = select.value;
    select.innerHTML = '<option value="" disabled selected>Seleccionar...</option>';
    platforms.forEach(p => {
      if (p.name !== excludeName) {
        const opt = document.createElement('option');
        opt.value = p.name;
        opt.textContent = p.name;
        select.appendChild(opt);
      }
    });
    if (current && platforms.some(p => p.name === current && p.name !== excludeName)) {
      select.value = current;
    }
  };
  
  populate(mergeFromSelect);
  populate(mergeToSelect);
  
  mergePreview.style.display = 'none';
  confirmMergeBtn.disabled = true;
  mergePlatformsModal.style.display = 'flex';
}

function closeMergePlatformsModal() {
  if (mergePlatformsModal) mergePlatformsModal.style.display = 'none';
}

function updateMergePreview() {
  const fromName = mergeFromSelect?.value;
  const toName = mergeToSelect?.value;
  
  if (!fromName || !toName || fromName === toName) {
    mergePreview.style.display = 'none';
    confirmMergeBtn.disabled = true;
    return;
  }
  
  const from = platforms.find(p => p.name === fromName);
  const to = platforms.find(p => p.name === toName);
  if (!from || !to) {
    mergePreview.style.display = 'none';
    confirmMergeBtn.disabled = true;
    return;
  }
  
  const txCount = transactions.filter(t => t.platform === fromName).length;
  const savingsCount = savings.filter(s => s.platform === fromName).length;
  const tradesCount = closedTrades.filter(t => t.platform === fromName).length;
  const amortCount = amortizations.filter(a => a.platform === fromName).length;
  const couponCount = coupons.filter(c => c.platform === fromName).length;
  const caucionCount = cauciones.filter(c => c.platform === fromName).length;
  
  const fromBalARS = parseFloat(from.initialBalance) || 0;
  const fromBalUSD = parseFloat(from.initialBalanceUSD) || 0;
  const toBalARS = parseFloat(to.initialBalance) || 0;
  const toBalUSD = parseFloat(to.initialBalanceUSD) || 0;
  
  let html = '';
  if (txCount) html += `<li>${txCount} movimiento${txCount !== 1 ? 's' : ''} de transacciones</li>`;
  if (savingsCount) html += `<li>${savingsCount} inversión${savingsCount !== 1 ? 'es' : ''}</li>`;
  if (tradesCount) html += `<li>${tradesCount} venta${tradesCount !== 1 ? 's' : ''} realizadas</li>`;
  if (amortCount) html += `<li>${amortCount} amortización${amortCount !== 1 ? 'es' : ''}</li>`;
  if (couponCount) html += `<li>${couponCount} cupón${couponCount !== 1 ? 'es' : ''}/dividendo${couponCount !== 1 ? 's' : ''}</li>`;
  if (caucionCount) html += `<li>${caucionCount} caución${caucionCount !== 1 ? 'es' : ''}</li>`;
  if (fromBalARS || fromBalUSD) {
    let balStr = '';
    if (fromBalARS) balStr += `$${fromBalARS.toLocaleString('es-AR', {minimumFractionDigits: 2})}`;
    if (fromBalARS && fromBalUSD) balStr += ' / ';
    if (fromBalUSD) balStr += `U$D ${fromBalUSD.toLocaleString('es-AR', {minimumFractionDigits: 2})}`;
    html += `<li>Saldo inicial: ${balStr} (se sumará a la cuenta destino)</li>`;
  }
  if (!html) html = '<li style="color: var(--text-muted);">Sin datos para mover</li>';
  
  mergePreviewList.innerHTML = html;
  mergePreview.style.display = 'block';
  confirmMergeBtn.disabled = false;
}

if (mergeFromSelect) mergeFromSelect.addEventListener('change', updateMergePreview);
if (mergeToSelect) mergeToSelect.addEventListener('change', updateMergePreview);

if (btnMergePlatforms) {
  btnMergePlatforms.addEventListener('click', openMergePlatformsModal);
}

[closeMergeBtn, cancelMergeBtn].forEach(el => {
  if (el) el.addEventListener('click', closeMergePlatformsModal);
});

if (confirmMergeBtn) {
  confirmMergeBtn.addEventListener('click', () => {
    const fromName = mergeFromSelect.value;
    const toName = mergeToSelect.value;
    if (!fromName || !toName || fromName === toName) return;
    
    if (!confirm(`¿Confirmar unificación?\n"${fromName}" → "${toName}"\nLa cuenta origen se eliminará permanentemente.`)) return;
    
    // Move transactions
    transactions.forEach(t => {
      if (t.platform === fromName) t.platform = toName;
    });
    
    // Move savings
    savings.forEach(s => {
      if (s.platform === fromName) s.platform = toName;
    });
    
    // Move closed trades
    closedTrades.forEach(t => {
      if (t.platform === fromName) t.platform = toName;
    });
    
    // Move amortizations
    amortizations.forEach(a => {
      if (a.platform === fromName) a.platform = toName;
    });
    
    // Move coupons
    coupons.forEach(c => {
      if (c.platform === fromName) c.platform = toName;
    });
    
    // Move cauciones
    cauciones.forEach(c => {
      if (c.platform === fromName) c.platform = toName;
    });
    
    // Merge initial balances
    const from = platforms.find(p => p.name === fromName);
    const to = platforms.find(p => p.name === toName);
    if (from && to) {
      to.initialBalance = (parseFloat(to.initialBalance) || 0) + (parseFloat(from.initialBalance) || 0);
      to.initialBalanceUSD = (parseFloat(to.initialBalanceUSD) || 0) + (parseFloat(from.initialBalanceUSD) || 0);
    }
    
    // Archivar la cuenta origen (no se borra: queda recuperable)
    const mergedPlatforms = platforms.filter(p => p.name === fromName);
    mergedPlatforms.forEach(p => {
      if (!archivedPlatforms.find(a => a.id === p.id)) {
        archivedPlatforms.push({ ...p, archivedAt: Date.now(), mergedInto: toName });
      }
    });
    platforms = platforms.filter(p => p.name !== fromName);
    
    updateLocalStorage();
    closeMergePlatformsModal();
    updatePlatformsUI();
    updateDashboard();
    updateSavingsUI();
    renderHistoryList();
    updateFormSideStats();
    populatePlatformsDropdowns();
    
    alert(`Cuentas unificadas: "${fromName}" → "${toName}"`);
  });
}

// ===== RECUPERAR CUENTAS PERDIDAS =====
const btnRestorePlatforms = document.getElementById('btn-restore-platforms');
const restorePlatformsModal = document.getElementById('restore-platforms-modal');
const orphanPlatformsList = document.getElementById('orphan-platforms-list');
const archivedPlatformsList = document.getElementById('archived-platforms-list');
const archivedPlatformsSection = document.getElementById('archived-platforms-section');
const confirmRestoreBtn = document.getElementById('confirm-restore-platforms');
const closeRestoreBtn = document.getElementById('close-restore-platforms');
const cancelRestoreBtn = document.getElementById('cancel-restore-platforms');

// Escanea nombres de cuenta usados en los datos que NO están registrados en `platforms`
function scanOrphanPlatforms() {
  const known = new Set(platforms.map(p => p.name));
  const map = {};
  const register = (arr, key) => {
    if (!Array.isArray(arr)) return;
    arr.forEach(item => {
      const name = item && item.platform;
      if (!name || known.has(name)) return;
      if (!map[name]) {
        map[name] = {
          name, transactions: 0, savings: 0, closedTrades: 0,
          amortizations: 0, coupons: 0, cauciones: 0, total: 0
        };
      }
      map[name][key]++;
      map[name].total++;
    });
  };
  register(transactions, 'transactions');
  register(savings, 'savings');
  register(closedTrades, 'closedTrades');
  register(amortizations, 'amortizations');
  register(coupons, 'coupons');
  register(cauciones, 'cauciones');
  return Object.values(map).sort((a, b) => b.total - a.total);
}

function updateOrphanPlatformsBadge() {
  const badge = document.getElementById('orphan-platforms-count');
  if (!badge) return;
  const orphans = scanOrphanPlatforms();
  badge.textContent = orphans.length;
  badge.style.background = orphans.length > 0 ? '#f0a020' : '#3a3a3a';
  badge.style.color = orphans.length > 0 ? '#1e1e1e' : 'var(--text-muted)';
}

function openRestorePlatformsModal() {
  if (!restorePlatformsModal) return;
  const orphans = scanOrphanPlatforms();

  if (orphanPlatformsList) {
    if (orphans.length === 0) {
      orphanPlatformsList.innerHTML = '<div style="padding:0.75rem;border:1px dashed var(--border);border-radius:var(--radius-sm);color:var(--text-muted);font-size:0.8rem;">No hay cuentas sin registrar. Todas tus cuentas están al día.</div>';
    } else {
      orphanPlatformsList.innerHTML = orphans.map(o => {
        const detail = [];
        if (o.transactions) detail.push(`${o.transactions} movimiento(s)`);
        if (o.savings) detail.push(`${o.savings} inversión(es)`);
        if (o.closedTrades) detail.push(`${o.closedTrades} venta(s)`);
        if (o.amortizations) detail.push(`${o.amortizations} amortización(es)`);
        if (o.coupons) detail.push(`${o.coupons} cupón(es)`);
        if (o.cauciones) detail.push(`${o.cauciones} caución(es)`);
        return `
          <label style="display:flex;align-items:center;gap:0.6rem;padding:0.5rem;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface);cursor:pointer;width:100%;max-width:100%;box-sizing:border-box;">
            <input type="checkbox" class="orphan-platform-check" value="${o.name}" checked style="flex:0 0 auto;">
            <span style="flex:1 1 auto;min-width:0;overflow-wrap:anywhere;">
              <span style="font-weight:600;">${o.name}</span>
              <span style="display:block;font-size:0.72rem;color:var(--text-muted);overflow-wrap:anywhere;">${detail.join(' · ')}</span>
            </span>
            <span style="font-size:0.7rem;color:var(--text-muted);white-space:nowrap;flex:0 0 auto;">${o.total} ref.</span>
          </label>`;
      }).join('');
    }
  }

  // Cuentas archivadas (se pueden restaurar, nunca se pierden)
  if (archivedPlatformsSection && archivedPlatformsList) {
    if (!archivedPlatforms || archivedPlatforms.length === 0) {
      archivedPlatformsSection.style.display = 'none';
    } else {
      archivedPlatformsSection.style.display = 'block';
      archivedPlatformsList.innerHTML = archivedPlatforms.map(p => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;padding:0.5rem;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface);width:100%;box-sizing:border-box;">
          <span style="font-weight:600;min-width:0;overflow-wrap:anywhere;">${p.name}</span>
          <button class="btn-restore-archived" data-id="${p.id}" style="padding:0.3rem 0.6rem;border:1px solid var(--border);border-radius:var(--radius-sm);background:transparent;color:#27ae60;cursor:pointer;font-size:0.75rem;white-space:nowrap;flex:0 0 auto;">Restaurar</button>
        </div>
      `).join('');
      archivedPlatformsList.querySelectorAll('.btn-restore-archived').forEach(btn => {
        btn.addEventListener('click', () => {
          const pid = btn.getAttribute('data-id');
          const idx = archivedPlatforms.findIndex(p => p.id === pid);
          if (idx === -1) return;
          const p = archivedPlatforms[idx];
          if (platforms.some(x => x.name === p.name)) {
            alert('Ya existe una cuenta con ese nombre.');
            return;
          }
          archivedPlatforms.splice(idx, 1);
          platforms.push({
            id: p.id,
            name: p.name,
            initialBalance: p.initialBalance || 0,
            initialBalanceUSD: p.initialBalanceUSD || 0
          });
          updateLocalStorage();
          updatePlatformsUI();
          updateDashboard();
          renderHistoryList();
          updateOrphanPlatformsBadge();
          openRestorePlatformsModal();
          showToast(`Cuenta "${p.name}" restaurada`);
        });
      });
    }
  }

  restorePlatformsModal.style.display = 'flex';
}

function closeRestorePlatformsModal() {
  if (restorePlatformsModal) restorePlatformsModal.style.display = 'none';
}

if (btnRestorePlatforms) btnRestorePlatforms.addEventListener('click', openRestorePlatformsModal);
if (closeRestoreBtn) closeRestoreBtn.addEventListener('click', closeRestorePlatformsModal);
if (cancelRestoreBtn) cancelRestoreBtn.addEventListener('click', closeRestorePlatformsModal);
if (confirmRestoreBtn) {
  confirmRestoreBtn.addEventListener('click', () => {
    const checks = Array.from(document.querySelectorAll('.orphan-platform-check:checked'));
    if (checks.length === 0) {
      alert('Seleccioná al menos una cuenta.');
      return;
    }
    let added = 0;
    checks.forEach(cb => {
      const name = cb.value;
      if (platforms.some(p => p.name === name)) return;
      platforms.push({
        id: generateID(),
        name: name,
        initialBalance: 0,
        initialBalanceUSD: 0
      });
      added++;
    });
    updateLocalStorage();
    updateOrphanPlatformsBadge();
    openRestorePlatformsModal();
    try {
      updatePlatformsUI();
      updateDashboard();
      renderHistoryList();
    } catch (err) {
      console.error('Error al refrescar la interfaz:', err);
    }
    if (added > 0) {
      showToast(`${added} cuenta(s) recuperada(s). Ya podés unificarlas.`);
    }
  });
}

// Transfer Logic
const transferForm = document.getElementById('transfer-form');
if (transferForm) {
  document.getElementById('transfer-date').valueAsDate = new Date();

  transferForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const from = document.getElementById('transfer-from').value;
    const to = document.getElementById('transfer-to').value;
    const amount = parseFloat(document.getElementById('transfer-amount').value);
    const date = document.getElementById('transfer-date').value;
    const currency = document.getElementById('transfer-currency').value;

    if (!from || !to || !amount || !date) return;
    if (from === to) {
      alert('Las cuentas de origen y destino deben ser diferentes');
      return;
    }

    const btn = transferForm.querySelector('.btn-submit');
    const originalText = btn.innerHTML;
    
    animateButtonLoading(btn, 'Transferencia realizada', originalText, () => {
      const transferId = generateID();

      transactions.push({
        id: generateID(),
        text: `Transferencia a ${to}`,
        amount: -amount,
        date: date,
        platform: from,
        currency: currency,
        isTransfer: true,
        transferRef: transferId
      });

      transactions.push({
        id: generateID(),
        text: `Transferencia desde ${from}`,
        amount: amount,
        date: date,
        platform: to,
        currency: currency,
        isTransfer: true,
        transferRef: transferId
      });

      updateLocalStorage();
      transferForm.reset();
      document.getElementById('transfer-date').valueAsDate = new Date();

      updatePlatformsUI();
      updateDashboard();
      renderHistoryList();
    });
  });
}

// ===== BUTTON CLICK ANIMATION =====
document.addEventListener('click', (e) => {
  const btn = e.target.closest('.btn-submit, .btn-outline, .btn-primary, .btn-bulk, .mobile-nav-center, .delete-btn, .delete-table-btn');
  if (!btn) return;
  btn.classList.remove('btn-click');
  void btn.offsetWidth;
  btn.classList.add('btn-click');
  btn.addEventListener('animationend', () => btn.classList.remove('btn-click'), { once: true });
});

// ===== QUICK ACTION MENU =====
const quickActionBtn = document.getElementById('quick-action-btn');
const quickActionMenu = document.getElementById('quick-action-menu');
const quickActionBackdrop = document.getElementById('quick-action-backdrop');

function openQuickActionMenu() {
  if (!quickActionMenu) return;
  quickActionMenu.style.display = 'flex';
  requestAnimationFrame(() => quickActionMenu.classList.add('active'));
}
function closeQuickActionMenu() {
  if (!quickActionMenu) return;
  quickActionMenu.classList.remove('active');
  setTimeout(() => { quickActionMenu.style.display = 'none'; }, 250);
}
if (quickActionBtn) {
  quickActionBtn.addEventListener('click', (e) => {
    e.preventDefault();
    // Direct navigation to Movimientos with 5 forms as requested
    switchView('transactions-form');
    // Ensure first tab is active
    const firstTab = document.querySelector('#transactions-form-view .form-tab');
    if (firstTab) firstTab.click();
  });
}
if (quickActionBackdrop) {
  quickActionBackdrop.addEventListener('click', closeQuickActionMenu);
}
if (quickActionMenu) {
  quickActionMenu.addEventListener('click', (e) => {
    const item = e.target.closest('.quick-action-item');
    if (!item) return;
    const action = item.dataset.action;
    const tab = item.dataset.tab;
    closeQuickActionMenu();
    setTimeout(() => {
      if (action === 'transactions') {
        switchView('transactions-form');
        if (tab) {
          const tabBtn = document.querySelector(`.form-tab[data-tab="${tab}"]`);
          if (tabBtn) tabBtn.click();
          const panel = document.getElementById(`${tab}-panel`);
          if (panel) {
            const card = panel.querySelector('.collapsible-card');
            if (card) expandCollapsible(card);
          }
        }
      } else if (action === 'savings') {
        switchView('savings');
        setTimeout(() => {
          const card = document.querySelector('#portfolio-panel .collapsible-card');
          if (card) expandCollapsible(card);
        }, 50);
      } else if (action === 'platforms') {
        switchView('platforms');
        setTimeout(() => {
          const card = document.querySelector('#platforms-view .collapsible-card');
          if (card) expandCollapsible(card);
        }, 50);
      }
    }, 300);
  });
}

// ===== COLLAPSIBLE CARDS =====
function expandCollapsible(card) {
  if (!card) return;
  card.classList.remove('collapsed');
  const toggle = card.querySelector('.collapsible-toggle');
  if (toggle) toggle.textContent = '▾';
  localStorage.setItem('collapsible_' + card.id || card.className, 'open');
}
function collapseCollapsible(card) {
  if (!card) return;
  card.classList.add('collapsed');
  const toggle = card.querySelector('.collapsible-toggle');
  if (toggle) toggle.textContent = '▸';
  localStorage.setItem('collapsible_' + card.id || card.className, 'closed');
}
document.addEventListener('click', (e) => {
  const header = e.target.closest('.collapsible-header');
  if (!header) return;
  const card = header.closest('.collapsible-card');
  if (!card) return;
  e.stopPropagation();
  if (card.classList.contains('collapsed')) {
    expandCollapsible(card);
  } else {
    collapseCollapsible(card);
  }
});
// Restore collapsed state on load
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.collapsible-card').forEach(card => {
    const key = 'collapsible_' + (card.id || card.className);
    const state = localStorage.getItem(key);
    if (state === 'closed') {
      collapseCollapsible(card);
    } else if (state === 'open') {
      expandCollapsible(card);
    } else {
      // Respect initial HTML collapsed class, otherwise expand
      if (card.classList.contains('collapsed')) {
        collapseCollapsible(card);
      } else {
        expandCollapsible(card);
      }
    }
  });
});

// ===== SALARY PLAN UI =====
function initDashboardSalaryMini() {
  const card = document.getElementById('dashboard-salary-card');
  if (card && typeof expandCollapsible === 'function') expandCollapsible(card);
  const amountEl = document.getElementById('dash-salary-amount');
  const currencyEl = document.getElementById('dash-salary-currency');
  const savePctEl = document.getElementById('dash-salary-save-percent');
  const investPctEl = document.getElementById('dash-salary-invest-percent');
  const summaryEl = document.getElementById('dash-salary-summary');
  const calcBtn = document.getElementById('dash-salary-calc-btn');
  const totalPctEl = document.getElementById('dash-salary-total-percent');

  function fmtNum(n) {
    return n.toLocaleString('es-AR', { minimumFractionDigits: 2 });
  }

  function calculate() {
    const amount = parseFloat(amountEl?.value) || 0;
    const currency = currencyEl?.value || 'ARS';
    const savePct = parseFloat(savePctEl?.value) || 0;
    const investPct = parseFloat(investPctEl?.value) || 0;
    const needsPct = Math.max(0, 100 - savePct - investPct);
    const saveAmt = amount * savePct / 100;
    const investAmt = amount * investPct / 100;
    const needsAmt = amount * needsPct / 100;
    const sym = currency === 'USD' ? 'U$D ' : '$';

    if (totalPctEl) {
      const total = savePct + investPct + needsPct;
      totalPctEl.textContent = `Total asignado: ${total.toFixed(1)}%`;
      totalPctEl.style.color = Math.abs(total - 100) < 0.01 ? 'var(--income-light)' : 'var(--expense-light)';
    }

    if (summaryEl) {
      summaryEl.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:0.5rem;">
          <div style="background:var(--surface);padding:0.6rem;border-radius:10px;border:1px solid var(--border);">
            <div style="font-size:0.7rem;color:var(--text-soft);">Necesidades</div>
            <div style="font-weight:700;">${sym}${fmtNum(needsAmt)}</div>
            <div style="font-size:0.7rem;color:var(--text-muted);">${needsPct.toFixed(0)}%</div>
          </div>
          <div style="background:var(--surface);padding:0.6rem;border-radius:10px;border:1px solid var(--border);">
            <div style="font-size:0.7rem;color:var(--text-soft);">Ahorro</div>
            <div style="font-weight:700;color:var(--income-light);">${sym}${fmtNum(saveAmt)}</div>
            <div style="font-size:0.7rem;color:var(--text-muted);">${savePct.toFixed(0)}%</div>
          </div>
          <div style="background:var(--surface);padding:0.6rem;border-radius:10px;border:1px solid var(--border);">
            <div style="font-size:0.7rem;color:var(--text-soft);">Inversión</div>
            <div style="font-weight:700;color:var(--primary-light);">${sym}${fmtNum(investAmt)}</div>
            <div style="font-size:0.7rem;color:var(--text-muted);">${investPct.toFixed(0)}%</div>
          </div>
        </div>
      `;
    }
  }

  if (calcBtn) calcBtn.addEventListener('click', calculate);
  [amountEl, savePctEl, investPctEl, currencyEl].forEach(el => { if (el) el.addEventListener('input', calculate); });
  // Render initial state
  calculate();
}

init();
