import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Target, Plus, CheckCircle2, Circle, Trash2, X, Calendar, Flag } from 'lucide-react';
import { Goal, GoalCategory } from '../../types';
import { generateUUID } from '../../utils/uuid';
import { containerVariants, itemVariants } from '../../utils/motionVariants';
import { sanitizeDecimalInput, parseDecimalOrNull } from '../../utils/decimalInput';
import { formatLocalDateStr } from '../../utils/localDate';

interface GoalsViewProps {
  goals: Goal[];
  onAddGoal: (goal) => void;
  onToggleGoal: (id: string) => void;
  onDeleteGoal: (id: string) => void;
}

export const GoalsView: React.FC<GoalsViewProps> = React.memo(({
  goals,
  onAddGoal,
  onToggleGoal,
  onDeleteGoal,
}) => {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GoalCategory>('PnL');
  const [targetValue, setTargetValue] = useState<number | string>(5000);
  const [currentValue, setCurrentValue] = useState<number | string>(0);
  const [unit, setUnit] = useState('$');
  const [deadline, setDeadline] = useState(
    formatLocalDateStr(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000))
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const parsedTarget = parseDecimalOrNull(targetValue);
    const parsedCurrent = parseDecimalOrNull(currentValue);
    const validTarget = parsedTarget === null ? 0 : parsedTarget;
    const validCurrent = parsedCurrent === null ? 0 : parsedCurrent;

    const newGoal: Goal = {
      id: `goal_${generateUUID()}`,
      title: title.trim(),
      category,
      targetValue: validTarget,
      currentValue: validCurrent,
      unit: unit.trim() || '$',
      deadline,
      completed: validCurrent >= validTarget,
    };

    onAddGoal(newGoal);
    setTitle('');
    setCurrentValue(0);
    setIsAddModalOpen(false);
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="pv-goals-root p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-[#f5f5f5]"
    >
      {/* Header Banner - Standalone Header */}
      <motion.div
        variants={itemVariants}
        className="pv-glass-card glass-card rounded-2xl p-4 sm:p-5 flex items-center justify-between"
      >
        <h2 className="text-lg sm:text-xl font-bold text-[#F8FAFC] flex items-center gap-2">
          <Target className="w-5 h-5 text-[#8B989E]" /> Monthly Discipline & Profit Goals
        </h2>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => setIsAddModalOpen(true)}
          className="pv-glass-btn pv-glass-btn-primary px-4 py-2 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-bold text-xs shadow-sm transition-[transform,opacity,background-color,border-color,color] flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Goal
        </motion.button>
      </motion.div>

      {/* Goals List */}
      <motion.div variants={itemVariants} className="space-y-3">
        {goals.length === 0 ? (
          <div className="pv-glass-card glass-card rounded-2xl p-12 text-center space-y-3">
            <h3 className="text-base font-bold text-[#F8FAFC]">No Trading Goals Set Yet</h3>
            <p className="text-xs text-[#8B989E] max-w-md mx-auto">
              Set target profit targets, win rate benchmarks, or risk discipline rules to keep your trading accountable.
            </p>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setIsAddModalOpen(true)}
              className="pv-glass-btn pv-glass-btn-primary mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-bold text-xs transition-[transform,opacity,background-color,border-color,color] cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Create First Goal
            </motion.button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {goals.map((goal) => {
              const progressPct = goal.targetValue > 0
                ? Math.min(100, Math.max(0, (goal.currentValue / goal.targetValue) * 100))
                : goal.completed ? 100 : 0;

              return (
                <motion.div
                  key={goal.id}
                  className={`pv-glass-card glass-card glass-card-interactive rounded-2xl p-5 space-y-4 ${
                    goal.completed
                      ? 'border-emerald-500/30'
                      : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <button
                        onClick={() => onToggleGoal(goal.id)}
                        className="text-[#8B989E] hover:text-[#F8FAFC] transition-colors cursor-pointer"
                        title={goal.completed ? 'Mark as incomplete' : 'Mark as completed'}
                      >
                        {goal.completed ? (
                          <CheckCircle2 className="w-5 h-5 text-[#22c55e]" />
                        ) : (
                          <Circle className="w-5 h-5" />
                        )}
                      </button>
                      <div>
                        <h3 className={`text-sm font-bold ${
                          goal.completed ? 'line-through text-[#8B989E]' : 'text-[#F8FAFC]'
                        }`}>
                          {goal.title}
                        </h3>
                        <div className="flex items-center gap-2 text-[10px] text-[#8B989E] mt-0.5">
                          <span className="px-2 py-0.5 rounded font-bold uppercase tracking-wider bg-white/[0.03] border border-white/[0.05] text-[#F8FAFC]">
                            {goal.category}
                          </span>
                          <span className="flex items-center gap-1 font-mono">
                            <Calendar className="w-3 h-3" /> {goal.deadline}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        data-pv-semantic-pnl="true"
                        className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                          goal.completed
                            ? 'bg-[#22c55e]/15 text-[#22c55e]'
                            : 'bg-[#f59e0b]/15 text-[#f59e0b]'
                        }`}
                      >
                        {goal.completed ? 'Achieved' : 'In Progress'}
                      </span>
                      <button
                        onClick={() => {
                          if (confirm(`Delete goal "${goal.title}"?`)) onDeleteGoal(goal.id);
                        }}
                        className="pv-glass-icon p-1.5 text-[#8B989E] hover:text-[#ef4444] rounded-lg transition-colors cursor-pointer"
                        title="Delete Goal"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums font-semibold text-[#8B989E]">
                      <span>Progress</span>
                      <span className="text-[#F8FAFC]">
                        {goal.unit === '$' ? `$${goal.currentValue.toLocaleString()}` : `${goal.currentValue} ${goal.unit}`}{' '}
                        / {goal.unit === '$' ? `$${goal.targetValue.toLocaleString()}` : `${goal.targetValue} ${goal.unit}`}
                      </span>
                    </div>
                    <div className="pv-track-bg w-full h-2 rounded-full bg-white/[0.04] overflow-hidden border border-white/[0.05]">
                      <div
                        className={`h-full w-full origin-left rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          goal.completed ? 'bg-[#22c55e]' : 'bg-emerald-400'
                        }`}
                        style={{ transform: `scaleX(${Math.max(0, Math.min(1, progressPct / 100))})` }}
                      />
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </motion.div>

      {/* Add Goal Modal */}
      <AnimatePresence>
        {isAddModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 glass-overlay flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.97, opacity: 0, y: 8 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.97, opacity: 0, y: 8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              style={{ willChange: 'transform, opacity' }}
              className="pv-popup-surface pv-locked-frost rounded-2xl p-6 max-w-md w-full space-y-4 text-slate-900 dark:text-[#F8FAFC]"
            >
              <div className="flex items-center justify-between border-b border-slate-900/[0.08] dark:border-white/[0.09] pb-3">
                <h3 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC] flex items-center gap-2">
                  <Flag className="w-4 h-4 text-slate-500 dark:text-[#8B989E]" /> Create New Goal
                </h3>
                <motion.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => setIsAddModalOpen(false)}
                  className="pv-glass-icon p-1 text-slate-600 dark:text-[#8B989E] hover:text-slate-950 dark:hover:text-white rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </motion.button>
              </div>

              <form onSubmit={handleSubmit} noValidate className="space-y-3 text-xs">
                <div>
                  <label className="text-slate-600 dark:text-[#8B989E] font-semibold block mb-1">Goal Title</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Reach $10,000 Profit on Live Account"
                    className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl px-3 py-2 text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-500 dark:placeholder:text-[#8B989E]/70 focus:outline-none focus:border-emerald-500/50 font-medium"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-600 dark:text-[#8B989E] font-semibold block mb-1">Category</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as GoalCategory)}
                      className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl px-3 py-2 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50"
                    >
                      <option value="PnL">PnL / Profit</option>
                      <option value="WinRate">Win Rate %</option>
                      <option value="Discipline">Discipline</option>
                      <option value="Risk">Risk Management</option>
                      <option value="Custom">Custom</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-[#8B989E] font-semibold block mb-1">Unit</label>
                    <input
                      type="text"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      placeholder="e.g. $, %, trades"
                      className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl px-3 py-2 text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-500 dark:placeholder:text-[#8B989E]/70 focus:outline-none focus:border-emerald-500/50 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-600 dark:text-[#8B989E] font-semibold block mb-1">Target Value</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={targetValue}
                      onChange={(e) => setTargetValue(sanitizeDecimalInput(e.target.value))}
                      placeholder="e.g. 5000"
                      className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl px-3 py-2 text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-500 dark:placeholder:text-[#8B989E]/70 focus:outline-none focus:border-emerald-500/50 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-slate-600 dark:text-[#8B989E] font-semibold block mb-1">Current Progress</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={currentValue}
                      onChange={(e) => setCurrentValue(sanitizeDecimalInput(e.target.value))}
                      placeholder="e.g. 0"
                      className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl px-3 py-2 text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-500 dark:placeholder:text-[#8B989E]/70 focus:outline-none focus:border-emerald-500/50 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-slate-600 dark:text-[#8B989E] font-semibold block mb-1">Target Deadline</label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] rounded-xl px-3 py-2 text-slate-900 dark:text-[#F8FAFC] focus:outline-none focus:border-emerald-500/50 font-mono"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="pv-glass-btn px-4 py-2 rounded-xl bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-900/[0.10] dark:border-white/[0.08] text-slate-700 dark:text-[#8B989E] font-semibold hover:text-slate-950 dark:hover:text-[#F8FAFC] hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    Cancel
                  </motion.button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    type="submit"
                    className="pv-glass-btn pv-glass-btn-primary px-4 py-2 rounded-xl btn-primary-obsidian font-bold shadow-sm transition-[transform,opacity,background-color,border-color,color] cursor-pointer"
                  >
                    Save Goal
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
});
