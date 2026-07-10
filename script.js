"use strict";

const STORAGE_KEY = "tasky-tasks-v1";
const priorityLabels = { low: "LOW", medium: "MEDIUM", high: "HIGH" };
const priorityColors = { low: "#8b96a8", medium: "#0b5bdc", high: "#d53d48" };

const elements = {
  form: document.querySelector("#taskForm"),
  input: document.querySelector("#taskInput"),
  dueDate: document.querySelector("#dueDate"),
  characterCount: document.querySelector("#characterCount"),
  taskList: document.querySelector("#taskList"),
  taskBoard: document.querySelector(".task-board"),
  emptyState: document.querySelector("#emptyState"),
  template: document.querySelector("#taskTemplate"),
  deleteAll: document.querySelector("#deleteAllButton"),
  tabs: document.querySelectorAll(".tab"),
  totalCount: document.querySelector("#totalCount"),
  activeCount: document.querySelector("#activeCount"),
  doneCount: document.querySelector("#doneCount"),
  overdueCount: document.querySelector("#overdueCount"),
  allBadge: document.querySelector("#allBadge"),
  progressBar: document.querySelector("#progressBar"),
  progressPercent: document.querySelector("#progressPercent"),
  progressText: document.querySelector("#progressText"),
  toast: document.querySelector("#toast"),
  greeting: document.querySelector("#greeting"),
  currentDay: document.querySelector("#currentDay"),
  currentDate: document.querySelector("#currentDate"),
  currentMonthYear: document.querySelector("#currentMonthYear")
};

let tasks = loadTasks();
let activeFilter = "all";
let toastTimer;

function loadTasks() {
  try {
    const storedTasks = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(storedTasks) ? storedTasks : [];
  } catch {
    return [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function createTaskId() {
  return globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getLocalDateString(date = new Date()) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().split("T")[0];
}

function isOverdue(task) {
  return !task.completed && task.dueDate < getLocalDateString();
}

function formatDate(dateString) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(new Date(`${dateString}T00:00:00`));
}

function updateClock() {
  const now = new Date();
  const dayPeriod = now.getHours() < 11 ? "pagi" : now.getHours() < 15 ? "siang" : now.getHours() < 19 ? "sore" : "malam";
  elements.greeting.textContent = dayPeriod;
  elements.currentDay.textContent = new Intl.DateTimeFormat("id-ID", { weekday: "long" }).format(now).toUpperCase();
  elements.currentDate.textContent = String(now.getDate()).padStart(2, "0");
  elements.currentMonthYear.textContent = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric"
  }).format(now).toUpperCase();
}

function getFilteredTasks() {
  const filters = {
    all: () => true,
    active: (task) => !task.completed,
    done: (task) => task.completed,
    overdue: (task) => isOverdue(task)
  };

  return tasks
    .filter(filters[activeFilter])
    .sort((a, b) => Number(a.completed) - Number(b.completed) || a.dueDate.localeCompare(b.dueDate) || b.createdAt - a.createdAt);
}

function createTaskElement(task) {
  const fragment = elements.template.content.cloneNode(true);
  const item = fragment.querySelector(".task-item");
  const checkButton = fragment.querySelector(".check-button");
  const deleteButton = fragment.querySelector(".delete-button");
  const priorityBadge = fragment.querySelector(".priority-badge");
  const date = fragment.querySelector(".task-date");

  item.dataset.id = task.id;
  item.style.setProperty("--priority-color", priorityColors[task.priority] || priorityColors.medium);
  item.classList.toggle("completed", task.completed);
  item.classList.toggle("overdue", isOverdue(task));

  priorityBadge.textContent = priorityLabels[task.priority];
  date.textContent = `${isOverdue(task) ? "TERLAMBAT - " : ""}${formatDate(task.dueDate)}`;
  date.classList.toggle("late", isOverdue(task));
  fragment.querySelector(".task-title").textContent = task.title;
  checkButton.setAttribute("aria-label", task.completed ? "Kembalikan tugas ke To Do" : "Tandai tugas selesai");

  checkButton.addEventListener("click", () => toggleTask(task.id));
  deleteButton.addEventListener("click", () => deleteTask(task.id));

  return fragment;
}

function render() {
  const filteredTasks = getFilteredTasks();
  const hasVisibleTasks = filteredTasks.length > 0;
  elements.taskList.replaceChildren(...filteredTasks.map(createTaskElement));
  elements.emptyState.classList.toggle("visible", !hasVisibleTasks);
  elements.taskBoard.classList.toggle("has-tasks", hasVisibleTasks);

  const completed = tasks.filter((task) => task.completed).length;
  const overdue = tasks.filter(isOverdue).length;
  elements.totalCount.textContent = tasks.length;
  elements.activeCount.textContent = tasks.length - completed;
  elements.doneCount.textContent = completed;
  elements.overdueCount.textContent = overdue;
  elements.allBadge.textContent = tasks.length;
  elements.deleteAll.disabled = tasks.length === 0;

  const progress = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;
  elements.progressBar.style.width = `${progress}%`;
  elements.progressPercent.textContent = `${progress}%`;
  elements.progressText.textContent = progress === 100 && tasks.length
    ? "Hebat, semua tugas sudah selesai!"
    : completed
      ? `${completed} dari ${tasks.length} tugas sudah selesai`
      : "Ayo mulai tugas pertamamu!";

  const emptyCopy = {
    all: ["Ruang kerja masih bersih", "Tambahkan tugas pertamamu untuk mulai bergerak."],
    active: ["Semua tugas sudah selesai", "Kerja bagus, tidak ada tugas aktif saat ini."],
    done: ["Belum ada tugas selesai", "Tugas yang dicentang akan muncul di sini."],
    overdue: ["Tidak ada tugas terlambat", "Semua masih berada di jalur yang tepat."]
  };
  elements.emptyState.querySelector("h3").textContent = emptyCopy[activeFilter][0];
  elements.emptyState.querySelector("p").textContent = emptyCopy[activeFilter][1];
}

function addTask(event) {
  event.preventDefault();
  const title = elements.input.value.trim();
  const priority = new FormData(elements.form).get("priority");

  if (!title || !elements.dueDate.value) {
    showToast("Lengkapi nama tugas dan target tanggal.");
    return;
  }

  tasks.push({
    id: createTaskId(),
    title,
    priority,
    dueDate: elements.dueDate.value,
    completed: false,
    createdAt: Date.now()
  });

  saveTasks();
  elements.form.reset();
  elements.dueDate.value = getLocalDateString();
  elements.characterCount.textContent = "0";
  activeFilter = "all";
  updateActiveTab();
  render();
  showToast("Tugas baru berhasil ditambahkan.");
}

function toggleTask(id) {
  const task = tasks.find((item) => item.id === id);
  if (!task) return;

  task.completed = !task.completed;
  saveTasks();
  render();
  showToast(task.completed ? "Tugas dipindahkan ke Done." : "Tugas dikembalikan ke To Do.");
}

function deleteTask(id) {
  tasks = tasks.filter((task) => task.id !== id);
  saveTasks();
  render();
  showToast("Tugas berhasil dihapus.");
}

function deleteAllTasks() {
  if (tasks.length === 0) return;
  if (!window.confirm("Hapus seluruh tugas? Tindakan ini tidak dapat dibatalkan.")) return;

  tasks = [];
  saveTasks();
  render();
  showToast("Seluruh tugas telah dihapus.");
}

function updateActiveTab() {
  elements.tabs.forEach((tab) => {
    const isActive = tab.dataset.filter === activeFilter;
    tab.classList.toggle("active", isActive);
    tab.setAttribute("aria-selected", String(isActive));
  });
}

function showToast(message) {
  window.clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  toastTimer = window.setTimeout(() => elements.toast.classList.remove("show"), 2400);
}

elements.form.addEventListener("submit", addTask);
elements.input.addEventListener("input", () => {
  elements.characterCount.textContent = elements.input.value.length;
});
elements.deleteAll.addEventListener("click", deleteAllTasks);
elements.tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    activeFilter = tab.dataset.filter;
    updateActiveTab();
    render();
  });
});

elements.dueDate.value = getLocalDateString();
elements.dueDate.min = getLocalDateString(new Date(Date.now() - 365 * 24 * 60 * 60 * 1000));
updateClock();
updateActiveTab();
render();
