import React, { useState } from 'react';
import { BookOpen, Plus, Trash2 } from 'lucide-react';
import { JournalEntry } from '../../types';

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
    <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-slate-800 dark:text-slate-200">
      {/* Header Banner - Standalone Title */}
      <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-5 shadow-xl flex items-center justify-between">
        <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" /> Daily Trade Journal & Reflection
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Entries list */}
        <div className="lg:col-span-2 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recent Daily Reflections</h3>
          <div className="space-y-4">
            {entries.length > 0 ? (
              entries.map((j) => (
                <div key={j.id} className="p-5 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl space-y-3 shadow-lg group relative">
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#232a3c] pb-3">
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-slate-900 dark:text-white text-sm">{j.title || 'Daily Review'}</span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">{j.date}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      {j.pnl !== undefined && (
                        <span className={`font-mono font-bold text-xs ${j.pnl >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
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
                          className="text-slate-400 hover:text-rose-500 p-1 rounded-lg hover:bg-rose-500/10 transition-colors opacity-0 group-hover:opacity-100"
                          title="Delete Journal Entry"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div>
                      <span className="font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider text-[10px]">How Did I Trade?</span>
                      <p className="text-slate-700 dark:text-slate-300 mt-1 leading-relaxed bg-slate-50 dark:bg-[#181d2a] p-3 rounded-xl border border-slate-200 dark:border-[#232a3c]">{j.howTraded}</p>
                    </div>

                    {j.whatLearned && (
                      <div>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider text-[10px]">Key Takeaway</span>
                        <p className="text-slate-700 dark:text-slate-300 mt-1 leading-relaxed bg-slate-50 dark:bg-[#181d2a] p-3 rounded-xl border border-slate-200 dark:border-[#232a3c]">{j.whatLearned}</p>
                      </div>
                    )}

                    {j.improvements && (
                      <div>
                        <span className="font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider text-[10px]">Tomorrow's Adjustment</span>
                        <p className="text-slate-700 dark:text-slate-300 mt-1 leading-relaxed bg-slate-50 dark:bg-[#181d2a] p-3 rounded-xl border border-slate-200 dark:border-[#232a3c]">{j.improvements}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="p-12 text-center bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl space-y-3 shadow-sm">
                <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">No Journal Entries Yet</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Write your first end-of-day execution review using the form on the right to track market observations and daily learnings.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Writer form */}
        <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-6 space-y-4 h-fit sticky top-20 shadow-xl">
          <h3 className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">Write Today's Review</h3>

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div>
              <label className="text-slate-600 dark:text-slate-400 font-semibold block mb-1">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Clean XAUUSD Sweep Execution"
                className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none"
              />
            </div>

            <div>
              <label className="text-slate-600 dark:text-slate-400 font-semibold block mb-1">How did I trade today?</label>
              <textarea
                rows={3}
                value={howTraded}
                onChange={(e) => setHowTraded(e.target.value)}
                placeholder="Summary of market context, execution discipline..."
                className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl p-3 text-slate-900 dark:text-white focus:outline-none"
              />
            </div>

            <div>
              <label className="text-slate-600 dark:text-slate-400 font-semibold block mb-1">What did I learn?</label>
              <textarea
                rows={2}
                value={whatLearned}
                onChange={(e) => setWhatLearned(e.target.value)}
                placeholder="Key technical or emotional lesson..."
                className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl p-3 text-slate-900 dark:text-white focus:outline-none"
              />
            </div>

            <div>
              <label className="text-slate-600 dark:text-slate-400 font-semibold block mb-1">What to improve tomorrow?</label>
              <textarea
                rows={2}
                value={improvements}
                onChange={(e) => setImprovements(e.target.value)}
                placeholder="Actionable focus point..."
                className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl p-3 text-slate-900 dark:text-white focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold shadow-md shadow-indigo-600/20 transition-all flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Save Journal Entry
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
