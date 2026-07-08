export interface BrowserRunBinding {
  quickAction(action: "snapshot" | "screenshot" | "content" | "markdown", options: Record<string, unknown>): Promise<Response>;
}

export interface Env {
  DB: D1Database;
  SCREENSHOTS: KVNamespace;
  BROWSER: BrowserRunBinding;
  AI: Ai;
  ASSETS: Fetcher;
  AI_MODEL?: string;
}

export interface Ingredient {
  amount: string;
  unit: string;
  ingredient: string;
}

export interface RecipeSource {
  url: string;
  website: string;
  screenshot: string;
}

export interface Recipe {
  title: string;
  description: string;
  servings: number;
  prepTime: string;
  cookTime: string;
  totalTime: string;
  difficulty: string;
  cuisine: string;
  category: string;
  tags: string[];
  ingredients: Ingredient[];
  instructions: string[];
  nutrition: Record<string, unknown>;
  image: string;
  source: RecipeSource;
}

export interface StoredRecipe extends Recipe {
  id: string;
  importedAt: string;
  updatedAt: string;
  totalMinutes: number | null;
}

export interface RecipeRow {
  id: string;
  title: string;
  description: string;
  source_url: string;
  source_website: string;
  screenshot_key: string;
  imported_at: string;
  updated_at: string;
  category: string;
  cuisine: string;
  difficulty: string;
  total_minutes: number | null;
  servings: number | null;
  tags: string;
  search_text: string;
  recipe_json: string;
}

export interface RecipeFilters {
  search?: string;
  category?: string;
  cuisine?: string;
  tag?: string;
  maxTime?: number;
}

export interface RecipeExtractionResult {
  isRecipe: boolean;
  confidence: number;
  reason: string;
  recipe: Recipe;
}

export interface CapturedPage {
  url: string;
  website: string;
  rawHtml: string;
  renderedHtml: string;
  markdown: string;
  visibleText: string;
  screenshotBase64: string;
  title: string;
  jsonLdRecipes: unknown[];
}
