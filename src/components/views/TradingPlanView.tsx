import React, { useState } from 'react';
import { motion } from 'motion/react';
import { FileCode, Shield, Check, Save, Trash2 } from 'lucide-react';
import { TradingPlan, SessionName } from '../../types';
import { ConfirmDeleteModal } from '../ConfirmDeleteModal';
import { containerVariants, itemVariants } from '../../utils/motionVariants';

interface TradingPlanViewProps {
  plan: TradingPlan;
  onSavePlan: (updatedPlan: TradingPlan) => void;
}

export const TradingPlanView: React.FC<TradingPlanViewProps> = ({ plan, onSavePlan }) => {
  const [maxRisk, setMaxRisk] = useState<string | number>(plan.maxRiskPerTradePercent ?? '');
  const [maxTrades, setMaxTrades] = useState<string | number>(plan.maxTradesPerDay ?? '');
  const [maxLosses, setMaxLosses] = useState<string | number>(plan.maxLossesPerDay ?? '');
  const [allowedSessions, setAllowedSessions] = useState<SessionName[]>(plan.allowedSessions);
  const [rules, setRules] = useState<string[]>(plan.riskRules);
  const [newRuleText, setNewRuleText] = useState('');
  const [saved, setSaved] = useState(false);
  const [ruleToDelete, setRuleToDelete] = useState<{ index: number; text: string } | null>(null);

  const parseNumericParam = (val: string | number, fallback: number) => {
    if (typeof val === 'number') return isNaN(val) ? fallback : val;
    const parsed = parseFloat(val);
    return isNaN(parsed) ? fallback : parsed;
  };

  const parseIntParam = (val: string | number, fallback: number) => {
    if (typeof val === 'number') return isNaN(val) ? fallback : val;
    const parsed = parseInt(val, 10);
    return isNaN(parsed) ? fallback : parsed;
  };

  const toggleSession = (sess: SessionName) => {
    if (allowedSessions.includes(sess)) {
      setAllowedSessions(allowedSessions.filter((s) => s !== sess));
    } else {
      setAllowedSessions([...allowedSessions, sess]);
    }
  };

  const addRule = () => {
    if (newRuleText.trim()) {
      const updated = [...rules, newRuleText.trim()];
      setRules(updated);
      setNewRuleText('');
    }
  };

  const removeRule = (idx: number) => {
    const updated = rules.filter((_, i) => i !== idx);
    setRules(updated);
    onSavePlan({
      ...plan,
      maxRiskPerTradePercent: parseNumericParam(maxRisk, 1),
      maxTradesPerDay: parseIntParam(maxTrades, 3),
      maxLossesPerDay: parseIntParam(maxLosses, 2),
      allowedSessions,
      riskRules: updated,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSave = () => {
    onSavePlan({
      ...plan,
      maxRiskPerTradePercent: parseNumericParam(maxRisk, 1),
      maxTradesPerDay: parseIntParam(maxTrades, 3),
      maxLossesPerDay: parseIntParam(maxLosses, 2),
      allowedSessions,
      riskRules: rules,
      updatedAt: new Date().toISOString(),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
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
          <FileCode className="w-5 h-5 text-[#9ca3af]" /> Trading Plan & Risk Guidelines
        </h2>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
          onClick={handleSave}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] text-xs font-semibold shadow-sm transition-all flex-shrink-0 cursor-pointer"
        >
          {saved ? <Check className="w-4 h-4 text-[#22c55e]" /> : <Save className="w-4 h-4" />}
          <span>{saved ? 'Plan Saved!' : 'Save Plan Changes'}</span>
        </motion.button>
      </motion.div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Risk Thresholds */}
        <motion.div
          variants={itemVariants}
          className="glass-card rounded-2xl p-6 space-y-4 shadow-xl"
        >
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">Risk Parameters</h3>

          <div className="space-y-3 text-xs">
            <div>
              <label className="text-[#9ca3af] font-semibold block mb-1">Max Risk Per Trade (%)</label>
              <input
                type="number"
                step="any"
                min="0"
                inputMode="decimal"
                value={maxRisk}
                onChange={(e) => setMaxRisk(e.target.value)}
                placeholder="e.g. 0.5 or 1.0"
                className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-white font-mono font-bold focus:outline-none focus:border-[rgba(255,255,255,0.2)] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
            </div>

            <div>
              <label className="text-[#9ca3af] font-semibold block mb-1">Max Executions Per Day</label>
              <input
                type="number"
                step="1"
                min="0"
                inputMode="numeric"
                value={maxTrades}
                onChange={(e) => setMaxTrades(e.target.value)}
                placeholder="e.g. 3"
                className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-white font-mono font-bold focus:outline-none focus:border-[rgba(255,255,255,0.2)] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
            </div>

            <div>
              <label className="text-[#9ca3af] font-semibold block mb-1">Max Losses Per Day (Circuit Breaker)</label>
              <input
                type="number"
                step="1"
                min="0"
                inputMode="numeric"
                value={maxLosses}
                onChange={(e) => setMaxLosses(e.target.value)}
                placeholder="e.g. 2"
                className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-white font-mono font-bold focus:outline-none focus:border-[rgba(255,255,255,0.2)] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
            </div>
          </div>
        </motion.div>

        {/* Session Rules */}
        <motion.div
          variants={itemVariants}
          className="glass-card rounded-2xl p-6 space-y-4 shadow-xl"
        >
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">Allowed Killzones</h3>
          <div className="space-y-2">
            {(['London', 'New York', 'Asia', 'Overlap'] as SessionName[]).map((sess) => {
              const active = allowedSessions.includes(sess);
              return (
                <motion.button
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  key={sess}
                  onClick={() => toggleSession(sess)}
                  className={`w-full flex items-center justify-between p-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#1f1f23]/90 border-[rgba(255,255,255,0.15)] text-white'
                      : 'bg-[#18181b]/60 border-[rgba(255,255,255,0.08)] text-[#9ca3af] hover:text-white'
                  }`}
                >
                  <span>{sess} Session</span>
                  <span className={active ? 'text-[#22c55e] font-bold' : 'text-[#6b7280]'}>
                    {active ? '✓ Allowed' : 'Blocked'}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </motion.div>

        {/* Core Rules Checklist */}
        <motion.div
          variants={itemVariants}
          className="glass-card rounded-2xl p-6 space-y-4 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">Golden Execution Rules</h3>
            <span className="text-[10px] font-mono text-[#9ca3af] bg-[#1f1f23] px-2 py-0.5 rounded-md border border-[rgba(255,255,255,0.06)]">
              {rules.length} {rules.length === 1 ? 'Rule' : 'Rules'}
            </span>
          </div>

          <div className="space-y-2">
            {rules.length === 0 ? (
              <div className="p-4 text-center text-xs text-[#9ca3af] bg-[#1f1f23]/60 border border-dashed border-[rgba(255,255,255,0.08)] rounded-xl">
                No golden execution rules added yet. Add your core non-negotiable rules below.
              </div>
            ) : (
              rules.map((rule, idx) => (
                <motion.div
                  whileHover={{ scale: 1.01 }}
                  key={idx}
                  className="group p-3 bg-[#1f1f23]/80 hover:bg-[#232328] border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.14)] rounded-xl flex items-center justify-between text-xs text-[#f5f5f5] transition-all gap-2"
                >
                  <span className="flex-1 break-words leading-relaxed">
                    <span className="text-[#22c55e] mr-1.5 font-bold">✓</span>
                    {rule}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRuleToDelete({ index: idx, text: rule })}
                    title="Delete rule"
                    aria-label={`Delete rule: ${rule}`}
                    className="p-1.5 text-[#9ca3af] hover:text-[#ef4444] hover:bg-[rgba(239,68,68,0.12)] rounded-lg transition-colors cursor-pointer flex-shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </motion.div>
              ))
            )}
          </div>

          <div className="flex gap-2 pt-2">
            <input
              type="text"
              value={newRuleText}
              onChange={(e) => setNewRuleText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addRule();
                }
              }}
              placeholder="Add new rule..."
              className="flex-1 bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6b7280] focus:outline-none focus:border-[rgba(255,255,255,0.2)]"
            />
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.95 }}
              type="button"
              onClick={addRule}
              className="px-3.5 py-2 bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] rounded-xl text-xs font-semibold transition-colors cursor-pointer shadow-sm"
            >
              Add
            </motion.button>
          </div>
        </motion.div>
      </div>

      {/* Delete Rule Confirmation Pop-up Modal */}
      <ConfirmDeleteModal
        isOpen={!!ruleToDelete}
        title="Delete Golden Rule"
        itemName={ruleToDelete?.text}
        description={
          ruleToDelete
            ? `Are you sure you want to remove the golden rule "${ruleToDelete.text}" from your trading plan? This rule will no longer be tracked as an active execution guideline.`
            : ''
        }
        confirmText="Delete Rule"
        cancelText="Cancel"
        onConfirm={() => {
          if (ruleToDelete !== null) {
            removeRule(ruleToDelete.index);
            setRuleToDelete(null);
          }
        }}
        onCancel={() => setRuleToDelete(null)}
      />
    </motion.div>
  );
};
