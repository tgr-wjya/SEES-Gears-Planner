import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ResourceCategory, ResourceItem } from '../domain/types';

interface ResourceFormModalProps {
  isOpen: boolean;
  editingResource: ResourceItem | null;
  defaultCategory: ResourceCategory;
  onClose: () => void;
  onSave: (input: {
    id?: string;
    name: string;
    category: ResourceCategory;
    owned: number;
    buyCostYen?: number | null;
    sourceNote?: string | null;
  }) => void;
}

const CATEGORIES: ResourceCategory[] = [
  'Gems & Materials',
  'Base Models',
  'Hearts & Valuables',
];

export const ResourceFormModal: React.FC<ResourceFormModalProps> = ({
  isOpen,
  editingResource,
  defaultCategory,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ResourceCategory>(defaultCategory);
  const [owned, setOwned] = useState('0');
  const [buyCostYen, setBuyCostYen] = useState('');
  const [sourceNote, setSourceNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingResource) {
      setName(editingResource.name);
      setCategory(editingResource.category);
      setOwned(String(editingResource.owned));
      setBuyCostYen(
        editingResource.buyCostYen != null ? String(editingResource.buyCostYen) : ''
      );
      setSourceNote(editingResource.sourceNote ?? '');
    } else {
      setName('');
      setCategory(defaultCategory);
      setOwned('0');
      setBuyCostYen('');
      setSourceNote('');
    }
  }, [isOpen, editingResource, defaultCategory]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Resource name is required.');
      return;
    }
    onSave({
      id: editingResource?.id,
      name: name.trim(),
      category,
      owned: Math.max(0, Number(owned) || 0),
      buyCostYen: buyCostYen !== '' ? Number(buyCostYen) : null,
      sourceNote: sourceNote.trim() || null,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="resource-form-title"
        className="w-full max-w-md bg-[#09152B] border border-[#00D8FF]/70 p3r-clip-corner shadow-2xl p3r-reveal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 bg-[#0C1D3A] border-b border-[#1A3564]">
          <div>
            <p className="font-display text-xs font-bold uppercase tracking-[0.18em] text-[#00D8FF]">
              {editingResource ? 'Edit Inventory Resource' : 'New Inventory Resource'}
            </p>
            <h2
              id="resource-form-title"
              className="font-display text-2xl font-extrabold uppercase tracking-wide text-white"
            >
              {editingResource ? editingResource.name : 'Add Resource'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close resource form"
            className="p-1.5 text-[#8FB3D9] hover:text-white hover:bg-[#142B54] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="bg-[#F43F5E]/15 border border-[#F43F5E] px-3 py-2 text-xs font-semibold text-[#FDA4AF]"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="res-name-input"
              className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
            >
              Resource Name *
            </label>
            <input
              id="res-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Sun Stone, Nihil Blade"
              className="w-full bg-[#050B18] border border-[#1D3A6E] px-3 py-2 text-sm text-white placeholder-[#5B7BA8] focus:border-[#00D8FF]"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="res-cat-select"
                className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
              >
                Category
              </label>
              <select
                id="res-cat-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as ResourceCategory)}
                className="w-full bg-[#050B18] border border-[#1D3A6E] px-3 py-2 text-sm text-white focus:border-[#00D8FF]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="res-owned-input"
                className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
              >
                Owned Stock
              </label>
              <input
                id="res-owned-input"
                type="number"
                min={0}
                max={999}
                value={owned}
                onChange={(e) => setOwned(e.target.value)}
                className="w-full bg-[#050B18] border border-[#1D3A6E] px-3 py-2 font-mono text-sm tabular-nums text-white focus:border-[#00D8FF]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="res-cost-input"
              className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
            >
              Buying Cost in Yen (optional)
            </label>
            <input
              id="res-cost-input"
              type="number"
              min={0}
              value={buyCostYen}
              onChange={(e) => setBuyCostYen(e.target.value)}
              placeholder="Leave blank if drop/chest only"
              className="w-full bg-[#050B18] border border-[#1D3A6E] px-3 py-2 font-mono text-sm tabular-nums text-white placeholder-[#5B7BA8] focus:border-[#00D8FF]"
            />
          </div>

          <div>
            <label
              htmlFor="res-note-input"
              className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
            >
              Acquisition Note (optional)
            </label>
            <input
              id="res-note-input"
              type="text"
              value={sourceNote}
              onChange={(e) => setSourceNote(e.target.value)}
              placeholder="e.g. Harabah Rare Chests / Club Escapade"
              className="w-full bg-[#050B18] border border-[#1D3A6E] px-3 py-2 text-sm text-white placeholder-[#5B7BA8] focus:border-[#00D8FF]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#1A3564]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold uppercase tracking-wider border border-[#1E3B72] text-[#8FB3D9] hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-bold uppercase tracking-wider bg-[#00D8FF] text-[#050B18] hover:bg-[#5BE6FF] transition-colors"
            >
              {editingResource ? 'Save Changes' : 'Add Resource'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
