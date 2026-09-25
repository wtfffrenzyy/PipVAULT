import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  HeartPulse,
  Moon,
  Zap,
  Plus,
  Trash2,
  CheckCircle2,
  ShieldCheck,
  Calendar,
  Brain,
} from 'lucide-react';
import { PsychologyLog, Account } from '../../types';
import { ConfirmDeleteModal } from '../ConfirmDeleteModal';
import { containerVariants, itemVariants } from '../../utils/motionVariants';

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
    const parsedSleep = typeof sleepHours === 'number' ? sleepHours : parseFloat(sleepHours);
    const validSleepHours = isNaN(parsedSleep) ? 0 : parsedSleep;

    const newLog: PsychologyLog = {
      id: `psych_${Date.now()}`,
      accountId: currentAccountId,
      date: new Date().toISOString().split('T')[0],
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
        className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 glass-card rounded-2xl p-4 sm:p-5 shadow-xl"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-[#f5f5f5] flex items-center justify-center">
            <HeartPulse className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white">
              Daily Mindset Logs
            </h2>
            <p className="text-xs text-[#9ca3af]">
              Track pre-market readiness, emotional state, sleep quality, and mental focus
            </p>
          </div>
        </div>

        {activeAccount && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] self-start sm:self-auto">
            <span className="text-[11px] text-[#6b7280]">Account:</span>
            <span className="text-xs font-bold text-[#f5f5f5]">{activeAccount.name}</span>
            <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-[#2a2a30] text-[#f5f5f5] font-semibold">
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
                  whileHover={{ scale: 1.01 }}
                  className="p-4 glass-card rounded-2xl space-y-3 shadow-sm hover:border-[rgba(255,255,255,0.18)] transition-all"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-white text-sm font-mono">{log.date}</span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#1f1f23]/80 text-[#f5f5f5] font-semibold text-xs border border-[rgba(255,255,255,0.08)]">
                        {log.mood}
                      </span>
                    </div>
                    <div className="flex items-center gap-3.5 text-xs font-mono text-[#9ca3af]">
                      <span className="flex items-center gap-1">
                        <Moon className="w-3.5 h-3.5 text-[#9ca3af]" /> {log.sleepHours} hrs sleep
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
                          className="p-1 text-[#9ca3af] hover:text-[#ef4444] transition-colors cursor-pointer"
                          title="Delete mindset log"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-[#d1d5db] leading-relaxed bg-[#1f1f23]/60 p-3 rounded-xl border border-[rgba(255,255,255,0.08)]">
                    {log.notes || 'No specific psychological observations logged.'}
                  </p>
                </motion.div>
              ))
            ) : (
              <motion.div
                variants={itemVariants}
                className="p-12 text-center glass-card rounded-2xl space-y-3 shadow-sm"
              >
                <Brain className="w-10 h-10 text-[#6b7280] mx-auto" />
                <h4 className="text-sm font-bold text-white">No Mindset Logs Yet</h4>
                <p className="text-xs text-[#9ca3af] max-w-sm mx-auto">
                  Log your daily emotional mindset, stress levels, and pre-market readiness using the form on the right.
                </p>
              </motion.div>
            )}
          </div>
        </div>

        {/* Form Column */}
        <motion.div
          variants={itemVariants}
          className="glass-card rounded-2xl p-6 space-y-4 h-fit sticky top-20 shadow-xl"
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
              <label className="text-[#9ca3af] font-semibold block mb-1">Current Mood / Mindset</label>
              <select
                value={mood}
                onChange={(e) => setMood(e.target.value)}
                className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)]"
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
              <label className="text-[#9ca3af] font-semibold block mb-1">Sleep (Hours)</label>
              <input
                type="number"
                step="any"
                min="0"
                max="24"
                inputMode="decimal"
                value={sleepHours}
                onChange={(e) => setSleepHours(e.target.value)}
                placeholder="e.g. 7.5"
                className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-[rgba(255,255,255,0.2)] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
            </div>

            <div>
              <label className="text-[#9ca3af] font-semibold block mb-1">Stress Level (1 - 5)</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((s) => (
                  <motion.button
                    key={s}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={() => setStressLevel(s)}
                    className={`flex-1 py-1.5 rounded-lg font-mono font-bold transition-all cursor-pointer ${
                      stressLevel === s
                        ? 'bg-[#e5e5e5] text-[#0a0a0b]'
                        : 'bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] text-[#9ca3af] hover:text-white'
                    }`}
                  >
                    {s}
                  </motion.button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[#9ca3af] font-semibold block mb-1">Energy Level (1 - 5)</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((e) => (
                  <motion.button
                    key={e}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={() => setEnergyLevel(e)}
                    className={`flex-1 py-1.5 rounded-lg font-mono font-bold transition-all cursor-pointer ${
                      energyLevel === e
                        ? 'bg-[#e5e5e5] text-[#0a0a0b]'
                        : 'bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] text-[#9ca3af] hover:text-white'
                    }`}
                  >
                    {e}
                  </motion.button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[#9ca3af] font-semibold block mb-1">Notes / Emotional Observations</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Record your mental clarity, patience, thoughts before session..."
                className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-white placeholder-[#6b7280] focus:outline-none focus:border-[rgba(255,255,255,0.2)] resize-none"
              />
            </div>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              type="submit"
              className="w-full py-2.5 bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] rounded-xl font-semibold shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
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
