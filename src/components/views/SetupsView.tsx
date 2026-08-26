import React, { useState } from 'react';
import { Layers, Plus, CheckCircle2, X, Trash2, Edit3, AlertTriangle } from 'lucide-react';
import { Setup, Trade } from '../../types';
import { calculateSetupStats } from '../../utils/calculations';
import { generateUUID } from '../../utils/uuid';
import { ConfirmDeleteModal } from '../ConfirmDeleteModal';

interface SetupsViewProps {
  setups: Setup[];
  trades: Trade[];
  onAddSetup?: (setup: Setup) => void;
  onUpdateSetup?: (setup: Setup) => void;
  onDeleteSetup?: (id: string) => void;
}

export const SetupsView: React.FC<SetupsViewProps> = ({
  setups,
  trades,
  onAddSetup,
  onUpdateSetup,
  onDeleteSetup,
}) => {
  const stats = calculateSetupStats(trades);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSetup, setEditingSetup] = useState<Setup | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState<string[]>(['']);
  const [setupToDelete, setSetupToDelete] = useState<Setup | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const trimmedName = name.trim();
  const isDuplicateName = trimmedName !== '' && setups.some((s) => {
    if (editingSetup && s.id === editingSetup.id) return false;
    return s.name.trim().toLowerCase() === trimmedName.toLowerCase();
  });

  const handleOpenAddModal = () => {
    setEditingSetup(null);
    setName('');
    setDescription('');
    setRules(['']);
    setNameError(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (setup: Setup) => {
    setEditingSetup(setup);
    setName(setup.name);
    setDescription(setup.description || '');
    setRules(setup.rules && setup.rules.length > 0 ? [...setup.rules] : ['']);
    setNameError(null);
    setIsModalOpen(true);
  };

  const handleAddRuleField = () => {
    setRules([...rules, '']);
  };

  const handleRuleChange = (index: number, value: string) => {
    const updated = [...rules];
    updated[index] = value;
    setRules(updated);
  };

  const handleRemoveRuleField = (index: number) => {
    setRules(rules.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedName) {
      setNameError('Please enter a setup name.');
      return;
    }

    if (isDuplicateName) {
      setNameError(`A setup named "${trimmedName}" already exists. Please choose a different name.`);
      return;
    }

    setNameError(null);
    const filteredRules = rules.filter((r) => r.trim().length > 0);
    const resolvedRules = filteredRules.length > 0 ? filteredRules : ['Confirm high timeframe bias', 'Look for entry confluence'];

    if (editingSetup) {
      const updatedSetup: Setup = {
        ...editingSetup,
        name: trimmedName,
        description: description.trim() || 'Custom trading playbook setup model.',
        rules: resolvedRules,
      };

      if (onUpdateSetup) {
        onUpdateSetup(updatedSetup);
      } else if (onAddSetup) {
        onAddSetup(updatedSetup);
      }
    } else {
      const newSetup: Setup = {
        id: generateUUID(),
        name: trimmedName,
        description: description.trim() || 'Custom trading playbook setup model.',
        rules: resolvedRules,
      };

      if (onAddSetup) {
        onAddSetup(newSetup);
      }
    }

    // Reset and close
    setName('');
    setDescription('');
    setRules(['']);
    setEditingSetup(null);
    setIsModalOpen(false);
  };

  return (
    <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-slate-800 dark:text-slate-200">
      {/* Header Banner - Standalone Header */}
      <div className="flex items-center justify-between bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-5 shadow-xl">
        <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
          <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Playbook Setups & Execution Edge
        </h2>

        <button
          onClick={handleOpenAddModal}
          className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-lg shadow-indigo-600/20 transition-all flex-shrink-0"
        >
          <Plus className="w-4 h-4" /> Add Setup
        </button>
      </div>

      {/* Setup Cards Grid */}
      {setups.length === 0 ? (
        <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-12 text-center space-y-3 shadow-xl">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
            <Layers className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">No Playbook Setups Defined Yet</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Define your core trading setups (e.g. Liquidity Sweep, Fair Value Gap, Breakout) with rules to track their win rate performance.
          </p>
          <button
            onClick={handleOpenAddModal}
            className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-all"
          >
            <Plus className="w-4 h-4" /> Create First Setup
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {setups.map((setup) => {
            const setupStat = stats.find((s) => s.name.toLowerCase() === setup.name.toLowerCase()) || {
              winRate: 0,
              avgR: 0,
              totalPnL: 0,
              totalTrades: 0,
            };

            return (
              <div key={setup.id} className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-6 space-y-4 shadow-xl flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{setup.name}</h3>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-xs font-bold border border-indigo-200 dark:border-indigo-500/20 font-mono">
                        {setupStat.winRate}% Win Rate
                      </span>
                      <button
                        onClick={() => handleOpenEditModal(setup)}
                        className="p-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors"
                        title="Edit setup strategy"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {onDeleteSetup && (
                        <button
                          onClick={() => setSetupToDelete(setup)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                          title="Delete setup model"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">{setup.description}</p>

                {/* Rules List */}
                <div className="mt-4 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Execution Checklist</div>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                    {setup.rules.map((rule, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Performance Stats */}
              <div className="pt-4 border-t border-slate-200 dark:border-[#232a3c] grid grid-cols-3 gap-2 text-center text-xs font-mono">
                <div className="p-2 bg-slate-50 dark:bg-[#181d2a] rounded-xl">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase">Trades</div>
                  <div className="font-bold text-slate-900 dark:text-white mt-0.5">{setupStat.totalTrades}</div>
                </div>
                <div className="p-2 bg-slate-50 dark:bg-[#181d2a] rounded-xl">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase">AVG RR</div>
                  <div className="font-bold text-cyan-600 dark:text-cyan-400 mt-0.5">+{setupStat.avgR}R</div>
                </div>
                <div className="p-2 bg-slate-50 dark:bg-[#181d2a] rounded-xl">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase">Total P&L</div>
                  <div className={`font-bold mt-0.5 ${setupStat.totalPnL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {setupStat.totalPnL >= 0 ? `+${setupStat.totalPnL}` : `-${Math.abs(setupStat.totalPnL)}`}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Add / Edit Setup Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-6 w-full max-w-lg space-y-4 shadow-2xl text-slate-800 dark:text-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#232a3c] pb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                {editingSetup ? 'Edit Playbook Setup Model' : 'Create Playbook Setup Model'}
              </h3>
              <button
                onClick={() => {
                  setIsModalOpen(false);
                  setEditingSetup(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-[#1a202c]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold">Setup Model Name *</label>
                  {isDuplicateName && (
                    <span className="text-[10px] font-bold text-rose-500 uppercase tracking-wider">
                      Already Exists
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  required
                  placeholder="e.g. Liquidity Sweep + FVG, Judas Swing"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                  className={`w-full rounded-xl p-3 text-slate-900 dark:text-white focus:outline-none transition-colors ${
                    isDuplicateName || nameError
                      ? 'bg-rose-50/40 dark:bg-rose-950/20 border border-rose-400 dark:border-rose-600 focus:ring-1 focus:ring-rose-500'
                      : 'bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] focus:border-indigo-500'
                  }`}
                />

                {(isDuplicateName || nameError) && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-[11px] flex items-start gap-2 mt-2">
                    <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold">
                        {isDuplicateName ? 'Setup Name Already In Use' : 'Invalid Setup Name'}
                      </div>
                      <div className="text-rose-600 dark:text-rose-300/90 mt-0.5">
                        {nameError || `A setup named "${trimmedName}" already exists in your playbook. Please choose a unique name.`}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Strategy Description</label>
                <textarea
                  rows={3}
                  placeholder="Describe the mechanics, timeframe, and session context for this model..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl p-3 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-slate-600 dark:text-slate-400 font-semibold">Execution Checklist / Rules</label>
                  <button
                    type="button"
                    onClick={handleAddRuleField}
                    className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Rule
                  </button>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {rules.map((rule, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-slate-400 font-mono w-4">{idx + 1}.</span>
                      <input
                        type="text"
                        placeholder={`Rule ${idx + 1} (e.g. Asian High/Low swept)`}
                        value={rule}
                        onChange={(e) => handleRuleChange(idx, e.target.value)}
                        className="flex-1 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl p-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                      />
                      {rules.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRuleField(idx)}
                          className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-[#232a3c] flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    setEditingSetup(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] text-slate-700 dark:text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-md shadow-indigo-600/20"
                >
                  {editingSetup ? 'Save Changes' : 'Save Setup'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Setup Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={!!setupToDelete}
        title="Delete Playbook Setup"
        itemName={setupToDelete?.name}
        description={
          setupToDelete
            ? `Are you sure you want to delete the setup model "${setupToDelete.name}" from your trading playbook? Existing trades tagged with this setup will keep their historical record.`
            : ''
        }
        confirmText="Delete Setup"
        onConfirm={() => {
          if (setupToDelete && onDeleteSetup) {
            onDeleteSetup(setupToDelete.id);
            setSetupToDelete(null);
          }
        }}
        onCancel={() => setSetupToDelete(null)}
      />
    </div>
  );
};


