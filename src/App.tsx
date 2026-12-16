import { useState } from 'react';
import { ArmoryView } from './components/ArmoryView';
import { DataTransferModal } from './components/DataTransferModal';
import { GearDetailDrawer } from './components/GearDetailDrawer';
import { GearFormModal } from './components/GearFormModal';
import { LayoutShell } from './components/LayoutShell';
import { ResourceFormModal } from './components/ResourceFormModal';
import { RosterView } from './components/RosterView';
import { StockView } from './components/StockView';
import { TacticsView } from './components/TacticsView';
import {
  EquipSlot,
  GearItem,
  GearSource,
  MemberId,
  NavSection,
  ResourceCategory,
  ResourceItem,
} from './domain/types';
import { usePlannerStore } from './state/usePlannerStore';

export default function App() {
  const {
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
  } = usePlannerStore();

  const [activeSection, setActiveSection] = useState<NavSection>('roster');
  const [inspectedGearId, setInspectedGearId] = useState<string | null>(null);

  // Cross-view drilldown states
  const [armoryPreset, setArmoryPreset] = useState<{
    member: MemberId | 'all';
    slot: EquipSlot | 'all';
    key: number;
  }>({ member: 'all', slot: 'all', key: 0 });
  const [highlightedResourceId, setHighlightedResourceId] = useState<string | null>(null);

  // Modals
  const [gearModalState, setGearModalState] = useState<{
    open: boolean;
    editingGear: GearItem | null;
    defaultSource: GearSource;
  }>({ open: false, editingGear: null, defaultSource: 'Mayoido Antiques' });

  const [resourceModalState, setResourceModalState] = useState<{
    open: boolean;
    editingResource: ResourceItem | null;
    defaultCategory: ResourceCategory;
  }>({ open: false, editingResource: null, defaultCategory: 'Gems & Materials' });

  const [dataModalOpen, setDataModalOpen] = useState(false);

  const inspectedGear = inspectedGearId
    ? state.gear.find((g) => g.id === inspectedGearId) ?? null
    : null;

  const handleJumpToArmory = (memberId?: MemberId, slot?: EquipSlot) => {
    setArmoryPreset((prev) => ({
      member: memberId ?? 'all',
      slot: slot ?? 'all',
      key: prev.key + 1,
    }));
    setActiveSection('armory');
  };

  const handleJumpToStock = (resourceId: string) => {
    setHighlightedResourceId(resourceId);
    setActiveSection('stock');
  };

  const handleSelectSection = (section: NavSection) => {
    if (section === 'armory') {
      setArmoryPreset((prev) => ({
        member: 'all',
        slot: 'all',
        key: prev.key + 1,
      }));
    }
    setActiveSection(section);
  };

  return (
    <LayoutShell
      activeSection={activeSection}
      onSelectSection={handleSelectSection}
      yen={state.yen}
      onChangeYen={setYen}
      solver={solver}
      onOpenDataModal={() => setDataModalOpen(true)}
      toasts={toasts}
      onDismissToast={dismissToast}
    >
      {activeSection === 'roster' && (
        <RosterView
          state={state}
          solver={solver}
          onUpdateLevel={updateMemberLevel}
          onEquipGear={equipGear}
          onUnequipSlot={unequipSlot}
          onInspectGear={(gearId) => setInspectedGearId(gearId)}
          onJumpToArmory={(memberId, slot) => handleJumpToArmory(memberId, slot)}
          onJumpToTactics={() => setActiveSection('tactics')}
        />
      )}

      {activeSection === 'armory' && (
        <ArmoryView
          key={armoryPreset.key}
          state={state}
          solver={solver}
          initialMemberFilter={armoryPreset.member}
          initialSlotFilter={armoryPreset.slot}
          onClearInitialFilters={() =>
            setArmoryPreset({ member: 'all', slot: 'all', key: armoryPreset.key })
          }
          onInspectGear={(gearId) => setInspectedGearId(gearId)}
          onOpenAddGear={(defaultSource) =>
            setGearModalState({
              open: true,
              editingGear: null,
              defaultSource,
            })
          }
        />
      )}

      {activeSection === 'tactics' && (
        <TacticsView
          state={state}
          solver={solver}
          onInspectGear={(gearId) => setInspectedGearId(gearId)}
          onToggleReserve={toggleReserve}
          onMarkCraftedAndOwned={markCraftedAndOwned}
          onPromoteMaybeToCraft={promoteMaybeToCraft}
          onRemoveMaybe={removeMaybePlan}
          onJumpToStock={handleJumpToStock}
          onJumpToArmory={() => handleJumpToArmory()}
        />
      )}

      {activeSection === 'stock' && (
        <StockView
          state={state}
          solver={solver}
          highlightedResourceId={highlightedResourceId}
          onClearHighlight={() => setHighlightedResourceId(null)}
          onAdjustOwned={adjustResourceOwned}
          onUpdateResource={updateResource}
          onOpenAddResource={(defaultCategory) =>
            setResourceModalState({
              open: true,
              editingResource: null,
              defaultCategory,
            })
          }
          onOpenEditResource={(resource) =>
            setResourceModalState({
              open: true,
              editingResource: resource,
              defaultCategory: resource.category,
            })
          }
          onDeleteResource={deleteResource}
        />
      )}

      {/* Slide-Over Inspection Drawer */}
      <GearDetailDrawer
        gear={inspectedGear}
        state={state}
        solver={solver}
        onClose={() => setInspectedGearId(null)}
        onEditGear={(gear) => {
          setInspectedGearId(null);
          setGearModalState({
            open: true,
            editingGear: gear,
            defaultSource: gear.source,
          });
        }}
        onDeleteGear={deleteGear}
        onUpdatePlanStatus={updatePlanStatus}
        onEquipGear={equipGear}
        onToggleOwned={toggleGearOwned}
        onToggleReserve={toggleReserve}
      />

      {/* Add / Edit Gear Modal */}
      <GearFormModal
        isOpen={gearModalState.open}
        editingGear={gearModalState.editingGear}
        defaultSource={gearModalState.defaultSource}
        members={state.members}
        resources={state.resources}
        onClose={() =>
          setGearModalState((prev) => ({ ...prev, open: false }))
        }
        onSaveGear={saveGear}
        onCreateResourceInline={createResource}
      />

      {/* Add / Edit Resource Modal */}
      <ResourceFormModal
        isOpen={resourceModalState.open}
        editingResource={resourceModalState.editingResource}
        defaultCategory={resourceModalState.defaultCategory}
        onClose={() =>
          setResourceModalState((prev) => ({ ...prev, open: false }))
        }
        onSave={(input) => {
          if (input.id) {
            updateResource(input.id, {
              name: input.name,
              category: input.category,
              owned: input.owned,
              buyCostYen: input.buyCostYen,
              sourceNote: input.sourceNote,
            });
          } else {
            createResource(input);
          }
        }}
      />

      {/* Backup / JSON Export-Import / Reset Modal */}
      <DataTransferModal
        isOpen={dataModalOpen}
        state={state}
        onClose={() => setDataModalOpen(false)}
        onImportJson={importJsonState}
        onResetSampleData={resetToSeed}
      />
    </LayoutShell>
  );
}
