import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Layers, Plus, CheckCircle2, X, Trash2, Edit3, AlertTriangle } from 'lucide-react';
import { Setup, Trade } from '../../types';
import { calculateSetupStats } from '../../utils/calculations';
import { generateUUID } from '../../utils/uuid';
import { ConfirmDeleteModal } from '../ConfirmDeleteModal';
import { containerVariants, itemVariants } from '../../utils/motionVariants';
import { PLAN_LIMITS } from '../../config/planLimits';
import { ProUpgradeInlineBanner } from '../ProLockOverlay';

interface SetupsViewProps {
  setups: Setup[];
  trades: Trade[];
  onAddSetup?: (setup: Setup) => void;
  onUpdateSetup?: (setup: Setup) => void;
  onDeleteSetup?: (id: string) => void;
  isPro?: boolean;
  onNavigateCheckout?: () => void;
}

export const SetupsView: React.FC<SetupsViewProps> = React.memo(({
  setups,
  trades,
  onAddSetup,
  onUpdateSetup,
  onDeleteSetup,
  isPro = false,
  onNavigateCheckout,
}) => {
  const stats = useMemo(() => calculateSetupStats(trades), [trades]);
  const maxSetups = isPro
    ? PLAN_LIMITS.pro.maxPlaybookSetups
    : PLAN_LIMITS.free.maxPlaybookSetups;
  const atSetupLimit = setups.length >= maxSetups;
  const [showLimitPrompt, setShowLimitPrompt] = useState(false);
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
    if (atSetupLimit) {
      setShowLimitPrompt(true);
      return;
    }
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
      if (atSetupLimit) {
        setShowLimitPrompt(true);
        setIsModalOpen(false);
        return;
      }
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
        data-tour-id="playbook-view"
        variants={itemVariants}
        className="flex flex-wrap items-center justify-between gap-3 pv-glass-card glass-card rounded-2xl p-4 sm:p-5"
      >
        <h2 className="text-lg sm:text-xl font-bold text-[#F8FAFC] flex items-center gap-2">
          <Layers className="w-5 h-5 text-[#8B989E]" /> Playbook Setups &amp; Execution Edge
        </h2>

        <div className="flex items-center gap-3 flex-shrink-0">
          {!isPro && (
            <span className="text-xs font-mono text-slate-600 dark:text-[#94a3b8]">
              {setups.length} / {maxSetups} setups
            </span>
          )}
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleOpenAddModal}
            className="pv-glass-btn pv-glass-btn-primary px-3.5 py-2 bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-[transform,opacity,background-color,border-color,color] flex-shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Setup
          </motion.button>
        </div>
      </motion.div>

      {!isPro && (atSetupLimit || showLimitPrompt) && (
        <ProUpgradeInlineBanner
          title={`Free plan includes ${maxSetups} Playbook setups (${setups.length} / ${maxSetups})`}
          description="Your existing setups remain editable and viewable. Upgrade to PipVault Pro ($6.99/mo) for unlimited playbook models."
          onUpgrade={onNavigateCheckout}
        />
      )}

      {/* Setup Cards Grid */}
      {setups.length === 0 ? (
        <motion.div
          variants={itemVariants}
          className="pv-glass-card glass-card rounded-2xl p-12 text-center space-y-3"
        >
          <h3 className="text-base font-bold text-[#F8FAFC]">No Playbook Setups Defined Yet</h3>
          <p className="text-xs text-[#8B989E] max-w-md mx-auto">
            Define your core trading setups (e.g. Liquidity Sweep, Fair Value Gap, Breakout) with rules to track their win rate performance.
          </p>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleOpenAddModal}
            className="pv-glass-btn pv-glass-btn-primary mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-bold text-xs transition-[transform,opacity,background-color,border-color,color] cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Create First Setup
          </motion.button>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {setups.map((setup, idx) => {
            const setupStat = stats.find((s) => s.name.toLowerCase() === setup.name.toLowerCase()) || {
              winRate: 0,
              avgR: 0,
              totalPnL: 0,
              totalTrades: 0,
            };

            return (
              <div
                key={setup.id}
                data-pv-reveal=""
                data-pv-reveal-stagger={idx % 4}
                className="pv-glass-card glass-card glass-card-interactive rounded-2xl p-6 space-y-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-[#F8FAFC]">{setup.name}</h3>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-lg bg-white/[0.025] text-[#F8FAFC] text-xs font-bold border border-white/[0.05] font-mono tabular-nums">
                        {setupStat.winRate}% Win Rate
                      </span>
                      <button
                        onClick={() => handleOpenEditModal(setup)}
                        className="pv-glass-icon p-1.5 text-[#8B989E] hover:text-[#F8FAFC] rounded-lg hover:bg-white/[0.05] transition-colors cursor-pointer"
                        title="Edit setup strategy"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {onDeleteSetup && (
                        <button
                          onClick={() => setSetupToDelete(setup)}
                          className="pv-glass-icon p-1.5 text-[#8B989E] hover:text-[#ef4444] rounded-lg hover:bg-white/[0.05] transition-colors cursor-pointer"
                          title="Delete setup model"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                <p className="text-xs text-[#8B989E] mt-2 leading-relaxed">{setup.description}</p>

                {/* Rules List */}
                <div className="mt-4 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#8B989E]">Execution Checklist</div>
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
              <div className="pt-4 border-t border-[rgba(255,255,255,0.05)] grid grid-cols-3 gap-2 text-center text-xs font-mono tabular-nums">
                <div className="p-2 bg-white/[0.025] rounded-xl border border-white/[0.05]">
                  <div className="text-[10px] text-[#8B989E] uppercase">Trades</div>
                  <div className="font-bold text-[#F8FAFC] mt-0.5">{setupStat.totalTrades}</div>
                </div>
                <div className="p-2 bg-white/[0.025] rounded-xl border border-white/[0.05]">
                  <div className="text-[10px] text-[#8B989E] uppercase">AVG RR</div>
                  <div className="font-bold text-[#F8FAFC] mt-0.5">+{setupStat.avgR}R</div>
                </div>
                <div className="p-2 bg-white/[0.025] rounded-xl border border-white/[0.05]">
                  <div className="text-[10px] text-[#8B989E] uppercase">Total P&L</div>
                  <div className={`font-bold mt-0.5 ${setupStat.totalPnL >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}>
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
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 glass-overlay z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              style={{ willChange: 'transform, opacity' }}
              className="pv-popup-surface pv-locked-frost rounded-2xl p-6 w-full max-w-lg space-y-4 text-slate-900 dark:text-[#F8FAFC]"
            >
              <div className="flex items-center justify-between border-b border-slate-900/[0.08] dark:border-white/[0.09] pb-4">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Layers className="w-5 h-5 text-slate-500 dark:text-[#9ca3af]" />
                  {editingSetup ? 'Edit Playbook Setup Model' : 'Create Playbook Setup Model'}
                </h3>
                <button
                  onClick={() => {
                    setIsModalOpen(false);
                    setEditingSetup(null);
                  }}
                  className="pv-glass-icon p-1 text-slate-600 dark:text-[#8B989E] hover:text-slate-950 dark:hover:text-[#F8FAFC] rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-slate-600 dark:text-[#9ca3af] font-semibold">Setup Model Name *</label>
                    {isDuplicateName && (
                      <span className="text-[10px] font-bold text-rose-600 dark:text-[#ef4444] uppercase tracking-wider">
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
                    className={`w-full rounded-xl p-3 text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-[#8B989E]/70 focus:outline-none transition-colors ${
                      isDuplicateName || nameError
                        ? 'bg-rose-500/10 border border-rose-500 focus:ring-1 focus:ring-rose-500'
                        : 'bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] focus:border-emerald-500/50'
                    }`}
                  />

                  {(isDuplicateName || nameError) && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-[#ef4444] text-[11px] flex items-start gap-2 mt-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-[#ef4444] shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold">
                          {isDuplicateName ? 'Setup Name Already In Use' : 'Invalid Setup Name'}
                        </div>
                        <div className="text-rose-700/90 dark:text-[#fca5a5] mt-0.5">
                          {nameError || `A setup named "${trimmedName}" already exists in your playbook. Please choose a unique name.`}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-[#8B989E] font-semibold mb-1">Strategy Description</label>
                  <textarea
                    rows={3}
                    placeholder="Describe the mechanics, timeframe, and session context for this model..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl p-3 text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-500 dark:placeholder:text-[#8B989E]/70 focus:outline-none focus:border-emerald-500/50 resize-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-slate-600 dark:text-[#8B989E] font-semibold">Execution Checklist / Rules</label>
                    <button
                      type="button"
                      onClick={handleAddRuleField}
                      className="text-slate-900 dark:text-[#F8FAFC] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Rule
                    </button>
                  </div>

                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {rules.map((rule, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="text-slate-500 dark:text-[#8B989E] font-mono w-4">{idx + 1}.</span>
                        <input
                          type="text"
                          placeholder={`Rule ${idx + 1} (e.g. Asian High/Low swept)`}
                          value={rule}
                          onChange={(e) => handleRuleChange(idx, e.target.value)}
                          className="flex-1 bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl p-2.5 text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-500 dark:placeholder:text-[#8B989E]/70 focus:outline-none focus:border-emerald-500/50"
                        />
                        {rules.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRuleField(idx)}
                            className="p-2 text-slate-500 dark:text-[#8B989E] hover:text-rose-600 dark:hover:text-[#ef4444] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-900/[0.08] dark:border-white/[0.08] flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsModalOpen(false);
                      setEditingSetup(null);
                    }}
                    className="pv-glass-btn px-4 py-2 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] text-slate-700 dark:text-[#F8FAFC] font-semibold hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.07] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.95 }}
                    type="submit"
                    className="pv-glass-btn pv-glass-btn-primary px-5 py-2 rounded-xl btn-primary-obsidian font-semibold shadow-sm cursor-pointer"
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
});


