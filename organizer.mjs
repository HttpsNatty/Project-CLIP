import { assignCategory, parseTable, selectedEmails, STORAGE_KEY, visibleRows } from "./organizer-core.mjs";

const elements = {
  fileInput: document.querySelector("#file-input"),
  tabs: document.querySelector("#tabs"),
  emptyState: document.querySelector("#empty-state"),
  sheetView: document.querySelector("#sheet-view"),
  activeTitle: document.querySelector("#active-title"),
  rowCount: document.querySelector("#row-count"),
  selectedCount: document.querySelector("#selected-count"),
  categoryFilter: document.querySelector("#category-filter"),
  selectVisible: document.querySelector("#select-visible"),
  clearSelection: document.querySelector("#clear-selection"),
  copySelected: document.querySelector("#copy-selected"),
  categoryForm: document.querySelector("#category-form"),
  newCategory: document.querySelector("#new-category"),
  assignCategory: document.querySelector("#assign-category"),
  assignSelected: document.querySelector("#assign-selected"),
  tableHead: document.querySelector("#table-head"),
  tableBody: document.querySelector("#table-body"),
  status: document.querySelector("#status"),
};

function isValidState(state) {
  return state && Array.isArray(state.datasets) && Array.isArray(state.categories) &&
    state.datasets.every((dataset) =>
      dataset && typeof dataset.id === "string" && typeof dataset.name === "string" &&
      Array.isArray(dataset.headers) && Array.isArray(dataset.rows),
    );
}

function loadState() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (isValidState(stored)) {
      return {
        datasets: stored.datasets,
        categories: stored.categories.filter((category) => typeof category === "string"),
        activeId: stored.datasets.some((dataset) => dataset.id === stored.activeId)
          ? stored.activeId
          : stored.datasets[0]?.id ?? null,
      };
    }
  } catch {
    setStatus("Não foi possível carregar os dados salvos. Uma lista nova foi iniciada.", true);
  }
  return { datasets: [], categories: [], activeId: null };
}

const state = loadState();

function activeDataset() {
  return state.datasets.find((dataset) => dataset.id === state.activeId) ?? null;
}

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.dataset.error = String(isError);
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    setStatus("Alterações salvas neste navegador.");
  } catch {
    setStatus("Não foi possível salvar. O armazenamento do navegador pode estar cheio ou indisponível.", true);
  }
}

function appendOption(select, value, label) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  select.append(option);
}

function renderTabs() {
  elements.tabs.replaceChildren();
  for (const dataset of state.datasets) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "tab";
    tab.textContent = dataset.name;
    tab.title = dataset.name;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-selected", String(dataset.id === state.activeId));
    tab.addEventListener("click", () => {
      state.activeId = dataset.id;
      render();
      saveState();
    });
    elements.tabs.append(tab);
  }
}

function renderCategories() {
  const filterValue = elements.categoryFilter.value || "all";
  const assignValue = elements.assignCategory.value || "";
  elements.categoryFilter.replaceChildren();
  appendOption(elements.categoryFilter, "all", "Todas as categorias");
  appendOption(elements.categoryFilter, "uncategorized", "Sem categoria");
  elements.assignCategory.replaceChildren();
  appendOption(elements.assignCategory, "", "Escolha uma categoria");
  for (const category of state.categories) {
    appendOption(elements.categoryFilter, category, category);
    appendOption(elements.assignCategory, category, category);
  }
  elements.categoryFilter.value = [...elements.categoryFilter.options]
    .some((option) => option.value === filterValue) ? filterValue : "all";
  elements.assignCategory.value = [...elements.assignCategory.options]
    .some((option) => option.value === assignValue) ? assignValue : "";
}

function renderTable(dataset) {
  elements.tableHead.replaceChildren();
  elements.tableBody.replaceChildren();
  const headingRow = document.createElement("tr");
  const selectHeading = document.createElement("th");
  selectHeading.className = "checkbox-cell";
  selectHeading.scope = "col";
  const selectAll = document.createElement("input");
  selectAll.type = "checkbox";
  selectAll.setAttribute("aria-label", "Selecionar todos os contatos visíveis");
  const rows = visibleRows(dataset, elements.categoryFilter.value);
  selectAll.checked = rows.length > 0 && rows.every(({ row }) => row.selected);
  selectAll.addEventListener("change", () => {
    for (const { row } of rows) row.selected = selectAll.checked;
    saveState();
    renderTable(dataset);
    renderCounts(dataset);
  });
  selectHeading.append(selectAll);
  headingRow.append(selectHeading);

  for (const header of dataset.headers) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = header;
    headingRow.append(th);
  }
  const categoryHeading = document.createElement("th");
  categoryHeading.scope = "col";
  categoryHeading.textContent = "Categoria";
  headingRow.append(categoryHeading);
  elements.tableHead.append(headingRow);

  if (rows.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.className = "no-rows";
    td.colSpan = dataset.headers.length + 2;
    td.textContent = "Nenhum contato nesta categoria.";
    tr.append(td);
    elements.tableBody.append(tr);
    return;
  }

  for (const { row, index } of rows) {
    const tr = document.createElement("tr");
    const checkboxCell = document.createElement("td");
    checkboxCell.className = "checkbox-cell";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(row.selected);
    checkbox.setAttribute("aria-label", `Selecionar ${row.email || `contato ${index + 1}`}`);
    checkbox.addEventListener("change", () => {
      row.selected = checkbox.checked;
      saveState();
      renderTable(dataset);
      renderCounts(dataset);
    });
    checkboxCell.append(checkbox);
    tr.append(checkboxCell);

    for (const [column, value] of row.values.entries()) {
      const td = document.createElement("td");
      td.textContent = value;
      if (column === dataset.emailColumn) td.className = "email-cell";
      tr.append(td);
    }
    const categoryCell = document.createElement("td");
    categoryCell.textContent = row.category || "—";
    tr.append(categoryCell);
    elements.tableBody.append(tr);
  }
}

function renderCounts(dataset) {
  const emails = selectedEmails(dataset).length;
  elements.rowCount.textContent = `${dataset.rows.length} ${dataset.rows.length === 1 ? "contato" : "contatos"}`;
  elements.selectedCount.textContent = `${emails} ${emails === 1 ? "email selecionado" : "emails selecionados"}`;
}

function render() {
  renderTabs();
  renderCategories();
  const dataset = activeDataset();
  const hasDataset = Boolean(dataset);
  elements.emptyState.hidden = hasDataset;
  elements.sheetView.hidden = !hasDataset;
  if (!dataset) return;

  elements.activeTitle.value = dataset.name;
  renderCounts(dataset);
  renderTable(dataset);
}

async function importFiles(files) {
  if (!files.length) return;
  if (!window.XLSX) {
    setStatus("Não foi possível carregar o leitor de planilhas. Verifique sua conexão e tente novamente.", true);
    return;
  }
  let imported = 0;
  for (const file of files) {
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!firstSheet) throw new Error("A planilha não contém uma aba.");
      const matrix = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: "", raw: false });
      const dataset = parseTable(file.name.replace(/\.[^.]+$/, ""), matrix);
      state.datasets.push(dataset);
      state.activeId = dataset.id;
      imported += 1;
    } catch {
      setStatus(`Não foi possível importar "${file.name}". Confira se o arquivo é válido.`, true);
    }
  }
  if (imported) {
    render();
    saveState();
    setStatus(`${imported} ${imported === 1 ? "planilha importada" : "planilhas importadas"} e salva(s) neste navegador.`);
  }
  elements.fileInput.value = "";
}

elements.fileInput.addEventListener("change", () => importFiles([...elements.fileInput.files]));

elements.activeTitle.addEventListener("input", () => {
  const dataset = activeDataset();
  if (!dataset) return;
  dataset.name = elements.activeTitle.value.trim() || "Planilha sem nome";
  renderTabs();
  saveState();
});

elements.categoryFilter.addEventListener("change", () => {
  const dataset = activeDataset();
  if (dataset) renderTable(dataset);
});

elements.selectVisible.addEventListener("click", () => {
  const dataset = activeDataset();
  if (!dataset) return;
  for (const { row } of visibleRows(dataset, elements.categoryFilter.value)) row.selected = true;
  saveState();
  render();
});

elements.clearSelection.addEventListener("click", () => {
  const dataset = activeDataset();
  if (!dataset) return;
  for (const row of dataset.rows) row.selected = false;
  saveState();
  render();
});

elements.categoryForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const category = elements.newCategory.value.trim();
  if (!category) {
    setStatus("Digite um nome para a categoria.", true);
    return;
  }
  if (state.categories.some((existing) => existing.toLocaleLowerCase() === category.toLocaleLowerCase())) {
    setStatus("Essa categoria já existe.", true);
    return;
  }
  state.categories.push(category);
  elements.newCategory.value = "";
  render();
  saveState();
});

elements.assignSelected.addEventListener("click", () => {
  const dataset = activeDataset();
  const category = elements.assignCategory.value;
  if (!dataset || !category) {
    setStatus("Escolha uma categoria antes de aplicá-la.", true);
    return;
  }
  const assigned = assignCategory(dataset, category);
  if (!assigned) {
    setStatus("Selecione ao menos um contato para categorizar.", true);
    return;
  }
  saveState();
  render();
  setStatus(`Categoria "${category}" aplicada a ${assigned} contato(s).`);
});

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const input = document.createElement("textarea");
  input.value = text;
  input.setAttribute("readonly", "");
  input.style.position = "fixed";
  input.style.opacity = "0";
  document.body.append(input);
  input.select();
  const copied = document.execCommand("copy");
  input.remove();
  if (!copied) throw new Error("A cópia não foi autorizada pelo navegador.");
}

elements.copySelected.addEventListener("click", async () => {
  const dataset = activeDataset();
  const emails = dataset ? selectedEmails(dataset) : [];
  if (!emails.length) {
    setStatus("Selecione ao menos um contato com email válido.", true);
    return;
  }
  try {
    await copyText(emails.join("\n"));
    setStatus(`${emails.length} ${emails.length === 1 ? "email copiado" : "emails copiados"} para a área de transferência.`);
  } catch {
    setStatus("Não foi possível copiar. Verifique a permissão da área de transferência.", true);
  }
});

render();
