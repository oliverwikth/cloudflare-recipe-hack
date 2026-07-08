import { recipeJsonSchema, sanitizeRecipe } from "./schema";
import type { CapturedPage, Env, RecipeExtractionResult } from "./types";
import { clampText, HttpError, normalizeText, websiteFromUrl } from "./util";

const DEFAULT_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

export async function capturePage(env: Env, url: string): Promise<CapturedPage> {
  const [rawHtml, snapshot] = await Promise.all([
    fetchRawHtml(url).catch(() => ""),
    captureSnapshot(env, url),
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
    jsonLdRecipes: extractJsonLdRecipes(html),
  };
}

export async function extractRecipeWithAi(env: Env, page: CapturedPage, screenshotUrl: string): Promise<RecipeExtractionResult> {
  const model = env.AI_MODEL || DEFAULT_MODEL;
  const userPrompt = [
    `Source URL: ${page.url}`,
    `Website: ${page.website}`,
    `Rendered page title: ${page.title}`,
    "",
    "Structured recipe candidates from JSON-LD:",
    clampText(JSON.stringify(page.jsonLdRecipes, null, 2), 12000),
    "",
    "Visible page text / markdown:",
    clampText(page.visibleText, 28000),
    "",
    "Rendered HTML excerpt:",
    clampText(page.renderedHtml || page.rawHtml, 14000),
  ].join("\n");

  const response = await env.AI.run(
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
            "Use the page language for recipe text. Use concise English labels for category, cuisine, difficulty, and tags.",
          ].join(" "),
        },
        { role: "user", content: userPrompt },
      ],
      response_format: {
        type: "json_schema",
        json_schema: recipeJsonSchema,
      },
      temperature: 0.1,
      top_p: 0.2,
      max_tokens: 4096,
    } as AiTextGenerationInput,
  );

  const parsed = parseAiResponse(response);
  const recipe = sanitizeRecipe(parsed.recipe, page.url, page.website, screenshotUrl);
  return {
    isRecipe: Boolean(parsed.isRecipe),
    confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0,
    reason: normalizeText(parsed.reason),
    recipe,
  };
}

async function captureSnapshot(env: Env, url: string): Promise<{ content: string; markdown: string; screenshot: string; title: string }> {
  const response = await env.BROWSER.quickAction("snapshot", {
    url,
    formats: ["content", "screenshot", "markdown"],
    screenshotOptions: {
      fullPage: true,
      type: "png",
    },
    viewport: {
      width: 1440,
      height: 1200,
      deviceScaleFactor: 1,
    },
    gotoOptions: {
      waitUntil: "networkidle2",
      timeout: 45000,
    },
    userAgent:
      "Mozilla/5.0 (compatible; RecipeKeeper/1.0; +https://workers.cloudflare.com/) AppleWebKit/537.36 Chrome/126 Safari/537.36",
  });

  if (!response.ok) {
    throw new HttpError(502, `Browser Run failed with ${response.status}`);
  }

  const payload = (await response.json()) as {
    success?: boolean;
    result?: Record<string, unknown>;
    meta?: Record<string, unknown>;
    errors?: unknown;
  } & Record<string, unknown>;

  if (payload.success === false) {
    throw new HttpError(502, "Browser Run failed", { errors: payload.errors });
  }

  const result = (payload.result ?? payload) as Record<string, unknown>;
  const meta = (payload.meta ?? {}) as Record<string, unknown>;
  const screenshot = normalizeText(result.screenshot);
  if (!screenshot) throw new HttpError(502, "Browser Run did not return a screenshot");

  return {
    content: normalizeText(result.content),
    markdown: normalizeText(result.markdown),
    screenshot,
    title: normalizeText(meta.title),
  };
}

async function fetchRawHtml(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      accept: "text/html,application/xhtml+xml",
      "user-agent": "RecipeKeeper/1.0 (+https://workers.cloudflare.com/)",
    },
  });
  if (!response.ok) return "";
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) return "";
  return clampText(await response.text(), 250000);
}

function parseAiResponse(response: unknown): RecipeExtractionResult {
  const value = response && typeof response === "object" && "response" in response ? (response as { response: unknown }).response : response;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as RecipeExtractionResult;
    } catch {
      const match = value.match(/\{[\s\S]*\}/);
      if (match) return JSON.parse(match[0]) as RecipeExtractionResult;
      throw new HttpError(502, "AI did not return JSON");
    }
  }
  if (value && typeof value === "object") {
    return value as RecipeExtractionResult;
  }
  throw new HttpError(502, "AI extraction failed");
}

function extractJsonLdRecipes(html: string): unknown[] {
  const recipes: unknown[] = [];
  const scripts = html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const script of scripts) {
    const text = decodeHtml(script[1].trim());
    const parsed = parseJsonLd(text);
    collectRecipes(parsed, recipes);
  }
  return recipes.slice(0, 8);
}

function parseJsonLd(text: string): unknown {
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

function collectRecipes(value: unknown, recipes: unknown[]): void {
  if (!value) return;
  if (Array.isArray(value)) {
    for (const item of value) collectRecipes(item, recipes);
    return;
  }
  if (typeof value !== "object") return;

  const object = value as Record<string, unknown>;
  if (Array.isArray(object["@graph"])) collectRecipes(object["@graph"], recipes);

  const type = object["@type"];
  const types = Array.isArray(type) ? type.map(String) : [String(type ?? "")];
  if (types.some((item) => item.toLowerCase() === "recipe")) {
    recipes.push(simplifyJsonLdRecipe(object));
  }
}

function simplifyJsonLdRecipe(recipe: Record<string, unknown>): Record<string, unknown> {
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
    image: recipe.image,
  };
}

function htmlToText(html: string): string {
  return decodeHtml(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
      .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

function decodeHtml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}
