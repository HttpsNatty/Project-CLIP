const DB_NAME = "clip-contact-lists";
const DB_VERSION = 1;
const STORE_NAME = "workspace";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const t = window.clipI18n.translate;

const elements = {
  importButton: document.querySelector("#import-button"),
  helpButton: document.querySelector("#help-button"),
  helpDialog: document.querySelector("#help-dialog"),
  helpClose: document.querySelector("#help-close"),
  languageSelect: document.querySelector("#language-select"),
  emptyImportButton: document.querySelector("#empty-import-button"),
  fileInput: document.querySelector("#file-input"),
  tabs: document.querySelector("#tabs"),
  tabCount: document.querySelector("#tab-count"),
  emptyState: document.querySelector("#empty-state"),
  tablePanel: document.querySelector("#table-panel"),
  tableName: document.querySelector("#table-name"),
  removeTableButton: document.querySelector("#remove-table-button"),
  newCategory: document.querySelector("#new-category"),
  addCategory: document.querySelector("#add-category"),
  copyButton: document.querySelector("#copy-button"),
  selectedCount: document.querySelector("#selected-count"),
  categoryFilter: document.querySelector("#category-filter"),
  resultsCount: document.querySelector("#results-count"),
  tableHead: document.querySelector("#table-head"),
  tableBody: document.querySelector("#table-body"),
  tableSummary: document.querySelector("#table-summary"),
  saveIndicator: document.querySelector("#save-indicator"),
  saveLabel: document.querySelector("#save-label"),
  toast: document.querySelector("#toast"),
};

let state = { tables: [], categories: [], activeTableId: null };
let db;
let toastTimeout;
let saveStatusKey = "saveSaved";

function setSaveStatus(key) {
  saveStatusKey = key;
  elements.saveLabel.textContent = t(key);
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error(t("storageOpenFailed")));
  });
}

function readWorkspace() {
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get("current");
    request.onsuccess = () => resolve(request.result?.data);
    request.onerror = () => reject(request.error || new Error(t("loadListsFailed")));
  });
}

function persistWorkspace() {
  elements.saveIndicator.classList.add("saving");
  setSaveStatus("saveSaving");
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put({ id: "current", data: state });
    transaction.oncomplete = () => {
      elements.saveIndicator.classList.remove("saving");
      setSaveStatus("saveSaved");
      resolve();
    };
    transaction.onerror = () => {
      elements.saveIndicator.classList.remove("saving");
      setSaveStatus("saveFailed");
      reject(transaction.error || new Error(t("saveChangesFailed")));
    };
  });
}

function activeTable() {
  return state.tables.find((table) => table.id === state.activeTableId) || null;
}

function showToast(message, isError = false) {
  elements.toast.textContent = message;
  elements.toast.classList.toggle("error", isError);
  elements.toast.classList.add("show");
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => elements.toast.classList.remove("show"), 3200);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function getEmailColumn(columns) {
  return columns.findIndex((column) => /\b(e-?mail|email|correio)\b/i.test(column));
}

function getRowEmail(row, emailColumn) {
  if (emailColumn >= 0 && EMAIL_PATTERN.test(String(row.cells[emailColumn] ?? "").trim())) {
    return String(row.cells[emailColumn]).trim();
  }
  const found = row.cells.find((cell) => EMAIL_PATTERN.test(String(cell ?? "").trim()));
  return found == null ? "" : String(found).trim();
}

function rowsFromGrid(grid) {
  const sourceRows = grid.filter((row) => row.some((cell) => String(cell ?? "").trim() !== ""));
  if (!sourceRows.length) throw new Error(t("spreadsheetNoData"));

  const width = Math.max(...sourceRows.map((row) => row.length));
  const headers = Array.from({ length: width }, (_, index) => {
    const name = String(sourceRows[0][index] ?? "").trim();
    return name || t("columnName", { number: index + 1 });
  });
  const emailColumn = getEmailColumn(headers);
  const rows = sourceRows.slice(1).map((cells, index) => {
    const row = {
      id: `${Date.now().toString(36)}-${index.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      cells: headers.map((_, columnIndex) => String(cells[columnIndex] ?? "").trim()),
      category: "",
      selected: false,
    };
    row.email = getRowEmail(row, emailColumn);
    return row;
  });
  return { columns: headers, rows };
}

function parseCsv(text, delimiter) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"' && quoted && text[index + 1] === '"') {
      value += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === delimiter && !quoted) {
      row.push(value);
      value = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(value);
      rows.push(row);
      row = [];
      value = "";
    } else {
      value += character;
    }
  }
  row.push(value);
  rows.push(row);
  return rows;
}

function detectDelimiter(text) {
  const firstLine = text.split(/\r?\n/, 1)[0] || "";
  const candidates = [",", ";", "\t"];
  return candidates.reduce((best, delimiter) => {
    const count = firstLine.split(delimiter).length;
    return count > best.count ? { delimiter, count } : best;
  }, { delimiter: ",", count: 1 }).delimiter;
}

async function fileToGrid(file) {
  const extension = file.name.split(".").pop().toLowerCase();
  if (extension === "csv" || extension === "tsv") {
    const text = (await file.text()).replace(/^\uFEFF/, "");
    return parseCsv(text, extension === "tsv" ? "\t" : detectDelimiter(text));
  }
  if (!window.XLSX) {
    throw new Error(t("excelReaderMissing"));
  }
  const workbook = window.XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: false });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) throw new Error(t("workbookNoSheet"));
  return window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false });
}

async function importFiles(files) {
  for (const file of files) {
    try {
      const { columns, rows } = rowsFromGrid(await fileToGrid(file));
      const table = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`,
        name: file.name.replace(/\.[^.]+$/, "") || t("newSpreadsheet"),
        columns,
        rows,
      };
      state.tables.push(table);
      state.activeTableId = table.id;
      await persistWorkspace();
      render();
      const emailCount = rows.filter((row) => row.email).length;
      showToast(t("importSuccess", { file: file.name, rows: rows.length, emails: emailCount }));
    } catch (error) {
      console.error("Falha ao importar planilha:", error);
      showToast(t("importFailed", { file: file.name, error: error.message || t("importFailedFallback") }), true);
    }
  }
  elements.fileInput.value = "";
}

function renderTabs() {
  elements.tabs.replaceChildren();
  for (const table of state.tables) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `tab${table.id === state.activeTableId ? " active" : ""}`;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(table.id === state.activeTableId));
    button.textContent = table.name;
    button.addEventListener("click", async () => {
      state.activeTableId = table.id;
      render();
      try {
        await persistWorkspace();
      } catch (error) {
        console.error(error);
        showToast(error.message || t("saveChangesFailed"), true);
      }
    });
    elements.tabs.append(button);
  }
  elements.tabCount.textContent = state.tables.length === 1
    ? t("tabsOne")
    : t("tabsMany", { count: state.tables.length });
}

function renderCategories(table) {
  const currentFilter = elements.categoryFilter.value || "all";
  elements.categoryFilter.replaceChildren(new Option(t("allCategories"), "all"));
  for (const category of state.categories) {
    elements.categoryFilter.add(new Option(category, category));
  }
  if ([...elements.categoryFilter.options].some((option) => option.value === currentFilter)) {
    elements.categoryFilter.value = currentFilter;
  }
  elements.categoryFilter.disabled = state.categories.length === 0;

  const selectedRows = table.rows.filter((row) => row.selected && row.email);
  elements.selectedCount.textContent = String(selectedRows.length);
  elements.copyButton.disabled = selectedRows.length === 0;
}

function renderTable() {
  const table = activeTable();
  elements.emptyState.hidden = Boolean(table);
  elements.tablePanel.hidden = !table;
  if (!table) return;

  elements.tableName.value = table.name;
  renderCategories(table);
  elements.tableHead.replaceChildren();
  const headerRow = document.createElement("tr");
  const selectHeader = document.createElement("th");
  const selectAll = document.createElement("input");
  selectAll.type = "checkbox";
  selectAll.setAttribute("aria-label", t("selectAllEmails"));
  const filter = elements.categoryFilter.value;
  const visibleRows = table.rows.filter((row) => filter === "all" || row.category === filter);
  const visibleEmailRows = visibleRows.filter((row) => row.email);
  selectAll.checked = visibleEmailRows.length > 0 && visibleEmailRows.every((row) => row.selected);
  selectAll.indeterminate = visibleEmailRows.some((row) => row.selected) && !selectAll.checked;
  selectAll.addEventListener("change", async () => {
    visibleEmailRows.forEach((row) => { row.selected = selectAll.checked; });
    await updateAndRender();
  });
  selectHeader.append(selectAll);
  headerRow.append(selectHeader);

  const emailIndex = getEmailColumn(table.columns);
  for (let index = 0; index < table.columns.length; index += 1) {
    const th = document.createElement("th");
    th.textContent = table.columns[index];
    if (emailIndex === index) th.textContent += t("emailMarker");
    headerRow.append(th);
  }
  const categoryHeader = document.createElement("th");
  categoryHeader.textContent = t("categoryHeader");
  headerRow.append(categoryHeader);
  elements.tableHead.append(headerRow);
  elements.tableBody.replaceChildren();

  for (const row of visibleRows) {
    const tr = document.createElement("tr");
    const checkboxCell = document.createElement("td");
    if (row.email) {
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = row.selected;
      checkbox.setAttribute("aria-label", t("selectEmailAria", { email: row.email }));
      checkbox.addEventListener("change", async () => {
        row.selected = checkbox.checked;
        await updateAndRender();
      });
      checkboxCell.append(checkbox);
    } else {
      checkboxCell.className = "empty-cell";
      checkboxCell.textContent = "—";
    }
    tr.append(checkboxCell);

    row.cells.forEach((cell, index) => {
      const td = document.createElement("td");
      td.textContent = cell;
      if (index === emailIndex || cell === row.email) td.classList.add("email-cell");
      tr.append(td);
    });

    const categoryCell = document.createElement("td");
    const categorySelect = document.createElement("select");
    categorySelect.className = "row-category";
    categorySelect.setAttribute("aria-label", t("rowCategoryAria", { contact: row.email || t("contact") }));
    categorySelect.add(new Option(t("noCategory"), ""));
    state.categories.forEach((category) => categorySelect.add(new Option(category, category)));
    categorySelect.value = row.category;
    categorySelect.addEventListener("change", async () => {
      row.category = categorySelect.value;
      await updateAndRender();
    });
    categoryCell.append(categorySelect);
    tr.append(categoryCell);
    elements.tableBody.append(tr);
  }

  const rowCount = table.rows.length;
  const emailCount = table.rows.filter((row) => row.email).length;
  elements.resultsCount.textContent = t("resultsCount", { visible: visibleRows.length, total: rowCount });
  elements.tableSummary.textContent = t("tableSummary", { contacts: rowCount, emails: emailCount });
}

function render() {
  renderTabs();
  renderTable();
}

async function updateAndRender() {
  render();
  try {
    await persistWorkspace();
  } catch (error) {
    console.error(error);
    showToast(error.message || t("saveChangesFailed"), true);
  }
}

async function addCategory() {
  const category = elements.newCategory.value.trim();
  if (!category) {
    elements.newCategory.focus();
    return;
  }
  if (state.categories.some((existing) => existing.toLocaleLowerCase() === category.toLocaleLowerCase())) {
    showToast(t("categoryAlreadyExists"), true);
    return;
  }
  state.categories.push(category);
  elements.newCategory.value = "";
  elements.categoryFilter.value = "all";
  await updateAndRender();
  showToast(t("categoryCreated", { category }));
}

async function removeActiveTable() {
  const table = activeTable();
  if (!table) return;
  const confirmed = window.confirm(t("removeConfirm", { name: table.name }));
  if (!confirmed) return;

  const removedIndex = state.tables.findIndex((item) => item.id === table.id);
  state.tables = state.tables.filter((item) => item.id !== table.id);
  state.activeTableId = state.tables[Math.min(removedIndex, state.tables.length - 1)]?.id || null;
  elements.categoryFilter.value = "all";
  render();
  try {
    await persistWorkspace();
    showToast(t("removeSuccess", { name: table.name }));
  } catch (error) {
    console.error("Falha ao remover planilha:", error);
    showToast(error.message || t("removeSaveFailed"), true);
  }
}

async function copySelectedEmails() {
  const table = activeTable();
  const emails = table?.rows.filter((row) => row.selected && row.email).map((row) => row.email) || [];
  if (!emails.length) return;
  try {
    await navigator.clipboard.writeText(emails.join("\n"));
    showToast(t(emails.length === 1 ? "copyOne" : "copyMany", { count: emails.length }));
  } catch (error) {
    console.error("Falha ao copiar emails:", error);
    showToast(t("clipboardFailed"), true);
  }
}

async function initialize() {
  if (!("indexedDB" in window)) {
    throw new Error(t("indexedDbUnsupported"));
  }
  db = await openDatabase();
  state = await readWorkspace() || state;
  if (!state.tables.some((table) => table.id === state.activeTableId)) {
    state.activeTableId = state.tables[0]?.id || null;
  }
  render();
}

elements.importButton.addEventListener("click", () => elements.fileInput.click());
elements.helpButton.addEventListener("click", () => elements.helpDialog.showModal());
elements.helpClose.addEventListener("click", () => elements.helpDialog.close());
elements.emptyImportButton.addEventListener("click", () => elements.fileInput.click());
elements.fileInput.addEventListener("change", () => importFiles([...elements.fileInput.files]));
elements.addCategory.addEventListener("click", addCategory);
elements.removeTableButton.addEventListener("click", removeActiveTable);
elements.newCategory.addEventListener("keydown", (event) => {
  if (event.key === "Enter") addCategory();
});
elements.copyButton.addEventListener("click", copySelectedEmails);
elements.categoryFilter.addEventListener("change", renderTable);
elements.languageSelect.addEventListener("change", (event) => {
  try {
    window.clipI18n.setLanguage(event.target.value);
  } catch (error) {
    showToast(error.message, true);
  }
  setSaveStatus(saveStatusKey);
  render();
});
elements.tableName.addEventListener("change", async () => {
  const table = activeTable();
  if (!table) return;
  table.name = elements.tableName.value.trim() || t("newSpreadsheet");
  await updateAndRender();
});

initialize().catch((error) => {
  console.error("Falha ao iniciar Clip:", error);
  setSaveStatus("saveUnavailable");
  showToast(error.message || t("startupError"), true);
});
