const state = {
  recipes: [],
  activeId: null,
  meta: { categories: [], cuisines: [], tags: [] },
  editing: false,
};

const el = {
  form: document.querySelector("#import-form"),
  url: document.querySelector("#url-input"),
  status: document.querySelector("#import-status"),
  search: document.querySelector("#search-input"),
  category: document.querySelector("#category-filter"),
  cuisine: document.querySelector("#cuisine-filter"),
  time: document.querySelector("#time-filter"),
  tag: document.querySelector("#tag-filter"),
  list: document.querySelector("#recipe-list"),
  detail: document.querySelector("#detail-pane"),
  count: document.querySelector("#recipe-count"),
  refresh: document.querySelector("#refresh-button"),
};

el.form.addEventListener("submit", onImport);
el.refresh.addEventListener("click", () => loadAll());
for (const control of [el.search, el.category, el.cuisine, el.time, el.tag]) {
  control.addEventListener("input", debounce(loadRecipes, 180));
}

loadAll();

async function loadAll() {
  await Promise.all([loadMeta(), loadRecipes()]);
}

async function loadMeta() {
  const meta = await api("/api/meta");
  state.meta = meta;
  fillSelect(el.category, "All categories", meta.categories);
  fillSelect(el.cuisine, "All cuisines", meta.cuisines);
  fillSelect(el.tag, "All tags", meta.tags);
}

async function loadRecipes() {
  const params = new URLSearchParams();
  if (el.search.value) params.set("search", el.search.value);
  if (el.category.value) params.set("category", el.category.value);
  if (el.cuisine.value) params.set("cuisine", el.cuisine.value);
  if (el.time.value) params.set("maxTime", el.time.value);
  if (el.tag.value) params.set("tag", el.tag.value);

  const data = await api(`/api/recipes?${params}`);
  state.recipes = data.recipes;
  if (!state.activeId && state.recipes[0]) state.activeId = state.recipes[0].id;
  if (!state.recipes.some((recipe) => recipe.id === state.activeId)) state.activeId = state.recipes[0]?.id || null;
  renderList();
  renderDetail();
}

async function onImport(event) {
  event.preventDefault();
  const url = el.url.value.trim();
  if (!url) return;
  setStatus("Importing...");
  el.form.querySelector("button").disabled = true;
  try {
    const data = await api("/api/import", {
      method: "POST",
      body: JSON.stringify({ url }),
    });
    state.activeId = data.recipe.id;
    el.url.value = "";
    setStatus("Imported");
    await loadAll();
  } catch (error) {
    const screenshot = error.data?.error?.screenshot;
    setStatus(screenshot ? `${error.message}. Screenshot saved.` : error.message);
  } finally {
    el.form.querySelector("button").disabled = false;
  }
}

function renderList() {
  el.count.textContent = `${state.recipes.length} ${state.recipes.length === 1 ? "recipe" : "recipes"}`;
  if (!state.recipes.length) {
    el.list.innerHTML = `<div class="small-muted">No recipes</div>`;
    return;
  }

  el.list.innerHTML = state.recipes
    .map((recipe) => {
      const chips = [recipe.category, recipe.cuisine, recipe.totalMinutes ? `${recipe.totalMinutes} min` : ""]
        .filter(Boolean)
        .slice(0, 3)
        .map((chip, index) => `<span class="chip ${index === 1 ? "blue" : ""}">${escapeHtml(chip)}</span>`)
        .join("");
      return `
        <button class="recipe-card ${recipe.id === state.activeId ? "active" : ""}" data-id="${recipe.id}">
          <img class="thumb" src="${recipe.source.screenshot}" alt="" loading="lazy">
          <div>
            <h3>${escapeHtml(recipe.title || "Untitled recipe")}</h3>
            <p class="meta">${escapeHtml(recipe.source.website || "")}</p>
            <div class="chips">${chips}</div>
          </div>
        </button>`;
    })
    .join("");

  el.list.querySelectorAll(".recipe-card").forEach((card) => {
    card.addEventListener("click", () => {
      state.activeId = card.dataset.id;
      state.editing = false;
      renderList();
      renderDetail();
    });
  });
}

function renderDetail() {
  const recipe = state.recipes.find((item) => item.id === state.activeId);
  if (!recipe) {
    el.detail.innerHTML = `
      <div class="empty-state">
        <div class="empty-art"></div>
        <h2>No recipe selected</h2>
      </div>`;
    refreshIcons();
    return;
  }

  el.detail.innerHTML = state.editing ? renderEditor(recipe) : renderRecipe(recipe);
  bindDetail(recipe);
  refreshIcons();
}

function renderRecipe(recipe) {
  return `
    <div class="detail-layout">
      <section class="screenshot-panel">
        <div class="panel-toolbar">
          <strong>Source</strong>
          <a class="source-link" href="${recipe.source.url}" target="_blank" rel="noreferrer">
            <i data-lucide="external-link"></i> Original
          </a>
        </div>
        <img src="${recipe.source.screenshot}" alt="">
      </section>

      <article class="recipe-panel">
        <div class="panel-toolbar">
          <span class="small-muted">${escapeHtml(recipe.source.website)}</span>
          <div class="toolbar-actions">
            <button class="icon-button" id="edit-button" type="button" title="Edit" aria-label="Edit">
              <i data-lucide="pencil"></i>
            </button>
            <button class="icon-button" id="delete-button" type="button" title="Delete" aria-label="Delete">
              <i data-lucide="trash-2"></i>
            </button>
          </div>
        </div>
        <h2 class="recipe-title">${escapeHtml(recipe.title)}</h2>
        <p class="summary">${escapeHtml(recipe.description)}</p>
        <div class="chips">${recipe.tags.map((tag) => `<span class="chip">${escapeHtml(tag)}</span>`).join("")}</div>
        <div class="facts">
          ${fact("Servings", recipe.servings)}
          ${fact("Time", recipe.totalTime || (recipe.totalMinutes ? `${recipe.totalMinutes} min` : ""))}
          ${fact("Difficulty", recipe.difficulty)}
          ${fact("Cuisine", recipe.cuisine)}
        </div>
        <div class="content-grid">
          <section>
            <h3>Ingredients</h3>
            <ul class="ingredient-list">
              ${recipe.ingredients
                .map((item) => `<li>${escapeHtml([item.amount, item.unit, item.ingredient].filter(Boolean).join(" "))}</li>`)
                .join("")}
            </ul>
          </section>
          <section>
            <h3>Instructions</h3>
            <ol class="instruction-list">
              ${recipe.instructions.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}
            </ol>
          </section>
        </div>
      </article>
    </div>`;
}

function renderEditor(recipe) {
  return `
    <form class="editor-panel" id="editor-form">
      <div class="panel-toolbar">
        <strong>Edit recipe</strong>
        <div class="toolbar-actions">
          <button class="text-button" id="cancel-edit" type="button">Cancel</button>
          <button class="text-button primary" type="submit">Save</button>
        </div>
      </div>
      <div class="editor-grid">
        ${field("title", "Title", recipe.title, "wide")}
        ${textarea("description", "Summary", recipe.description, "wide")}
        ${field("servings", "Servings", recipe.servings)}
        ${field("prepTime", "Prep time", recipe.prepTime)}
        ${field("cookTime", "Cook time", recipe.cookTime)}
        ${field("totalTime", "Total time", recipe.totalTime)}
        ${field("difficulty", "Difficulty", recipe.difficulty)}
        ${field("category", "Category", recipe.category)}
        ${field("cuisine", "Cuisine", recipe.cuisine)}
        ${field("tags", "Tags", recipe.tags.join(", "), "wide")}
        ${field("image", "Image", recipe.image, "wide")}
      </div>

      <section>
        <div class="panel-toolbar">
          <strong>Ingredients</strong>
          <button class="icon-button" type="button" id="add-ingredient" title="Add ingredient" aria-label="Add ingredient">
            <i data-lucide="plus"></i>
          </button>
        </div>
        <div id="ingredient-editor" class="edit-list">
          ${recipe.ingredients.map((item) => ingredientRow(item)).join("")}
        </div>
      </section>

      <section>
        <div class="panel-toolbar">
          <strong>Instructions</strong>
          <button class="icon-button" type="button" id="add-step" title="Add step" aria-label="Add step">
            <i data-lucide="plus"></i>
          </button>
        </div>
        <div id="step-editor" class="edit-list">
          ${recipe.instructions.map((step) => stepRow(step)).join("")}
        </div>
      </section>
    </form>`;
}

function bindDetail(recipe) {
  const edit = document.querySelector("#edit-button");
  if (edit) edit.addEventListener("click", () => {
    state.editing = true;
    renderDetail();
  });

  const deleteButton = document.querySelector("#delete-button");
  if (deleteButton) deleteButton.addEventListener("click", async () => {
    await api(`/api/recipes/${recipe.id}`, { method: "DELETE" });
    state.activeId = null;
    await loadAll();
  });

  const cancel = document.querySelector("#cancel-edit");
  if (cancel) cancel.addEventListener("click", () => {
    state.editing = false;
    renderDetail();
  });

  const addIngredient = document.querySelector("#add-ingredient");
  if (addIngredient) addIngredient.addEventListener("click", () => {
    document.querySelector("#ingredient-editor").insertAdjacentHTML("beforeend", ingredientRow({ amount: "", unit: "", ingredient: "" }));
    bindRemoveButtons();
  });

  const addStep = document.querySelector("#add-step");
  if (addStep) addStep.addEventListener("click", () => {
    document.querySelector("#step-editor").insertAdjacentHTML("beforeend", stepRow(""));
    bindRemoveButtons();
  });

  const form = document.querySelector("#editor-form");
  if (form) form.addEventListener("submit", (event) => saveEdit(event, recipe));
  bindRemoveButtons();
}

async function saveEdit(event, original) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const recipe = {
    ...original,
    title: form.get("title"),
    description: form.get("description"),
    servings: Number(form.get("servings")) || 4,
    prepTime: form.get("prepTime"),
    cookTime: form.get("cookTime"),
    totalTime: form.get("totalTime"),
    difficulty: form.get("difficulty"),
    category: form.get("category"),
    cuisine: form.get("cuisine"),
    tags: String(form.get("tags") || "").split(",").map((tag) => tag.trim()).filter(Boolean),
    image: form.get("image"),
    ingredients: [...document.querySelectorAll(".ingredient-row")].map((row) => ({
      amount: row.querySelector('[name="amount"]').value,
      unit: row.querySelector('[name="unit"]').value,
      ingredient: row.querySelector('[name="ingredient"]').value,
    })).filter((item) => item.ingredient.trim()),
    instructions: [...document.querySelectorAll(".instruction-row textarea")].map((input) => input.value.trim()).filter(Boolean),
  };

  const data = await api(`/api/recipes/${original.id}`, {
    method: "PUT",
    body: JSON.stringify({ recipe }),
  });
  state.recipes = state.recipes.map((item) => item.id === data.recipe.id ? data.recipe : item);
  state.editing = false;
  await loadMeta();
  renderList();
  renderDetail();
}

function bindRemoveButtons() {
  document.querySelectorAll("[data-remove]").forEach((button) => {
    button.onclick = () => button.closest("[data-row]").remove();
  });
  refreshIcons();
}

function ingredientRow(item) {
  return `
    <div class="ingredient-row" data-row>
      <input name="amount" placeholder="Amt" value="${escapeAttr(item.amount || "")}">
      <input name="unit" placeholder="Unit" value="${escapeAttr(item.unit || "")}">
      <input name="ingredient" placeholder="Ingredient" value="${escapeAttr(item.ingredient || "")}">
      <button class="icon-button" type="button" data-remove title="Remove" aria-label="Remove">
        <i data-lucide="x"></i>
      </button>
    </div>`;
}

function stepRow(step) {
  return `
    <div class="instruction-row" data-row>
      <textarea placeholder="Step">${escapeHtml(step || "")}</textarea>
      <button class="icon-button" type="button" data-remove title="Remove" aria-label="Remove">
        <i data-lucide="x"></i>
      </button>
    </div>`;
}

function field(name, label, value, extra = "") {
  return `
    <label class="${extra}">
      ${label}
      <input name="${name}" value="${escapeAttr(value ?? "")}">
    </label>`;
}

function textarea(name, label, value, extra = "") {
  return `
    <label class="${extra}">
      ${label}
      <textarea name="${name}">${escapeHtml(value ?? "")}</textarea>
    </label>`;
}

function fact(label, value) {
  return `<div class="fact"><span>${label}</span><strong>${escapeHtml(value || "-")}</strong></div>`;
}

function fillSelect(select, label, values) {
  const selected = select.value;
  select.innerHTML = `<option value="">${label}</option>` + values.map((value) => `<option value="${escapeAttr(value)}">${escapeHtml(value)}</option>`).join("");
  select.value = values.includes(selected) ? selected : "";
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "content-type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error?.message || `Request failed: ${response.status}`);
    error.data = data;
    throw error;
  }
  return data;
}

function setStatus(message) {
  el.status.textContent = message;
}

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/'/g, "&#39;");
}

function refreshIcons() {
  if (window.lucide) window.lucide.createIcons();
}
