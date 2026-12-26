'use strict';
/* =========================================================
 * app.js —— 状态管理与交互逻辑
 * 核心思想：事件触发 → 更新 state → 按新状态重渲染视图
 * 已选功能模块使用 Set 集合存储，自动去重
 * ========================================================= */

/* ---------- 简化选择器 ---------- */
const $  = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

/* ---------- 集中状态对象 ---------- */
const state = {
  step: 1,                          // 当前步骤
  role: null,                       // 所选岗位（来自 ROLE_DATA）
  selectedModules: new Set(),       // 已选功能模块（Set 自动去重）
  ui: { style: 'fresh', color: '#2563eb', layout: 'sidebar' },
  params: { storage: STORAGE_OPTIONS[0], login: '需要登录',
            sampleRows: 10, charts: '需要生成统计图表', pages: 6, extra: '' }
};

/* =========================================================
 * 步骤调度与前置校验
 * ========================================================= */
function goStep(n) {
  if (n >= 2 && !state.role) { alert('请先选择岗位。'); return; }
  if (n >= 5 && state.selectedModules.size === 0) {
    alert('请至少选择 1 个功能模块。');   // 前置校验
    return;
  }
  if (n < 1 || n > 5) return;

  state.step = n;                                        // 更新状态
  $$('.panel').forEach(p => p.classList.remove('active'));
  $('#panel-' + n).classList.add('active');              // 切换面板
  renderStepBar();
  syncActionButtons();
  if (n === 5) {
    const output = $('#promptOutput');
    output.value = buildPrompt();                        // 汇总生成提示词
    output.style.height = 'auto';                        // 高度随内容自适应
    output.style.height = output.scrollHeight + 'px';
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/** 步骤条 active / done 状态同步 */
function renderStepBar() {
  $$('#stepBar .step').forEach(li => {
    const num = Number(li.dataset.step);
    li.classList.toggle('active', num === state.step);
    li.classList.toggle('done', num < state.step);
  });
}

/** 上一步/下一步按钮文案与可用状态同步 */
function syncActionButtons() {
  $$('.prev-btn').forEach(btn => { btn.disabled = state.step === 1; });
  $$('.next-btn').forEach(btn => {
    btn.textContent = state.step === 4 ? '生成提示词' : '下一步';
  });
}

/* =========================================================
 * 第 1 步：岗位渲染（配置驱动，动态创建元素）
 * ========================================================= */
function renderRoles() {
  const grid = $('#roleGrid');
  grid.textContent = '';
  ROLE_DATA.forEach(role => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'role-card';
    card.dataset.role = role.name;

    const nameEl = document.createElement('span');
    nameEl.className = 'role-name';
    nameEl.textContent = role.name;
    const descEl = document.createElement('span');
    descEl.className = 'role-desc';
    descEl.textContent = role.desc;

    card.append(nameEl, descEl);
    card.addEventListener('click', () => selectRole(role.name));
    grid.appendChild(card);
  });
}

function selectRole(roleName) {
  const prevName = state.role ? state.role.name : null;
  state.role = ROLE_DATA.find(r => r.name === roleName) || null;
  // 岗位切换后模块集合的语义已变化：清空旧选择，避免跨岗位残留计数
  if (state.role && state.role.name !== prevName) state.selectedModules.clear();
  $$('.role-card').forEach(c =>
    c.classList.toggle('selected', c.dataset.role === roleName));
  renderModules(state.role);   // 岗位变更后按新配置重渲染模块
  updateCount();
}

/* =========================================================
 * 第 2 步：功能模块渲染与交互
 * ========================================================= */
function renderModules(role, keyword) {
  const box = $('#moduleGroups');
  box.textContent = '';
  if (!role) return;
  const kw = (keyword || '').trim();

  role.categories.forEach(cat => {
    const matched = cat.modules.filter(m => m.includes(kw));
    if (kw && matched.length === 0) return;   // 搜索时隐藏无匹配分组

    const group = document.createElement('details');
    group.className = 'module-group';
    group.open = true;

    const summary = document.createElement('summary');
    const title = document.createElement('span');
    title.className = 'group-title';
    title.textContent = cat.name + (kw ? `（匹配 ${matched.length} 个）` : '');
    const selectAllLabel = document.createElement('label');
    selectAllLabel.className = 'group-select-all';
    const catCheckbox = document.createElement('input');
    catCheckbox.type = 'checkbox';
    catCheckbox.className = 'cat-check';
    catCheckbox.dataset.category = cat.name;
    catCheckbox.addEventListener('click', e => e.stopPropagation()); // 不折叠分组
    catCheckbox.addEventListener('change', () =>
      toggleCategory(cat, matched, catCheckbox.checked));
    selectAllLabel.append(catCheckbox, document.createTextNode(' 全选'));
    summary.append(title, selectAllLabel);
    group.appendChild(summary);

    const chips = document.createElement('div');
    chips.className = 'chip-list';
    matched.forEach(modName => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.dataset.module = modName;
      chip.textContent = modName;
      chip.classList.toggle('selected', state.selectedModules.has(modName));
      chip.addEventListener('click', () => toggleModule(modName, chip));
      chips.appendChild(chip);
    });
    group.appendChild(chips);
    box.appendChild(group);
  });
  refreshCatChecks();
}

/** 单选 / 取消一个模块 */
function toggleModule(modName, chip) {
  if (state.selectedModules.has(modName)) {
    state.selectedModules.delete(modName);   // 取消勾选
    chip.classList.remove('selected');
  } else {
    state.selectedModules.add(modName);      // 勾选，Set 自动去重
    chip.classList.add('selected');
  }
  updateCount();
  refreshCatChecks();
}

/** 按分类全选 / 取消全选 */
function toggleCategory(cat, matched, checked) {
  matched.forEach(modName => {
    if (checked) state.selectedModules.add(modName);
    else state.selectedModules.delete(modName);
  });
  renderModules(state.role, $('#moduleSearch').value); // 重渲染同步选中态
  updateCount();
}

/** 全部全选 / 清空 */
function toggleAll(checked) {
  if (checked && state.role) {
    state.role.categories.forEach(cat => cat.modules.forEach(m => state.selectedModules.add(m)));
  } else {
    state.selectedModules.clear();
  }
  renderModules(state.role, $('#moduleSearch').value);
  updateCount();
}

/** 「已选 N / 50」实时计数 */
function updateCount() {
  $('#selectedCount').textContent =
    `已选 ${state.selectedModules.size} / ${MODULE_TOTAL}`;
}

/** 同步每个分类「全选」复选框的勾选态 */
function refreshCatChecks() {
  if (!state.role) return;
  $$('.cat-check').forEach(cb => {
    const cat = state.role.categories.find(c => c.name === cb.dataset.category);
    if (!cat) return;
    const all = cat.modules.every(m => state.selectedModules.has(m));
    cb.checked = all;
    cb.indeterminate = !all && cat.modules.some(m => state.selectedModules.has(m));
  });
}

/* =========================================================
 * 第 3 步：UI 设计选项（配置驱动渲染）
 * ========================================================= */
function renderUiOptions() {
  const styleGroup = $('#styleGroup');
  UI_STYLES.forEach(s => {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'uiStyle';
    radio.value = s.key;
    radio.checked = s.key === state.ui.style;
    radio.addEventListener('change', () => applyStyle(s.key));
    label.append(radio, document.createTextNode(' ' + s.name));
    styleGroup.appendChild(label);
  });

  const colorGroup = $('#colorGroup');
  THEME_COLORS.forEach(c => {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'swatch';
    swatch.dataset.color = c.value;
    swatch.title = c.name;
    swatch.setAttribute('aria-label', c.name);
    swatch.addEventListener('click', () => applyColor(c.value));
    colorGroup.appendChild(swatch);
  });

  const layoutGroup = $('#layoutGroup');
  LAYOUTS.forEach(l => {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'uiLayout';
    radio.value = l.key;
    radio.checked = l.key === state.ui.layout;
    radio.addEventListener('change', () => { state.ui.layout = l.key; });
    label.append(radio, document.createTextNode(` ${l.name}（${l.desc}）`));
    layoutGroup.appendChild(label);
  });
}

/** 整体风格：body 状态类切换（CSS 变量随类变化） */
function applyStyle(key) {
  state.ui.style = key;
  document.body.className = 'style-' + key;
}

/** 主题色：写入 CSS 变量，全局生效 */
function applyColor(value) {
  state.ui.color = value;
  $('#customColor').value = value;
  document.documentElement.style.setProperty('--primary', value);
  $$('.swatch').forEach(swatch =>
    swatch.classList.toggle('selected', swatch.dataset.color === value));
}

/* =========================================================
 * 第 4 步：参数与后端
 * ========================================================= */
function renderStorageOptions() {
  const sel = $('#storageSelect');
  STORAGE_OPTIONS.forEach(opt => {
    const o = document.createElement('option');
    o.value = opt;
    o.textContent = opt;
    sel.appendChild(o);
  });
  sel.value = state.params.storage;
}

function readParams() {
  state.params.storage = $('#storageSelect').value;
  state.params.login = ($$('input[name="needLogin"]').find(r => r.checked) || {}).value || '需要登录';
  state.params.sampleRows = Number($('#sampleRows').value) || 0;
  state.params.charts = ($$('input[name="needCharts"]').find(r => r.checked) || {}).value || '不需要统计图表';
  state.params.pages = Number($('#pageCount').value) || 1;
  state.params.extra = $('#extraNotes').value.trim();
}

/* =========================================================
 * 第 5 步：结构化提示词生成
 * ========================================================= */
function buildPrompt() {
  readParams();
  const role = state.role;
  const lines = [];
  const styleName = (UI_STYLES.find(s => s.key === state.ui.style) || {}).name || '';
  const layoutName = (LAYOUTS.find(l => l.key === state.ui.layout) || {}).name || '';

  lines.push('【角色设定】');
  lines.push(`你是一名资深全栈开发工程师，请为我搭建一个「${role.name}工作台」Web 应用。${role.desc}。`);
  lines.push('');
  lines.push('【一、功能模块】共已选 ' + state.selectedModules.size + ' / ' + MODULE_TOTAL + ' 个：');
  role.categories.forEach((cat, i) => {
    const chosen = cat.modules.filter(m => state.selectedModules.has(m));
    if (chosen.length) lines.push(`  ${i + 1}. ${cat.name}：${chosen.join('、')}`);
  });
  lines.push('');
  lines.push('【二、UI 设计】');
  lines.push(`  整体风格：${styleName}`);
  lines.push(`  主题色：${state.ui.color}`);
  lines.push(`  页面布局：${layoutName}`);
  lines.push('');
  lines.push('【三、参数与后端】');
  lines.push(`  数据存储方式：${state.params.storage}`);
  lines.push(`  登录要求：${state.params.login}`);
  lines.push(`  示例数据条数：${state.params.sampleRows} 条`);
  lines.push(`  统计图表：${state.params.charts}`);
  lines.push(`  页面数量：${state.params.pages} 个`);
  if (state.params.extra) lines.push(`  其他补充说明：${state.params.extra}`);
  lines.push('');
  lines.push('【四、输出要求】');
  lines.push('  1. 输出完整的 HTML / CSS / JavaScript 代码，分文件组织，语义化标签，不写行内样式；');
  lines.push('  2. 使用 Flexbox 与 Grid 实现响应式布局，配色遵循上述主题色；');
  lines.push('  3. 数据用对象与数组模拟，交互绑定 addEventListener，按「事件 → 状态 → 视图」模型实现；');
  lines.push('  4. 代码需有注释，可直接在浏览器中运行。');
  return lines.join('\n');
}

/* =========================================================
 * 浏览器本地 API：剪贴板复制 与 Blob 文件下载
 * ========================================================= */
async function copyPrompt() {
  const text = $('#promptOutput').value;
  try {
    await navigator.clipboard.writeText(text);
    alert('提示词已复制到剪贴板。');
  } catch (err) {
    // 兼容降级：选中后使用 execCommand 复制
    const ta = $('#promptOutput');
    ta.select();
    document.execCommand('copy');
    alert('提示词已复制到剪贴板。');
  }
}

function downloadPrompt() {
  const text = $('#promptOutput').value;
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' }); // Blob 文件下载
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '工作台提示词.txt';
  a.click();
  URL.revokeObjectURL(url);
}

/* =========================================================
 * 事件绑定与初始化
 * ========================================================= */
function bindEvents() {
  // 步骤条点击跳转（含前置校验）
  $$('#stepBar .step').forEach(li =>
    li.addEventListener('click', () => goStep(Number(li.dataset.step))));

  // 各面板上一步 / 下一步
  $$('.prev-btn').forEach(btn =>
    btn.addEventListener('click', () => goStep(state.step - 1)));
  $$('.next-btn').forEach(btn =>
    btn.addEventListener('click', () => goStep(state.step + 1)));

  // 模块工具栏
  $('#moduleSearch').addEventListener('input', e =>
    renderModules(state.role, e.target.value));
  $('#selectAllBtn').addEventListener('click', () => toggleAll(true));
  $('#clearAllBtn').addEventListener('click', () => toggleAll(false));

  // 主题色自定义取色
  $('#customColor').addEventListener('input', e => applyColor(e.target.value));

  // 导出
  $('#copyBtn').addEventListener('click', copyPrompt);
  $('#downloadBtn').addEventListener('click', downloadPrompt);
}

function init() {
  renderRoles();
  renderUiOptions();
  applyColor(state.ui.color);
  renderStorageOptions();
  bindEvents();
  renderStepBar();
  syncActionButtons();
  updateCount();
}

document.addEventListener('DOMContentLoaded', init);
