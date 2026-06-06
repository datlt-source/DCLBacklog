// =============================================================================
// LogiSheet - Hệ Thống Trợ Lý Logistics
// =============================================================================
// Sheet 1 (GID=225033236): Đơn treo luân chuyển GIAO/TRẢ
//   → Bưu cục chưa cho hàng luân chuyển về kho trung chuyển
//   → Dashboard: Bảng xếp hạng AM theo số bưu cục giữ hàng
//
// Sheet 2 (GID=0): raw_TTS_chua_gan_chuyen
//   → Đơn nhiều ngày chưa giao/trả, chưa gán chuyến
//   → Dashboard: Bảng xếp hạng AM theo đơn trễ nghiêm trọng (120_192 và 192h)
// =============================================================================

const DEFAULT_CONFIG = {
  dashboardTitle: "Hệ Thống Trợ Lý Logistics",
  spreadsheetId: "1KxNR-MaIZwEaJzcJOslxhLLBlJXGxgLJbPEPW6QyTWo",
  tab1Name: "Đơn treo luân chuyển GIAO/TRẢ",
  tab1Gid: "225033236",
  tab2Name: "raw_TTS_chua_gan_chuyen",
  tab2Gid: "0"
};

const CHART_COLORS = {
  primary: "#6366f1",
  secondary: "#a855f7",
  success: "#10b981",
  warning: "#f59e0b",
  danger: "#ef4444",
  info: "#06b6d4",
  purple: "#8b5cf6",
  orange: "#f97316",
  palette: ["#6366f1","#a855f7","#10b981","#f59e0b","#ef4444","#06b6d4","#ec4899","#3b82f6","#14b8a6","#f43f5e"]
};

// --- App State ---
let config = {};
let currentMenu = "unassigned";
let cachedData = null;

let rawData = {
  tab1: null, // Đơn treo luân chuyển
  tab2: null  // raw_TTS_chua_gan_chuyen
};

let tableFilteredRows = [];
let tableCurrentPage = 1;
const TABLE_PAGE_SIZE = 15;
const activeCharts = {};

// --- DOM References ---
const htmlEl = document.documentElement;
const sidebar = document.getElementById("app-sidebar");
const sidebarToggleBtn = document.getElementById("sidebar-toggle");
const btnThemeToggle = document.getElementById("btn-theme-toggle");
const dashboardTitleEl = document.getElementById("dashboard-title");

const btnMenuUnassigned = document.getElementById("btn-menu-unassigned");
const btnMenuHeld = document.getElementById("btn-menu-held");
const btnMenuData = document.getElementById("btn-menu-data");

const syncProgressContainer = document.getElementById("sync-progress-container");
const syncProgressMessage = document.getElementById("sync-progress-message");
const syncProgressPercent = document.getElementById("sync-progress-percent");
const syncProgressFill = document.getElementById("sync-progress-fill");

const syncStatusIndicator = document.getElementById("sync-status");
const syncStatusText = document.getElementById("sync-status-text");

// KPI: Unassigned tab
const kpiUnassignedTotal   = document.getElementById("kpi-unassigned-total");
const kpiUnassignedSevere  = document.getElementById("kpi-unassigned-severe");
const kpiUnassignedPo      = document.getElementById("kpi-unassigned-po");
const kpiUnassignedProv    = document.getElementById("kpi-unassigned-prov");

// Province table
const provinceLeaderboardTbody = document.getElementById("province-leaderboard-tbody");

// KPI: Held cargo tab
const kpiHeldTotal   = document.getElementById("kpi-held-total");
const kpiHeldPo      = document.getElementById("kpi-held-po");
const kpiHeldProv    = document.getElementById("kpi-held-prov");
const kpiHeld24h     = document.getElementById("kpi-held-24h");

// Leaderboard tables
const severeLeaderboardTbody = document.getElementById("severe-leaderboard-tbody");
const heldLeaderboardTbody   = document.getElementById("held-leaderboard-tbody");

// Lookup table
const dataSearchInput     = document.getElementById("data-search-input");
const dataSelectSource    = document.getElementById("data-select-source");
const tableHeadersRow     = document.getElementById("table-headers-row");
const tableBody           = document.getElementById("table-body");
const tablePaginationInfo = document.getElementById("table-pagination-info");
const btnPagPrev          = document.getElementById("btn-pag-prev");
const btnPagNext          = document.getElementById("btn-pag-next");

// Controls
const btnSync       = document.getElementById("btn-sync");
const btnFullscreen = document.getElementById("btn-fullscreen");

// Settings Modal
const settingsModal    = document.getElementById("settings-modal");
const btnOpenSettings  = document.getElementById("btn-open-settings");
const btnCloseSettings = document.getElementById("btn-close-settings");
const btnSaveSettings  = document.getElementById("btn-save-settings");
const btnResetSettings = document.getElementById("btn-reset-settings");
const cfgDbTitle = document.getElementById("cfg-db-title");
const cfgSheetId = document.getElementById("cfg-sheet-id");
const cfgT1Name  = document.getElementById("cfg-t1-name");
const cfgT1Gid   = document.getElementById("cfg-t1-gid");
const cfgT2Name  = document.getElementById("cfg-t2-name");
const cfgT2Gid   = document.getElementById("cfg-t2-gid");

// =============================================================================
// INIT
// =============================================================================
document.addEventListener("DOMContentLoaded", () => {
  loadConfig();
  initTheme();
  initSidebar();
  applyConfigUI();
  setupEventListeners();
  loadCache();
});

// =============================================================================
// CONFIG & CACHE
// =============================================================================
function loadConfig() {
  try {
    const saved = localStorage.getItem("logi_config");
    config = saved ? { ...DEFAULT_CONFIG, ...JSON.parse(saved) } : { ...DEFAULT_CONFIG };
  } catch {
    config = { ...DEFAULT_CONFIG };
  }
}

function saveConfig(newConfig) {
  config = newConfig;
  localStorage.setItem("logi_config", JSON.stringify(config));
  // Clear cache and re-sync
  localStorage.removeItem("logi_cache");
  cachedData = null;
  rawData = { tab1: null, tab2: null };
  applyConfigUI();
  resetAllKPIs();
  destroyAllCharts();
  triggerDataSync();
}

function applyConfigUI() {
  document.title = config.dashboardTitle;
  dashboardTitleEl.textContent = config.dashboardTitle;
  const lbl1 = document.getElementById("lbl-sidebar-t1");
  const lbl2 = document.getElementById("lbl-sidebar-t2");
  if (lbl1) lbl1.textContent = config.tab1Name;
  if (lbl2) lbl2.textContent = config.tab2Name;
}

function loadCache() {
  try {
    const raw = localStorage.getItem("logi_cache");
    if (raw) {
      cachedData = JSON.parse(raw);
      updateSyncStatusUI(cachedData.timestamp);
      renderCachedAnalytics();
      return;
    }
  } catch { /* ignore */ }
  updateSyncStatusUI(null);
  showEmptyStates();
}

function showEmptyStates() {
  resetAllKPIs();
  const msgHtml = `<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-secondary);">Chưa có dữ liệu. Bấm <strong>Đồng bộ dữ liệu</strong>.</td></tr>`;
  if (severeLeaderboardTbody) severeLeaderboardTbody.innerHTML = msgHtml;
  if (heldLeaderboardTbody)   heldLeaderboardTbody.innerHTML   = msgHtml;
}

function resetAllKPIs() {
  const zeros = ["kpi-unassigned-total","kpi-unassigned-severe","kpi-unassigned-po","kpi-unassigned-prov",
                  "kpi-held-total","kpi-held-po","kpi-held-prov","kpi-held-24h"];
  zeros.forEach(id => { const el = document.getElementById(id); if (el) el.textContent = "0"; });
}

function updateSyncStatusUI(timestamp) {
  if (timestamp) {
    const d = new Date(timestamp);
    syncStatusText.textContent = `Đồng bộ ${d.toLocaleTimeString("vi-VN",{hour:"2-digit",minute:"2-digit"})} ${d.toLocaleDateString("vi-VN",{day:"2-digit",month:"2-digit"})}`;
    syncStatusIndicator.className = "status-indicator";
  } else {
    syncStatusText.textContent = "Chưa đồng bộ";
    syncStatusIndicator.className = "status-indicator syncing";
  }
}

// =============================================================================
// CSV PARSER (optimised for 80k+ rows)
// =============================================================================
function parseCSV(text) {
  const lines = text.split(/\r?\n/);
  if (!lines.length || !lines[0].trim()) return { headers: [], rows: [], headerIndices: {} };

  const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
  const headerIndices = {};
  headers.forEach((h, i) => { headerIndices[h] = i; });

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const row = [];
    let inQ = false, cur = '';
    for (let j = 0; j < line.length; j++) {
      const c = line[j];
      if (c === '"') { inQ = !inQ; }
      else if (c === ',' && !inQ) { row.push(cur.trim().replace(/^"|"$/g,'')); cur = ''; }
      else { cur += c; }
    }
    row.push(cur.trim().replace(/^"|"$/g, ''));
    if (row.length >= headers.length) rows.push(row);
  }
  return { headers, rows, headerIndices };
}

// =============================================================================
// SYNC & AGGREGATION
// =============================================================================
async function triggerDataSync() {
  const syncIcon = btnSync.querySelector(".sync-icon");
  btnSync.disabled = true;
  syncIcon.classList.add("syncing-animated");
  syncProgressContainer.classList.remove("hidden");
  syncStatusIndicator.className = "status-indicator syncing";
  syncStatusText.textContent = "Đang đồng bộ...";

  try {
    // --- Tải Tab 1: Đơn treo luân chuyển ---
    updateProgress(10, `Đang tải Tab 1 – ${config.tab1Name}...`);
    const t1Res = await fetch(
      `https://docs.google.com/spreadsheets/d/${config.spreadsheetId}/export?format=csv&gid=${config.tab1Gid}`
    );
    if (!t1Res.ok) throw new Error("Không thể kết nối Tab 1. Kiểm tra quyền chia sẻ và GID.");
    const t1Text = await t1Res.text();

    updateProgress(30, "Đang phân tích Tab 1...");
    rawData.tab1 = parseCSV(t1Text);

    // --- Tải Tab 2: raw_TTS_chua_gan_chuyen ---
    updateProgress(50, `Đang tải Tab 2 – ${config.tab2Name} (~16MB)...`);
    const t2Res = await fetch(
      `https://docs.google.com/spreadsheets/d/${config.spreadsheetId}/export?format=csv&gid=${config.tab2Gid}`
    );
    if (!t2Res.ok) throw new Error("Không thể kết nối Tab 2. Kiểm tra quyền chia sẻ và GID.");
    const t2Text = await t2Res.text();

    updateProgress(75, "Đang phân tích Tab 2...");
    rawData.tab2 = parseCSV(t2Text);

    updateProgress(90, "Đang tổng hợp số liệu...");
    const stats = aggregateAll();

    // Lưu cache
    cachedData = {
      timestamp: Date.now(),
      stats,
      tab1Sample: { headers: rawData.tab1.headers, rows: rawData.tab1.rows.slice(0,500), headerIndices: rawData.tab1.headerIndices },
      tab2Sample: { headers: rawData.tab2.headers, rows: rawData.tab2.rows.slice(0,500), headerIndices: rawData.tab2.headerIndices }
    };
    try {
      localStorage.setItem("logi_cache", JSON.stringify(cachedData));
    } catch {
      // Nếu quota vượt, lưu ít dòng hơn
      cachedData.tab1Sample.rows = rawData.tab1.rows.slice(0,50);
      cachedData.tab2Sample.rows = rawData.tab2.rows.slice(0,50);
      localStorage.setItem("logi_cache", JSON.stringify(cachedData));
    }

    updateProgress(100, "Đồng bộ thành công!");
    updateSyncStatusUI(cachedData.timestamp);
    renderAnalytics(stats);
    loadTableView();

  } catch (err) {
    console.error(err);
    alert(`Lỗi đồng bộ dữ liệu:\n${err.message}\n\nHãy đảm bảo Google Sheet đã được chia sẻ ở chế độ "Bất kỳ ai có liên kết đều có thể xem".`);
    updateSyncStatusUI(cachedData ? cachedData.timestamp : null);
  } finally {
    btnSync.disabled = false;
    syncIcon.classList.remove("syncing-animated");
    setTimeout(() => syncProgressContainer.classList.add("hidden"), 2000);
  }
}

function updateProgress(pct, msg) {
  syncProgressFill.style.width = `${pct}%`;
  syncProgressPercent.textContent = `${pct}%`;
  syncProgressMessage.textContent = msg;
}

// =============================================================================
// AGGREGATE DATA
// =============================================================================
function aggregateAll() {
  const stats = {
    // ── Tab 1: Đơn treo luân chuyển ──────────────────────────────────────────
    held: {
      totalOrders: 0,
      uniquePostOffices: 0,
      uniqueProvinces: 0,
      over24h: 0,
      backlogBuckets: {},
      customers: {},
      provinceBacklog: {},
      amStats: {},    // { amName: { totalOrders, postOffices: Set, worstPo, worstPoCount } }
      topPostOffices: {}
    },
    // ── Tab 2: raw_TTS_chua_gan_chuyen ────────────────────────────────────────
    unassigned: {
      totalOrders: 0,
      severeTotal: 0,
      uniquePostOffices: 0,
      uniqueProvinces: 0,
      type: {},
      status: {},
      amOrders: {},   // { amName: totalCount }
      amSevere: {},   // { amName: { count120_192, count192, total } }
      provinceStats: {}, // { province: { total, count120_192, count192 } }
      topPostOffices: {}
    }
  };

  // ── Process Tab 1 ──────────────────────────────────────────────────────────
  const t1 = rawData.tab1;
  const c1 = t1.headerIndices;
  const poSet1    = new Set();
  const provSet1  = new Set();

  t1.rows.forEach(row => {
    stats.held.totalOrders++;

    const am   = row[c1["am_name"]]        || "Chưa phân công";
    const po   = row[c1["warehouse_name"]] || "Không rõ";
    const prov = row[c1["province_name"]]  || "Không rõ";
    const bl   = row[c1["BL"]]             || "Không rõ";
    const cust = row[c1["Khách hàng"]]     || "Khác";

    poSet1.add(po);
    provSet1.add(prov);

    incrementCount(stats.held.backlogBuckets, bl);
    incrementCount(stats.held.customers, cust);
    incrementCount(stats.held.provinceBacklog, prov);
    incrementCount(stats.held.topPostOffices, po);

    // Đếm hàng treo > 24h: bucket bắt đầu từ C (12-24) trở đi → lấy tất cả không phải A và B
    const blLower = bl.toLowerCase();
    if (!blLower.startsWith("a") && !blLower.startsWith("b")) {
      stats.held.over24h++;
    }

    // AM-level statistics
    if (!stats.held.amStats[am]) {
      stats.held.amStats[am] = { totalOrders: 0, postOffices: new Set(), poCount: {} };
    }
    stats.held.amStats[am].totalOrders++;
    stats.held.amStats[am].postOffices.add(po);
    incrementCount(stats.held.amStats[am].poCount, po);
  });

  stats.held.uniquePostOffices = poSet1.size;
  stats.held.uniqueProvinces   = provSet1.size;

  // Find worst post office per AM
  Object.keys(stats.held.amStats).forEach(am => {
    const amData = stats.held.amStats[am];
    let worstPo = "", worstCount = 0;
    Object.entries(amData.poCount).forEach(([po, cnt]) => {
      if (cnt > worstCount) { worstCount = cnt; worstPo = po; }
    });
    amData.worstPo      = worstPo;
    amData.worstPoCount = worstCount;
    amData.numPostOffices = amData.postOffices.size;
    // Clean up the Set before caching
    amData.postOffices = amData.numPostOffices; // replace Set with count for JSON-safe cache
  });

  // ── Process Tab 2 ──────────────────────────────────────────────────────────
  const t2 = rawData.tab2;
  const c2 = t2.headerIndices;
  const poSet2   = new Set();
  const provSet2 = new Set();

  t2.rows.forEach(row => {
    stats.unassigned.totalOrders++;

    const am    = row[c2["am_name"]]           || "Chưa phân công";
    const po    = row[c2["warehouse_name"]]    || "Không rõ";
    const prov  = row[c2["province_name"]]     || "Không rõ";
    const delay = row[c2["Thời gian tồn đọng"]] || "";
    const type  = row[c2["Loại đơn"]]          || "Khác";
    const st    = row[c2["Trạng thái"]]        || "Khác";

    poSet2.add(po);
    provSet2.add(prov);

    incrementCount(stats.unassigned.type, type);
    incrementCount(stats.unassigned.status, st);
    incrementCount(stats.unassigned.amOrders, am);
    incrementCount(stats.unassigned.topPostOffices, po);

    // Province-level stats
    if (!stats.unassigned.provinceStats[prov]) {
      stats.unassigned.provinceStats[prov] = { total: 0, count120_192: 0, count192: 0 };
    }
    stats.unassigned.provinceStats[prov].total++;

    // Severe backlog detection
    if (delay === "120_192" || delay === "192") {
      stats.unassigned.severeTotal++;
      stats.unassigned.provinceStats[prov][delay === "120_192" ? "count120_192" : "count192"]++;

      if (!stats.unassigned.amSevere[am]) {
        stats.unassigned.amSevere[am] = { count120_192: 0, count192: 0, total: 0 };
      }
      if (delay === "120_192") stats.unassigned.amSevere[am].count120_192++;
      else                     stats.unassigned.amSevere[am].count192++;
      stats.unassigned.amSevere[am].total++;
    }
  });

  stats.unassigned.uniquePostOffices = poSet2.size;
  stats.unassigned.uniqueProvinces   = provSet2.size;

  return stats;
}

function incrementCount(obj, key) {
  obj[key] = (obj[key] || 0) + 1;
}

// =============================================================================
// RENDER ANALYTICS
// =============================================================================
function renderCachedAnalytics() {
  if (!cachedData || !cachedData.stats) return;
  rawData.tab1 = cachedData.tab1Sample;
  rawData.tab2 = cachedData.tab2Sample;
  renderAnalytics(cachedData.stats);
  loadTableView();
}

function renderAnalytics(stats) {
  destroyAllCharts();

  // ── KPIs: Đơn chưa gán chuyến (Tab 2) ─────────────────────────────────────
  kpiUnassignedTotal.textContent  = stats.unassigned.totalOrders.toLocaleString();
  kpiUnassignedSevere.textContent = stats.unassigned.severeTotal.toLocaleString();
  kpiUnassignedPo.textContent     = stats.unassigned.uniquePostOffices.toLocaleString();
  kpiUnassignedProv.textContent   = stats.unassigned.uniqueProvinces.toLocaleString();

  // ── KPIs: Đơn treo luân chuyển (Tab 1) ────────────────────────────────────
  kpiHeldTotal.textContent = stats.held.totalOrders.toLocaleString();
  kpiHeldPo.textContent    = stats.held.uniquePostOffices.toLocaleString();
  kpiHeldProv.textContent  = stats.held.uniqueProvinces.toLocaleString();
  kpiHeld24h.textContent   = stats.held.over24h.toLocaleString();

  // ── Leaderboard Tables ─────────────────────────────────────────────────────
  renderSevereLeaderboard(stats.unassigned.amSevere);
  renderHeldCargoLeaderboard(stats.held.amStats);
  renderProvinceLeaderboard(stats.unassigned.provinceStats);

  // ── Charts ─────────────────────────────────────────────────────────────────
  const opts = getChartThemeOptions();

  // Tab 2 charts (Đơn chưa gán chuyến)
  renderDoughnut("chart-t2-type",
    stats.unassigned.type,
    CHART_COLORS.palette.slice(0,5), opts);

  renderDoughnut("chart-t2-status",
    stats.unassigned.status,
    CHART_COLORS.palette.slice(4), opts);

  renderBarVertical("chart-t2-am",
    sortTopN(stats.unassigned.amOrders),
    CHART_COLORS.primary, "Tổng đơn", opts);

  renderBarVertical("chart-t2-top-warehouses",
    sortTopN(stats.unassigned.topPostOffices, 15),
    CHART_COLORS.warning, "Số đơn", opts,
    l => l.replace("Bưu Cục ","").replace("Bưu cục ",""));

  // Tab 1 charts (Đơn treo luân chuyển)
  renderBarVertical("chart-backlog-buckets",
    sortByKey(stats.held.backlogBuckets),
    CHART_COLORS.accent || CHART_COLORS.primary, "Số đơn", opts,
    l => l.replace(/^[A-Z]\.\s*/,""));

  renderDoughnut("chart-customers",
    stats.held.customers,
    CHART_COLORS.palette, opts);

  renderDoughnut("chart-t1-status",
    stats.held.backlogBuckets, // reuse BL buckets as "status distribution"
    CHART_COLORS.palette.slice(2), opts);

  renderBarVertical("chart-provinces-backlog",
    sortTopN(stats.held.provinceBacklog),
    CHART_COLORS.secondary, "Đơn treo", opts);

  renderBarVertical("chart-t1-am",
    buildAmHeldOrdersMap(stats.held.amStats),
    CHART_COLORS.purple, "Đơn treo", opts);

  renderBarVertical("chart-t1-top-postoffices",
    sortTopN(stats.held.topPostOffices, 15),
    CHART_COLORS.danger, "Số đơn giữ", opts,
    l => l.replace("Bưu Cục ","").replace("Bưu cục ",""));
}

// --- Helper: build amOrders map from amStats ---
function buildAmHeldOrdersMap(amStats) {
  const result = {};
  Object.keys(amStats).forEach(am => { result[am] = amStats[am].totalOrders; });
  return sortTopN(result);
}

// --- Sort helpers ---
function sortTopN(obj, n = 999) {
  return Object.entries(obj)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .reduce((acc, [k, v]) => { acc[k] = v; return acc; }, {});
}

function sortByKey(obj) {
  return Object.keys(obj).sort().reduce((acc, k) => { acc[k] = obj[k]; return acc; }, {});
}

// =============================================================================
// RENDER HELPERS (Chart.js)
// =============================================================================
function getChartThemeOptions() {
  const dark = htmlEl.getAttribute("data-theme") === "dark";
  const grid = dark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)";
  const tick = dark ? "#9ca3af" : "#4b5563";
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { color: tick, font: { family: "Outfit", size: 11 } } }
    },
    scales: {
      x: { grid: { color: grid }, ticks: { color: tick, font: { family: "Outfit" }, maxRotation: 45 } },
      y: { grid: { color: grid }, ticks: { color: tick, font: { family: "Outfit" } } }
    }
  };
}

function destroyAllCharts() {
  Object.keys(activeCharts).forEach(k => {
    if (activeCharts[k]) { activeCharts[k].destroy(); activeCharts[k] = null; }
  });
}

function renderBarVertical(id, dataObj, color, label, opts, labelFmt = null) {
  const el = document.getElementById(id);
  if (!el) return;
  const labels = Object.keys(dataObj).map(l => labelFmt ? labelFmt(l) : l);
  const values = Object.values(dataObj);
  if (activeCharts[id]) { activeCharts[id].destroy(); }
  activeCharts[id] = new Chart(el, {
    type: "bar",
    data: {
      labels,
      datasets: [{ label, data: values, backgroundColor: color, borderRadius: 6 }]
    },
    options: { ...opts, plugins: { ...opts.plugins, legend: { display: false } } }
  });
}

function renderDoughnut(id, dataObj, colors, opts) {
  const el = document.getElementById(id);
  if (!el) return;
  const labels = Object.keys(dataObj);
  const values = Object.values(dataObj);
  if (activeCharts[id]) { activeCharts[id].destroy(); }
  activeCharts[id] = new Chart(el, {
    type: "doughnut",
    data: {
      labels,
      datasets: [{ data: values, backgroundColor: colors, borderWidth: 0 }]
    },
    options: { ...opts, scales: { x: { display: false }, y: { display: false } } }
  });
}

// =============================================================================
// PROVINCE LEADERBOARD TABLE
// =============================================================================
function renderProvinceLeaderboard(provinceStats) {
  const tbody = provinceLeaderboardTbody;
  if (!tbody) return;
  tbody.innerHTML = "";

  const provinces = Object.keys(provinceStats);
  if (!provinces.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--text-secondary);">Chưa có dữ liệu.</td></tr>`;
    return;
  }

  // Sort by total orders desc
  provinces
    .sort((a, b) => provinceStats[b].total - provinceStats[a].total)
    .forEach((prov, idx) => {
      const d = provinceStats[prov];
      const severe = d.count120_192 + d.count192;
      const pct    = d.total > 0 ? Math.round((severe / d.total) * 100) : 0;

      // Row class based on severity rate
      let rowClass = "";
      if (pct >= 30)      rowClass = "province-row-severe";
      else if (pct >= 10) rowClass = "province-row-warn";

      // Rate badge colour
      const rateColor = pct >= 30 ? "var(--danger)" : pct >= 10 ? "var(--warning)" : "var(--success)";

      const rank = idx + 1;
      const rankIcon = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `#${rank}`;

      const tr = document.createElement("tr");
      tr.className = rowClass;
      tr.innerHTML = `
        <td><strong>${rankIcon}</strong> ${prov}</td>
        <td style="text-align:center;font-weight:600;">${d.total.toLocaleString()}</td>
        <td style="text-align:center;color:var(--warning);font-weight:600;">${d.count120_192.toLocaleString()}</td>
        <td style="text-align:center;color:var(--danger);font-weight:700;">${d.count192.toLocaleString()}</td>
        <td style="text-align:center;font-weight:700;color:var(--danger);">${severe.toLocaleString()}</td>
        <td style="text-align:center;min-width:100px;">
          <span style="font-weight:700;color:${rateColor};">${pct}%</span>
          <div class="inline-bar-track">
            <div class="inline-bar-fill" style="width:${pct}%;background:${rateColor};"></div>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
}

// =============================================================================
// LEADERBOARD TABLES
// =============================================================================

// Tab 2: Đơn chưa gán chuyến — Xếp hạng AM trễ nghiêm trọng
function renderSevereLeaderboard(amSevere) {
  const tbody = severeLeaderboardTbody;
  if (!tbody) return;
  tbody.innerHTML = "";

  const ams = Object.keys(amSevere);
  if (ams.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:24px;color:var(--success);">
      ✅ Không có AM nào có đơn trễ trên 120 giờ.
    </td></tr>`;
    return;
  }

  ams.sort((a, b) => amSevere[b].total - amSevere[a].total).forEach((am, idx) => {
    const d = amSevere[am];
    const badge = d.total >= 50 ? `<span class="badge danger">⚠️ Nguy cấp</span>`
                : d.total >= 10 ? `<span class="badge warning">⚠️ Cảnh báo</span>`
                :                 `<span class="badge warning">Cần theo dõi</span>`;
    const rank = idx + 1;
    const rankIcon = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `#${rank}`;

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${rankIcon}</strong> ${am}</td>
      <td style="text-align:center;">${d.count120_192.toLocaleString()}</td>
      <td style="text-align:center;">${d.count192.toLocaleString()}</td>
      <td style="text-align:center;font-weight:700;color:var(--danger);">${d.total.toLocaleString()}</td>
      <td>${badge}</td>
    `;
    tbody.appendChild(tr);
  });
}

// Tab 1: Đơn treo luân chuyển — Xếp hạng AM theo bưu cục giữ hàng
function renderHeldCargoLeaderboard(amStats) {
  const tbody = heldLeaderboardTbody;
  if (!tbody) return;
  tbody.innerHTML = "";

  const ams = Object.keys(amStats);
  if (ams.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:24px;color:var(--success);">
      ✅ Không có AM nào có bưu cục đang giữ hàng.
    </td></tr>`;
    return;
  }

  // Sort by total orders descending
  ams.sort((a, b) => amStats[b].totalOrders - amStats[a].totalOrders).forEach((am, idx) => {
    const d = amStats[am];
    const numPo = typeof d.postOffices === "number" ? d.postOffices : d.numPostOffices || 0;
    const rank = idx + 1;
    const rankIcon = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `#${rank}`;

    // Warning badge based on total orders
    const badge = d.totalOrders >= 200 ? `<span class="badge danger">⚠️ Rất cao</span>`
                : d.totalOrders >= 50  ? `<span class="badge warning">⚠️ Cao</span>`
                :                        `<span class="badge success">Bình thường</span>`;

    // Worst post office display (shorten long names)
    const worstPoName = (d.worstPo || "—")
      .replace("Bưu Cục ", "").replace("Bưu cục ", "");

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${rankIcon}</strong> ${am}</td>
      <td style="text-align:center;">${numPo.toLocaleString()}</td>
      <td style="text-align:center;font-weight:700;color:var(--purple);">${d.totalOrders.toLocaleString()}</td>
      <td title="${d.worstPo || ''}" style="max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
        ${worstPoName}
      </td>
      <td style="text-align:center;">${(d.worstPoCount || 0).toLocaleString()} đơn ${badge}</td>
    `;
    tbody.appendChild(tr);
  });
}

// =============================================================================
// MENU NAVIGATION
// =============================================================================
function switchMenu(menuId) {
  currentMenu = menuId;
  [btnMenuUnassigned, btnMenuHeld, btnMenuData].forEach(b => b && b.classList.remove("active"));
  ["pane-unassigned","pane-held","pane-data"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove("active");
  });

  const map = {
    "unassigned": { btn: btnMenuUnassigned, pane: "pane-unassigned" },
    "held":       { btn: btnMenuHeld,       pane: "pane-held" },
    "data":       { btn: btnMenuData,       pane: "pane-data" }
  };
  if (map[menuId]) {
    map[menuId].btn.classList.add("active");
    const paneEl = document.getElementById(map[menuId].pane);
    if (paneEl) paneEl.classList.add("active");
  }
  if (menuId === "data") loadTableView();
}

// =============================================================================
// DATA LOOKUP TABLE
// =============================================================================
function loadTableView() {
  const source = dataSelectSource ? dataSelectSource.value : "tab2";
  const data   = rawData[source];
  tableHeadersRow.innerHTML = "";
  if (!data || !data.rows) {
    tableBody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:32px;color:var(--text-secondary);">
      Chưa có dữ liệu. Bấm "Đồng bộ dữ liệu".
    </td></tr>`;
    return;
  }
  const visHeaders = data.headers.slice(0, 9);
  visHeaders.forEach(h => { const th = document.createElement("th"); th.textContent = h; tableHeadersRow.appendChild(th); });
  applyTableFilter();
}

function applyTableFilter() {
  const source = dataSelectSource ? dataSelectSource.value : "tab2";
  const data   = rawData[source];
  if (!data) return;
  const q = dataSearchInput.value.toLowerCase().trim();
  tableFilteredRows = q
    ? data.rows.filter(r => r.some(c => String(c).toLowerCase().includes(q)))
    : data.rows;
  tableCurrentPage = 1;
  renderTablePage();
}

function renderTablePage() {
  const source = dataSelectSource ? dataSelectSource.value : "tab2";
  const data   = rawData[source];
  if (!data) return;

  const total     = tableFilteredRows.length;
  const totalPages = Math.ceil(total / TABLE_PAGE_SIZE);
  const startIdx  = (tableCurrentPage - 1) * TABLE_PAGE_SIZE;
  const endIdx    = Math.min(startIdx + TABLE_PAGE_SIZE, total);

  tableBody.innerHTML = "";
  if (!tableFilteredRows.length) {
    tableBody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:32px;color:var(--text-secondary);">
      Không tìm thấy kết quả phù hợp.
    </td></tr>`;
    tablePaginationInfo.textContent = "Không có dữ liệu";
    btnPagPrev.disabled = true;
    btnPagNext.disabled = true;
    return;
  }

  const colCount = Math.min(data.headers.length, 9);
  tableFilteredRows.slice(startIdx, endIdx).forEach(row => {
    const tr = document.createElement("tr");
    for (let i = 0; i < colCount; i++) {
      const td = document.createElement("td");
      td.textContent = row[i] || "—";
      tr.appendChild(td);
    }
    tableBody.appendChild(tr);
  });

  tablePaginationInfo.textContent =
    `Hiển thị ${startIdx+1} - ${endIdx} trong số ${total.toLocaleString()} đơn hàng`
    + (data.rows.length <= 500 ? " (mẫu bộ nhớ đệm — bấm Đồng bộ để xem đầy đủ)" : "");

  btnPagPrev.disabled = tableCurrentPage <= 1;
  btnPagNext.disabled = tableCurrentPage >= totalPages;
}

// =============================================================================
// THEME & SIDEBAR
// =============================================================================
function initTheme() {
  const t = localStorage.getItem("logi_theme") || "dark";
  htmlEl.setAttribute("data-theme", t);
  updateThemeBtnText(t);
}

function toggleTheme() {
  const cur = htmlEl.getAttribute("data-theme");
  const next = cur === "dark" ? "light" : "dark";
  htmlEl.setAttribute("data-theme", next);
  localStorage.setItem("logi_theme", next);
  updateThemeBtnText(next);
  if (cachedData && cachedData.stats) renderAnalytics(cachedData.stats);
}

function updateThemeBtnText(t) {
  const el = btnThemeToggle ? btnThemeToggle.querySelector(".footer-btn-text") : null;
  if (el) el.textContent = t === "dark" ? "Chế độ sáng" : "Chế độ tối";
}

function initSidebar() {
  if (localStorage.getItem("logi_sidebar_collapsed") === "true") {
    sidebar.classList.add("collapsed");
  }
}

function toggleSidebar() {
  sidebar.classList.toggle("collapsed");
  localStorage.setItem("logi_sidebar_collapsed", sidebar.classList.contains("collapsed"));
}

// =============================================================================
// FULLSCREEN
// =============================================================================
function toggleFullscreen() {
  const el = document.querySelector(".app-container");
  if (!document.fullscreenElement) {
    el.requestFullscreen().catch(console.error);
  } else {
    document.exitFullscreen();
  }
}

// =============================================================================
// SETTINGS MODAL
// =============================================================================
function openSettings() {
  cfgDbTitle.value = config.dashboardTitle;
  cfgSheetId.value = config.spreadsheetId;
  cfgT1Name.value  = config.tab1Name;
  cfgT1Gid.value   = config.tab1Gid;
  cfgT2Name.value  = config.tab2Name;
  cfgT2Gid.value   = config.tab2Gid;
  settingsModal.classList.add("open");
}

function closeSettings() {
  settingsModal.classList.remove("open");
}

function saveSettingsFromForm() {
  saveConfig({
    dashboardTitle: cfgDbTitle.value.trim() || DEFAULT_CONFIG.dashboardTitle,
    spreadsheetId:  cfgSheetId.value.trim() || DEFAULT_CONFIG.spreadsheetId,
    tab1Name:       cfgT1Name.value.trim()  || DEFAULT_CONFIG.tab1Name,
    tab1Gid:        cfgT1Gid.value.trim()   || DEFAULT_CONFIG.tab1Gid,
    tab2Name:       cfgT2Name.value.trim()  || DEFAULT_CONFIG.tab2Name,
    tab2Gid:        cfgT2Gid.value.trim()   || DEFAULT_CONFIG.tab2Gid
  });
  closeSettings();
}

function resetSettingsToDefault() {
  if (confirm("Khôi phục tất cả cài đặt về mặc định?")) {
    saveConfig({ ...DEFAULT_CONFIG });
    openSettings();
  }
}

// =============================================================================
// EVENT LISTENERS
// =============================================================================
function setupEventListeners() {
  sidebarToggleBtn.addEventListener("click", toggleSidebar);
  btnThemeToggle.addEventListener("click", toggleTheme);

  btnMenuUnassigned.addEventListener("click", () => switchMenu("unassigned"));
  btnMenuHeld.addEventListener("click",       () => switchMenu("held"));
  btnMenuData.addEventListener("click",       () => switchMenu("data"));

  btnSync.addEventListener("click", triggerDataSync);
  btnFullscreen.addEventListener("click", toggleFullscreen);

  dataSearchInput.addEventListener("input", applyTableFilter);
  dataSelectSource.addEventListener("change", loadTableView);

  btnPagPrev.addEventListener("click", () => {
    if (tableCurrentPage > 1) { tableCurrentPage--; renderTablePage(); }
  });
  btnPagNext.addEventListener("click", () => {
    const total = Math.ceil(tableFilteredRows.length / TABLE_PAGE_SIZE);
    if (tableCurrentPage < total) { tableCurrentPage++; renderTablePage(); }
  });

  btnOpenSettings.addEventListener("click", openSettings);
  btnCloseSettings.addEventListener("click", closeSettings);
  btnSaveSettings.addEventListener("click", saveSettingsFromForm);
  btnResetSettings.addEventListener("click", resetSettingsToDefault);

  settingsModal.addEventListener("click", e => { if (e.target === settingsModal) closeSettings(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeSettings(); });
}
