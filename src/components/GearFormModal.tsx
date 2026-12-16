import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  EquipSlot,
  GearItem,
  GearSource,
  MemberId,
  RecipeIngredient,
  ResourceCategory,
  ResourceItem,
  RestrictionTag,
  SeesMember,
} from '../domain/types';

interface GearFormModalProps {
  isOpen: boolean;
  editingGear: GearItem | null;
  defaultSource: GearSource;
  members: SeesMember[];
  resources: ResourceItem[];
  onClose: () => void;
  onSaveGear: (payload: Omit<GearItem, 'id'> & { id?: string }) => void;
  onCreateResourceInline: (input: {
    name: string;
    category: ResourceCategory;
    owned: number;
    buyCostYen?: number | null;
    sourceNote?: string | null;
  }) => ResourceItem;
}

const SLOTS: EquipSlot[] = ['Weapon', 'Armor', 'Footwear', 'Accessory'];
const SOURCES: GearSource[] = [
  'Mayoido Antiques',
  'Tatsumi Police Station',
  'Equipped Baseline',
];
const RESTRICTIONS: RestrictionTag[] = [
  'All',
  'All Humans',
  'Male',
  'Female',
  'Aigis Only',
  'Koromaru Only',
];
const RESOURCE_CATEGORIES: ResourceCategory[] = [
  'Gems & Materials',
  'Base Models',
  'Hearts & Valuables',
];

export const GearFormModal: React.FC<GearFormModalProps> = ({
  isOpen,
  editingGear,
  defaultSource,
  members,
  resources,
  onClose,
  onSaveGear,
  onCreateResourceInline,
}) => {
  const [name, setName] = useState('');
  const [slot, setSlot] = useState<EquipSlot>('Weapon');
  const [source, setSource] = useState<GearSource>(defaultSource);
  const [memberIds, setMemberIds] = useState<MemberId[]>(['mc']);
  const [restriction, setRestriction] = useState<RestrictionTag>('All Humans');
  const [atk, setAtk] = useState('');
  const [acc, setAcc] = useState('');
  const [def, setDef] = useState('');
  const [ev, setEv] = useState('');
  const [effect, setEffect] = useState('');
  const [priceYen, setPriceYen] = useState('');
  const [baseModelId, setBaseModelId] = useState('');
  const [recipe, setRecipe] = useState<RecipeIngredient[]>([]);
  const [owned, setOwned] = useState(false);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Inline "Create new resource" state (registers missing resource at 0 owned + adds to recipe)
  const [showNewResource, setShowNewResource] = useState(false);
  const [newResName, setNewResName] = useState('');
  const [newResCategory, setNewResCategory] = useState<ResourceCategory>('Gems & Materials');
  const [newResQty, setNewResQty] = useState('1');
  const [newResError, setNewResError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setShowNewResource(false);
    setNewResName('');
    setNewResQty('1');
    setNewResError(null);

    if (editingGear) {
      setName(editingGear.name);
      setSlot(editingGear.slot);
      setSource(editingGear.source);
      setMemberIds(editingGear.memberIds ?? ['mc']);
      setRestriction(editingGear.restriction ?? 'All Humans');
      setAtk(editingGear.atk != null ? String(editingGear.atk) : '');
      setAcc(editingGear.acc != null ? String(editingGear.acc) : '');
      setDef(editingGear.def != null ? String(editingGear.def) : '');
      setEv(editingGear.ev != null ? String(editingGear.ev) : '');
      setEffect(editingGear.effect ?? '');
      setPriceYen(editingGear.priceYen != null ? String(editingGear.priceYen) : '');
      setBaseModelId(editingGear.baseModelId ?? '');
      setRecipe(editingGear.recipe ? editingGear.recipe.map((r) => ({ ...r })) : []);
      setOwned(editingGear.owned);
      setNotes(editingGear.notes ?? '');
    } else {
      setName('');
      setSlot('Weapon');
      setSource(defaultSource);
      setMemberIds(['mc']);
      setRestriction('All Humans');
      setAtk('');
      setAcc('');
      setDef('');
      setEv('');
      setEffect('');
      setPriceYen('');
      setBaseModelId('');
      setRecipe([]);
      setOwned(defaultSource === 'Equipped Baseline');
      setNotes('');
    }
  }, [isOpen, editingGear, defaultSource]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const baseModels = resources.filter((r) => r.category === 'Base Models');
  const nonBaseResources = resources.filter((r) => r.category !== 'Base Models');

  const toggleWeaponMember = (mId: MemberId) => {
    if (mId === 'fuuka') return;
    setMemberIds((prev) =>
      prev.includes(mId) ? prev.filter((id) => id !== mId) : [...prev, mId]
    );
  };

  const addRecipeRow = () => {
    if (recipe.length >= 4) return;
    const firstAvailable =
      nonBaseResources.find((r) => !recipe.some((ing) => ing.resourceId === r.id)) ??
      nonBaseResources[0];
    if (!firstAvailable) return;
    setRecipe((prev) => [...prev, { resourceId: firstAvailable.id, quantity: 1 }]);
  };

  const handleInlineCreateResource = () => {
    const trimmed = newResName.trim();
    if (!trimmed) {
      setNewResError('Enter a name for the new resource.');
      return;
    }
    if (newResCategory !== 'Base Models' && recipe.length >= 4) {
      setNewResError('Recipe already has the maximum 4 materials. Remove one before adding another.');
      return;
    }

    const recipeQuantity = Math.max(1, Math.min(99, Math.round(Number(newResQty) || 1)));
    const created = onCreateResourceInline({
      name: trimmed,
      category: newResCategory,
      owned: 0,
    });

    if (created.category === 'Base Models') {
      setBaseModelId(created.id);
    } else {
      setRecipe((prev) => [...prev, { resourceId: created.id, quantity: recipeQuantity }]);
    }

    setNewResName('');
    setNewResQty('1');
    setNewResError(null);
    setShowNewResource(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Gear name is required.');
      return;
    }
    if (slot === 'Weapon' && memberIds.filter((id) => id !== 'fuuka').length === 0) {
      setFormError('Select at least one eligible SEES weapon user.');
      return;
    }

    onSaveGear({
      id: editingGear?.id,
      name: name.trim(),
      slot,
      source,
      memberIds: slot === 'Weapon' ? memberIds.filter((id) => id !== 'fuuka') : undefined,
      restriction: slot === 'Armor' || slot === 'Footwear' ? restriction : undefined,
      atk: slot === 'Weapon' && atk !== '' ? Number(atk) : null,
      acc: slot === 'Weapon' && acc !== '' ? Number(acc) : null,
      def: slot === 'Armor' && def !== '' ? Number(def) : null,
      ev: slot === 'Footwear' && ev !== '' ? Number(ev) : null,
      effect,
      priceYen:
        source === 'Tatsumi Police Station' && priceYen !== '' ? Number(priceYen) : null,
      baseModelId: source === 'Mayoido Antiques' && baseModelId ? baseModelId : null,
      recipe: source === 'Mayoido Antiques' ? recipe : undefined,
      owned,
      notes,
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
        aria-labelledby="gear-form-title"
        className="w-full max-w-2xl bg-[#09152B] border border-[#00D8FF]/70 p3r-clip-corner shadow-2xl max-h-[90vh] flex flex-col p3r-reveal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 bg-[#0C1D3A] border-b border-[#1A3564] shrink-0">
          <div>
            <p className="font-display text-xs font-bold uppercase tracking-[0.18em] text-[#00D8FF]">
              {editingGear ? 'Edit Equipment Entry' : 'Register New Equipment'}
            </p>
            <h2
              id="gear-form-title"
              className="font-display text-2xl font-extrabold uppercase tracking-wide text-white"
            >
              {editingGear ? editingGear.name : 'Add Gear to Armory'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close gear form"
            className="p-1.5 text-[#8FB3D9] hover:text-white hover:bg-[#142B54] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {formError && (
            <div
              role="alert"
              className="bg-[#F43F5E]/15 border border-[#F43F5E] px-3.5 py-2.5 text-xs font-semibold text-[#FDA4AF]"
            >
              {formError}
            </div>
          )}

          {/* Core Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-3">
              <label
                htmlFor="gear-name-input"
                className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
              >
                Gear Name *
              </label>
              <input
                id="gear-name-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Excalibur, Armor of Light"
                className="w-full bg-[#050B18] border border-[#1D3A6E] px-3 py-2 text-sm text-white placeholder-[#5B7BA8] focus:border-[#00D8FF]"
                autoFocus
              />
            </div>

            <div>
              <label
                htmlFor="gear-slot-select"
                className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
              >
                Slot
              </label>
              <select
                id="gear-slot-select"
                value={slot}
                onChange={(e) => {
                  const nextSlot = e.target.value as EquipSlot;
                  setSlot(nextSlot);
                  if (nextSlot === 'Footwear' && restriction === 'Koromaru Only') {
                    setRestriction('All Humans');
                  }
                }}
                className="w-full bg-[#050B18] border border-[#1D3A6E] px-3 py-2 text-sm text-white focus:border-[#00D8FF]"
              >
                {SLOTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="gear-source-select"
                className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
              >
                Source / Shop
              </label>
              <select
                id="gear-source-select"
                value={source}
                onChange={(e) => setSource(e.target.value as GearSource)}
                className="w-full bg-[#050B18] border border-[#1D3A6E] px-3 py-2 text-sm text-white focus:border-[#00D8FF]"
              >
                {SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Dynamic Slot-Specific Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-[#162C56] pt-4">
            {slot === 'Weapon' && (
              <>
                <div>
                  <label
                    htmlFor="gear-atk-input"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
                  >
                    ATK
                  </label>
                  <input
                    id="gear-atk-input"
                    type="number"
                    min={0}
                    value={atk}
                    onChange={(e) => setAtk(e.target.value)}
                    placeholder="e.g. 340"
                    className="w-full bg-[#050B18] border border-[#1D3A6E] px-3 py-2 font-mono text-sm tabular-nums text-white placeholder-[#5B7BA8] focus:border-[#00D8FF]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="gear-acc-input"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
                  >
                    ACC
                  </label>
                  <input
                    id="gear-acc-input"
                    type="number"
                    min={0}
                    max={100}
                    value={acc}
                    onChange={(e) => setAcc(e.target.value)}
                    placeholder="e.g. 96"
                    className="w-full bg-[#050B18] border border-[#1D3A6E] px-3 py-2 font-mono text-sm tabular-nums text-white placeholder-[#5B7BA8] focus:border-[#00D8FF]"
                  />
                </div>
              </>
            )}

            {slot === 'Armor' && (
              <div>
                <label
                  htmlFor="gear-def-input"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
                >
                  DEF
                </label>
                <input
                  id="gear-def-input"
                  type="number"
                  min={0}
                  value={def}
                  onChange={(e) => setDef(e.target.value)}
                  placeholder="e.g. 310"
                  className="w-full bg-[#050B18] border border-[#1D3A6E] px-3 py-2 font-mono text-sm tabular-nums text-white placeholder-[#5B7BA8] focus:border-[#00D8FF]"
                />
              </div>
            )}

            {slot === 'Footwear' && (
              <div>
                <label
                  htmlFor="gear-ev-input"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
                >
                  EV
                </label>
                <input
                  id="gear-ev-input"
                  type="number"
                  min={0}
                  value={ev}
                  onChange={(e) => setEv(e.target.value)}
                  placeholder="e.g. 140"
                  className="w-full bg-[#050B18] border border-[#1D3A6E] px-3 py-2 font-mono text-sm tabular-nums text-white placeholder-[#5B7BA8] focus:border-[#00D8FF]"
                />
              </div>
            )}

            <div className={slot === 'Weapon' ? 'sm:col-span-1' : slot === 'Accessory' ? 'sm:col-span-3' : 'sm:col-span-2'}>
              <label
                htmlFor="gear-effect-input"
                className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
              >
                Passive Effect (blank or “-” for none)
              </label>
              <input
                id="gear-effect-input"
                type="text"
                value={effect}
                onChange={(e) => setEffect(e.target.value)}
                placeholder="e.g. Resist Magic, +5 Str, or -"
                className="w-full bg-[#050B18] border border-[#1D3A6E] px-3 py-2 text-sm text-white placeholder-[#5B7BA8] focus:border-[#00D8FF]"
              />
            </div>
          </div>

          {/* Eligibility Section */}
          <div className="border-t border-[#162C56] pt-4">
            {slot === 'Weapon' ? (
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-2">
                  Eligible Weapon Users (Fuuka excluded by navigator rule)
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {members.map((m) => {
                    const disabled = m.id === 'fuuka' || Boolean(m.isNavigator);
                    const checked = !disabled && memberIds.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className={`flex items-center gap-2 px-2.5 py-2 border text-xs font-semibold transition-colors ${
                          disabled
                            ? 'bg-[#060E1F] border-[#15284A] text-[#4E6991] cursor-not-allowed'
                            : checked
                              ? 'bg-[#15429E]/60 border-[#00D8FF] text-white cursor-pointer'
                              : 'bg-[#050B18] border-[#1C3A70] text-[#8FB3D9] hover:text-white cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={checked}
                          onChange={() => toggleWeaponMember(m.id)}
                          className="accent-[#00D8FF]"
                        />
                        <span>{m.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ) : slot === 'Armor' || slot === 'Footwear' ? (
              <div>
                <label
                  htmlFor="gear-restriction-select"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
                >
                  Compatibility Restriction
                </label>
                <select
                  id="gear-restriction-select"
                  value={slot === 'Footwear' && restriction === 'Koromaru Only' ? 'All Humans' : restriction}
                  onChange={(e) => setRestriction(e.target.value as RestrictionTag)}
                  className="w-full sm:w-72 bg-[#050B18] border border-[#1D3A6E] px-3 py-2 text-sm text-white focus:border-[#00D8FF]"
                >
                  {RESTRICTIONS.filter(
                    (r) => !(slot === 'Footwear' && r === 'Koromaru Only')
                  ).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                {slot === 'Footwear' && (
                  <p className="mt-1.5 text-xs text-[#6B8FBC]">
                    Koromaru cannot equip Footwear (automatically excluded).
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#8FB3D9]">
                Accessories automatically fit all 9 SEES members, including Fuuka.
              </p>
            )}
          </div>

          {/* Shop-Specific Price or Mayoido Recipe Builder */}
          {source === 'Tatsumi Police Station' && (
            <div className="border-t border-[#162C56] pt-4">
              <label
                htmlFor="gear-price-input"
                className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
              >
                Police Station Price (¥)
              </label>
              <input
                id="gear-price-input"
                type="number"
                min={0}
                max={999999999}
                value={priceYen}
                onChange={(e) => setPriceYen(e.target.value)}
                placeholder="e.g. 98000"
                className="w-full sm:w-64 bg-[#050B18] border border-[#1D3A6E] px-3 py-2 font-mono text-sm tabular-nums text-white placeholder-[#5B7BA8] focus:border-[#00D8FF]"
              />
            </div>
          )}

          {source === 'Mayoido Antiques' && (
            <div className="border-t border-[#162C56] pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#00D8FF]">
                  Mayoido Recipe (Base Model + up to 4 Materials)
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewResource((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#00D8FF] hover:text-white transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showNewResource ? 'Close New Resource' : 'Create new resource'}</span>
                </button>
              </div>

              {/* Inline Create New Resource Box */}
              {showNewResource && (
                <div className="bg-[#060F22] border border-[#00D8FF]/60 p-3.5 space-y-2.5">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-white">
                      Add New Recipe Resource
                    </div>
                    <p className="text-[11px] text-[#8FB3D9] mt-0.5">
                      Creates a missing material in Stock (0 owned) and attaches it directly to this recipe.
                    </p>
                  </div>
                  {newResError && (
                    <p className="text-xs text-[#FDA4AF]">{newResError}</p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="inline-new-res-name"
                        className="block text-[10px] font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
                      >
                        Resource Name
                      </label>
                      <input
                        id="inline-new-res-name"
                        type="text"
                        value={newResName}
                        onChange={(e) => setNewResName(e.target.value)}
                        placeholder="e.g. Sun Stone, Nihil Spear"
                        aria-label="New resource name"
                        className="w-full bg-[#050B18] border border-[#1D3A6E] px-2.5 py-1.5 text-xs text-white placeholder-[#5B7BA8] focus:border-[#00D8FF]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="inline-new-res-category"
                        className="block text-[10px] font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
                      >
                        Category
                      </label>
                      <select
                        id="inline-new-res-category"
                        aria-label="New resource category"
                        value={newResCategory}
                        onChange={(e) =>
                          setNewResCategory(e.target.value as ResourceCategory)
                        }
                        className="w-full bg-[#050B18] border border-[#1D3A6E] px-2 py-1.5 text-xs text-white focus:border-[#00D8FF]"
                      >
                        {RESOURCE_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="inline-new-res-qty"
                        className="block text-[10px] font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
                      >
                        Recipe Qty
                      </label>
                      {newResCategory === 'Base Models' ? (
                        <div className="w-full bg-[#050B18]/70 border border-[#17305C] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#8FB3D9]">
                          1× Base
                        </div>
                      ) : (
                        <input
                          id="inline-new-res-qty"
                          type="number"
                          min={1}
                          max={99}
                          value={newResQty}
                          onChange={(e) => setNewResQty(e.target.value)}
                          aria-label="Required recipe quantity"
                          placeholder="Qty needed"
                          className="w-full bg-[#050B18] border border-[#1D3A6E] px-2.5 py-1.5 font-mono text-xs tabular-nums text-white focus:border-[#00D8FF]"
                        />
                      )}
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleInlineCreateResource}
                      className="px-3 py-1.5 text-xs font-bold uppercase tracking-wider bg-[#00D8FF] text-[#050B18] hover:bg-[#5BE6FF] transition-colors"
                    >
                      Add to Recipe
                    </button>
                  </div>
                </div>
              )}

              {/* Base Model Select */}
              <div>
                <label
                  htmlFor="gear-basemodel-select"
                  className="block text-xs font-semibold text-[#8FB3D9] mb-1"
                >
                  Base Model (1× consumed)
                </label>
                <select
                  id="gear-basemodel-select"
                  value={baseModelId}
                  onChange={(e) => setBaseModelId(e.target.value)}
                  className="w-full bg-[#050B18] border border-[#1D3A6E] px-3 py-2 text-sm text-white focus:border-[#00D8FF]"
                >
                  <option value="">None / Not required</option>
                  {baseModels.map((bm) => (
                    <option key={bm.id} value={bm.id}>
                      {bm.name} (Owned: {bm.owned})
                    </option>
                  ))}
                </select>
              </div>

              {/* Recipe Ingredient Rows */}
              <div className="space-y-2">
                {recipe.map((ing, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      aria-label={`Recipe material ${idx + 1}`}
                      value={ing.resourceId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRecipe((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, resourceId: val } : row
                          )
                        );
                      }}
                      className="flex-1 bg-[#050B18] border border-[#1D3A6E] px-3 py-1.5 text-xs text-white focus:border-[#00D8FF]"
                    >
                      {resources
                        .filter(
                          (r) => r.category !== 'Base Models' || r.id === ing.resourceId
                        )
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({r.category} · Owned: {r.owned})
                          </option>
                        ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      aria-label={`Quantity for material ${idx + 1}`}
                      value={ing.quantity}
                      onChange={(e) => {
                        const qty = Math.max(1, Number(e.target.value) || 1);
                        setRecipe((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, quantity: qty } : row
                          )
                        );
                      }}
                      className="w-20 bg-[#050B18] border border-[#1D3A6E] px-2.5 py-1.5 font-mono text-xs tabular-nums text-white focus:border-[#00D8FF]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setRecipe((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Remove material row ${idx + 1}`}
                      className="p-1.5 text-[#8FB3D9] hover:text-[#FDA4AF] border border-[#1C3A70] hover:border-[#F43F5E] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                {recipe.length < 4 && (
                  <button
                    type="button"
                    onClick={addRecipeRow}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-dashed border-[#244A8E] text-[#8FB3D9] hover:text-white hover:border-[#00D8FF] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Material ({recipe.length}/4)</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Owned + Notes */}
          <div className="border-t border-[#162C56] pt-4 space-y-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-white cursor-pointer">
              <input
                type="checkbox"
                checked={owned}
                onChange={(e) => setOwned(e.target.checked)}
                className="w-4 h-4 accent-[#00D8FF]"
              />
              <span>Already owned globally</span>
            </label>

            <div>
              <label
                htmlFor="gear-notes-input"
                className="block text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mb-1"
              >
                Notes (optional)
              </label>
              <input
                id="gear-notes-input"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Unlock date, Monad chest floor, or build notes"
                className="w-full bg-[#050B18] border border-[#1D3A6E] px-3 py-2 text-sm text-white placeholder-[#5B7BA8] focus:border-[#00D8FF]"
              />
            </div>
          </div>

          {/* Submit Footer */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#1A3564]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold uppercase tracking-wider border border-[#1E3B72] text-[#8FB3D9] hover:text-white hover:border-[#29B6F6] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-bold uppercase tracking-wider bg-[#00D8FF] text-[#050B18] hover:bg-[#5BE6FF] transition-colors"
            >
              {editingGear ? 'Save Changes' : 'Save Gear'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
