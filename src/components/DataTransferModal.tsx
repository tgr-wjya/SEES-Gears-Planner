import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import {
  buildPlannerCsvExport,
  CsvExportMode,
} from '../domain/csvExport';
import { serializePlannerState } from '../domain/plannerLogic';
import { CraftabilitySolverResult, PlannerState } from '../domain/types';

interface DataTransferModalProps {
  isOpen: boolean;
  state: PlannerState;
  solver: CraftabilitySolverResult;
  initialExportMode?: CsvExportMode;
  onClose: () => void;
  onImportJson: (rawJson: string) => { ok: boolean; error?: string };
  onResetSampleData: () => void;
}

const EXPORT_MODES: {
  id: CsvExportMode;
  label: string;
  description: string;
}[] = [
  {
    id: 'priority-brief',
    label: 'Priority Brief',
    description:
      'Compact 1-file brief: Yen budget, SEES current roster detail, planned Craft & Maybe gear with stat deltas + compressed recipes, and active/owned stock with where to get materials.',
  },
  {
    id: 'roster-detail',
    label: 'Roster Detail',
    description:
      'Pure 9-row flat CSV of your current SEES situation: levels, Arcana, equipped gear, ATK/ACC/DEF/EV, active passives, and planned Craft/Maybe upgrades per member.',
  },
  {
    id: 'stock-ledger',
    label: 'Stock Ledger',
    description:
      'Pure single-header flat CSV table of material stock, plan needs, shortages, buying costs, and acquisition sources for Excel or Google Sheets.',
  },
  {
    id: 'full-catalog',
    label: 'Full Catalog',
    description:
      'Includes SEES current roster detail plus all unowned Mayoido & Police shop options and active stock so an advisor can also suggest unplanned upgrades.',
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export const DataTransferModal: React.FC<DataTransferModalProps> = ({
  isOpen,
  state,
  solver,
  initialExportMode = 'priority-brief',
  onClose,
  onImportJson,
  onResetSampleData,
}) => {
  const [exportMode, setExportMode] = useState<CsvExportMode>(initialExportMode);
  const [includeUnusedZeroStock, setIncludeUnusedZeroStock] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedCsv, setCopiedCsv] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setExportMode(initialExportMode);
    setIncludeUnusedZeroStock(false);
    setImportError(null);
    setConfirmReset(false);
    setCopiedCsv(false);
  }, [isOpen, initialExportMode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const csvResult = useMemo(
    () =>
      buildPlannerCsvExport(
        state,
        { mode: exportMode, includeUnusedZeroStock },
        solver
      ),
    [state, solver, exportMode, includeUnusedZeroStock]
  );

  if (!isOpen) return null;

  const activeModeMeta =
    EXPORT_MODES.find((m) => m.id === exportMode) ?? EXPORT_MODES[0];

  const handleDownloadCsv = () => {
    // Prepend UTF-8 BOM so Excel renders special characters cleanly
    const blob = new Blob([`\uFEFF${csvResult.csv}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = csvResult.filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handleCopyCsv = async () => {
    try {
      await navigator.clipboard.writeText(csvResult.csv);
      setCopiedCsv(true);
      window.setTimeout(() => setCopiedCsv(false), 2000);
    } catch {
      // Clipboard may be blocked in restricted iframes
    }
  };

  const handleDownloadJsonBackup = () => {
    const json = serializePlannerState(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `sees-gear-planner-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setImportText(content);
      setImportError(null);
    };
    reader.readAsText(file);
  };

  const handleApplyImport = () => {
    if (!importText.trim()) {
      setImportError('Paste JSON or load a .json backup file first.');
      return;
    }
    const res = onImportJson(importText);
    if (!res.ok) {
      setImportError(res.error ?? 'Invalid JSON format.');
      return;
    }
    setImportText('');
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
        aria-labelledby="data-transfer-title"
        className="w-full max-w-2xl bg-[#09152B] border border-[#00D8FF]/70 p3r-clip-corner shadow-2xl max-h-[90vh] flex flex-col p3r-reveal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 bg-[#0C1D3A] border-b border-[#1A3564]">
          <div>
            <p className="font-display text-xs font-bold uppercase tracking-[0.18em] text-[#00D8FF]">
              Compact CSV Export &amp; Backup
            </p>
            <h2
              id="data-transfer-title"
              className="font-display text-2xl font-extrabold uppercase tracking-wide text-white"
            >
              Export CSV / Manage Data
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="p-1.5 text-[#8FB3D9] hover:text-white hover:bg-[#142B54] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Primary CSV Export Section */}
          <section className="space-y-3.5" aria-label="CSV export configuration">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#00D8FF]" aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                  Export Compact CSV
                </h3>
              </div>
              <div
                data-testid="csv-export-stats"
                className="font-mono text-[11px] tabular-nums text-[#8FB3D9]"
              >
                <span className="text-[#00D8FF] font-bold">{csvResult.rowCount} rows</span>
                {csvResult.memberCount > 0 && ` · ${csvResult.memberCount} members`}
                {csvResult.gearCount > 0 && ` · ${csvResult.gearCount} gear`}
                {csvResult.materialCount > 0 && ` · ${csvResult.materialCount} materials`}
                {` · ${formatBytes(csvResult.byteSize)}`}
              </div>
            </div>

            {/* Mode Selector */}
            <div
              role="group"
              aria-label="CSV export preset"
              className="grid grid-cols-2 sm:grid-cols-4 gap-2"
            >
              {EXPORT_MODES.map((m) => {
                const active = exportMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setExportMode(m.id);
                      setCopiedCsv(false);
                    }}
                    className={`px-3 py-2 text-center border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#15429E] border-[#00D8FF] text-white'
                        : 'bg-[#061022] border-[#1A3564] text-[#8FB3D9] hover:text-white hover:border-[#29B6F6]/70'
                    }`}
                  >
                    <div className="text-xs font-bold uppercase tracking-wider">
                      {m.label}
                    </div>
                  </button>
                );
              })}
            </div>

            <p className="text-xs text-[#8FB3D9] leading-relaxed">
              {activeModeMeta.description}
            </p>

            {/* Compact Zero-Stock Filter (hidden for Roster Detail) */}
            {exportMode !== 'roster-detail' && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#061022] border border-[#183160] px-3 py-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-white cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeUnusedZeroStock}
                    onChange={(e) => {
                      setIncludeUnusedZeroStock(e.target.checked);
                      setCopiedCsv(false);
                    }}
                    className="w-4 h-4 accent-[#00D8FF]"
                  />
                  <span>Include unused 0-stock materials</span>
                </label>
                {!includeUnusedZeroStock && csvResult.omittedZeroStockCount > 0 && (
                  <span className="font-mono text-[11px] text-[#6B8FBC]">
                    Hiding {csvResult.omittedZeroStockCount} unused 0-stock rows
                  </span>
                )}
              </div>
            )}

            {exportMode === 'priority-brief' && csvResult.gearCount === 0 && (
              <div className="bg-[#F59E0B]/10 border border-[#F59E0B]/50 px-3 py-2 text-xs text-[#FCD34D]">
                No gear is marked Craft or Maybe yet. Switch to{' '}
                <button
                  type="button"
                  onClick={() => setExportMode('full-catalog')}
                  className="underline font-bold hover:text-white"
                >
                  Full Catalog
                </button>{' '}
                to include all unowned Mayoido &amp; Police shop options.
              </div>
            )}

            {/* Live Compact CSV Preview */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#6B8FBC]">
                <span className="font-semibold uppercase tracking-wider">
                  Live CSV Preview
                </span>
                <span className="font-mono">{csvResult.filename}</span>
              </div>
              <textarea
                readOnly
                rows={7}
                value={csvResult.csv}
                aria-label="CSV export preview"
                className="w-full bg-[#050B18] border border-[#1D3A6E] p-3 font-mono text-[11px] leading-relaxed text-[#DCEBFF] whitespace-pre overflow-x-auto focus:border-[#00D8FF]"
              />
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#00D8FF] text-[#050B18] hover:bg-[#5BE6FF] transition-colors"
              >
                <Download className="w-4 h-4" />
                Download CSV
              </button>
              <button
                type="button"
                onClick={handleCopyCsv}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider border border-[#244A8E] text-white hover:border-[#00D8FF] transition-colors"
              >
                {copiedCsv ? (
                  <Check className="w-4 h-4 text-[#10B981]" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                {copiedCsv ? 'Copied CSV' : 'Copy CSV'}
              </button>
            </div>
          </section>

          {/* Restore / Backup JSON Section */}
          <section className="space-y-2.5 border-t border-[#162C56] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Restore Full Backup (JSON)
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadJsonBackup}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold border border-[#1E3B72] text-[#8FB3D9] hover:text-white hover:border-[#00D8FF] transition-colors"
                >
                  <Download className="w-3 h-3" />
                  Save .json Backup
                </button>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#244A8E] text-[#00D8FF] hover:border-[#00D8FF] cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Load .json File</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileUpload}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {importError && (
              <div
                role="alert"
                className="bg-[#F43F5E]/15 border border-[#F43F5E] px-3 py-2 text-xs font-semibold text-[#FDA4AF]"
              >
                {importError}
              </div>
            )}

            <textarea
              rows={4}
              value={importText}
              onChange={(e) => {
                setImportText(e.target.value);
                setImportError(null);
              }}
              placeholder="Paste a saved SEES Gear Planner JSON backup here to restore..."
              aria-label="Paste JSON backup payload"
              className="w-full bg-[#050B18] border border-[#1D3A6E] p-3 font-mono text-xs text-white placeholder-[#5B7BA8] focus:border-[#00D8FF]"
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleApplyImport}
                className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#15429E] border border-[#00D8FF] text-white hover:bg-[#1E54C2] transition-colors"
              >
                Import &amp; Replace Data
              </button>
            </div>
          </section>

          {/* Reset Sample Data */}
          <section className="border-t border-[#162C56] pt-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Reset to Starter Dataset
              </h3>
              <p className="text-xs text-[#8FB3D9] mt-0.5">
                Restores default Persona 3 Reload sample roster, catalog, craft plan, and stock.
              </p>
            </div>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold uppercase tracking-wider border border-[#F43F5E]/50 text-[#FDA4AF] hover:bg-[#F43F5E]/15 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Sample Data
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1.5 text-xs font-semibold text-[#8FB3D9] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetSampleData();
                    onClose();
                  }}
                  className="px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider bg-[#F43F5E] text-white hover:bg-[#FB7185] transition-colors"
                >
                  Confirm Reset
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

