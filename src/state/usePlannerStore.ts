import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  clampYen,
  equipGearForMember,
  executeCraftAndOwn,
  normalizeEffect,
  normalizeMayoidoBaseModel,
  parseAndValidateImport,
  sanitizeOptionalNumber,
  setMemberPlanStatus,
  solveCraftability,
  toggleReserveGear,
} from '../domain/plannerLogic';
import { applyAsRefinedCatalogUpdate, createSeedState } from '../domain/seedData';
import {
  GearItem,
  MemberId,
  PlannerState,
  PlanStatus,
  ResourceCategory,
  ResourceItem,
  ToastMessage,
} from '../domain/types';

const STORAGE_KEY = 'sees-gear-planner-v1';

function loadInitialState(): PlannerState {
  if (typeof window === 'undefined') {
    return createSeedState();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed = parseAndValidateImport(raw);
    if (parsed.ok) return applyAsRefinedCatalogUpdate(parsed.state);
    return createSeedState();
  } catch {
    return createSeedState();
  }
}

export function usePlannerStore() {
  const [state, setState] = useState<PlannerState>(() => loadInitialState());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Persist every state change automatically to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [state]);

  const pushToast = useCallback(
    (tone: ToastMessage['tone'], title: string, detail?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, detail }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3800);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const solver = useMemo(() => solveCraftability(state), [state]);

  const setYen = useCallback((value: number) => {
    setState((prev) => ({
      ...prev,
      yen: clampYen(value),
    }));
  }, []);

  const updateMemberLevel = useCallback((memberId: MemberId, level: number) => {
    const clamped = Math.min(99, Math.max(1, Math.round(level || 1)));
    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === memberId ? { ...m, level: clamped } : m
      ),
    }));
  }, []);

  const equipGear = useCallback(
    (gearId: string, memberId: MemberId) => {
      const gear = state.gear.find((g) => g.id === gearId);
      const member = state.members.find((m) => m.id === memberId);
      if (!gear || !member) return;
      if (gear.slot === 'Weapon' && (member.id === 'fuuka' || member.isNavigator)) {
        pushToast('error', 'Invalid equipment', 'Fuuka is a navigator and cannot equip weapons.');
        return;
      }
      if (gear.slot === 'Footwear' && (member.id === 'koromaru' || member.tags.includes('koromaru'))) {
        pushToast('error', 'Invalid equipment', 'Koromaru cannot equip footwear.');
        return;
      }
      setState((prev) => equipGearForMember(prev, gearId, memberId));
      pushToast('success', `Equipped ${gear.name}`, `Assigned to ${member.name}'s ${gear.slot} slot.`);
    },
    [state.gear, state.members, pushToast]
  );

  const unequipSlot = useCallback(
    (memberId: MemberId, slot: 'Weapon' | 'Armor' | 'Footwear' | 'Accessory') => {
      const member = state.members.find((m) => m.id === memberId);
      if (!member) return;
      const currentGearId = member.equipped[slot];
      if (!currentGearId) return;
      setState((prev) => setMemberPlanStatus(prev, currentGearId, memberId, 'Owned'));
      pushToast('info', `Unequipped ${slot}`, `${member.name}'s ${slot} slot cleared.`);
    },
    [state.members, pushToast]
  );

  const updatePlanStatus = useCallback(
    (gearId: string, memberId: MemberId, status: PlanStatus | null) => {
      setState((prev) => setMemberPlanStatus(prev, gearId, memberId, status));
    },
    []
  );

  const toggleReserve = useCallback(
    (gearId: string) => {
      const gear = state.gear.find((g) => g.id === gearId);
      const result = toggleReserveGear(state, gearId);
      if (!result.changed) {
        pushToast('warning', 'Cannot reserve recipe', result.reason);
        return;
      }
      const nowReserved = result.state.reservedGearIds.includes(gearId);
      setState(result.state);
      if (gear) {
        pushToast(
          'info',
          nowReserved ? `Reserved materials for ${gear.name}` : `Released reservation for ${gear.name}`,
          nowReserved
            ? 'Materials deducted from Free stock until crafted or released.'
            : 'Materials returned to Free stock.'
        );
      }
    },
    [state, pushToast]
  );

  const markCraftedAndOwned = useCallback(
    (gearId: string, targetMemberId: MemberId, equipNow: boolean) => {
      const gear = state.gear.find((g) => g.id === gearId);
      const member = state.members.find((m) => m.id === targetMemberId);
      const result = executeCraftAndOwn(state, gearId, targetMemberId, equipNow);
      if (!result.ok) {
        pushToast('error', 'Craft failed', result.error);
        return false;
      }
      setState(result.state);
      if (gear && member) {
        const actionLabel =
          gear.source === 'Tatsumi Police Station' ? 'Purchased' : 'Crafted';
        pushToast(
          'success',
          `${actionLabel} ${gear.name}`,
          equipNow
            ? `Stock updated and equipped on ${member.name}.`
            : `Stock updated and marked Owned for ${member.name}.`
        );
      }
      return true;
    },
    [state, pushToast]
  );

  const promoteMaybeToCraft = useCallback(
    (gearId: string, memberIds: MemberId[]) => {
      const gear = state.gear.find((g) => g.id === gearId);
      setState((prev) => {
        let next = prev;
        for (const mId of memberIds) {
          next = setMemberPlanStatus(next, gearId, mId, 'Craft');
        }
        return next;
      });
      if (gear) {
        pushToast('success', `Promoted ${gear.name} to Craft`, 'Added to active material accounting.');
      }
    },
    [state.gear, pushToast]
  );

  const removeMaybePlan = useCallback(
    (gearId: string, memberIds: MemberId[]) => {
      const gear = state.gear.find((g) => g.id === gearId);
      setState((prev) => {
        let next = prev;
        for (const mId of memberIds) {
          next = setMemberPlanStatus(next, gearId, mId, null);
        }
        return next;
      });
      if (gear) {
        pushToast('info', `Removed ${gear.name} from Maybe`, 'Plan entries cleared for listed members.');
      }
    },
    [state.gear, pushToast]
  );

  const saveGear = useCallback(
    (payload: Omit<GearItem, 'id'> & { id?: string }) => {
      const cleanGear: GearItem = {
        ...payload,
        id: payload.id ?? `gear-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: payload.name.trim(),
        atk: payload.slot === 'Weapon' ? sanitizeOptionalNumber(payload.atk) : null,
        acc: payload.slot === 'Weapon' ? sanitizeOptionalNumber(payload.acc) : null,
        def: payload.slot === 'Armor' ? sanitizeOptionalNumber(payload.def) : null,
        ev: payload.slot === 'Footwear' ? sanitizeOptionalNumber(payload.ev) : null,
        effect: normalizeEffect(payload.effect),
        priceYen:
          payload.source === 'Tatsumi Police Station'
            ? sanitizeOptionalNumber(payload.priceYen)
            : null,
        memberIds:
          payload.slot === 'Weapon'
            ? (payload.memberIds ?? []).filter((id) => id !== 'fuuka')
            : undefined,
        restriction:
          payload.slot === 'Armor'
            ? payload.restriction ?? 'All'
            : payload.slot === 'Footwear'
              ? payload.restriction === 'Koromaru Only'
                ? 'All Humans'
                : payload.restriction ?? 'All'
              : undefined,
        baseModelId:
          payload.source === 'Mayoido Antiques' ? payload.baseModelId ?? null : null,
        recipe:
          payload.source === 'Mayoido Antiques'
            ? (payload.recipe ?? [])
                .filter((r) => r.resourceId && r.quantity > 0)
                .slice(0, 4)
            : undefined,
        notes: payload.notes?.trim() ? payload.notes.trim() : null,
      };

      const isEdit = Boolean(payload.id);
      setState((prev) => {
        const normalizedGear = normalizeMayoidoBaseModel(cleanGear, prev.resources);
        return {
          ...prev,
          gear: isEdit
            ? prev.gear.map((g) => (g.id === normalizedGear.id ? normalizedGear : g))
            : [normalizedGear, ...prev.gear],
        };
      });
      pushToast(
        'success',
        isEdit ? `Updated ${cleanGear.name}` : `Added ${cleanGear.name}`,
        `Saved to ${cleanGear.source}.`
      );
      return cleanGear;
    },
    [pushToast]
  );

  const deleteGear = useCallback(
    (gearId: string) => {
      const target = state.gear.find((g) => g.id === gearId);
      setState((prev) => {
        const nextPlans = { ...prev.plans };
        delete nextPlans[gearId];
        return {
          ...prev,
          gear: prev.gear.filter((g) => g.id !== gearId),
          plans: nextPlans,
          reservedGearIds: prev.reservedGearIds.filter((id) => id !== gearId),
          members: prev.members.map((m) => ({
            ...m,
            equipped: {
              Weapon: m.equipped.Weapon === gearId ? null : m.equipped.Weapon,
              Armor: m.equipped.Armor === gearId ? null : m.equipped.Armor,
              Footwear: m.equipped.Footwear === gearId ? null : m.equipped.Footwear,
              Accessory: m.equipped.Accessory === gearId ? null : m.equipped.Accessory,
            },
          })),
        };
      });
      if (target) {
        pushToast('info', `Deleted ${target.name}`, 'Removed from catalog and active loadouts.');
      }
    },
    [state.gear, pushToast]
  );

  const toggleGearOwned = useCallback(
    (gearId: string) => {
      setState((prev) => ({
        ...prev,
        gear: prev.gear.map((g) =>
          g.id === gearId ? { ...g, owned: !g.owned } : g
        ),
      }));
    },
    []
  );

  const createResource = useCallback(
    (input: {
      name: string;
      category: ResourceCategory;
      owned: number;
      buyCostYen?: number | null;
      sourceNote?: string | null;
    }): ResourceItem => {
      const created: ResourceItem = {
        id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: input.name.trim(),
        category: input.category,
        owned: Math.max(0, Math.round(input.owned || 0)),
        buyCostYen: sanitizeOptionalNumber(input.buyCostYen),
        sourceNote: input.sourceNote?.trim() ? input.sourceNote.trim() : null,
      };
      setState((prev) => ({
        ...prev,
        resources: [...prev.resources, created],
      }));
      pushToast('success', `Created ${created.name}`, `Added to ${created.category}.`);
      return created;
    },
    [pushToast]
  );

  const updateResource = useCallback(
    (resourceId: string, patch: Partial<Omit<ResourceItem, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        resources: prev.resources.map((r) =>
          r.id === resourceId
            ? {
                ...r,
                ...patch,
                name: patch.name !== undefined ? patch.name.trim() : r.name,
                owned:
                  patch.owned !== undefined
                    ? Math.max(0, Math.round(patch.owned || 0))
                    : r.owned,
                buyCostYen:
                  patch.buyCostYen !== undefined
                    ? sanitizeOptionalNumber(patch.buyCostYen)
                    : r.buyCostYen,
                sourceNote:
                  patch.sourceNote !== undefined
                    ? patch.sourceNote?.trim() || null
                    : r.sourceNote,
              }
            : r
        ),
      }));
    },
    []
  );

  const adjustResourceOwned = useCallback((resourceId: string, delta: number) => {
    setState((prev) => ({
      ...prev,
      resources: prev.resources.map((r) =>
        r.id === resourceId
          ? { ...r, owned: Math.max(0, r.owned + delta) }
          : r
      ),
    }));
  }, []);

  const deleteResource = useCallback(
    (resourceId: string) => {
      const target = state.resources.find((r) => r.id === resourceId);
      setState((prev) => ({
        ...prev,
        resources: prev.resources.filter((r) => r.id !== resourceId),
        gear: prev.gear.map((g) => ({
          ...g,
          baseModelId: g.baseModelId === resourceId ? null : g.baseModelId,
          recipe: g.recipe?.filter((ing) => ing.resourceId !== resourceId),
        })),
      }));
      if (target) {
        pushToast('info', `Deleted ${target.name}`, 'Removed from inventory and referencing recipes.');
      }
    },
    [state.resources, pushToast]
  );

  const importJsonState = useCallback(
    (rawJson: string): { ok: boolean; error?: string } => {
      const result = parseAndValidateImport(rawJson);
      if (!result.ok) {
        pushToast('error', 'Import failed', result.error);
        return { ok: false, error: result.error };
      }
      setState(result.state);
      pushToast('success', 'Planner data imported', 'All roster, catalog, plan, and stock entries restored.');
      return { ok: true };
    },
    [pushToast]
  );

  const resetToSeed = useCallback(() => {
    const fresh = createSeedState();
    setState(fresh);
    pushToast('info', 'Sample data restored', 'Reset SEES roster, catalog, plan, and stock to defaults.');
  }, [pushToast]);

  return {
    state,
    solver,
    toasts,
    dismissToast,
    setYen,
    updateMemberLevel,
    equipGear,
    unequipSlot,
    updatePlanStatus,
    toggleReserve,
    markCraftedAndOwned,
    promoteMaybeToCraft,
    removeMaybePlan,
    saveGear,
    deleteGear,
    toggleGearOwned,
    createResource,
    updateResource,
    adjustResourceOwned,
    deleteResource,
    importJsonState,
    resetToSeed,
  };
}
