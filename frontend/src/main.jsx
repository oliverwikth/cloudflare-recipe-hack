import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Download,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import "./styles.css";

const emptyMeta = { categories: [], cuisines: [], tags: [] };
const emptyFilters = { search: "", category: "", cuisine: "", maxTime: "", tag: "" };

function App() {
  const [recipes, setRecipes] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [meta, setMeta] = useState(emptyMeta);
  const [filters, setFilters] = useState(emptyFilters);
  const [editing, setEditing] = useState(false);
  const [importStatus, setImportStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const activeRecipe = useMemo(() => recipes.find((recipe) => recipe.id === activeId) || null, [recipes, activeId]);

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => loadRecipes(), 180);
    return () => clearTimeout(timer);
  }, [filters]);

  async function loadAll() {
    await Promise.all([loadMeta(), loadRecipes()]);
  }

  async function loadMeta() {
    const data = await api("/api/meta");
    setMeta(data);
  }

  async function loadRecipes() {
    const params = new URLSearchParams();
    if (filters.search) params.set("search", filters.search);
    if (filters.category) params.set("category", filters.category);
    if (filters.cuisine) params.set("cuisine", filters.cuisine);
    if (filters.maxTime) params.set("maxTime", filters.maxTime);
    if (filters.tag) params.set("tag", filters.tag);

    const data = await api(`/api/recipes?${params}`);
    const nextRecipes = data.recipes || [];
    setRecipes(nextRecipes);
    setActiveId((current) => (nextRecipes.some((recipe) => recipe.id === current) ? current : nextRecipes[0]?.id || null));
  }

  async function importRecipe(url) {
    setBusy(true);
    setImportStatus("Importing...");
    try {
      const data = await api("/api/import", {
        method: "POST",
        body: JSON.stringify({ url }),
      });
      setActiveId(data.recipe.id);
      setEditing(false);
      setImportStatus("Imported");
      await loadAll();
      return true;
    } catch (error) {
      const screenshot = error.data?.error?.screenshot;
      setImportStatus(screenshot ? `${error.message}. Screenshot saved.` : error.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function deleteRecipe(recipe) {
    await api(`/api/recipes/${recipe.id}`, { method: "DELETE" });
    setEditing(false);
    setActiveId(null);
    await loadAll();
  }

  async function saveRecipe(recipe, draft) {
    const data = await api(`/api/recipes/${recipe.id}`, {
      method: "PUT",
      body: JSON.stringify({ recipe: draft }),
    });
    setRecipes((current) => current.map((item) => (item.id === data.recipe.id ? data.recipe : item)));
    setEditing(false);
    await loadMeta();
  }

  return (
    <main className="app-shell">
      <Sidebar
        busy={busy}
        count={recipes.length}
        filters={filters}
        importStatus={importStatus}
        meta={meta}
        onFilter={setFilters}
        onImport={importRecipe}
      />
      <CollectionPane
        activeId={activeId}
        recipes={recipes}
        onRefresh={loadAll}
        onSelect={(id) => {
          setActiveId(id);
          setEditing(false);
        }}
      />
      <section className="detail-pane">
        {!activeRecipe ? (
          <EmptyState />
        ) : editing ? (
          <RecipeEditor recipe={activeRecipe} onCancel={() => setEditing(false)} onSave={(draft) => saveRecipe(activeRecipe, draft)} />
        ) : (
          <RecipeDetail recipe={activeRecipe} onDelete={() => deleteRecipe(activeRecipe)} onEdit={() => setEditing(true)} />
        )}
      </section>
    </main>
  );
}

function Sidebar({ busy, count, filters, importStatus, meta, onFilter, onImport }) {
  const [url, setUrl] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (!url.trim()) return;
    const imported = await onImport(url.trim());
    if (imported) setUrl("");
  }

  function update(name, value) {
    onFilter((current) => ({ ...current, [name]: value }));
  }

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">RK</div>
        <div>
          <h1>Recipe Keeper</h1>
          <p>{count} {count === 1 ? "recipe" : "recipes"}</p>
        </div>
      </div>

      <form className="import-form" onSubmit={submit}>
        <label htmlFor="url-input">Import URL</label>
        <div className="url-row">
          <input id="url-input" value={url} onChange={(event) => setUrl(event.target.value)} type="url" placeholder="https://..." required />
          <button className="icon-button primary" type="submit" title="Import recipe" aria-label="Import recipe" disabled={busy}>
            <Download />
          </button>
        </div>
        <div className="status" role="status">{importStatus}</div>
      </form>

      <div className="filters">
        <label htmlFor="search-input">Search</label>
        <div className="search-row">
          <Search />
          <input
            id="search-input"
            value={filters.search}
            onChange={(event) => update("search", event.target.value)}
            type="search"
            placeholder="Title, ingredient, tag"
          />
        </div>

        <SelectFilter id="category-filter" label="Category" value={filters.category} values={meta.categories} empty="All categories" onChange={(value) => update("category", value)} />
        <SelectFilter id="cuisine-filter" label="Cuisine" value={filters.cuisine} values={meta.cuisines} empty="All cuisines" onChange={(value) => update("cuisine", value)} />
        <SelectFilter id="time-filter" label="Time" value={filters.maxTime} values={["15", "30", "45", "60"]} labels={["15 min", "30 min", "45 min", "60 min"]} empty="Any time" onChange={(value) => update("maxTime", value)} />
        <SelectFilter id="tag-filter" label="Tag" value={filters.tag} values={meta.tags} empty="All tags" onChange={(value) => update("tag", value)} />
      </div>
    </aside>
  );
}

function SelectFilter({ empty, id, label, labels, onChange, value, values }) {
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={values.includes(value) ? value : ""} onChange={(event) => onChange(event.target.value)}>
        <option value="">{empty}</option>
        {values.map((item, index) => (
          <option key={item} value={item}>{labels?.[index] || item}</option>
        ))}
      </select>
    </>
  );
}

function CollectionPane({ activeId, onRefresh, onSelect, recipes }) {
  return (
    <section className="collection-pane">
      <header className="pane-header">
        <h2>Collection</h2>
        <button className="icon-button" type="button" title="Refresh" aria-label="Refresh" onClick={onRefresh}>
          <RefreshCw />
        </button>
      </header>
      <div className="recipe-list">
        {recipes.length === 0 ? (
          <div className="small-muted">No recipes</div>
        ) : (
          recipes.map((recipe) => <RecipeCard key={recipe.id} active={recipe.id === activeId} recipe={recipe} onSelect={onSelect} />)
        )}
      </div>
    </section>
  );
}

function RecipeCard({ active, onSelect, recipe }) {
  const chips = [recipe.category, recipe.cuisine, recipe.totalMinutes ? `${recipe.totalMinutes} min` : ""].filter(Boolean).slice(0, 3);
  return (
    <button className={`recipe-card ${active ? "active" : ""}`} type="button" onClick={() => onSelect(recipe.id)}>
      <img className="thumb" src={recipe.source.screenshot} alt="" loading="lazy" />
      <div>
        <h3>{recipe.title || "Untitled recipe"}</h3>
        <p className="meta">{recipe.source.website || ""}</p>
        <div className="chips">
          {chips.map((chip, index) => <span key={chip} className={`chip ${index === 1 ? "blue" : ""}`}>{chip}</span>)}
        </div>
      </div>
    </button>
  );
}

function RecipeDetail({ onDelete, onEdit, recipe }) {
  return (
    <div className="detail-layout">
      <section className="screenshot-panel">
        <div className="panel-toolbar">
          <strong>Source</strong>
          <a className="source-link" href={recipe.source.url} target="_blank" rel="noreferrer">
            <ExternalLink /> Original
          </a>
        </div>
        <img src={recipe.source.screenshot} alt="" />
      </section>

      <article className="recipe-panel">
        <div className="panel-toolbar">
          <span className="small-muted">{recipe.source.website}</span>
          <div className="toolbar-actions">
            <button className="icon-button" type="button" title="Edit" aria-label="Edit" onClick={onEdit}><Pencil /></button>
            <button className="icon-button" type="button" title="Delete" aria-label="Delete" onClick={onDelete}><Trash2 /></button>
          </div>
        </div>
        <h2 className="recipe-title">{recipe.title}</h2>
        <p className="summary">{recipe.description}</p>
        <div className="chips">{recipe.tags.map((tag) => <span className="chip" key={tag}>{tag}</span>)}</div>
        <div className="facts">
          <Fact label="Servings" value={recipe.servings} />
          <Fact label="Time" value={recipe.totalTime || (recipe.totalMinutes ? `${recipe.totalMinutes} min` : "")} />
          <Fact label="Difficulty" value={recipe.difficulty} />
          <Fact label="Cuisine" value={recipe.cuisine} />
        </div>
        <div className="content-grid">
          <section>
            <h3>Ingredients</h3>
            <ul className="ingredient-list">
              {recipe.ingredients.map((item, index) => <li key={`${item.ingredient}-${index}`}>{[item.amount, item.unit, item.ingredient].filter(Boolean).join(" ")}</li>)}
            </ul>
          </section>
          <section>
            <h3>Instructions</h3>
            <ol className="instruction-list">
              {recipe.instructions.map((step, index) => <li key={`${step}-${index}`}>{step}</li>)}
            </ol>
          </section>
        </div>
      </article>
    </div>
  );
}

function RecipeEditor({ onCancel, onSave, recipe }) {
  const [draft, setDraft] = useState(() => toDraft(recipe));

  useEffect(() => {
    setDraft(toDraft(recipe));
  }, [recipe.id]);

  function update(name, value) {
    setDraft((current) => ({ ...current, [name]: value }));
  }

  function updateIngredient(index, name, value) {
    setDraft((current) => ({
      ...current,
      ingredients: current.ingredients.map((item, itemIndex) => (itemIndex === index ? { ...item, [name]: value } : item)),
    }));
  }

  function updateStep(index, value) {
    setDraft((current) => ({
      ...current,
      instructions: current.instructions.map((step, stepIndex) => (stepIndex === index ? value : step)),
    }));
  }

  function submit(event) {
    event.preventDefault();
    onSave({
      ...recipe,
      ...draft,
      servings: Number(draft.servings) || 4,
      tags: draft.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
      ingredients: draft.ingredients.filter((item) => item.ingredient.trim()),
      instructions: draft.instructions.map((step) => step.trim()).filter(Boolean),
    });
  }

  return (
    <form className="editor-panel" onSubmit={submit}>
      <div className="panel-toolbar">
        <strong>Edit recipe</strong>
        <div className="toolbar-actions">
          <button className="text-button" type="button" onClick={onCancel}>Cancel</button>
          <button className="text-button primary" type="submit">Save</button>
        </div>
      </div>
      <div className="editor-grid">
        <TextField className="wide" label="Title" value={draft.title} onChange={(value) => update("title", value)} />
        <TextArea className="wide" label="Summary" value={draft.description} onChange={(value) => update("description", value)} />
        <TextField label="Servings" value={draft.servings} onChange={(value) => update("servings", value)} />
        <TextField label="Prep time" value={draft.prepTime} onChange={(value) => update("prepTime", value)} />
        <TextField label="Cook time" value={draft.cookTime} onChange={(value) => update("cookTime", value)} />
        <TextField label="Total time" value={draft.totalTime} onChange={(value) => update("totalTime", value)} />
        <TextField label="Difficulty" value={draft.difficulty} onChange={(value) => update("difficulty", value)} />
        <TextField label="Category" value={draft.category} onChange={(value) => update("category", value)} />
        <TextField label="Cuisine" value={draft.cuisine} onChange={(value) => update("cuisine", value)} />
        <TextField className="wide" label="Tags" value={draft.tags} onChange={(value) => update("tags", value)} />
        <TextField className="wide" label="Image" value={draft.image} onChange={(value) => update("image", value)} />
      </div>

      <section>
        <div className="panel-toolbar">
          <strong>Ingredients</strong>
          <button className="icon-button" type="button" title="Add ingredient" aria-label="Add ingredient" onClick={() => update("ingredients", [...draft.ingredients, { amount: "", unit: "", ingredient: "" }])}>
            <Plus />
          </button>
        </div>
        <div className="edit-list">
          {draft.ingredients.map((item, index) => (
            <div className="ingredient-row" key={index}>
              <input placeholder="Amt" value={item.amount} onChange={(event) => updateIngredient(index, "amount", event.target.value)} />
              <input placeholder="Unit" value={item.unit} onChange={(event) => updateIngredient(index, "unit", event.target.value)} />
              <input placeholder="Ingredient" value={item.ingredient} onChange={(event) => updateIngredient(index, "ingredient", event.target.value)} />
              <button className="icon-button" type="button" title="Remove" aria-label="Remove" onClick={() => update("ingredients", draft.ingredients.filter((_, itemIndex) => itemIndex !== index))}>
                <X />
              </button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="panel-toolbar">
          <strong>Instructions</strong>
          <button className="icon-button" type="button" title="Add step" aria-label="Add step" onClick={() => update("instructions", [...draft.instructions, ""])}>
            <Plus />
          </button>
        </div>
        <div className="edit-list">
          {draft.instructions.map((step, index) => (
            <div className="instruction-row" key={index}>
              <textarea placeholder="Step" value={step} onChange={(event) => updateStep(index, event.target.value)} />
              <button className="icon-button" type="button" title="Remove" aria-label="Remove" onClick={() => update("instructions", draft.instructions.filter((_, stepIndex) => stepIndex !== index))}>
                <X />
              </button>
            </div>
          ))}
        </div>
      </section>
    </form>
  );
}

function TextField({ className = "", label, onChange, value }) {
  return (
    <label className={className}>
      {label}
      <input value={value ?? ""} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function TextArea({ className = "", label, onChange, value }) {
  return (
    <label className={className}>
      {label}
      <textarea value={value ?? ""} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function Fact({ label, value }) {
  return <div className="fact"><span>{label}</span><strong>{value || "-"}</strong></div>;
}

function EmptyState() {
  return (
    <div className="empty-state">
      <div className="empty-art" />
      <h2>No recipe selected</h2>
    </div>
  );
}

function toDraft(recipe) {
  return {
    title: recipe.title || "",
    description: recipe.description || "",
    servings: recipe.servings || 4,
    prepTime: recipe.prepTime || "",
    cookTime: recipe.cookTime || "",
    totalTime: recipe.totalTime || "",
    difficulty: recipe.difficulty || "",
    category: recipe.category || "",
    cuisine: recipe.cuisine || "",
    tags: (recipe.tags || []).join(", "),
    image: recipe.image || "",
    ingredients: recipe.ingredients?.length ? recipe.ingredients.map((item) => ({ ...item })) : [{ amount: "", unit: "", ingredient: "" }],
    instructions: recipe.instructions?.length ? [...recipe.instructions] : [""],
  };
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

createRoot(document.getElementById("root")).render(<App />);
