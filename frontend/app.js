'use strict';

// ── State ─────────────────────────────────────────────────────────────────────
const API = '/api';
let token = localStorage.getItem('tf_token');
let currentUser = null;
let currentBoard = null;
let tasks = [];
let socket = null;
let editingTaskId = null;
let dragSrcTask = null;

// ── Init ──────────────────────────────────────────────────────────────────────
(async () => {
  if (token) {
    try {
      const user = await apiFetch('/auth/me');
      currentUser = user;
      showApp();
      loadBoards();
    } catch {
      token = null;
      localStorage.removeItem('tf_token');
    }
  }
})();

// ── Auth ──────────────────────────────────────────────────────────────────────
function switchTab(tab) {
  document.getElementById('login-form').style.display = tab === 'login' ? '' : 'none';
  document.getElementById('register-form').style.display = tab === 'register' ? '' : 'none';
  document.querySelectorAll('.tab-btn').forEach((b, i) => {
    b.classList.toggle('active', (i === 0) === (tab === 'login'));
  });
  document.getElementById('auth-error').textContent = '';
}

async function login() {
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  try {
    const res = await apiFetch('/auth/login', 'POST', { email, password }, false);
    token = res.token;
    currentUser = res.user;
    localStorage.setItem('tf_token', token);
    showApp();
    loadBoards();
  } catch (err) {
    document.getElementById('auth-error').textContent = err.message;
  }
}

async function register() {
  const username = document.getElementById('reg-username').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  try {
    const res = await apiFetch('/auth/register', 'POST', { username, email, password }, false);
    token = res.token;
    currentUser = res.user;
    localStorage.setItem('tf_token', token);
    showApp();
    loadBoards();
  } catch (err) {
    document.getElementById('auth-error').textContent = err.message;
  }
}

function logout() {
  token = null;
  currentUser = null;
  currentBoard = null;
  localStorage.removeItem('tf_token');
  if (socket) socket.disconnect();
  document.getElementById('auth-screen').style.display = '';
  document.getElementById('app').style.display = 'none';
}

function showApp() {
  document.getElementById('auth-screen').style.display = 'none';
  document.getElementById('app').style.display = '';
  document.getElementById('username-badge').textContent = `👤 ${currentUser?.username}`;
}

// ── Boards ────────────────────────────────────────────────────────────────────
async function loadBoards() {
  showView('boards-view');
  const boards = await apiFetch('/boards');
  const grid = document.getElementById('boards-grid');
  if (!boards.length) {
    grid.innerHTML = '<p class="muted center">No boards yet. Create your first one!</p>';
    return;
  }
  grid.innerHTML = boards.map(b => `
    <div class="board-card" style="border-top: 4px solid ${b.color || '#7c3aed'}" onclick="openBoard('${b._id}', '${escHtml(b.title)}')">
      <div class="board-card-title">${escHtml(b.title)}</div>
      <div class="board-card-desc">${escHtml(b.description || '')}</div>
      <div class="board-card-footer">
        <span class="muted">${b.columns?.length || 4} columns</span>
        <span class="muted">${timeAgo(b.updatedAt)}</span>
      </div>
    </div>
  `).join('');
}

function showBoards() { loadBoards(); }

function showCreateBoard() {
  document.getElementById('board-modal').style.display = 'flex';
}

async function createBoard() {
  const title = document.getElementById('board-title').value.trim();
  const description = document.getElementById('board-desc').value.trim();
  const color = document.getElementById('board-color').value;
  if (!title) return alert('Title is required');
  await apiFetch('/boards', 'POST', { title, description, color });
  hideModal('board-modal');
  document.getElementById('board-title').value = '';
  document.getElementById('board-desc').value = '';
  loadBoards();
}

// ── Kanban Board ──────────────────────────────────────────────────────────────
async function openBoard(boardId, title) {
  currentBoard = await apiFetch(`/boards/${boardId}`);
  tasks = await apiFetch(`/tasks/board/${boardId}`);
  showView('board-view');
  document.getElementById('board-title-nav').textContent = currentBoard.title;
  renderBoard();
  loadBoardStats();
  connectSocket(boardId);
}

function renderBoard() {
  const board = document.getElementById('kanban-board');
  board.innerHTML = currentBoard.columns.map(col => `
    <div class="kanban-column" data-column="${escHtml(col)}"
         ondragover="onDragOver(event)" ondrop="onDrop(event, '${escHtml(col)}')">
      <div class="col-header">
        <span class="col-title">${escHtml(col)}</span>
        <span class="col-count">${tasks.filter(t => t.column === col).length}</span>
      </div>
      <div class="col-tasks" id="col-${slugify(col)}">
        ${tasks.filter(t => t.column === col).sort((a,b) => a.order - b.order).map(renderTaskCard).join('')}
      </div>
    </div>
  `).join('');
}

function renderTaskCard(task) {
  const priority = { low: '🟢', medium: '🟡', high: '🟠', critical: '🔴' };
  const isOverdue = task.dueDate && new Date(task.dueDate) < new Date();
  return `
    <div class="task-card priority-${task.priority}" draggable="true"
         id="task-${task._id}"
         ondragstart="onDragStart(event, '${task._id}')"
         onclick="openTaskDetail('${task._id}')">
      <div class="task-title">${escHtml(task.title)}</div>
      ${task.description ? `<div class="task-desc">${escHtml(task.description.slice(0, 80))}${task.description.length > 80 ? '…' : ''}</div>` : ''}
      <div class="task-footer">
        <span>${priority[task.priority] || '🟡'}</span>
        ${task.dueDate ? `<span class="${isOverdue ? 'overdue' : 'muted'}">${isOverdue ? '⚠️' : '📅'} ${formatDate(task.dueDate)}</span>` : ''}
        ${task.assignee ? `<span class="muted">👤 ${task.assignee.username}</span>` : ''}
      </div>
      ${task.tags?.length ? `<div class="task-tags">${task.tags.map(t => `<span class="tag">${escHtml(t)}</span>`).join('')}</div>` : ''}
      ${task.checklist?.length ? `<div class="muted" style="font-size:11px;margin-top:4px">☑ ${task.checklist.filter(c=>c.done).length}/${task.checklist.length}</div>` : ''}
    </div>
  `;
}

async function loadBoardStats() {
  const stats = await apiFetch(`/boards/${currentBoard._id}/stats`);
  const el = document.getElementById('board-stats');
  el.innerHTML = `
    <span class="stat-chip">Total: <b>${stats.total}</b></span>
    <span class="stat-chip">✅ Done: <b>${stats.byColumn['Done'] || 0}</b></span>
    <span class="stat-chip">⚠️ Overdue: <b>${stats.overdue}</b></span>
    <span class="stat-chip">📈 ${stats.completionRate}% complete</span>
  `;
}

// ── Task Modal ────────────────────────────────────────────────────────────────
function showCreateTask() {
  editingTaskId = null;
  document.getElementById('task-modal-title').textContent = 'New Task';
  document.getElementById('task-submit-btn').textContent = 'Create Task';
  document.getElementById('task-title').value = '';
  document.getElementById('task-desc').value = '';
  document.getElementById('task-due').value = '';
  document.getElementById('task-tags').value = '';

  const colSelect = document.getElementById('task-column');
  colSelect.innerHTML = currentBoard.columns.map(c => `<option value="${escHtml(c)}">${escHtml(c)}</option>`).join('');

  document.getElementById('task-modal').style.display = 'flex';
}

async function submitTask() {
  const title = document.getElementById('task-title').value.trim();
  const description = document.getElementById('task-desc').value.trim();
  const column = document.getElementById('task-column').value;
  const priority = document.getElementById('task-priority').value;
  const dueDate = document.getElementById('task-due').value || null;
  const tagsRaw = document.getElementById('task-tags').value;
  const tags = tagsRaw ? tagsRaw.split(',').map(t => t.trim()).filter(Boolean) : [];

  if (!title) return alert('Title is required');

  if (editingTaskId) {
    const updated = await apiFetch(`/tasks/${editingTaskId}`, 'PUT', { title, description, priority, dueDate, tags });
    tasks = tasks.map(t => t._id === editingTaskId ? updated : t);
  } else {
    const task = await apiFetch('/tasks', 'POST', { title, description, board: currentBoard._id, column, priority, dueDate, tags });
    tasks.push(task);
  }

  hideModal('task-modal');
  renderBoard();
  loadBoardStats();
}

function openTaskDetail(taskId) {
  const task = tasks.find(t => t._id === taskId);
  if (!task) return;

  const priority = { low: '🟢 Low', medium: '🟡 Medium', high: '🟠 High', critical: '🔴 Critical' };
  document.getElementById('task-detail-content').innerHTML = `
    <h3>${escHtml(task.title)}</h3>
    <div class="detail-meta">
      <span class="tag">${task.column}</span>
      <span class="tag">${priority[task.priority]}</span>
      ${task.dueDate ? `<span class="tag">📅 ${formatDate(task.dueDate)}</span>` : ''}
      ${task.assignee ? `<span class="tag">👤 ${task.assignee.username}</span>` : ''}
    </div>
    ${task.description ? `<p style="margin:12px 0;color:#c9d1d9">${escHtml(task.description)}</p>` : ''}
    ${task.tags?.length ? `<div class="task-tags">${task.tags.map(t=>`<span class="tag">${escHtml(t)}</span>`).join('')}</div>` : ''}
    <div class="detail-actions">
      <button class="btn btn-sm btn-primary" onclick="editTask('${task._id}')">✏️ Edit</button>
    </div>
    <div class="muted" style="font-size:11px;margin-top:12px">Created by ${task.createdBy?.username || 'Unknown'} · ${timeAgo(task.createdAt)}</div>
  `;

  document.getElementById('task-detail-modal').dataset.taskId = taskId;
  document.getElementById('task-detail-modal').style.display = 'flex';
}

function editTask(taskId) {
  const task = tasks.find(t => t._id === taskId);
  if (!task) return;
  hideModal('task-detail-modal');

  editingTaskId = taskId;
  document.getElementById('task-modal-title').textContent = 'Edit Task';
  document.getElementById('task-submit-btn').textContent = 'Update Task';
  document.getElementById('task-title').value = task.title;
  document.getElementById('task-desc').value = task.description || '';
  document.getElementById('task-due').value = task.dueDate ? task.dueDate.slice(0, 10) : '';
  document.getElementById('task-tags').value = task.tags?.join(', ') || '';
  document.getElementById('task-priority').value = task.priority;

  const colSelect = document.getElementById('task-column');
  colSelect.innerHTML = currentBoard.columns.map(c => `<option value="${escHtml(c)}">${escHtml(c)}</option>`).join('');
  colSelect.value = task.column;

  document.getElementById('task-modal').style.display = 'flex';
}

async function deleteCurrentTask() {
  const taskId = document.getElementById('task-detail-modal').dataset.taskId;
  if (!confirm('Delete this task?')) return;
  await apiFetch(`/tasks/${taskId}`, 'DELETE');
  tasks = tasks.filter(t => t._id !== taskId);
  hideModal('task-detail-modal');
  renderBoard();
  loadBoardStats();
}

// ── Drag & Drop ───────────────────────────────────────────────────────────────
function onDragStart(e, taskId) {
  dragSrcTask = taskId;
  e.dataTransfer.effectAllowed = 'move';
  e.currentTarget.style.opacity = '0.4';
  setTimeout(() => { if (e.currentTarget) e.currentTarget.style.opacity = '1'; }, 0);
}

function onDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  e.currentTarget.classList.add('drag-over');
}

async function onDrop(e, targetColumn) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');
  if (!dragSrcTask) return;

  const task = tasks.find(t => t._id === dragSrcTask);
  if (!task || task.column === targetColumn) return;

  const colTasks = tasks.filter(t => t.column === targetColumn);
  task.column = targetColumn;
  task.order = colTasks.length;
  tasks = tasks.map(t => t._id === dragSrcTask ? task : t);
  renderBoard();

  await apiFetch(`/tasks/${dragSrcTask}/move`, 'PATCH', {
    column: targetColumn,
    order: task.order,
    boardId: currentBoard._id
  });

  loadBoardStats();
  dragSrcTask = null;
}

// ── Socket.io ─────────────────────────────────────────────────────────────────
function connectSocket(boardId) {
  if (socket) socket.disconnect();

  socket = io({ auth: { token } });

  socket.on('connect', () => {
    socket.emit('join_board', boardId);
    document.getElementById('ws-indicator').className = 'ws-dot ws-on';
  });

  socket.on('disconnect', () => {
    document.getElementById('ws-indicator').className = 'ws-dot ws-off';
  });

  socket.on('task_created', (task) => {
    if (!tasks.find(t => t._id === task._id)) {
      tasks.push(task);
      renderBoard();
    }
  });

  socket.on('task_updated', (updated) => {
    tasks = tasks.map(t => t._id === updated._id ? updated : t);
    renderBoard();
  });

  socket.on('task_moved', ({ taskId, column, order }) => {
    tasks = tasks.map(t => t._id === taskId ? { ...t, column, order } : t);
    renderBoard();
    loadBoardStats();
  });

  socket.on('task_deleted', ({ taskId }) => {
    tasks = tasks.filter(t => t._id !== taskId);
    renderBoard();
    loadBoardStats();
  });
}

// ── Helpers ───────────────────────────────────────────────────────────────────
async function apiFetch(path, method = 'GET', body = null, auth = true) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && token) headers['Authorization'] = `Bearer ${token}`;
  const opts = { method, headers };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + path, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function showView(id) {
  ['boards-view', 'board-view'].forEach(v => {
    document.getElementById(v).style.display = v === id ? '' : 'none';
  });
}

function hideModal(id) {
  document.getElementById(id).style.display = 'none';
}

function escHtml(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function slugify(str) {
  return str.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
}

function formatDate(d) {
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

function timeAgo(d) {
  const diff = (Date.now() - new Date(d)) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff/60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff/3600)}h ago`;
  return `${Math.floor(diff/86400)}d ago`;
}
