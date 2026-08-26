import React, { useState } from 'react';
import { FileCode, Shield, Check, Save } from 'lucide-react';
import { TradingPlan, SessionName } from '../../types';

interface TradingPlanViewProps {
  plan: TradingPlan;
  onSavePlan: (updatedPlan: TradingPlan) => void;
}

export const TradingPlanView: React.FC<TradingPlanViewProps> = ({ plan, onSavePlan }) => {
  const [maxRisk, setMaxRisk] = useState(plan.maxRiskPerTradePercent);
  const [maxTrades, setMaxTrades] = useState(plan.maxTradesPerDay);
  const [maxLosses, setMaxLosses] = useState(plan.maxLossesPerDay);
  const [allowedSessions, setAllowedSessions] = useState<SessionName[]>(plan.allowedSessions);
  const [rules, setRules] = useState<string[]>(plan.riskRules);
  const [newRuleText, setNewRuleText] = useState('');
  const [saved, setSaved] = useState(false);

  const toggleSession = (sess: SessionName) => {
    if (allowedSessions.includes(sess)) {
      setAllowedSessions(allowedSessions.filter((s) => s !== sess));
    } else {
      setAllowedSessions([...allowedSessions, sess]);
    }
  };

  const addRule = () => {
    if (newRuleText.trim()) {
      setRules([...rules, newRuleText.trim()]);
      setNewRuleText('');
    }
  };

  const removeRule = (idx: number) => {
    setRules(rules.filter((_, i) => i !== idx));
  };

  const handleSave = () => {
    onSavePlan({
      ...plan,
      maxRiskPerTradePercent: maxRisk,
      maxTradesPerDay: maxTrades,
      maxLossesPerDay: maxLosses,
      allowedSessions,
      riskRules: rules,
      updatedAt: new Date().toISOString(),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-slate-800 dark:text-slate-200">
      {/* Header Banner - Standalone Header */}
      <div className="flex items-center justify-between bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-5 shadow-xl">
        <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
          <FileCode className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Trading Plan & Risk Guidelines
        </h2>

        <button
          onClick={handleSave}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-lg shadow-indigo-600/20 transition-all flex-shrink-0"
        >
          {saved ? <Check className="w-4 h-4 text-emerald-300" /> : <Save className="w-4 h-4" />}
          <span>{saved ? 'Plan Saved!' : 'Save Plan Changes'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Risk Thresholds */}
        <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-6 space-y-4 shadow-xl">
          <h3 className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">Risk Parameters</h3>

          <div className="space-y-3 text-xs">
            <div>
              <label className="text-slate-600 dark:text-slate-400 font-semibold block mb-1">Max Risk Per Trade (%)</label>
              <input
                type="number"
                step="0.1"
                value={maxRisk}
                onChange={(e) => setMaxRisk(parseFloat(e.target.value) || 1)}
                className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono font-bold focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="text-slate-600 dark:text-slate-400 font-semibold block mb-1">Max Executions Per Day</label>
              <input
                type="number"
                value={maxTrades}
                onChange={(e) => setMaxTrades(parseInt(e.target.value, 10) || 3)}
                className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono font-bold focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="text-slate-600 dark:text-slate-400 font-semibold block mb-1">Max Losses Per Day (Circuit Breaker)</label>
              <input
                type="number"
                value={maxLosses}
                onChange={(e) => setMaxLosses(parseInt(e.target.value, 10) || 2)}
                className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono font-bold focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* Session Rules */}
        <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-6 space-y-4 shadow-xl">
          <h3 className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">Allowed Killzones</h3>
          <div className="space-y-2">
            {(['London', 'New York', 'Asia', 'Overlap'] as SessionName[]).map((sess) => {
              const active = allowedSessions.includes(sess);
              return (
                <button
                  key={sess}
                  onClick={() => toggleSession(sess)}
                  className={`w-full flex items-center justify-between p-3 rounded-xl border text-xs font-semibold transition-all ${
                    active ? 'bg-indigo-50 dark:bg-indigo-600/20 border-indigo-200 dark:border-indigo-500/50 text-indigo-700 dark:text-white' : 'bg-slate-50 dark:bg-[#181d2a] border-slate-200 dark:border-[#262c3e] text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <span>{sess} Session</span>
                  <span>{active ? '✓ Allowed' : 'Blocked'}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Core Rules Checklist */}
        <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-6 space-y-4 shadow-xl">
          <h3 className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">Golden Execution Rules</h3>

          <div className="space-y-2">
            {rules.map((rule, idx) => (
              <div key={idx} className="p-3 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#232a3c] rounded-xl flex items-center justify-between text-xs text-slate-800 dark:text-slate-200">
                <span>✓ {rule}</span>
                <button onClick={() => removeRule(idx)} className="text-slate-400 hover:text-rose-500 text-xs">✕</button>
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-2">
            <input
              type="text"
              value={newRuleText}
              onChange={(e) => setNewRuleText(e.target.value)}
              placeholder="Add new rule..."
              className="flex-1 bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
            />
            <button
              onClick={addRule}
              className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold transition-colors"
            >
              Add
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
