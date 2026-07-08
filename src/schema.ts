import type { Ingredient, Recipe } from "./types";
import { normalizeText, parseMinutes } from "./util";

export const recipeJsonSchema = {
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
              ingredient: { type: "string" },
            },
            required: ["amount", "unit", "ingredient"],
          },
        },
        instructions: { type: "array", items: { type: "string" } },
        nutrition: { type: "object" },
        image: { type: "string" },
        source: {
          type: "object",
          properties: {
            url: { type: "string" },
            website: { type: "string" },
            screenshot: { type: "string" },
          },
          required: ["url", "website", "screenshot"],
        },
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
        "source",
      ],
    },
  },
  required: ["isRecipe", "confidence", "reason", "recipe"],
} as const;

export function emptyRecipe(sourceUrl = "", website = "", screenshot = ""): Recipe {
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
      screenshot,
    },
  };
}

export function sanitizeRecipe(input: unknown, sourceUrl: string, website: string, screenshot: string): Recipe {
  const base = emptyRecipe(sourceUrl, website, screenshot);
  if (!input || typeof input !== "object") return base;

  const value = input as Partial<Recipe>;
  const recipe: Recipe = {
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
      screenshot,
    },
  };

  if (!recipe.totalTime) {
    const total = parseMinutes(recipe.prepTime, recipe.cookTime);
    if (total) recipe.totalTime = `${total} min`;
  }

  return recipe;
}

export function normalizeTags(input: unknown): string[] {
  return normalizeStringArray(input)
    .map((tag) => tag.toLowerCase())
    .filter((tag, index, list) => tag && list.indexOf(tag) === index)
    .slice(0, 20);
}

function normalizeStringArray(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return input.map(normalizeText).filter(Boolean);
}

function normalizeIngredients(input: unknown): Ingredient[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((item) => {
      if (typeof item === "string") {
        return { amount: "", unit: "", ingredient: item.trim() };
      }
      if (!item || typeof item !== "object") return null;
      const value = item as Partial<Ingredient>;
      return {
        amount: normalizeText(value.amount),
        unit: normalizeText(value.unit),
        ingredient: normalizeText(value.ingredient),
      };
    })
    .filter((item): item is Ingredient => Boolean(item?.ingredient))
    .slice(0, 200);
}

function toPositiveNumber(value: unknown, fallback: number): number {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}
