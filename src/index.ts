import {
  createImportAttempt,
  deleteRecipe,
  ensureSchema,
  getAttemptScreenshotKey,
  getMeta,
  getRecipe,
  getRecipeScreenshotKey,
  listRecipes,
  saveRecipe,
  updateImportAttempt,
  updateRecipe,
} from "./db";
import { capturePage, extractRecipeWithAi } from "./extract";
import type { Env, RecipeFilters } from "./types";
import { decodeBase64, HttpError, json, normalizeRecipeUrl, readJson } from "./util";

export default {
  async fetch(request, env): Promise<Response> {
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
  },
} satisfies ExportedHandler<Env>;

async function routeApi(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname;

  if (request.method === "GET" && path === "/api/recipes") {
    const filters: RecipeFilters = {
      search: url.searchParams.get("search") || undefined,
      category: url.searchParams.get("category") || undefined,
      cuisine: url.searchParams.get("cuisine") || undefined,
      tag: url.searchParams.get("tag") || undefined,
      maxTime: toNumber(url.searchParams.get("maxTime")),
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
      const body = await readJson<{ recipe: unknown }>(request);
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

async function handleImport(request: Request, env: Env): Promise<Response> {
  const body = await readJson<{ url?: string }>(request);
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
    metadata: { sourceUrl },
  });
  await createImportAttempt(env.DB, {
    id: attemptId,
    sourceUrl,
    screenshotKey,
    status: "captured",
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

async function serveScreenshot(env: Env, key: string): Promise<Response> {
  const object = await env.SCREENSHOTS.get(key, "arrayBuffer");
  if (!object) throw new HttpError(404, "Screenshot not found");
  const headers = new Headers(apiHeaders());
  headers.set("content-type", "image/png");
  headers.set("cache-control", "private, max-age=86400");
  return new Response(object, { headers });
}

function handleError(error: unknown): Response {
  if (error instanceof HttpError) {
    return json({ error: { message: error.message, ...error.details } }, error.status, apiHeaders());
  }
  const message = error instanceof Error ? error.message : "Unexpected error";
  return json({ error: { message } }, 500, apiHeaders());
}

function apiHeaders(): HeadersInit {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS",
    "access-control-allow-headers": "content-type",
  };
}

function toNumber(value: string | null): number | undefined {
  if (!value) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}
