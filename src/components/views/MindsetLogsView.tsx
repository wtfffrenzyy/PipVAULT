import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Moon,
  Zap,
  Plus,
  Trash2,
  CheckCircle2,
  ShieldCheck,
  Calendar,
} from 'lucide-react';
import { PsychologyLog, Account } from '../../types';
import { ConfirmDeleteModal } from '../ConfirmDeleteModal';
import { containerVariants, itemVariants } from '../../utils/motionVariants';
import { sanitizeDecimalInput, parseDecimalOrNull } from '../../utils/decimalInput';
import { getTodayLocalDateStr } from '../../utils/localDate';

interface MindsetLogsViewProps {
  logs: PsychologyLog[];
  activeAccount?: Account;
  onAddLog: (log: PsychologyLog) => void;
  onDeleteLog?: (id: string) => void;
}

export const MindsetLogsView: React.FC<MindsetLogsViewProps> = ({
  logs,
  activeAccount,
  onAddLog,
  onDeleteLog,
}) => {
  // Psychology Form State
  const [mood, setMood] = useState('Focused & Calm');
  const [stressLevel, setStressLevel] = useState(2);
  const [energyLevel, setEnergyLevel] = useState(4);
  const [sleepHours, setSleepHours] = useState<string | number>('');
  const [notes, setNotes] = useState('');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [logToDelete, setLogToDelete] = useState<PsychologyLog | null>(null);

  const currentAccountId = activeAccount?.id;

  // Filter psychology logs strictly based on activeAccount.id
  const filteredLogs = logs.filter((log) => {
    if (currentAccountId) {
      return log.accountId === currentAccountId;
    }
    return true;
  });

  const handlePsychSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSleep = parseDecimalOrNull(sleepHours);
    const validSleepHours = parsedSleep === null ? 0 : Math.min(24, Math.max(0, parsedSleep));

    const newLog: PsychologyLog = {
      id: `psych_${Date.now()}`,
      accountId: currentAccountId,
      date: getTodayLocalDateStr(),
      mood,
      stressLevel,
      energyLevel,
      sleepHours: validSleepHours,
      notes,
      createdAt: new Date().toISOString(),
    };
    onAddLog(newLog);
    setNotes('');
    setSleepHours('');
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-[#f5f5f5]"
    >
      {/* Header Banner */}
      <motion.div
        variants={itemVariants}
        className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pv-glass-card glass-card rounded-2xl p-4 sm:p-5"
      >
        <div className="flex items-center gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#F8FAFC]">
              Daily Mindset Logs
            </h2>
            <p className="text-xs text-[#8B989E]">
              Track pre-market readiness, emotional state, sleep quality, and mental focus
            </p>
          </div>
        </div>

        {activeAccount && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.025] border border-white/[0.05] self-start sm:self-auto">
            <span className="text-[11px] text-[#8B989E]">Account:</span>
            <span className="text-xs font-bold text-[#F8FAFC]">{activeAccount.name}</span>
            <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-white/[0.05] text-[#F8FAFC] font-semibold">
              {activeAccount.type}
            </span>
          </div>
        )}
      </motion.div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* History Column */}
        <div className="lg:col-span-2 space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#9ca3af]" />
            Mindset History ({filteredLogs.length})
          </h3>
          <div className="space-y-3">
            {filteredLogs.length > 0 ? (
              filteredLogs.map((log) => (
                <motion.div
                  key={log.id}
                  variants={itemVariants}
                  className="p-4 pv-glass-card glass-card glass-card-interactive rounded-2xl space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-[#F8FAFC] text-sm font-mono">{log.date}</span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-white/[0.025] text-[#F8FAFC] font-semibold text-xs border border-white/[0.05]">
                        {log.mood}
                      </span>
                    </div>
                    <div className="flex items-center gap-3.5 text-xs font-mono text-[#8B989E]">
                      <span className="flex items-center gap-1">
                        <Moon className="w-3.5 h-3.5 text-[#8B989E]" /> {log.sleepHours} hrs sleep
                      </span>
                      <span className="flex items-center gap-1">
                        <Zap className="w-3.5 h-3.5 text-[#eab308]" /> Energy {log.energyLevel}/5
                      </span>
                      <span className="flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#22c55e]" /> Stress {log.stressLevel}/5
                      </span>
                      {onDeleteLog && (
                        <button
                          onClick={() => setLogToDelete(log)}
                          className="pv-glass-icon p-1.5 text-[#8B989E] hover:text-[#ef4444] rounded-lg transition-colors cursor-pointer"
                          title="Delete mindset log"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-[#d1d5db] leading-relaxed bg-white/[0.025] p-3 rounded-xl border border-white/[0.05]">
                    {log.notes || 'No specific psychological observations logged.'}
                  </p>
                </motion.div>
              ))
            ) : (
              <motion.div
                variants={itemVariants}
                className="p-12 text-center pv-glass-card glass-card rounded-2xl space-y-3"
              >
                <h4 className="text-sm font-bold text-[#F8FAFC]">No Mindset Logs Yet</h4>
                <p className="text-xs text-[#8B989E] max-w-sm mx-auto">
                  Log your daily emotional mindset, stress levels, and pre-market readiness using the form on the right.
                </p>
              </motion.div>
            )}
          </div>
        </div>

        {/* Form Column */}
        <motion.div
          variants={itemVariants}
          className="pv-glass-card glass-card rounded-2xl p-6 space-y-4 h-fit lg:sticky lg:top-20"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              LOG TODAY'S MINDSET
            </h3>
            {savedSuccess && (
              <span className="text-xs text-[#22c55e] font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Saved!
              </span>
            )}
          </div>

          <form onSubmit={handlePsychSubmit} className="space-y-4 text-xs">
            <div>
              <label className="text-[#8B989E] font-semibold block mb-1">Current Mood / Mindset</label>
              <select
                value={mood}
                onChange={(e) => setMood(e.target.value)}
                className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-[#F8FAFC] focus:outline-none focus:border-emerald-500/40"
              >
                <option value="Focused & Calm">Focused & Calm</option>
                <option value="Patient & Disciplined">Patient & Disciplined</option>
                <option value="Anxious / Stressed">Anxious / Stressed</option>
                <option value="Overconfident">Overconfident</option>
                <option value="Fatigued">Fatigued</option>
                <option value="Frustrated / Revenge">Frustrated / Revenge</option>
              </select>
            </div>

            <div>
              <label className="text-[#8B989E] font-semibold block mb-1">Sleep (Hours)</label>
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={sleepHours}
                onChange={(e) => setSleepHours(sanitizeDecimalInput(e.target.value))}
                placeholder="e.g. 7.5"
                className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-[#F8FAFC] font-mono focus:outline-none focus:border-emerald-500/40"
              />
            </div>

            <div>
              <label className="text-[#8B989E] font-semibold block mb-1">Stress Level (1 - 5)</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((s) => (
                  <motion.button
                    key={s}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={() => setStressLevel(s)}
                    className={`pv-glass-btn flex-1 py-1.5 rounded-lg font-mono font-bold transition-[transform,opacity,background-color,border-color,color] cursor-pointer ${
                      stressLevel === s
                        ? 'pv-glass-btn-primary bg-[#e5e5e5] text-[#0a0a0b]'
                        : 'bg-white/[0.025] border border-white/[0.05] text-[#8B989E] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
                    }`}
                  >
                    {s}
                  </motion.button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[#8B989E] font-semibold block mb-1">Energy Level (1 - 5)</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((e) => (
                  <motion.button
                    key={e}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={() => setEnergyLevel(e)}
                    className={`pv-glass-btn flex-1 py-1.5 rounded-lg font-mono font-bold transition-[transform,opacity,background-color,border-color,color] cursor-pointer ${
                      energyLevel === e
                        ? 'pv-glass-btn-primary bg-[#e5e5e5] text-[#0a0a0b]'
                        : 'bg-white/[0.025] border border-white/[0.05] text-[#8B989E] hover:text-[#F8FAFC] hover:bg-white/[0.04]'
                    }`}
                  >
                    {e}
                  </motion.button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[#8B989E] font-semibold block mb-1">Notes / Emotional Observations</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Record your mental clarity, patience, thoughts before session..."
                className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3 py-2 text-[#F8FAFC] placeholder-[#8B989E]/70 focus:outline-none focus:border-emerald-500/40 resize-none"
              />
            </div>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              type="submit"
              className="pv-glass-btn pv-glass-btn-primary w-full py-2.5 bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] rounded-xl font-semibold shadow-sm transition-[transform,opacity,background-color,border-color,color] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Save Mindset Entry
            </motion.button>
          </form>
        </motion.div>
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={!!logToDelete}
        title="Delete Mindset Log"
        itemName={logToDelete ? `${logToDelete.mood} (${logToDelete.date})` : ''}
        description={
          logToDelete
            ? `Are you sure you want to delete this mindset log from ${logToDelete.date} (Mood: ${logToDelete.mood})? This action cannot be undone.`
            : ''
        }
        confirmText="Delete Log"
        onConfirm={() => {
          if (logToDelete && onDeleteLog) {
            onDeleteLog(logToDelete.id);
            setLogToDelete(null);
          }
        }}
        onCancel={() => setLogToDelete(null)}
      />
    </motion.div>
  );
};
