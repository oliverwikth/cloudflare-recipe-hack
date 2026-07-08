var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/util.ts
var HttpError = class extends Error {
  static {
    __name(this, "HttpError");
  }
  status;
  details;
  constructor(status, message, details = {}) {
    super(message);
    this.status = status;
    this.details = details;
  }
};
function json(data, status = 200, headers = {}) {
  return Response.json(data, {
    status,
    headers: {
      "cache-control": "no-store",
      ...headers
    }
  });
}
__name(json, "json");
async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
}
__name(readJson, "readJson");
function normalizeRecipeUrl(value) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new HttpError(400, "URL required");
  }
  let parsed;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new HttpError(400, "Invalid URL");
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new HttpError(400, "Only http and https URLs allowed");
  }
  if (isBlockedHost(parsed.hostname)) {
    throw new HttpError(400, "Local and private hosts are blocked");
  }
  parsed.hash = "";
  return parsed.toString();
}
__name(normalizeRecipeUrl, "normalizeRecipeUrl");
function websiteFromUrl(url) {
  return new URL(url).hostname.replace(/^www\./, "");
}
__name(websiteFromUrl, "websiteFromUrl");
function clampText(value, maxLength) {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength)}

[TRUNCATED]`;
}
__name(clampText, "clampText");
function decodeBase64(value) {
  const clean = value.includes(",") ? value.split(",").pop() ?? "" : value;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
__name(decodeBase64, "decodeBase64");
function parseMinutes(...values) {
  let total = 0;
  for (const value of values) {
    total += parseDuration(value) ?? 0;
  }
  return total > 0 ? total : null;
}
__name(parseMinutes, "parseMinutes");
function parseDuration(value) {
  const text = value.trim().toLowerCase();
  if (!text) return null;
  const iso = text.match(/^p(?:t)?(?:(\d+)h)?(?:(\d+)m)?$/i);
  if (iso) {
    return Number(iso[1] ?? 0) * 60 + Number(iso[2] ?? 0);
  }
  let minutes = 0;
  const hours = text.match(/(\d+(?:[.,]\d+)?)\s*(?:h|hr|hour|hours|tim|timmar)/);
  const mins = text.match(/(\d+)\s*(?:m|min|minute|minutes|minuter)/);
  if (hours) minutes += Math.round(Number(hours[1].replace(",", ".")) * 60);
  if (mins) minutes += Number(mins[1]);
  if (!hours && !mins) {
    const plain = text.match(/^(\d+)$/);
    if (plain) minutes = Number(plain[1]);
  }
  return minutes > 0 ? minutes : null;
}
__name(parseDuration, "parseDuration");
function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}
__name(normalizeText, "normalizeText");
function isBlockedHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (host === "::1" || host === "0:0:0:0:0:0:0:1" || host === "0.0.0.0") return true;
  const parts = host.split(".").map(Number);
  if (parts.length === 4 && parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) {
    const [a, b] = parts;
    if (a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}
__name(isBlockedHost, "isBlockedHost");

// src/schema.ts
var recipeJsonSchema = {
  type: "object",
  properties: {
    isRecipe: { type: "boolean" },
    confidence: { type: "number" },
    reason: { type: "string" },
    recipe: {
      type: "object",
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        servings: { type: "number" },
        prepTime: { type: "string" },
        cookTime: { type: "string" },
        totalTime: { type: "string" },
        difficulty: { type: "string" },
        cuisine: { type: "string" },
        category: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        ingredients: {
          type: "array",
          items: {
            type: "object",
            properties: {
              amount: { type: "string" },
              unit: { type: "string" },
              ingredient: { type: "string" }
            },
            required: ["amount", "unit", "ingredient"]
          }
        },
        instructions: { type: "array", items: { type: "string" } },
        nutrition: { type: "object" },
        image: { type: "string" },
        source: {
          type: "object",
          properties: {
            url: { type: "string" },
            website: { type: "string" },
            screenshot: { type: "string" }
          },
          required: ["url", "website", "screenshot"]
        }
      },
      required: [
        "title",
        "description",
        "servings",
        "prepTime",
        "cookTime",
        "totalTime",
        "difficulty",
        "cuisine",
        "category",
        "tags",
        "ingredients",
        "instructions",
        "nutrition",
        "image",
        "source"
      ]
    }
  },
  required: ["isRecipe", "confidence", "reason", "recipe"]
};
function emptyRecipe(sourceUrl = "", website = "", screenshot = "") {
  return {
    title: "",
    description: "",
    servings: 4,
    prepTime: "",
    cookTime: "",
    totalTime: "",
    difficulty: "",
    cuisine: "",
    category: "",
    tags: [],
    ingredients: [],
    instructions: [],
    nutrition: {},
    image: "",
    source: {
      url: sourceUrl,
      website,
      screenshot
    }
  };
}
__name(emptyRecipe, "emptyRecipe");
function sanitizeRecipe(input, sourceUrl, website, screenshot) {
  const base = emptyRecipe(sourceUrl, website, screenshot);
  if (!input || typeof input !== "object") return base;
  const value = input;
  const recipe = {
    title: normalizeText(value.title),
    description: normalizeText(value.description),
    servings: toPositiveNumber(value.servings, 4),
    prepTime: normalizeText(value.prepTime),
    cookTime: normalizeText(value.cookTime),
    totalTime: normalizeText(value.totalTime),
    difficulty: normalizeText(value.difficulty),
    cuisine: normalizeText(value.cuisine),
    category: normalizeText(value.category),
    tags: normalizeTags(value.tags),
    ingredients: normalizeIngredients(value.ingredients),
    instructions: normalizeStringArray(value.instructions),
    nutrition: value.nutrition && typeof value.nutrition === "object" && !Array.isArray(value.nutrition) ? value.nutrition : {},
    image: normalizeText(value.image),
    source: {
      url: sourceUrl,
      website,
      screenshot
    }
  };
  if (!recipe.totalTime) {
    const total = parseMinutes(recipe.prepTime, recipe.cookTime);
    if (total) recipe.totalTime = `${total} min`;
  }
  return recipe;
}
__name(sanitizeRecipe, "sanitizeRecipe");
function normalizeTags(input) {
  return normalizeStringArray(input).map((tag) => tag.toLowerCase()).filter((tag, index, list) => tag && list.indexOf(tag) === index).slice(0, 20);
}
__name(normalizeTags, "normalizeTags");
function normalizeStringArray(input) {
  if (!Array.isArray(input)) return [];
  return input.map(normalizeText).filter(Boolean);
}
__name(normalizeStringArray, "normalizeStringArray");
function normalizeIngredients(input) {
  if (!Array.isArray(input)) return [];
  return input.map((item) => {
    if (typeof item === "string") {
      return { amount: "", unit: "", ingredient: item.trim() };
    }
    if (!item || typeof item !== "object") return null;
    const value = item;
    return {
      amount: normalizeText(value.amount),
      unit: normalizeText(value.unit),
      ingredient: normalizeText(value.ingredient)
    };
  }).filter((item) => Boolean(item?.ingredient)).slice(0, 200);
}
__name(normalizeIngredients, "normalizeIngredients");
function toPositiveNumber(value, fallback) {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}
__name(toPositiveNumber, "toPositiveNumber");

// src/db.ts
function ensureSchema(_db) {
  return Promise.resolve();
}
__name(ensureSchema, "ensureSchema");
async function listRecipes(db, filters) {
  const clauses = [];
  const bindings = [];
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
  const result = await db.prepare(query).bind(...bindings).all();
  return (result.results ?? []).map(rowToStoredRecipe);
}
__name(listRecipes, "listRecipes");
async function getRecipe(db, id) {
  const row = await db.prepare("SELECT * FROM recipes WHERE id = ?").bind(id).first();
  return row ? rowToStoredRecipe(row) : null;
}
__name(getRecipe, "getRecipe");
async function getRecipeScreenshotKey(db, id) {
  const row = await db.prepare("SELECT screenshot_key FROM recipes WHERE id = ?").bind(id).first();
  return row?.screenshot_key ?? null;
}
__name(getRecipeScreenshotKey, "getRecipeScreenshotKey");
async function getAttemptScreenshotKey(db, id) {
  const row = await db.prepare("SELECT screenshot_key FROM import_attempts WHERE id = ?").bind(id).first();
  return row?.screenshot_key ?? null;
}
__name(getAttemptScreenshotKey, "getAttemptScreenshotKey");
async function createImportAttempt(db, attempt) {
  await db.prepare(
    `INSERT INTO import_attempts (id, source_url, source_website, screenshot_key, captured_at, status, error)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(attempt.id, attempt.sourceUrl, websiteFromUrl(attempt.sourceUrl), attempt.screenshotKey, (/* @__PURE__ */ new Date()).toISOString(), attempt.status, attempt.error ?? null).run();
}
__name(createImportAttempt, "createImportAttempt");
async function updateImportAttempt(db, id, status, error, recipeId) {
  await db.prepare("UPDATE import_attempts SET status = ?, error = ?, recipe_id = ? WHERE id = ?").bind(status, error, recipeId, id).run();
}
__name(updateImportAttempt, "updateImportAttempt");
async function saveRecipe(db, input, sourceUrl, screenshotKey) {
  const existing = await db.prepare("SELECT * FROM recipes WHERE source_url = ?").bind(sourceUrl).first();
  const id = existing?.id ?? crypto.randomUUID();
  const importedAt = existing?.imported_at ?? (/* @__PURE__ */ new Date()).toISOString();
  const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  const screenshotUrl = `/api/recipes/${id}/screenshot`;
  const website = websiteFromUrl(sourceUrl);
  const recipe = sanitizeRecipe(input, sourceUrl, website, screenshotUrl);
  const totalMinutes = parseDuration(recipe.totalTime) ?? parseMinutes(recipe.prepTime, recipe.cookTime);
  const recipeJson = JSON.stringify(recipe);
  const tags = JSON.stringify(recipe.tags);
  const searchText = buildSearchText(recipe);
  if (existing) {
    await db.prepare(
      `UPDATE recipes
         SET title = ?, description = ?, source_website = ?, screenshot_key = ?, updated_at = ?,
             category = ?, cuisine = ?, difficulty = ?, total_minutes = ?, servings = ?,
             tags = ?, search_text = ?, recipe_json = ?
         WHERE id = ?`
    ).bind(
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
      id
    ).run();
  } else {
    await db.prepare(
      `INSERT INTO recipes (
          id, title, description, source_url, source_website, screenshot_key, imported_at, updated_at,
          category, cuisine, difficulty, total_minutes, servings, tags, search_text, recipe_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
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
      recipeJson
    ).run();
  }
  const saved = await getRecipe(db, id);
  if (!saved) throw new Error("Recipe save failed");
  return saved;
}
__name(saveRecipe, "saveRecipe");
async function updateRecipe(db, id, input) {
  const existing = await getRecipe(db, id);
  if (!existing) return null;
  const recipe = sanitizeRecipe(input, existing.source.url, existing.source.website, existing.source.screenshot);
  const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  const totalMinutes = parseDuration(recipe.totalTime) ?? parseMinutes(recipe.prepTime, recipe.cookTime);
  await db.prepare(
    `UPDATE recipes
       SET title = ?, description = ?, updated_at = ?, category = ?, cuisine = ?, difficulty = ?,
           total_minutes = ?, servings = ?, tags = ?, search_text = ?, recipe_json = ?
       WHERE id = ?`
  ).bind(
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
    id
  ).run();
  return getRecipe(db, id);
}
__name(updateRecipe, "updateRecipe");
async function deleteRecipe(db, id) {
  const result = await db.prepare("DELETE FROM recipes WHERE id = ?").bind(id).run();
  return result.meta.changes > 0;
}
__name(deleteRecipe, "deleteRecipe");
async function getMeta(db) {
  const rows = (await db.prepare("SELECT category, cuisine, tags FROM recipes ORDER BY imported_at DESC").all()).results ?? [];
  const categories = /* @__PURE__ */ new Set();
  const cuisines = /* @__PURE__ */ new Set();
  const tags = /* @__PURE__ */ new Set();
  for (const row of rows) {
    if (row.category) categories.add(row.category);
    if (row.cuisine) cuisines.add(row.cuisine);
    for (const tag of safeJson(row.tags, [])) {
      if (tag) tags.add(tag);
    }
  }
  return {
    categories: [...categories].sort(),
    cuisines: [...cuisines].sort(),
    tags: [...tags].sort()
  };
}
__name(getMeta, "getMeta");
function rowToStoredRecipe(row) {
  const recipe = sanitizeRecipe(safeJson(row.recipe_json, {}), row.source_url, row.source_website, `/api/recipes/${row.id}/screenshot`);
  return {
    ...recipe,
    id: row.id,
    importedAt: row.imported_at,
    updatedAt: row.updated_at,
    totalMinutes: row.total_minutes
  };
}
__name(rowToStoredRecipe, "rowToStoredRecipe");
function safeJson(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}
__name(safeJson, "safeJson");
function buildSearchText(recipe) {
  return [
    recipe.title,
    recipe.description,
    recipe.category,
    recipe.cuisine,
    recipe.difficulty,
    recipe.tags.join(" "),
    recipe.ingredients.map((ingredient) => `${ingredient.amount} ${ingredient.unit} ${ingredient.ingredient}`).join(" "),
    recipe.instructions.join(" ")
  ].join(" ").toLowerCase();
}
__name(buildSearchText, "buildSearchText");

// src/extract.ts
var DEFAULT_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
var AI_TIMEOUT_MS = 55e3;
async function capturePage(env, url) {
  const [rawHtml, snapshot] = await Promise.all([
    fetchRawHtml(url).catch(() => ""),
    captureSnapshot(env, url)
  ]);
  const renderedHtml = normalizeText(snapshot.content);
  const markdown = normalizeText(snapshot.markdown);
  const visibleText = markdown || htmlToText(renderedHtml || rawHtml);
  const html = renderedHtml || rawHtml;
  return {
    url,
    website: websiteFromUrl(url),
    rawHtml,
    renderedHtml,
    markdown,
    visibleText,
    screenshotBase64: snapshot.screenshot,
    title: normalizeText(snapshot.title),
    jsonLdRecipes: extractJsonLdRecipes(html)
  };
}
__name(capturePage, "capturePage");
async function extractRecipeWithAi(env, page, screenshotUrl) {
  const deterministic = await extractRecipeWithoutAi(page, screenshotUrl);
  if (deterministic) return deterministic;
  const model = env.AI_MODEL || DEFAULT_MODEL;
  const userPrompt = [
    `Source URL: ${page.url}`,
    `Website: ${page.website}`,
    `Rendered page title: ${page.title}`,
    "",
    "Structured recipe candidates from JSON-LD:",
    clampText(JSON.stringify(page.jsonLdRecipes, null, 2), 12e3),
    "",
    "Visible page text / markdown:",
    clampText(page.visibleText, 28e3),
    "",
    "Rendered HTML excerpt:",
    clampText(page.renderedHtml || page.rawHtml, 14e3)
  ].join("\n");
  const response = await withTimeout(
    env.AI.run(
      model,
      {
        messages: [
          {
            role: "system",
            content: [
              "You extract recipes from rendered recipe pages.",
              "Return only facts present in the provided content for title, servings, ingredients, and instructions.",
              "Do not include advertisements, navigation, comments, ratings, unrelated links, or article chatter.",
              "If the page is not a recipe, set isRecipe to false and keep recipe fields empty.",
              "You may estimate missing category, cuisine, totalTime, difficulty, and tags.",
              "Preserve ingredient quantities and instruction order accurately.",
              "Use the page language for recipe text. Use concise English labels for category, cuisine, difficulty, and tags."
            ].join(" ")
          },
          { role: "user", content: userPrompt }
        ],
        response_format: {
          type: "json_schema",
          json_schema: recipeJsonSchema
        },
        temperature: 0.1,
        top_p: 0.2,
        max_tokens: 4096
      }
    ),
    AI_TIMEOUT_MS,
    "AI extraction timed out"
  );
  const parsed = parseAiResponse(response);
  const recipe = sanitizeRecipe(parsed.recipe, page.url, page.website, screenshotUrl);
  return {
    isRecipe: Boolean(parsed.isRecipe),
    confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0,
    reason: normalizeText(parsed.reason),
    recipe
  };
}
__name(extractRecipeWithAi, "extractRecipeWithAi");
async function extractRecipeWithoutAi(page, screenshotUrl) {
  const coopRecipe = await extractCoopRecipe(page, screenshotUrl);
  if (!coopRecipe) return null;
  return {
    isRecipe: true,
    confidence: 0.98,
    reason: "Extracted from Coop recipe API",
    recipe: coopRecipe
  };
}
__name(extractRecipeWithoutAi, "extractRecipeWithoutAi");
async function extractCoopRecipe(page, screenshotUrl) {
  if (!page.website.endsWith("coop.se")) return null;
  const recipeId = findCoopRecipeId([page.renderedHtml, page.rawHtml, page.visibleText, page.url].join("\n"));
  if (!recipeId) return null;
  try {
    const response = await fetch(`https://proxy.api.coop.se/external/recipe/recipes/${recipeId}?api-version=v1`, {
      headers: { accept: "application/json" }
    });
    if (!response.ok) return null;
    const recipe = mapCoopRecipe(await response.json(), page.url, page.website, screenshotUrl);
    return recipe.ingredients.length > 0 && recipe.instructions.length > 0 ? recipe : null;
  } catch {
    return null;
  }
}
__name(extractCoopRecipe, "extractCoopRecipe");
function findCoopRecipeId(text) {
  const decoded = decodeHtml(text);
  const patterns = [
    /"recipeExternalId"\s*:\s*"(\d+)"/i,
    /"recipeExternalId"\s*:\s*(\d+)/i,
    /"recipeId"\s*:\s*"(\d+)"/i,
    /"recipeId"\s*:\s*(\d+)/i,
    /\/redirect\/recipe\/(\d+)/i
  ];
  for (const pattern of patterns) {
    const match = decoded.match(pattern);
    if (match) return match[1];
  }
  return null;
}
__name(findCoopRecipeId, "findCoopRecipeId");
function mapCoopRecipe(input, sourceUrl, website, screenshotUrl) {
  const value = asRecord(input);
  const categories = Array.isArray(value.categories) ? value.categories : [];
  const tags = coopTags(categories, normalizeText(value.keywords));
  const recipe = {
    title: normalizeText(value.name),
    description: normalizeText(value.preamble || value.metaDescription),
    servings: toNumber(value.yieldValue) ?? parseFirstNumber(value.numberOfServings) ?? 4,
    prepTime: normalizeText(value.preparationTime),
    cookTime: normalizeText(value.cookingTime),
    totalTime: normalizeText(value.totalTime || value.cookingTime),
    difficulty: findCoopCategory(categories, "Sv\xE5righetsgrad"),
    cuisine: findCoopCategory(categories, "K\xF6k"),
    category: findCoopCategory(categories, "Typ av r\xE4tt") || findCoopCategory(categories, "M\xE5ltid"),
    tags,
    ingredients: coopIngredients(value.recipePart),
    instructions: htmlBlocks(normalizeText(value.cookingInstructions)),
    nutrition: {
      energyKcal: toNumber(value.energyValueKcal) ?? 0,
      proteinGram: toNumber(value.proteinGram) ?? 0,
      carbGram: toNumber(value.carbGram) ?? 0,
      fatGram: toNumber(value.fatGram) ?? 0,
      saltGram: toNumber(value.saltGram) ?? 0
    },
    image: normalizeText(value.imageUrl).replace(/^http:\/\//, "https://"),
    source: {
      url: sourceUrl,
      website,
      screenshot: screenshotUrl
    }
  };
  return sanitizeRecipe(recipe, sourceUrl, website, screenshotUrl);
}
__name(mapCoopRecipe, "mapCoopRecipe");
function coopIngredients(input) {
  if (!Array.isArray(input)) return [];
  const ingredients = [];
  for (const part of input) {
    const items = asRecord(part).ingredients;
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      const value = asRecord(item);
      const amount = formatQuantity(value.quantity);
      const unit = normalizeText(value.unit);
      const ingredient = [value.prePreparation, value.name, value.postPreparation].map(normalizeText).filter(Boolean).join(" ").replace(/\s+,/g, ",").replace(/^,\s*/, "").replace(/\s+/g, " ").trim();
      if (ingredient) ingredients.push({ amount, unit, ingredient });
    }
  }
  return ingredients;
}
__name(coopIngredients, "coopIngredients");
function coopTags(categories, keywords) {
  const tags = /* @__PURE__ */ new Set();
  for (const item of categories) {
    const values = asRecord(item).categories;
    if (!Array.isArray(values)) continue;
    for (const value of values) {
      const tag = normalizeText(value).toLowerCase();
      if (tag && !["m\xE5ltid", "tillf\xE4lle", "tillagningss\xE4tt", "sv\xE5righetsgrad", "ingrediens", "typ av r\xE4tt"].includes(tag)) {
        tags.add(tag);
      }
    }
  }
  for (const keyword of keywords.split(",")) {
    const tag = normalizeText(keyword).toLowerCase();
    if (tag) tags.add(tag);
  }
  return [...tags].slice(0, 20);
}
__name(coopTags, "coopTags");
function findCoopCategory(categories, label) {
  for (const item of categories) {
    const values = asRecord(item).categories;
    if (!Array.isArray(values) || normalizeText(values[0]) !== label) continue;
    return normalizeText(values[values.length - 1]);
  }
  return "";
}
__name(findCoopCategory, "findCoopCategory");
function htmlBlocks(html) {
  const blocks = [...html.matchAll(/<(?:p|li)\b[^>]*>([\s\S]*?)<\/(?:p|li)>/gi)].map((match) => stripHtml(match[1])).filter(Boolean);
  return blocks.length ? blocks : [stripHtml(html)].filter(Boolean);
}
__name(htmlBlocks, "htmlBlocks");
function stripHtml(html) {
  return decodeHtml(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}
__name(stripHtml, "stripHtml");
function formatQuantity(input) {
  const text = normalizeText(input);
  const number = Number(text);
  if (!Number.isFinite(number) || number <= 0) return "";
  return Number.isInteger(number) ? String(number) : String(number).replace(/0+$/, "").replace(/\.$/, "");
}
__name(formatQuantity, "formatQuantity");
function parseFirstNumber(input) {
  const match = normalizeText(input).match(/\d+(?:[.,]\d+)?/);
  return match ? Number(match[0].replace(",", ".")) : null;
}
__name(parseFirstNumber, "parseFirstNumber");
function toNumber(input) {
  const number = typeof input === "number" ? input : Number(input);
  return Number.isFinite(number) ? number : null;
}
__name(toNumber, "toNumber");
function asRecord(input) {
  return input && typeof input === "object" && !Array.isArray(input) ? input : {};
}
__name(asRecord, "asRecord");
function withTimeout(promise, ms, message) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new HttpError(504, message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timeout);
        resolve(value);
      },
      (error) => {
        clearTimeout(timeout);
        reject(error);
      }
    );
  });
}
__name(withTimeout, "withTimeout");
async function captureSnapshot(env, url) {
  const response = await env.BROWSER.quickAction("snapshot", {
    url,
    formats: ["content", "screenshot", "markdown"],
    screenshotOptions: {
      fullPage: true,
      type: "png"
    },
    viewport: {
      width: 1440,
      height: 1200,
      deviceScaleFactor: 1
    },
    gotoOptions: {
      waitUntil: "networkidle2",
      timeout: 45e3
    },
    userAgent: "Mozilla/5.0 (compatible; RecipeKeeper/1.0; +https://workers.cloudflare.com/) AppleWebKit/537.36 Chrome/126 Safari/537.36"
  });
  if (!response.ok) {
    throw new HttpError(502, `Browser Run failed with ${response.status}`);
  }
  const payload = await response.json();
  if (payload.success === false) {
    throw new HttpError(502, "Browser Run failed", { errors: payload.errors });
  }
  const result = payload.result ?? payload;
  const meta = payload.meta ?? {};
  const screenshot = normalizeText(result.screenshot);
  if (!screenshot) throw new HttpError(502, "Browser Run did not return a screenshot");
  return {
    content: normalizeText(result.content),
    markdown: normalizeText(result.markdown),
    screenshot,
    title: normalizeText(meta.title)
  };
}
__name(captureSnapshot, "captureSnapshot");
async function fetchRawHtml(url) {
  const response = await fetch(url, {
    headers: {
      accept: "text/html,application/xhtml+xml",
      "user-agent": "RecipeKeeper/1.0 (+https://workers.cloudflare.com/)"
    }
  });
  if (!response.ok) return "";
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) return "";
  return clampText(await response.text(), 25e4);
}
__name(fetchRawHtml, "fetchRawHtml");
function parseAiResponse(response) {
  const value = response && typeof response === "object" && "response" in response ? response.response : response;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      const match = value.match(/\{[\s\S]*\}/);
      if (match) return JSON.parse(match[0]);
      throw new HttpError(502, "AI did not return JSON");
    }
  }
  if (value && typeof value === "object") {
    return value;
  }
  throw new HttpError(502, "AI extraction failed");
}
__name(parseAiResponse, "parseAiResponse");
function extractJsonLdRecipes(html) {
  const recipes = [];
  const scripts = html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const script of scripts) {
    const text = decodeHtml(script[1].trim());
    const parsed = parseJsonLd(text);
    collectRecipes(parsed, recipes);
  }
  return recipes.slice(0, 8);
}
__name(extractJsonLdRecipes, "extractJsonLdRecipes");
function parseJsonLd(text) {
  try {
    return JSON.parse(text);
  } catch {
    try {
      return JSON.parse(text.replace(/,\s*([}\]])/g, "$1"));
    } catch {
      return null;
    }
  }
}
__name(parseJsonLd, "parseJsonLd");
function collectRecipes(value, recipes) {
  if (!value) return;
  if (Array.isArray(value)) {
    for (const item of value) collectRecipes(item, recipes);
    return;
  }
  if (typeof value !== "object") return;
  const object = value;
  if (Array.isArray(object["@graph"])) collectRecipes(object["@graph"], recipes);
  const type = object["@type"];
  const types = Array.isArray(type) ? type.map(String) : [String(type ?? "")];
  if (types.some((item) => item.toLowerCase() === "recipe")) {
    recipes.push(simplifyJsonLdRecipe(object));
  }
}
__name(collectRecipes, "collectRecipes");
function simplifyJsonLdRecipe(recipe) {
  return {
    name: recipe.name,
    description: recipe.description,
    recipeYield: recipe.recipeYield,
    prepTime: recipe.prepTime,
    cookTime: recipe.cookTime,
    totalTime: recipe.totalTime,
    recipeCuisine: recipe.recipeCuisine,
    recipeCategory: recipe.recipeCategory,
    keywords: recipe.keywords,
    recipeIngredient: recipe.recipeIngredient,
    recipeInstructions: recipe.recipeInstructions,
    nutrition: recipe.nutrition,
    image: recipe.image
  };
}
__name(simplifyJsonLdRecipe, "simplifyJsonLdRecipe");
function htmlToText(html) {
  return decodeHtml(
    html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<nav[\s\S]*?<\/nav>/gi, " ").replace(/<footer[\s\S]*?<\/footer>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
  );
}
__name(htmlToText, "htmlToText");
function decodeHtml(value) {
  return value.replace(/&quot;/g, '"').replace(/&#34;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ");
}
__name(decodeHtml, "decodeHtml");

// src/index.ts
var index_default = {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
        return new Response(null, { headers: apiHeaders() });
      }
      if (url.pathname.startsWith("/api/")) {
        await ensureSchema(env.DB);
        return await routeApi(request, env, url);
      }
      return env.ASSETS.fetch(request);
    } catch (error) {
      return handleError(error);
    }
  }
};
async function routeApi(request, env, url) {
  const path = url.pathname;
  if (request.method === "GET" && path === "/api/recipes") {
    const filters = {
      search: url.searchParams.get("search") || void 0,
      category: url.searchParams.get("category") || void 0,
      cuisine: url.searchParams.get("cuisine") || void 0,
      tag: url.searchParams.get("tag") || void 0,
      maxTime: toNumber2(url.searchParams.get("maxTime"))
    };
    return json({ recipes: await listRecipes(env.DB, filters) }, 200, apiHeaders());
  }
  if (request.method === "GET" && path === "/api/meta") {
    return json(await getMeta(env.DB), 200, apiHeaders());
  }
  if (request.method === "POST" && path === "/api/import") {
    return handleImport(request, env);
  }
  const recipeMatch = path.match(/^\/api\/recipes\/([^/]+)(?:\/(screenshot))?$/);
  if (recipeMatch) {
    const id = recipeMatch[1];
    const child = recipeMatch[2];
    if (request.method === "GET" && child === "screenshot") {
      const key = await getRecipeScreenshotKey(env.DB, id);
      if (!key) throw new HttpError(404, "Screenshot not found");
      return serveScreenshot(env, key);
    }
    if (!child && request.method === "GET") {
      const recipe = await getRecipe(env.DB, id);
      if (!recipe) throw new HttpError(404, "Recipe not found");
      return json({ recipe }, 200, apiHeaders());
    }
    if (!child && request.method === "PUT") {
      const body = await readJson(request);
      const recipe = await updateRecipe(env.DB, id, body.recipe);
      if (!recipe) throw new HttpError(404, "Recipe not found");
      return json({ recipe }, 200, apiHeaders());
    }
    if (!child && request.method === "DELETE") {
      const deleted = await deleteRecipe(env.DB, id);
      if (!deleted) throw new HttpError(404, "Recipe not found");
      return json({ ok: true }, 200, apiHeaders());
    }
  }
  const attemptMatch = path.match(/^\/api\/imports\/([^/]+)\/screenshot$/);
  if (attemptMatch && request.method === "GET") {
    const key = await getAttemptScreenshotKey(env.DB, attemptMatch[1]);
    if (!key) throw new HttpError(404, "Screenshot not found");
    return serveScreenshot(env, key);
  }
  throw new HttpError(404, "Not found");
}
__name(routeApi, "routeApi");
async function handleImport(request, env) {
  const body = await readJson(request);
  const sourceUrl = normalizeRecipeUrl(body.url);
  const attemptId = crypto.randomUUID();
  const screenshotKey = `screenshots/${attemptId}.png`;
  const screenshotUrl = `/api/imports/${attemptId}/screenshot`;
  let page;
  try {
    page = await capturePage(env, sourceUrl);
  } catch (error) {
    throw new HttpError(502, error instanceof Error ? error.message : "Could not capture page");
  }
  const screenshotBytes = decodeBase64(page.screenshotBase64);
  await env.SCREENSHOTS.put(screenshotKey, screenshotBytes, {
    metadata: { sourceUrl }
  });
  await createImportAttempt(env.DB, {
    id: attemptId,
    sourceUrl,
    screenshotKey,
    status: "captured"
  });
  try {
    const extraction = await extractRecipeWithAi(env, page, screenshotUrl);
    if (!extraction.isRecipe || extraction.recipe.ingredients.length === 0 || extraction.recipe.instructions.length === 0) {
      const reason = extraction.reason || "Page does not look like a complete recipe";
      await updateImportAttempt(env.DB, attemptId, "not_recipe", reason, null);
      throw new HttpError(422, reason, { attemptId, screenshot: screenshotUrl });
    }
    const saved = await saveRecipe(env.DB, extraction.recipe, sourceUrl, screenshotKey);
    await updateImportAttempt(env.DB, attemptId, "imported", null, saved.id);
    return json({ recipe: saved, attemptId }, 201, apiHeaders());
  } catch (error) {
    if (error instanceof HttpError) throw error;
    const message = error instanceof Error ? error.message : "AI extraction failed";
    await updateImportAttempt(env.DB, attemptId, "extraction_failed", message, null);
    throw new HttpError(502, message, { attemptId, screenshot: screenshotUrl });
  }
}
__name(handleImport, "handleImport");
async function serveScreenshot(env, key) {
  const object = await env.SCREENSHOTS.get(key, "arrayBuffer");
  if (!object) throw new HttpError(404, "Screenshot not found");
  const headers = new Headers(apiHeaders());
  headers.set("content-type", "image/png");
  headers.set("cache-control", "private, max-age=86400");
  return new Response(object, { headers });
}
__name(serveScreenshot, "serveScreenshot");
function handleError(error) {
  if (error instanceof HttpError) {
    return json({ error: { message: error.message, ...error.details } }, error.status, apiHeaders());
  }
  const message = error instanceof Error ? error.message : "Unexpected error";
  return json({ error: { message } }, 500, apiHeaders());
}
__name(handleError, "handleError");
function apiHeaders() {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS",
    "access-control-allow-headers": "content-type"
  };
}
__name(apiHeaders, "apiHeaders");
function toNumber2(value) {
  if (!value) return void 0;
  const number = Number(value);
  return Number.isFinite(number) ? number : void 0;
}
__name(toNumber2, "toNumber");
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
