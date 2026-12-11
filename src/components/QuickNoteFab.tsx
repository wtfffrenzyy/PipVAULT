import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { PenLine, X, Send, Trash2, Check, Clock } from 'lucide-react';
import { JournalEntry } from '../types';
import { generateUUID } from '../utils/uuid';
import { EASE_OBSIDIAN, SPRING_SNAPPY } from '../utils/motionVariants';

interface QuickNoteFabProps {
  journals?: JournalEntry[];
  onSaveNote: (entry: JournalEntry) => void;
  onDeleteNote?: (id: string) => void;
  inlineInStack?: boolean;
}

const NOTE_TAGS = ['Observation', 'Trade Idea', 'Market Bias', 'Lesson'] as const;
type NoteTag = (typeof NOTE_TAGS)[number];

export const QuickNoteFab: React.FC<QuickNoteFabProps> = ({
  journals = [],
  onSaveNote,
  onDeleteNote,
  inlineInStack = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [selectedTag, setSelectedTag] = useState<NoteTag>('Observation');
  const [justSaved, setJustSaved] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Filter recent quick notes (newest first)
  const recentQuickNotes = journals
    .filter((j) => (j.title || '').startsWith('Quick Note'))
    .slice(0, 4);

  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = setTimeout(() => {
      textareaRef.current?.focus();
    }, 120);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = noteText.trim();
    if (!trimmed) return;

    const now = new Date();
    const dateLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')}`;

    const entry: JournalEntry = {
      id: generateUUID(),
      date: dateLocal,
      type: 'daily',
      title: `Quick Note · ${selectedTag}`,
      howTraded: trimmed,
      whatLearned: '',
      improvements: '',
      notes: trimmed,
      createdAt: now.toISOString(),
    };

    onSaveNote(entry);
    setNoteText('');
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1800);
  };

  if (!inlineInStack && typeof document === 'undefined') return null;

  const content = (
    <div
      className={
        inlineInStack
          ? 'flex flex-col items-end font-sans pointer-events-none'
          : 'fixed bottom-[92px] md:bottom-6 right-4 md:right-6 lg:right-[88px] z-30 flex flex-col items-end font-sans pointer-events-none'
      }
    >
      {/* Expandable Floating Quick Note Composer */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="quick-note-popover"
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.19, ease: EASE_OBSIDIAN }}
            style={{ willChange: 'transform, opacity' }}
            className="pointer-events-auto mb-3 w-[calc(100vw-2rem)] sm:w-[360px] glass-modal rounded-2xl overflow-hidden shadow-2xl border border-white/[0.1]"
          >
            <div className="silk-shimmer-line" />

            {/* Header */}
            <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between bg-[#0a0d13]/80">
              <div className="flex items-center gap-2">
                <PenLine className="w-3.5 h-3.5 text-emerald-400" />
                <span className="font-display text-xs font-semibold text-white">
                  Quick Note
                </span>
                <span className="text-[10px] font-mono text-[#64748b]">· Instant capture</span>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close Quick Note"
                className="p-1 text-[#94a3b8] hover:text-white rounded-lg hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Composer Form */}
            <form onSubmit={handleSubmit} className="p-3.5 space-y-3">
              {/* Tag Switcher */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {NOTE_TAGS.map((tag) => {
                  const active = selectedTag === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSelectedTag(tag)}
                      className={`relative px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'text-emerald-400 bg-emerald-500/12 border border-emerald-500/30'
                          : 'text-[#94a3b8] hover:text-white bg-white/[0.03] border border-white/[0.06]'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>

              <textarea
                ref={textareaRef}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                rows={3}
                placeholder="Jot a quick thought, market level, or execution observation..."
                className="w-full rounded-xl bg-white/[0.03] border border-white/[0.08] focus:border-emerald-500/40 px-3 py-2.5 text-xs text-white placeholder-[#64748b] focus:outline-none resize-none leading-relaxed transition-colors"
              />

              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono text-[#64748b]">
                  {justSaved ? (
                    <span className="text-emerald-400 inline-flex items-center gap-1">
                      <Check className="w-3 h-3" /> Saved to journal
                    </span>
                  ) : (
                    '⌘/Ctrl + Enter to save'
                  )}
                </span>

                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.96 }}
                  disabled={!noteText.trim()}
                  className="px-3.5 py-1.5 rounded-xl btn-primary-obsidian text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Send className="w-3 h-3" />
                  <span>Save Note</span>
                </motion.button>
              </div>
            </form>

            {/* Recent Quick Notes Feed */}
            {recentQuickNotes.length > 0 && (
              <div className="px-3.5 pb-3.5 pt-2.5 border-t border-white/[0.06] space-y-2 max-h-44 overflow-y-auto">
                <div className="text-[10px] font-medium text-[#64748b] flex items-center justify-between">
                  <span>Recent Quick Notes</span>
                  <span className="font-mono">{recentQuickNotes.length}</span>
                </div>
                <div className="space-y-1.5">
                  {recentQuickNotes.map((item) => {
                    const tagLabel = (item.title || '').replace('Quick Note · ', '');
                    const timeStr = item.createdAt
                      ? new Date(item.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : item.date;
                    return (
                      <div
                        key={item.id}
                        className="group p-2.5 rounded-xl bg-white/[0.025] border border-white/[0.05] hover:border-white/[0.1] transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] text-[#64748b] mb-1">
                          <span className="font-mono text-emerald-400/90">{tagLabel || 'Note'}</span>
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Clock className="w-2.5 h-2.5" />
                              {item.date} · {timeStr}
                            </span>
                            {onDeleteNote && (
                              <button
                                type="button"
                                onClick={() => onDeleteNote(item.id)}
                                title="Delete note"
                                aria-label="Delete quick note"
                                className="opacity-0 group-hover:opacity-100 p-0.5 text-[#94a3b8] hover:text-red-400 transition-all cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-[11px] text-[#e2e8f0] leading-relaxed whitespace-pre-wrap break-words">
                          {item.notes || item.howTraded}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Trigger Button */}
      <motion.button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        whileHover={{ y: -2, scale: 1.02 }}
        whileTap={{ scale: 0.96 }}
        transition={SPRING_SNAPPY}
        aria-expanded={isOpen}
        aria-label="Open Quick Note"
        className={`pointer-events-auto h-11 px-4 rounded-2xl flex items-center gap-2 text-xs font-semibold shadow-2xl border transition-colors cursor-pointer ${
          isOpen
            ? 'bg-[#EDF2F0] dark:bg-[#121722] text-[#0F172A] dark:text-white border-emerald-600/35 dark:border-emerald-500/40'
            : 'glass-modal text-white border-white/[0.12] hover:border-emerald-500/35'
        }`}
      >
        {isOpen ? (
          <>
            <X className="w-4 h-4 text-[#94a3b8]" />
            <span>Close Note</span>
          </>
        ) : (
          <>
            <PenLine className="w-4 h-4 text-emerald-400" />
            <span>Quick Note</span>
            {recentQuickNotes.length > 0 && (
              <span className="ml-0.5 font-mono text-[10px] text-emerald-400">
                · {recentQuickNotes.length}
              </span>
            )}
          </>
        )}
      </motion.button>
    </div>
  );

  return inlineInStack ? content : createPortal(content, document.body);
};
