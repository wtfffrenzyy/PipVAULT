import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Target, Plus, CheckCircle2, Circle, Trash2, X, Calendar, Flag } from 'lucide-react';
import { Goal, GoalCategory } from '../../types';
import { generateUUID } from '../../utils/uuid';
import { containerVariants, itemVariants } from '../../utils/motionVariants';

interface GoalsViewProps {
  goals: Goal[];
  onAddGoal: (goal) => void;
  onToggleGoal: (id: string) => void;
  onDeleteGoal: (id: string) => void;
}

export const GoalsView: React.FC<GoalsViewProps> = ({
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
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const parsedTarget = typeof targetValue === 'number' ? targetValue : parseFloat(targetValue);
    const parsedCurrent = typeof currentValue === 'number' ? currentValue : parseFloat(currentValue);
    const validTarget = isNaN(parsedTarget) ? 0 : parsedTarget;
    const validCurrent = isNaN(parsedCurrent) ? 0 : parsedCurrent;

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
      className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-[#f5f5f5]"
    >
      {/* Header Banner - Standalone Header */}
      <motion.div
        variants={itemVariants}
        className="glass-card rounded-2xl p-4 sm:p-5 shadow-xl flex items-center justify-between"
      >
        <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
          <Target className="w-5 h-5 text-[#9ca3af]" /> Monthly Discipline & Profit Goals
        </h2>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => setIsAddModalOpen(true)}
          className="px-4 py-2 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-bold text-xs shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Goal
        </motion.button>
      </motion.div>

      {/* Goals List */}
      <motion.div variants={itemVariants} className="space-y-3">
        {goals.length === 0 ? (
          <div className="glass-card rounded-2xl p-12 text-center space-y-3 shadow-xl">
            <div className="w-12 h-12 rounded-2xl bg-[#1f1f23] text-[#9ca3af] flex items-center justify-center mx-auto">
              <Target className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-white">No Trading Goals Set Yet</h3>
            <p className="text-xs text-[#9ca3af] max-w-md mx-auto">
              Set target profit targets, win rate benchmarks, or risk discipline rules to keep your trading accountable.
            </p>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setIsAddModalOpen(true)}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-bold text-xs transition-all cursor-pointer"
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
                  whileHover={{ scale: 1.01 }}
                  className={`glass-card rounded-2xl p-5 shadow-xl space-y-4 transition-all ${
                    goal.completed
                      ? 'border-[#22c55e]/30'
                      : 'border-[rgba(255,255,255,0.08)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <button
                        onClick={() => onToggleGoal(goal.id)}
                        className="text-[#9ca3af] hover:text-white transition-colors cursor-pointer"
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
                          goal.completed ? 'line-through text-[#6b7280]' : 'text-white'
                        }`}>
                          {goal.title}
                        </h3>
                        <div className="flex items-center gap-2 text-[10px] text-[#9ca3af] mt-0.5">
                          <span className="px-2 py-0.5 rounded font-bold uppercase tracking-wider bg-[#1f1f23]/80 text-white">
                            {goal.category}
                          </span>
                          <span className="flex items-center gap-1 font-mono">
                            <Calendar className="w-3 h-3" /> {goal.deadline}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                        goal.completed
                          ? 'bg-[#22c55e]/15 text-[#22c55e]'
                          : 'bg-[#f59e0b]/15 text-[#f59e0b]'
                      }`}>
                        {goal.completed ? 'Achieved' : 'In Progress'}
                      </span>
                      <button
                        onClick={() => {
                          if (confirm(`Delete goal "${goal.title}"?`)) onDeleteGoal(goal.id);
                        }}
                        className="p-1 text-[#9ca3af] hover:text-[#ef4444] rounded transition-colors cursor-pointer"
                        title="Delete Goal"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs font-mono font-semibold text-[#9ca3af]">
                      <span>Progress</span>
                      <span>
                        {goal.unit === '$' ? `$${goal.currentValue.toLocaleString()}` : `${goal.currentValue} ${goal.unit}`}{' '}
                        / {goal.unit === '$' ? `$${goal.targetValue.toLocaleString()}` : `${goal.targetValue} ${goal.unit}`}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#1f1f23] overflow-hidden border border-[rgba(255,255,255,0.08)]">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          goal.completed ? 'bg-[#22c55e]' : 'bg-white'
                        }`}
                        style={{ width: `${progressPct}%` }}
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
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 16 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="glass-card rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 text-[#f5f5f5]"
            >
              <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.08)] pb-3">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Flag className="w-4 h-4 text-[#9ca3af]" /> Create New Goal
                </h3>
                <motion.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-1 text-[#9ca3af] hover:text-white rounded hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </motion.button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="text-[#9ca3af] font-semibold block mb-1">Goal Title</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Reach $10,000 Profit on Live Account"
                    className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)] font-medium"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[#9ca3af] font-semibold block mb-1">Category</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as GoalCategory)}
                      className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)]"
                    >
                      <option value="PnL">PnL / Profit</option>
                      <option value="WinRate">Win Rate %</option>
                      <option value="Discipline">Discipline</option>
                      <option value="Risk">Risk Management</option>
                      <option value="Custom">Custom</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[#9ca3af] font-semibold block mb-1">Unit</label>
                    <input
                      type="text"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      placeholder="e.g. $, %, trades"
                      className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)] font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[#9ca3af] font-semibold block mb-1">Target Value</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      inputMode="decimal"
                      required
                      value={targetValue}
                      onChange={(e) => setTargetValue(e.target.value)}
                      placeholder="e.g. 5000"
                      className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)] font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                  </div>

                  <div>
                    <label className="text-[#9ca3af] font-semibold block mb-1">Current Progress</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      inputMode="decimal"
                      value={currentValue}
                      onChange={(e) => setCurrentValue(e.target.value)}
                      placeholder="e.g. 0"
                      className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)] font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[#9ca3af] font-semibold block mb-1">Target Deadline</label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)] font-mono"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-[#1f1f23] text-[#9ca3af] font-semibold hover:text-white transition-colors cursor-pointer"
                  >
                    Cancel
                  </motion.button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-bold shadow-sm transition-all cursor-pointer"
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
};
