import React from 'react';
import type { Recipe } from '../types';

export const RecipeCard: React.FC<{ recipe: Recipe }> = ({ recipe }) => {
  const timeDisplay = recipe.totalTime || (recipe.totalMinutes ? `${recipe.totalMinutes} min` : recipe.time || '-');
  const imageUrl = recipe.image || recipe.source?.screenshot || 'https://via.placeholder.com/400x300?text=No+Image';
  
  return (
    <article className="flex flex-col bg-cf-bg-200 rounded-xl overflow-hidden border border-cf-border hover:shadow-lg transition-shadow cursor-pointer">
      <img src={imageUrl} alt={recipe.title} className="w-full h-48 object-cover" loading="lazy" />
      <div className="p-5 flex flex-col flex-1">
        <div className="flex gap-1.5 mb-2.5 flex-wrap">
          {[recipe.category, recipe.cuisine, recipe.difficulty].filter(Boolean).map(tag => (
            <span key={tag} className="text-[11px] uppercase tracking-wide bg-cf-bg-300 text-cf-text-muted px-2 py-0.5 rounded-md border border-cf-border">
              {tag}
            </span>
          ))}
        </div>
        <h3 className="text-xl font-semibold mb-2 text-cf-text">{recipe.title || 'Untitled'}</h3>
        <p className="text-sm text-cf-text-muted line-clamp-3 mb-4">{recipe.description || recipe.blurb || 'No description'}</p>
        <div className="mt-auto text-xs text-cf-text-faint font-medium">
          {timeDisplay}
          {recipe.source?.website && <span className="block text-[10px] mt-1">{recipe.source.website}</span>}
        </div>
      </div>
    </article>
  );
};