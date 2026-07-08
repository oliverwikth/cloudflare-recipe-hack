import React, { useEffect, useMemo, useState } from 'react';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { RecipeCard } from './components/RecipeCard';
import type { Recipe } from './types';

const ATTACK_STEPS = [
  'Deploying AI Cloud Worker to the target URL...',
  'Worker landing on the website and discovering recipe data...',
  'Finding the recipe section and extracting ingredients...',
  'Taking a screenshot of the page for conversion...',
  'Transforming page content into our Cloud Worker recipe format...',
  'Extraction complete – ready to render recipes.',
];

const emptyFilters = { search: "", category: "", cuisine: "", maxTime: "", tag: "" };
const emptyMeta = { categories: [] as string[], cuisines: [] as string[], tags: [] as string[] };

async function api(path: string, options: RequestInit = {}): Promise<any> {
  const response = await fetch(path, {
    headers: { "content-type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error((data as any).error?.message || `Request failed: ${response.status}`);
    (error as any).data = data;
    throw error;
  }
  return data;
}

export const App = (): React.ReactNode => {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [meta, setMeta] = useState(emptyMeta);
  const [filters, setFilters] = useState(emptyFilters);
  const [isAttacking, setIsAttacking] = useState(false);
  const [attackStep, setAttackStep] = useState(0);
  const [attackPhase, setAttackPhase] = useState(0);
  const [importStatus, setImportStatus] = useState("");
  const [busy, setBusy] = useState(false);

  // Load initial data
  useEffect(() => {
    loadAll();
  }, []);

  // Load recipes when filters change
  useEffect(() => {
    const timer = setTimeout(() => loadRecipes(), 180);
    return () => clearTimeout(timer);
  }, [filters]);

  // Animation effect for attack
  useEffect(() => {
    if (!isAttacking) return;
    if (attackStep >= ATTACK_STEPS.length - 1 && attackPhase >= 2) return;

    const timeout = window.setTimeout(() => {
      if (attackPhase < 2) {
        setAttackPhase((prev: number) => prev + 1);
      } else {
        setAttackStep((prev: number) => prev + 1);
        setAttackPhase(0);
      }
    }, 900);

    return () => window.clearTimeout(timeout);
  }, [isAttacking, attackStep, attackPhase]);

  async function loadAll() {
    await Promise.all([loadMeta(), loadRecipes()]);
  }

  async function loadMeta() {
    try {
      const data = await api("/api/meta");
      setMeta(data);
    } catch (error) {
      console.error("Failed to load meta:", error);
    }
  }

  async function loadRecipes() {
    try {
      const params = new URLSearchParams();
      if (filters.search) params.set("search", filters.search);
      if (filters.category) params.set("category", filters.category);
      if (filters.cuisine) params.set("cuisine", filters.cuisine);
      if (filters.maxTime) params.set("maxTime", filters.maxTime);
      if (filters.tag) params.set("tag", filters.tag);

      const data = await api(`/api/recipes?${params}`);
      setRecipes(data.recipes || []);
    } catch (error) {
      console.error("Failed to load recipes:", error);
    }
  }

  async function importRecipe(url: string) {
    setBusy(true);
    setImportStatus("Importing...");
    try {
      const data = await api("/api/import", {
        method: "POST",
        body: JSON.stringify({ url }),
      });
      setImportStatus("Imported");
      await loadAll();
      return true;
    } catch (error: any) {
      const screenshot = error.data?.error?.screenshot;
      setImportStatus(screenshot ? `${error.message}. Screenshot saved.` : error.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const handleAttack = (payload: string) => {
    if (payload.startsWith('http')) {
      importRecipe(payload);
    }
    setIsAttacking(true);
    setAttackStep(0);
    setAttackPhase(0);
  };

  const phaseClasses = ['text-gray-500', 'text-yellow-500 font-medium', 'text-green-500 font-semibold'];

  const attackLogs = ATTACK_STEPS.slice(0, attackStep + 1).map((message, index) => {
    const className = index < attackStep
      ? 'text-green-500 font-semibold'
      : phaseClasses[attackPhase];

    return (
      <p key={index} className={`${className} leading-relaxed`}>
        {message}
      </p>
    );
  });

  return (
    <div className="min-h-screen bg-cf-bg-100 text-cf-text font-sans relative overflow-x-hidden">
      {/* Background Decorations */}
      <div className="fixed inset-0 pointer-events-none z-0 opacity-10 bg-grid" aria-hidden="true" />
      
      <Header />
      
      <main className="relative z-10 max-w-[1080px] mx-auto px-6 py-9 flex flex-col gap-6">
        <Hero onAttack={handleAttack} />

        {isAttacking && (
          <div className="bg-cf-code-bg text-cf-code-text p-4 rounded-xl font-mono text-sm shadow-xl">
             <div className="flex gap-1.5 mb-3">
               <span className="w-3 h-3 rounded-full bg-[#FF5F57]"></span>
               <span className="w-3 h-3 rounded-full bg-[#FEBC2E]"></span>
               <span className="w-3 h-3 rounded-full bg-[#28C840]"></span>
             </div>
             {attackLogs}
             {importStatus && <p className="mt-3 text-blue-400">{importStatus}</p>}
          </div>
        )}

        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <input 
            type="text"
            value={filters.search}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFilters({ ...filters, search: e.target.value })}
            placeholder="Search recipes..."
            className="px-3 py-2 rounded-lg bg-cf-bg-200 border border-cf-border text-cf-text text-sm outline-none focus:border-cf-orange focus:ring-2 focus:ring-cf-orange-light"
          />
          <select 
            value={filters.category}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setFilters({ ...filters, category: e.target.value })}
            className="px-3 py-2 rounded-lg bg-cf-bg-200 border border-cf-border text-cf-text text-sm outline-none focus:border-cf-orange"
          >
            <option value="">All categories</option>
            {meta.categories.map((cat: string) => <option key={cat} value={cat}>{cat}</option>)}
          </select>
          <select 
            value={filters.cuisine}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setFilters({ ...filters, cuisine: e.target.value })}
            className="px-3 py-2 rounded-lg bg-cf-bg-200 border border-cf-border text-cf-text text-sm outline-none focus:border-cf-orange"
          >
            <option value="">All cuisines</option>
            {meta.cuisines.map((c: string) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select 
            value={filters.maxTime}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setFilters({ ...filters, maxTime: e.target.value })}
            className="px-3 py-2 rounded-lg bg-cf-bg-200 border border-cf-border text-cf-text text-sm outline-none focus:border-cf-orange"
          >
            <option value="">Any time</option>
            <option value="15">15 min</option>
            <option value="30">30 min</option>
            <option value="45">45 min</option>
            <option value="60">60 min</option>
          </select>
          <select 
            value={filters.tag}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setFilters({ ...filters, tag: e.target.value })}
            className="px-3 py-2 rounded-lg bg-cf-bg-200 border border-cf-border text-cf-text text-sm outline-none focus:border-cf-orange"
          >
            <option value="">All tags</option>
            {meta.tags.map((tag: string) => <option key={tag} value={tag}>{tag}</option>)}
          </select>
        </div>

        <div className="mt-8">
          <h2 className="text-2xl font-bold mb-4">Recipes ({recipes.length})</h2>
          {recipes.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {recipes.map((recipe: any) => (
                <RecipeCard key={recipe.id} recipe={recipe} />
              ))}
            </div>
          ) : (
            <div className="text-center p-12 bg-red-50 text-red-600 rounded-xl border border-red-200">
               {busy ? "Loading recipes..." : "No recipes found. Try importing one!"}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}