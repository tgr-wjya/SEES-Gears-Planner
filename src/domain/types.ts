export type MemberId =
  | 'mc'
  | 'yukari'
  | 'junpei'
  | 'akihiko'
  | 'mitsuru'
  | 'aigis'
  | 'ken'
  | 'koromaru'
  | 'fuuka';

export type CompatibilityTag = 'human' | 'male' | 'female' | 'aigis' | 'koromaru';

export type EquipSlot = 'Weapon' | 'Armor' | 'Footwear' | 'Accessory';

export type GearSource =
  | 'Mayoido Antiques'
  | 'Tatsumi Police Station'
  | 'Equipped Baseline';

export type RestrictionTag =
  | 'All'
  | 'All Humans'
  | 'Male'
  | 'Female'
  | 'Aigis Only'
  | 'Koromaru Only';

export type ResourceCategory =
  | 'Gems & Materials'
  | 'Base Models'
  | 'Hearts & Valuables';

export type PlanStatus = 'Craft' | 'Maybe' | 'Skip' | 'Owned' | 'Equipped';

export type NavSection = 'roster' | 'armory' | 'tactics' | 'stock';

export interface MemberEquippedSlots {
  Weapon: string | null;
  Armor: string | null;
  Footwear: string | null;
  Accessory: string | null;
}

export interface SeesMember {
  id: MemberId;
  name: string;
  fullName: string;
  arcana: string;
  weaponType: string;
  level: number;
  tags: CompatibilityTag[];
  accentColor: string;
  isNavigator?: boolean;
  equipped: MemberEquippedSlots;
}

export interface ResourceItem {
  id: string;
  name: string;
  category: ResourceCategory;
  owned: number;
  buyCostYen?: number | null;
  sourceNote?: string | null;
}

export interface RecipeIngredient {
  resourceId: string;
  quantity: number;
}

export interface GearItem {
  id: string;
  name: string;
  slot: EquipSlot;
  source: GearSource;
  /** Explicit eligible member IDs for Weapons (Fuuka is always excluded by rule) */
  memberIds?: MemberId[];
  /** Restriction rule for Armor & Footwear */
  restriction?: RestrictionTag;
  /** Weapon stats */
  atk?: number | null;
  acc?: number | null;
  /** Armor stat */
  def?: number | null;
  /** Footwear stat */
  ev?: number | null;
  /** Passive effect text; null/undefined when blank or '-' */
  effect?: string | null;
  /** Tatsumi Police Station price in Yen */
  priceYen?: number | null;
  /** Mayoido Antiques base model resourceId */
  baseModelId?: string | null;
  /** Mayoido Antiques up to 4 additional recipe materials */
  recipe?: RecipeIngredient[];
  /** Global ownership flag */
  owned: boolean;
  /** Optional acquisition/unlock note */
  notes?: string | null;
}

/**
 * Per-(gearId, memberId) plan status map:
 * plans[gearId]?.[memberId] = PlanStatus
 */
export type PlanMap = Record<string, Partial<Record<MemberId, PlanStatus>>>;

export interface PlannerState {
  version: number;
  yen: number;
  members: SeesMember[];
  resources: ResourceItem[];
  gear: GearItem[];
  plans: PlanMap;
  /** Gear IDs whose crafting materials are explicitly reserved by the user */
  reservedGearIds: string[];
}

export interface StatComparison {
  memberId: MemberId;
  memberName: string;
  currentGear: GearItem | null;
  atkDelta: number | null;
  accDelta: number | null;
  defDelta: number | null;
  evDelta: number | null;
  currentEffect: string | null;
  candidateEffect: string | null;
  planStatus: PlanStatus | null;
  isEquipped: boolean;
}

export interface ResourceAccounting {
  resourceId: string;
  owned: number;
  planNeed: number;
  reserved: number;
  free: number;
  short: number;
}

export interface CraftCandidateSummary {
  gear: GearItem;
  memberIds: MemberId[];
  isReserved: boolean;
  fitsAlone: boolean;
  canCraftNow: boolean;
  requirements: RecipeIngredient[];
  missingFromFree: { resourceId: string; missing: number }[];
  missingFromOwned: { resourceId: string; missing: number }[];
}

export interface CraftabilitySolverResult {
  craftCandidates: CraftCandidateSummary[];
  maybeCandidates: { gear: GearItem; memberIds: MemberId[] }[];
  reservedCount: number;
  maxAdditionalCraftable: number;
  totalFitCount: number;
  totalCraftCandidates: number;
  optimalAdditionalGearIds: string[];
  accountingByResourceId: Record<string, ResourceAccounting>;
  shortageChips: {
    resource: ResourceItem;
    short: number;
    planNeed: number;
    owned: number;
    free: number;
    affectedGearIds: string[];
  }[];
  bottleneckResourceIds: string[];
}

export interface ToastMessage {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  title: string;
  detail?: string;
}
