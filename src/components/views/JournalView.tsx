import React, { useState } from 'react';
import { motion } from 'motion/react';
import { BookOpen, Plus, Trash2 } from 'lucide-react';
import { JournalEntry } from '../../types';
import { containerVariants, itemVariants } from '../../utils/motionVariants';

interface JournalViewProps {
  entries: JournalEntry[];
  onAddEntry: (entry: JournalEntry) => void;
  onDeleteEntry?: (id: string) => void;
}

export const JournalView: React.FC<JournalViewProps> = ({ entries, onAddEntry, onDeleteEntry }) => {
  const [title, setTitle] = useState('');
  const [howTraded, setHowTraded] = useState('');
  const [whatLearned, setWhatLearned] = useState('');
  const [improvements, setImprovements] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!howTraded.trim()) return;

    const newEntry: JournalEntry = {
      id: `j_${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      type: 'daily',
      title: title || `Daily Reflection - ${new Date().toISOString().split('T')[0]}`,
      howTraded,
      whatLearned,
      improvements,
      createdAt: new Date().toISOString(),
    };

    onAddEntry(newEntry);
    setTitle('');
    setHowTraded('');
    setWhatLearned('');
    setImprovements('');
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-[#f5f5f5]"
    >
      {/* Header Banner - Standalone Title */}
      <motion.div
        variants={itemVariants}
        className="glass-card rounded-2xl p-4 sm:p-5 shadow-xl flex items-center justify-between"
      >
        <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-[#9ca3af]" /> Daily Trade Journal & Reflection
        </h2>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Entries list */}
        <motion.div variants={itemVariants} className="lg:col-span-2 space-y-4">
          <h3 className="text-sm font-bold text-white">Recent Daily Reflections</h3>
          <div className="space-y-4">
            {entries.length > 0 ? (
              entries.map((j) => (
                <motion.div
                  key={j.id}
                  whileHover={{ scale: 1.01 }}
                  className="p-5 glass-card rounded-2xl space-y-3 shadow-lg group relative"
                >
                  <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.08)] pb-3">
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-white text-sm">{j.title || 'Daily Review'}</span>
                      <span className="text-xs text-[#9ca3af] font-mono">{j.date}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      {j.pnl !== undefined && (
                        <span className={`font-mono font-bold text-xs ${j.pnl >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}>
                          {j.pnl >= 0 ? `+$${j.pnl.toFixed(2)}` : `-$${Math.abs(j.pnl).toFixed(2)}`}
                        </span>
                      )}
                      {onDeleteEntry && (
                        <button
                          onClick={() => {
                            if (window.confirm('Delete this journal reflection?')) {
                              onDeleteEntry(j.id);
                            }
                          }}
                          className="text-[#9ca3af] hover:text-[#ef4444] p-1 rounded-lg hover:bg-white/10 transition-colors opacity-0 group-hover:opacity-100 cursor-pointer"
                          title="Delete Journal Entry"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div>
                      <span className="font-bold text-[#9ca3af] uppercase tracking-wider text-[10px]">How Did I Trade?</span>
                      <p className="text-[#f5f5f5] mt-1 leading-relaxed bg-[#1f1f23]/70 p-3 rounded-xl border border-[rgba(255,255,255,0.06)]">{j.howTraded}</p>
                    </div>

                    {j.whatLearned && (
                      <div>
                        <span className="font-bold text-[#22c55e] uppercase tracking-wider text-[10px]">Key Takeaway</span>
                        <p className="text-[#f5f5f5] mt-1 leading-relaxed bg-[#1f1f23]/70 p-3 rounded-xl border border-[rgba(255,255,255,0.06)]">{j.whatLearned}</p>
                      </div>
                    )}

                    {j.improvements && (
                      <div>
                        <span className="font-bold text-[#9ca3af] uppercase tracking-wider text-[10px]">Tomorrow's Adjustment</span>
                        <p className="text-[#f5f5f5] mt-1 leading-relaxed bg-[#1f1f23]/70 p-3 rounded-xl border border-[rgba(255,255,255,0.06)]">{j.improvements}</p>
                      </div>
                    )}
                  </div>
                </motion.div>
              ))
            ) : (
              <div className="p-12 text-center glass-card rounded-2xl space-y-3 shadow-sm">
                <BookOpen className="w-10 h-10 text-[#9ca3af] mx-auto" />
                <h4 className="text-sm font-bold text-white">No Journal Entries Yet</h4>
                <p className="text-xs text-[#9ca3af] max-w-sm mx-auto">
                  Write your first end-of-day execution review using the form on the right to track market observations and daily learnings.
                </p>
              </div>
            )}
          </div>
        </motion.div>

        {/* Writer form */}
        <motion.div variants={itemVariants} className="glass-card rounded-2xl p-6 space-y-4 h-fit sticky top-20 shadow-xl">
          <h3 className="text-xs font-bold text-[#9ca3af] uppercase tracking-wider">Write Today's Review</h3>

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div>
              <label className="text-[#9ca3af] font-semibold block mb-1">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Clean XAUUSD Sweep Execution"
                className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)]"
              />
            </div>

            <div>
              <label className="text-[#9ca3af] font-semibold block mb-1">How did I trade today?</label>
              <textarea
                rows={3}
                value={howTraded}
                onChange={(e) => setHowTraded(e.target.value)}
                placeholder="Summary of market context, execution discipline..."
                className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl p-3 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)]"
              />
            </div>

            <div>
              <label className="text-[#9ca3af] font-semibold block mb-1">What did I learn?</label>
              <textarea
                rows={2}
                value={whatLearned}
                onChange={(e) => setWhatLearned(e.target.value)}
                placeholder="Key technical or emotional lesson..."
                className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl p-3 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)]"
              />
            </div>

            <div>
              <label className="text-[#9ca3af] font-semibold block mb-1">What to improve tomorrow?</label>
              <textarea
                rows={2}
                value={improvements}
                onChange={(e) => setImprovements(e.target.value)}
                placeholder="Actionable focus point..."
                className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl p-3 text-white focus:outline-none focus:border-[rgba(255,255,255,0.2)]"
              />
            </div>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#e5e5e5] hover:bg-[#f0f0f0] text-[#0a0a0b] font-bold shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Save Journal Entry
            </motion.button>
          </form>
        </motion.div>
      </div>
    </motion.div>
  );
};
