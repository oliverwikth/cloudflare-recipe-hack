import { sanitizeRecipe } from "./schema";
import type { Recipe, RecipeFilters, RecipeRow, StoredRecipe } from "./types";
import { parseDuration, parseMinutes, websiteFromUrl } from "./util";

const schemaSql = `
CREATE TABLE IF NOT EXISTS recipes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL UNIQUE,
  source_website TEXT NOT NULL DEFAULT '',
  screenshot_key TEXT NOT NULL,
  imported_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  cuisine TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT '',
  total_minutes INTEGER,
  servings INTEGER,
  tags TEXT NOT NULL DEFAULT '[]',
  search_text TEXT NOT NULL DEFAULT '',
  recipe_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS recipes_imported_at_idx ON recipes(imported_at DESC);
CREATE INDEX IF NOT EXISTS recipes_category_idx ON recipes(category);
CREATE INDEX IF NOT EXISTS recipes_cuisine_idx ON recipes(cuisine);
CREATE INDEX IF NOT EXISTS recipes_total_minutes_idx ON recipes(total_minutes);
CREATE TABLE IF NOT EXISTS import_attempts (
  id TEXT PRIMARY KEY,
  source_url TEXT NOT NULL,
  source_website TEXT NOT NULL DEFAULT '',
  screenshot_key TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  status TEXT NOT NULL,
  error TEXT,
  recipe_id TEXT
);
CREATE INDEX IF NOT EXISTS import_attempts_captured_at_idx ON import_attempts(captured_at DESC);
`;

let schemaReady: Promise<void> | null = null;

export function ensureSchema(db: D1Database): Promise<void> {
  schemaReady ??= db
    .batch(
      schemaSql
        .split(";")
        .map((statement) => statement.trim())
        .filter(Boolean)
        .map((statement) => db.prepare(statement)),
    )
    .then(() => undefined);
  return schemaReady;
}

export async function listRecipes(db: D1Database, filters: RecipeFilters): Promise<StoredRecipe[]> {
  const clauses: string[] = [];
  const bindings: (string | number)[] = [];

  if (filters.search) {
    clauses.push("search_text LIKE ?");
    bindings.push(`%${filters.search.toLowerCase().trim()}%`);
  }
  if (filters.category) {
    clauses.push("lower(category) = ?");
    bindings.push(filters.category.toLowerCase());
  }
  if (filters.cuisine) {
    clauses.push("lower(cuisine) = ?");
    bindings.push(filters.cuisine.toLowerCase());
  }
  if (filters.tag) {
    clauses.push("tags LIKE ?");
    bindings.push(`%"${filters.tag.toLowerCase()}"%`);
  }
  if (filters.maxTime) {
    clauses.push("total_minutes IS NOT NULL AND total_minutes <= ?");
    bindings.push(filters.maxTime);
  }

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const query = `SELECT * FROM recipes ${where} ORDER BY imported_at DESC LIMIT 200`;
  const result = await db.prepare(query).bind(...bindings).all<RecipeRow>();
  return (result.results ?? []).map(rowToStoredRecipe);
}

export async function getRecipe(db: D1Database, id: string): Promise<StoredRecipe | null> {
  const row = await db.prepare("SELECT * FROM recipes WHERE id = ?").bind(id).first<RecipeRow>();
  return row ? rowToStoredRecipe(row) : null;
}

export async function getRecipeScreenshotKey(db: D1Database, id: string): Promise<string | null> {
  const row = await db.prepare("SELECT screenshot_key FROM recipes WHERE id = ?").bind(id).first<{ screenshot_key: string }>();
  return row?.screenshot_key ?? null;
}

export async function getAttemptScreenshotKey(db: D1Database, id: string): Promise<string | null> {
  const row = await db.prepare("SELECT screenshot_key FROM import_attempts WHERE id = ?").bind(id).first<{ screenshot_key: string }>();
  return row?.screenshot_key ?? null;
}

export async function createImportAttempt(
  db: D1Database,
  attempt: { id: string; sourceUrl: string; screenshotKey: string; status: string; error?: string },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO import_attempts (id, source_url, source_website, screenshot_key, captured_at, status, error)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(attempt.id, attempt.sourceUrl, websiteFromUrl(attempt.sourceUrl), attempt.screenshotKey, new Date().toISOString(), attempt.status, attempt.error ?? null)
    .run();
}

export async function updateImportAttempt(
  db: D1Database,
  id: string,
  status: string,
  error: string | null,
  recipeId: string | null,
): Promise<void> {
  await db.prepare("UPDATE import_attempts SET status = ?, error = ?, recipe_id = ? WHERE id = ?").bind(status, error, recipeId, id).run();
}

export async function saveRecipe(db: D1Database, input: Recipe, sourceUrl: string, screenshotKey: string): Promise<StoredRecipe> {
  const existing = await db.prepare("SELECT * FROM recipes WHERE source_url = ?").bind(sourceUrl).first<RecipeRow>();
  const id = existing?.id ?? crypto.randomUUID();
  const importedAt = existing?.imported_at ?? new Date().toISOString();
  const updatedAt = new Date().toISOString();
  const screenshotUrl = `/api/recipes/${id}/screenshot`;
  const website = websiteFromUrl(sourceUrl);
  const recipe = sanitizeRecipe(input, sourceUrl, website, screenshotUrl);
  const totalMinutes = parseDuration(recipe.totalTime) ?? parseMinutes(recipe.prepTime, recipe.cookTime);
  const recipeJson = JSON.stringify(recipe);
  const tags = JSON.stringify(recipe.tags);
  const searchText = buildSearchText(recipe);

  if (existing) {
    await db
      .prepare(
        `UPDATE recipes
         SET title = ?, description = ?, source_website = ?, screenshot_key = ?, updated_at = ?,
             category = ?, cuisine = ?, difficulty = ?, total_minutes = ?, servings = ?,
             tags = ?, search_text = ?, recipe_json = ?
         WHERE id = ?`,
      )
      .bind(
        recipe.title,
        recipe.description,
        website,
        screenshotKey,
        updatedAt,
        recipe.category,
        recipe.cuisine,
        recipe.difficulty,
        totalMinutes,
        recipe.servings,
        tags,
        searchText,
        recipeJson,
        id,
      )
      .run();
  } else {
    await db
      .prepare(
        `INSERT INTO recipes (
          id, title, description, source_url, source_website, screenshot_key, imported_at, updated_at,
          category, cuisine, difficulty, total_minutes, servings, tags, search_text, recipe_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        recipe.title,
        recipe.description,
        sourceUrl,
        website,
        screenshotKey,
        importedAt,
        updatedAt,
        recipe.category,
        recipe.cuisine,
        recipe.difficulty,
        totalMinutes,
        recipe.servings,
        tags,
        searchText,
        recipeJson,
      )
      .run();
  }

  const saved = await getRecipe(db, id);
  if (!saved) throw new Error("Recipe save failed");
  return saved;
}

export async function updateRecipe(db: D1Database, id: string, input: unknown): Promise<StoredRecipe | null> {
  const existing = await getRecipe(db, id);
  if (!existing) return null;

  const recipe = sanitizeRecipe(input, existing.source.url, existing.source.website, existing.source.screenshot);
  const updatedAt = new Date().toISOString();
  const totalMinutes = parseDuration(recipe.totalTime) ?? parseMinutes(recipe.prepTime, recipe.cookTime);
  await db
    .prepare(
      `UPDATE recipes
       SET title = ?, description = ?, updated_at = ?, category = ?, cuisine = ?, difficulty = ?,
           total_minutes = ?, servings = ?, tags = ?, search_text = ?, recipe_json = ?
       WHERE id = ?`,
    )
    .bind(
      recipe.title,
      recipe.description,
      updatedAt,
      recipe.category,
      recipe.cuisine,
      recipe.difficulty,
      totalMinutes,
      recipe.servings,
      JSON.stringify(recipe.tags),
      buildSearchText(recipe),
      JSON.stringify(recipe),
      id,
    )
    .run();

  return getRecipe(db, id);
}

export async function deleteRecipe(db: D1Database, id: string): Promise<boolean> {
  const result = await db.prepare("DELETE FROM recipes WHERE id = ?").bind(id).run();
  return result.meta.changes > 0;
}

export async function getMeta(db: D1Database): Promise<{ categories: string[]; cuisines: string[]; tags: string[] }> {
  const rows = (await db.prepare("SELECT category, cuisine, tags FROM recipes ORDER BY imported_at DESC").all<{
    category: string;
    cuisine: string;
    tags: string;
  }>()).results ?? [];

  const categories = new Set<string>();
  const cuisines = new Set<string>();
  const tags = new Set<string>();
  for (const row of rows) {
    if (row.category) categories.add(row.category);
    if (row.cuisine) cuisines.add(row.cuisine);
    for (const tag of safeJson<string[]>(row.tags, [])) {
      if (tag) tags.add(tag);
    }
  }

  return {
    categories: [...categories].sort(),
    cuisines: [...cuisines].sort(),
    tags: [...tags].sort(),
  };
}

function rowToStoredRecipe(row: RecipeRow): StoredRecipe {
  const recipe = sanitizeRecipe(safeJson<Recipe>(row.recipe_json, {} as Recipe), row.source_url, row.source_website, `/api/recipes/${row.id}/screenshot`);
  return {
    ...recipe,
    id: row.id,
    importedAt: row.imported_at,
    updatedAt: row.updated_at,
    totalMinutes: row.total_minutes,
  };
}

function safeJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function buildSearchText(recipe: Recipe): string {
  return [
    recipe.title,
    recipe.description,
    recipe.category,
    recipe.cuisine,
    recipe.difficulty,
    recipe.tags.join(" "),
    recipe.ingredients.map((ingredient) => `${ingredient.amount} ${ingredient.unit} ${ingredient.ingredient}`).join(" "),
    recipe.instructions.join(" "),
  ]
    .join(" ")
    .toLowerCase();
}
