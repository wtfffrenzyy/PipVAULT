import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Layers, Plus, CheckCircle2, X, Trash2, Edit3, AlertTriangle } from 'lucide-react';
import { Setup, Trade } from '../../types';
import { calculateSetupStats } from '../../utils/calculations';
import { generateUUID } from '../../utils/uuid';
import { ConfirmDeleteModal } from '../ConfirmDeleteModal';
import { containerVariants, itemVariants } from '../../utils/motionVariants';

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
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-[#f5f5f5]"
    >
      {/* Header Banner - Standalone Header */}
      <motion.div
        variants={itemVariants}
        className="flex items-center justify-between glass-card rounded-2xl p-4 sm:p-5 shadow-xl"
      >
        <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
          <Layers className="w-5 h-5 text-[#9ca3af]" /> Playbook Setups & Execution Edge
        </h2>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
          onClick={handleOpenAddModal}
          className="px-3.5 py-2 bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all flex-shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Setup
        </motion.button>
      </motion.div>

      {/* Setup Cards Grid */}
      {setups.length === 0 ? (
        <motion.div
          variants={itemVariants}
          className="glass-card rounded-2xl p-12 text-center space-y-3 shadow-xl"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-[#9ca3af] flex items-center justify-center mx-auto">
            <Layers className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-white">No Playbook Setups Defined Yet</h3>
          <p className="text-xs text-[#9ca3af] max-w-md mx-auto">
            Define your core trading setups (e.g. Liquidity Sweep, Fair Value Gap, Breakout) with rules to track their win rate performance.
          </p>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleOpenAddModal}
            className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-bold text-xs transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Create First Setup
          </motion.button>
        </motion.div>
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
              <motion.div
                key={setup.id}
                variants={itemVariants}
                whileHover={{ scale: 1.01 }}
                className="glass-card rounded-2xl p-6 space-y-4 shadow-xl flex flex-col justify-between hover:border-[rgba(255,255,255,0.18)] transition-all"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-white">{setup.name}</h3>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-lg bg-[#1f1f23]/80 text-[#f5f5f5] text-xs font-bold border border-[rgba(255,255,255,0.08)] font-mono">
                        {setupStat.winRate}% Win Rate
                      </span>
                      <button
                        onClick={() => handleOpenEditModal(setup)}
                        className="p-1.5 text-[#9ca3af] hover:text-white rounded-lg hover:bg-[#1f1f23] transition-colors cursor-pointer"
                        title="Edit setup strategy"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {onDeleteSetup && (
                        <button
                          onClick={() => setSetupToDelete(setup)}
                          className="p-1.5 text-[#9ca3af] hover:text-[#ef4444] rounded-lg hover:bg-[#1f1f23] transition-colors cursor-pointer"
                          title="Delete setup model"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                <p className="text-xs text-[#9ca3af] mt-2 leading-relaxed">{setup.description}</p>

                {/* Rules List */}
                <div className="mt-4 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#8b8b93]">Execution Checklist</div>
                  <ul className="space-y-1.5 text-xs text-[#d1d5db]">
                    {setup.rules.map((rule, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#22c55e] flex-shrink-0 mt-0.5" />
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Performance Stats */}
              <div className="pt-4 border-t border-[rgba(255,255,255,0.08)] grid grid-cols-3 gap-2 text-center text-xs font-mono">
                <div className="p-2 bg-[#1f1f23]/70 rounded-xl border border-[rgba(255,255,255,0.04)]">
                  <div className="text-[10px] text-[#8b8b93] uppercase">Trades</div>
                  <div className="font-bold text-white mt-0.5">{setupStat.totalTrades}</div>
                </div>
                <div className="p-2 bg-[#1f1f23]/70 rounded-xl border border-[rgba(255,255,255,0.04)]">
                  <div className="text-[10px] text-[#8b8b93] uppercase">AVG RR</div>
                  <div className="font-bold text-[#f5f5f5] mt-0.5">+{setupStat.avgR}R</div>
                </div>
                <div className="p-2 bg-[#1f1f23]/70 rounded-xl border border-[rgba(255,255,255,0.04)]">
                  <div className="text-[10px] text-[#8b8b93] uppercase">Total P&L</div>
                  <div className={`font-bold mt-0.5 ${setupStat.totalPnL >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}>
                    {setupStat.totalPnL >= 0 ? `+${setupStat.totalPnL}` : `-${Math.abs(setupStat.totalPnL)}`}
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
      )}

      {/* Add / Edit Setup Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className="glass-card rounded-2xl p-6 w-full max-w-lg space-y-4 shadow-2xl text-[#f5f5f5]"
            >
              <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.08)] pb-4">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Layers className="w-5 h-5 text-[#9ca3af]" />
                  {editingSetup ? 'Edit Playbook Setup Model' : 'Create Playbook Setup Model'}
                </h3>
                <button
                  onClick={() => {
                    setIsModalOpen(false);
                    setEditingSetup(null);
                  }}
                  className="p-1 text-[#9ca3af] hover:text-white rounded-lg hover:bg-[#1f1f23] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[#9ca3af] font-semibold">Setup Model Name *</label>
                    {isDuplicateName && (
                      <span className="text-[10px] font-bold text-[#ef4444] uppercase tracking-wider">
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
                    className={`w-full rounded-xl p-3 text-white focus:outline-none transition-colors ${
                      isDuplicateName || nameError
                        ? 'bg-[rgba(239,68,68,0.1)] border border-[#ef4444] focus:ring-1 focus:ring-[#ef4444]'
                        : 'bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] focus:border-[rgba(255,255,255,0.2)]'
                    }`}
                  />

                  {(isDuplicateName || nameError) && (
                    <div className="p-2.5 rounded-xl bg-[rgba(239,68,68,0.1)] border border-[rgba(239,68,68,0.3)] text-[#ef4444] text-[11px] flex items-start gap-2 mt-2">
                      <AlertTriangle className="w-4 h-4 text-[#ef4444] shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold">
                          {isDuplicateName ? 'Setup Name Already In Use' : 'Invalid Setup Name'}
                        </div>
                        <div className="text-[#fca5a5] mt-0.5">
                          {nameError || `A setup named "${trimmedName}" already exists in your playbook. Please choose a unique name.`}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[#9ca3af] font-semibold mb-1">Strategy Description</label>
                  <textarea
                    rows={3}
                    placeholder="Describe the mechanics, timeframe, and session context for this model..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl p-3 text-white placeholder-[#6b7280] focus:outline-none focus:border-[rgba(255,255,255,0.2)] resize-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-[#9ca3af] font-semibold">Execution Checklist / Rules</label>
                    <button
                      type="button"
                      onClick={handleAddRuleField}
                      className="text-[#f5f5f5] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Rule
                    </button>
                  </div>

                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {rules.map((rule, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="text-[#8b8b93] font-mono w-4">{idx + 1}.</span>
                        <input
                          type="text"
                          placeholder={`Rule ${idx + 1} (e.g. Asian High/Low swept)`}
                          value={rule}
                          onChange={(e) => handleRuleChange(idx, e.target.value)}
                          className="flex-1 bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl p-2.5 text-white placeholder-[#6b7280] focus:outline-none focus:border-[rgba(255,255,255,0.2)]"
                        />
                        {rules.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRuleField(idx)}
                            className="p-2 text-[#9ca3af] hover:text-[#ef4444] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-[rgba(255,255,255,0.08)] flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsModalOpen(false);
                      setEditingSetup(null);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-[#f5f5f5] font-semibold hover:border-[rgba(255,255,255,0.15)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.95 }}
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-semibold shadow-sm cursor-pointer"
                  >
                    {editingSetup ? 'Save Changes' : 'Save Setup'}
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
    </motion.div>
  );
};


