import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, RotateCcw, Upload, X } from 'lucide-react';
import { serializePlannerState } from '../domain/plannerLogic';
import { PlannerState } from '../domain/types';

interface DataTransferModalProps {
  isOpen: boolean;
  state: PlannerState;
  onClose: () => void;
  onImportJson: (rawJson: string) => { ok: boolean; error?: string };
  onResetSampleData: () => void;
}

export const DataTransferModal: React.FC<DataTransferModalProps> = ({
  isOpen,
  state,
  onClose,
  onImportJson,
  onResetSampleData,
}) => {
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setImportError(null);
    setConfirmReset(false);
    setCopied(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleDownloadJson = () => {
    const json = serializePlannerState(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `sees-gear-planner-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(serializePlannerState(state));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be blocked in restricted iframes
    }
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
        className="w-full max-w-xl bg-[#09152B] border border-[#00D8FF]/70 p3r-clip-corner shadow-2xl max-h-[90vh] flex flex-col p3r-reveal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 bg-[#0C1D3A] border-b border-[#1A3564]">
          <div>
            <p className="font-display text-xs font-bold uppercase tracking-[0.18em] text-[#00D8FF]">
              Backup &amp; Restore
            </p>
            <h2
              id="data-transfer-title"
              className="font-display text-2xl font-extrabold uppercase tracking-wide text-white"
            >
              Export / Import JSON Data
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup modal"
            className="p-1.5 text-[#8FB3D9] hover:text-white hover:bg-[#142B54] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Export Section */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Export Current Planner State
            </h3>
            <p className="text-xs text-[#8FB3D9]">
              Downloads your full SEES roster, Armory catalog, upgrade plan, reservations, Yen budget, and inventory as a portable JSON file.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#00D8FF] text-[#050B18] hover:bg-[#5BE6FF] transition-colors"
              >
                <Download className="w-4 h-4" />
                Download JSON
              </button>
              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider border border-[#244A8E] text-white hover:border-[#00D8FF] transition-colors"
              >
                {copied ? <Check className="w-4 h-4 text-[#10B981]" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied JSON' : 'Copy JSON'}
              </button>
            </div>
          </section>

          {/* Import Section */}
          <section className="space-y-2.5 border-t border-[#162C56] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Import JSON Backup
              </h3>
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

            {importError && (
              <div
                role="alert"
                className="bg-[#F43F5E]/15 border border-[#F43F5E] px-3 py-2 text-xs font-semibold text-[#FDA4AF]"
              >
                {importError}
              </div>
            )}

            <textarea
              rows={5}
              value={importText}
              onChange={(e) => {
                setImportText(e.target.value);
                setImportError(null);
              }}
              placeholder="Paste exported SEES Gear Planner JSON here..."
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
