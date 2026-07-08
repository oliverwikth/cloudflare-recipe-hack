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
  id: string;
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
  importedAt: string;
  updatedAt: string;
  totalMinutes: number | null;
  blurb?: string;
  time?: string;
}
