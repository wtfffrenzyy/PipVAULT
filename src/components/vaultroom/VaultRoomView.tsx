import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  FolderPlus,
  LayoutGrid,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Target,
  Trash2,
  Wind,
  X,
} from 'lucide-react';
import type { Goal, GoalCategory, Trade, TradingPlan } from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import { usePreferences } from '../../contexts/PreferencesContext';
import { AnimatedGlassNumber } from '../AnimatedGlassNumber';
import { EngravedCandlestickCanvas } from './EngravedCandlestickCanvas';
import { StillnessOverlay } from './StillnessOverlay';
import {
  BUILTIN_FOLDERS,
  DEFAULT_DISCIPLINE_RULES,
  WEEKLY_STUDY_GOAL_MINS,
  computeMonthlyDisciplineSummary,
  countNoteWords,
  getLocalDateKey,
  getStudySummary,
  pickRandomVaultQuote,
  readVaultCustomFolders,
  readVaultDisciplineLog,
  readVaultNotes,
  readVaultStudyLog,
  recordVaultStudyMinutes,
  writeVaultCustomFolders,
  writeVaultDisciplineLog,
  writeVaultNotes,
  type VaultDisciplineLog,
  type VaultRoomNote,
  type VaultStudyLog,
} from './vaultRoomData';

interface VaultRoomViewProps {
  trades: Trade[];
  goals: Goal[];
  plan: TradingPlan;
  isPrivacyMode: boolean;
  theme: 'dark' | 'light';
  onAddGoal: (goal: Goal) => void;
  onUpdateGoal: (goal: Goal) => void;
  onToggleGoal: (id: string) => void;
  onDeleteGoal: (id: string) => Promise<void> | void;
  onNotify?: (message: string, type?: 'success' | 'info' | 'error') => void;
}

const INT_FORMAT: Intl.NumberFormatOptions = {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
};

const DEC_FORMAT: Intl.NumberFormatOptions = {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
};

const GOAL_CATEGORIES: GoalCategory[] = ['PnL', 'WinRate', 'Discipline', 'Account', 'Risk', 'Custom'];

function isDollarGoal(goal: Goal): boolean {
  return (
    goal.unit.includes('$') ||
    goal.category === 'PnL' ||
    goal.category === 'Account'
  );
}

function formatTradeOptionLabel(trade: Trade, isPrivacyMode: boolean): string {
  const pair = trade.instrument || 'PAIR';
  const side = trade.direction || 'BUY';
  const setup = trade.setup ? ` · ${trade.setup}` : '';
  const dateStr = trade.date ? ` · ${trade.date}` : '';
  if (isPrivacyMode) {
    return `${pair} · ${side}${setup} · ••••${dateStr}`;
  }
  const pnl = Number(trade.netPnL || 0);
  const sign = pnl > 0 ? '+' : pnl < 0 ? '-' : '';
  return `${pair} · ${side}${setup} · ${sign}$${Math.abs(pnl).toFixed(2)}${dateStr}`;
}

function buildTradeStudyBody(trade: Trade, isPrivacyMode: boolean): string {
  const pnlLine = isPrivacyMode
    ? 'P&L: ••••'
    : `P&L: ${trade.netPnL >= 0 ? '+' : '-'}$${Math.abs(trade.netPnL).toFixed(2)} (${trade.rMultiple >= 0 ? '+' : ''}${Number(trade.rMultiple || 0).toFixed(2)}R)`;

  const lines = [
    `${trade.instrument} · ${trade.direction} · ${trade.timeframe} · ${trade.session}`,
    `Setup: ${trade.setup || 'Unassigned'} · Date: ${trade.date}`,
    pnlLine,
    '',
    'What did price show before entry?',
    trade.whyEntered ? trade.whyEntered : '- ',
    '',
    'Execution & management review:',
    trade.whatHappened ? trade.whatHappened : '- ',
    '',
    'Key takeaway to keep:',
    trade.lessonLearned ? trade.lessonLearned : '- ',
  ];
  return lines.join('\n');
}

function normalizeUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function extractDomainLabel(url?: string): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return url.slice(0, 28);
  }
}

export const VaultRoomView: React.FC<VaultRoomViewProps> = ({
  trades,
  goals,
  plan,
  isPrivacyMode,
  theme,
  onAddGoal,
  onUpdateGoal,
  onToggleGoal,
  onDeleteGoal,
  onNotify,
}) => {
  const { t } = useLanguage();
  const { formatDate } = usePreferences();

  // Random non-repeating verified quote per visit
  const [quoteState, setQuoteState] = useState(() => pickRandomVaultQuote());

  // Local VaultRoom persistence (zero Firestore reads/writes)
  const [notes, setNotes] = useState<VaultRoomNote[]>(() => readVaultNotes());
  const [customFolders, setCustomFolders] = useState<string[]>(() => readVaultCustomFolders());
  const [studyLog, setStudyLog] = useState<VaultStudyLog>(() => readVaultStudyLog());
  const [disciplineLog, setDisciplineLog] = useState<VaultDisciplineLog>(() => readVaultDisciplineLog());

  // Workspace view controls
  const [activeTab, setActiveTab] = useState<'notes' | 'boards'>('notes');
  const [activeFolder, setActiveFolder] = useState<string>('All');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Study bar controls
  const [studyMode, setStudyMode] = useState<'chart' | 'trade'>('chart');
  const [chartUrl, setChartUrl] = useState('');
  const [selectedTradeId, setSelectedTradeId] = useState<string>('');

  // Fullscreen Stillness overlay
  const [isStillnessOpen, setIsStillnessOpen] = useState(false);

  // Note Editor Modal state
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteFolder, setNoteFolder] = useState<string>('Loose papers');
  const [noteLink, setNoteLink] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteLinkedTradeId, setNoteLinkedTradeId] = useState<string | undefined>(undefined);
  const [noteLinkedTradeLabel, setNoteLinkedTradeLabel] = useState<string | undefined>(undefined);

  // Goal Create / Edit Modal state
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalCategory, setGoalCategory] = useState<GoalCategory>('Discipline');
  const [goalUnit, setGoalUnit] = useState('%');
  const [goalTarget, setGoalTarget] = useState('100');
  const [goalCurrent, setGoalCurrent] = useState('0');
  const [goalDeadline, setGoalDeadline] = useState('');

  // Folder Modal state
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Unified Delete Confirm Modal state (replaces window.confirm)
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'note'; id: string; title: string }
    | { kind: 'goal'; id: string; title: string }
    | null
  >(null);

  // Clean active trades sorted newest first for My Trade study dropdown
  const sortedTrades = useMemo(() => {
    return trades
      .filter((tr) => tr && !tr.deleted)
      .slice()
      .sort((a, b) => {
        const aTime = Date.parse(`${a.date || ''}T${a.time || '00:00'}`) || 0;
        const bTime = Date.parse(`${b.date || ''}T${b.time || '00:00'}`) || 0;
        return bTime - aTime;
      });
  }, [trades]);

  useEffect(() => {
    if (!selectedTradeId && sortedTrades.length > 0) {
      setSelectedTradeId(sortedTrades[0].id);
    }
  }, [selectedTradeId, sortedTrades]);

  const allFolders = useMemo(() => {
    return [...BUILTIN_FOLDERS, ...customFolders];
  }, [customFolders]);

  const effectiveRules = useMemo(() => {
    const planRules = Array.isArray(plan?.riskRules)
      ? plan.riskRules.map((r) => String(r || '').trim()).filter(Boolean)
      : [];
    return planRules.length > 0 ? planRules.slice(0, 6) : [...DEFAULT_DISCIPLINE_RULES];
  }, [plan]);

  const disciplineSummary = useMemo(
    () => computeMonthlyDisciplineSummary(disciplineLog, effectiveRules, sortedTrades),
    [disciplineLog, effectiveRules, sortedTrades]
  );

  const studySummary = useMemo(() => getStudySummary(studyLog), [studyLog]);

  const completedGoalsCount = useMemo(
    () => goals.filter((g) => g.completed).length,
    [goals]
  );

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (activeFolder !== 'All' && n.folder !== activeFolder) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.folder.toLowerCase().includes(q) ||
        (n.link && n.link.toLowerCase().includes(q)) ||
        (n.linkedTradeLabel && n.linkedTradeLabel.toLowerCase().includes(q))
      );
    });
  }, [notes, activeFolder, searchQuery]);

  // Escape handler for modals
  useEffect(() => {
    const anyModal = noteModalOpen || goalModalOpen || folderModalOpen || Boolean(deleteTarget);
    if (!anyModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteTarget) setDeleteTarget(null);
        else if (folderModalOpen) setFolderModalOpen(false);
        else if (goalModalOpen) setGoalModalOpen(false);
        else if (noteModalOpen) setNoteModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [noteModalOpen, goalModalOpen, folderModalOpen, deleteTarget]);

  // Quote shuffle
  const handleShuffleQuote = () => {
    setQuoteState((prev) => pickRandomVaultQuote(prev.index));
  };

  // Monthly Discipline daily rule toggle
  const handleToggleDailyRule = (rule: string) => {
    const todayKey = getLocalDateKey();
    setDisciplineLog((prev) => {
      const current = prev[todayKey] || [];
      const exists = current.includes(rule);
      const nextToday = exists ? current.filter((item) => item !== rule) : [...current, rule];
      const nextLog: VaultDisciplineLog = {
        ...prev,
        [todayKey]: nextToday,
      };
      writeVaultDisciplineLog(nextLog);
      return nextLog;
    });
  };

  // Stillness exit handler
  const handleLeaveStillness = (elapsedMinutes: number, elapsedSeconds: number) => {
    setIsStillnessOpen(false);
    if (elapsedMinutes > 0) {
      const updated = recordVaultStudyMinutes(elapsedMinutes);
      setStudyLog(updated);
      onNotify?.(`Saved ${elapsedMinutes} min of stillness to VaultRoom.`, 'success');
    } else if (elapsedSeconds >= 10) {
      onNotify?.('Stillness session closed (under 1 min).', 'info');
    }
  };

  // Note modal helpers
  const openNewNoteModal = (prefill?: {
    title?: string;
    body?: string;
    link?: string;
    folder?: string;
    linkedTradeId?: string;
    linkedTradeLabel?: string;
  }) => {
    setEditingNoteId(null);
    setNoteTitle(prefill?.title ?? '');
    setNoteBody(prefill?.body ?? '');
    setNoteLink(prefill?.link ?? '');
    setNoteFolder(
      prefill?.folder || (activeFolder !== 'All' ? activeFolder : 'Loose papers')
    );
    setNoteLinkedTradeId(prefill?.linkedTradeId);
    setNoteLinkedTradeLabel(prefill?.linkedTradeLabel);
    setNoteModalOpen(true);
  };

  const openEditNoteModal = (note: VaultRoomNote) => {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteBody(note.body);
    setNoteLink(note.link || '');
    setNoteFolder(note.folder || 'Loose papers');
    setNoteLinkedTradeId(note.linkedTradeId);
    setNoteLinkedTradeLabel(note.linkedTradeLabel);
    setNoteModalOpen(true);
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = noteTitle.trim() || 'Untitled note';
    const cleanBody = noteBody.trim();
    const cleanLink = noteLink.trim() ? normalizeUrlInput(noteLink) : undefined;
    const nowIso = new Date().toISOString();

    if (editingNoteId) {
      setNotes((prev) => {
        const next = prev
          .map((item) =>
            item.id === editingNoteId
              ? {
                  ...item,
                  title: cleanTitle,
                  body: cleanBody,
                  folder: noteFolder || 'Loose papers',
                  link: cleanLink,
                  linkedTradeId: noteLinkedTradeId,
                  linkedTradeLabel: noteLinkedTradeLabel,
                  updatedAt: nowIso,
                }
              : item
          )
          .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
        writeVaultNotes(next);
        return next;
      });
      onNotify?.('Note updated.', 'success');
    } else {
      const created: VaultRoomNote = {
        id: `vr_note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: cleanTitle,
        body: cleanBody,
        folder: noteFolder || 'Loose papers',
        link: cleanLink,
        linkedTradeId: noteLinkedTradeId,
        linkedTradeLabel: noteLinkedTradeLabel,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setNotes((prev) => {
        const next = [created, ...prev];
        writeVaultNotes(next);
        return next;
      });
      setActiveTab('notes');
      onNotify?.('Note saved to VaultRoom.', 'success');
    }
    setNoteModalOpen(false);
  };

  // Study bar submit
  const handleStartStudy = (e: React.FormEvent) => {
    e.preventDefault();
    if (studyMode === 'chart') {
      const normalized = normalizeUrlInput(chartUrl);
      if (!normalized) {
        openNewNoteModal({ title: 'Chart Study' });
        return;
      }
      const domain = extractDomainLabel(normalized);
      openNewNoteModal({
        title: `Chart Study · ${domain}`,
        link: normalized,
        body: 'Context & liquidity narrative:\n- \n\nKey level & invalidation:\n- ',
      });
      setChartUrl('');
      return;
    }

    const picked = sortedTrades.find((tr) => tr.id === selectedTradeId);
    if (!picked) {
      openNewNoteModal({ title: 'Trade Study' });
      return;
    }
    openNewNoteModal({
      title: `${picked.instrument} ${picked.direction} Study (${picked.date})`,
      body: buildTradeStudyBody(picked, isPrivacyMode),
      folder: 'PipVault',
      linkedTradeId: picked.id,
      linkedTradeLabel: `${picked.instrument} · ${picked.direction} · ${picked.date}`,
    });
  };

  // Folder create handler
  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const exists = allFolders.some((f) => f.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      setActiveFolder(
        allFolders.find((f) => f.toLowerCase() === trimmed.toLowerCase()) || trimmed
      );
      setActiveTab('notes');
      setNewFolderName('');
      setFolderModalOpen(false);
      return;
    }
    const next = [...customFolders, trimmed];
    setCustomFolders(next);
    writeVaultCustomFolders(next);
    setActiveFolder(trimmed);
    setActiveTab('notes');
    setNewFolderName('');
    setFolderModalOpen(false);
    onNotify?.(`Folder "${trimmed}" created.`, 'success');
  };

  // Goal modal helpers
  const openNewGoalModal = () => {
    setEditingGoal(null);
    setGoalTitle('');
    setGoalCategory('Discipline');
    setGoalUnit('%');
    setGoalTarget('90');
    setGoalCurrent('0');
    setGoalDeadline('');
    setGoalModalOpen(true);
  };

  const openEditGoalModal = (goal: Goal) => {
    setEditingGoal(goal);
    setGoalTitle(goal.title);
    setGoalCategory(goal.category);
    setGoalUnit(goal.unit);
    setGoalTarget(String(goal.targetValue));
    setGoalCurrent(String(goal.currentValue));
    setGoalDeadline(goal.deadline || '');
    setGoalModalOpen(true);
  };

  const handleGoalCategoryChange = (cat: GoalCategory) => {
    setGoalCategory(cat);
    if (!editingGoal) {
      if (cat === 'PnL' || cat === 'Account') setGoalUnit('$');
      else if (cat === 'WinRate' || cat === 'Discipline' || cat === 'Risk') setGoalUnit('%');
      else setGoalUnit('R');
    }
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = goalTitle.trim();
    if (!cleanTitle) return;
    const parsedTarget = Math.max(0.01, parseFloat(goalTarget) || 100);
    const parsedCurrent = Math.max(0, parseFloat(goalCurrent) || 0);
    const nowIso = new Date().toISOString();

    if (editingGoal) {
      const updatedGoal: Goal = {
        ...editingGoal,
        title: cleanTitle,
        category: goalCategory,
        unit: goalUnit.trim() || '%',
        targetValue: parsedTarget,
        currentValue: parsedCurrent,
        deadline: goalDeadline.trim() || undefined,
        completed: editingGoal.completed || parsedCurrent >= parsedTarget,
        updatedAt: nowIso,
        updatedAtMs: Date.now(),
      };
      onUpdateGoal(updatedGoal);
      onNotify?.('Goal updated.', 'success');
    } else {
      const createdGoal: Goal = {
        id: `goal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTitle,
        category: goalCategory,
        unit: goalUnit.trim() || '%',
        targetValue: parsedTarget,
        currentValue: parsedCurrent,
        deadline: goalDeadline.trim() || undefined,
        completed: parsedCurrent >= parsedTarget,
        updatedAt: nowIso,
        updatedAtMs: Date.now(),
      };
      onAddGoal(createdGoal);
      onNotify?.('Goal added.', 'success');
    }
    setGoalModalOpen(false);
  };

  // Delete confirmation handler
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'note') {
      setNotes((prev) => {
        const next = prev.filter((item) => item.id !== deleteTarget.id);
        writeVaultNotes(next);
        return next;
      });
      onNotify?.('Note deleted.', 'info');
    } else {
      await onDeleteGoal(deleteTarget.id);
      onNotify?.('Goal removed.', 'info');
    }
    setDeleteTarget(null);
  };

  // Weekly Stillness SVG ring metrics
  const ringR = 22;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - studySummary.weeklyProgressPct / 100);

  return (
    <div className="pv-vaultroom-page pv-screen-enter space-y-6 sm:space-y-8">
      {/* A. EDITORIAL HERO + PROCEDURAL ENGRAVED CANDLESTICK CANVAS */}
      <section
        data-tour-id="vaultroom-entry"
        className="relative overflow-hidden rounded-2xl border border-slate-900/10 dark:border-white/[0.08] pv-glass-card pv-roundable-card px-5 py-6 sm:px-8 sm:py-8"
      >
        <div className="pv-vaultroom-canvas-wrap">
          <EngravedCandlestickCanvas theme={theme} />
        </div>

        <div className="relative z-10 max-w-2xl space-y-4">
          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl md:text-[42px] font-extrabold tracking-tight leading-[1.08]">
              <span className="pv-vaultroom-title-accent">VaultRoom</span>
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              {t('vr.subtitle')}
            </p>
          </div>

          {/* Compact mono stats line */}
          <p className="font-mono text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums tracking-tight">
            {notes.length} {t('vr.notes')}
            <span className="mx-1.5 opacity-45">·</span>
            {allFolders.length} {t('vr.folders')}
            <span className="mx-1.5 opacity-45">·</span>
            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
              {disciplineSummary.monthlyPct}%
            </span>{' '}
            {t('vr.discipline')}
            <span className="mx-1.5 opacity-45">·</span>
            {studySummary.weeklyMins}m {t('vr.thisWeek')}
          </p>

          {/* Action Row */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => openNewNoteModal()}
              className="btn-primary-obsidian inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('vr.newNote')}</span>
            </button>

            <button
              type="button"
              onClick={openNewGoalModal}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl text-sm font-medium border border-slate-900/12 dark:border-white/12 bg-white/75 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/[0.1] text-[#0b1310] dark:text-white transition-colors cursor-pointer"
            >
              <Target className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>{t('vr.newGoal')}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsStillnessOpen(true)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl text-sm font-medium border border-emerald-600/30 dark:border-emerald-400/25 bg-emerald-500/[0.09] hover:bg-emerald-500/[0.15] text-emerald-800 dark:text-emerald-300 transition-colors cursor-pointer"
            >
              <Wind className="w-4 h-4" />
              <span>{t('vr.enterStillness')}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsSearchOpen((prev) => !prev)}
              aria-expanded={isSearchOpen}
              className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 rounded-xl text-sm font-medium border transition-colors cursor-pointer ${
                isSearchOpen
                  ? 'border-emerald-600/40 dark:border-emerald-400/40 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300'
                  : 'border-slate-900/12 dark:border-white/12 bg-white/60 dark:bg-white/[0.04] hover:bg-white dark:hover:bg-white/[0.09] text-slate-700 dark:text-slate-200'
              }`}
            >
              <Search className="w-4 h-4" />
              <span>{t('vr.search')}</span>
            </button>
          </div>
        </div>
      </section>

      {/* B. RANDOM VERIFIED DEEP QUOTE BLOCK (Editorial, Hairline Open-Flow — No Left Accent Border) */}
      <section className="px-1 sm:px-2 py-2 flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-900/10 dark:border-white/[0.07] pb-6">
        <figure className="space-y-2.5 max-w-3xl min-w-0">
          <div className="font-mono text-[10px] font-semibold tracking-[0.22em] uppercase text-emerald-700 dark:text-emerald-400">
            {quoteState.quote.kicker}
          </div>
          <blockquote className="text-lg sm:text-xl md:text-[22px] font-medium leading-[1.45] tracking-[-0.015em] text-[#0b1310] dark:text-slate-100">
            “{quoteState.quote.text}”
          </blockquote>
          <figcaption className="font-mono text-[11px] tracking-[0.14em] uppercase text-slate-500 dark:text-slate-400">
            — {quoteState.quote.author}
          </figcaption>
        </figure>

        <button
          type="button"
          onClick={handleShuffleQuote}
          aria-label="Next reflection quote"
          title="Next quote"
          className="self-start sm:self-end inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.08] text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors cursor-pointer shrink-0"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </section>

      {/* C. INTEGRATED DISCIPLINE, STILLNESS & GOALS DECK (12-col desktop, stacks cleanly on mobile/tablet) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT 5 COLS: Monthly Discipline + Weekly Study & Stillness Ring */}
        <div className="lg:col-span-5 min-w-0 pv-glass-card pv-roundable-card rounded-2xl border border-slate-900/10 dark:border-white/[0.08] p-5 sm:p-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            {/* Monthly Discipline Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-slate-500 dark:text-slate-400">
                  {t('vr.monthlyDiscipline')}
                </p>
                <div className="mt-1 flex items-baseline gap-2.5 flex-wrap">
                  <AnimatedGlassNumber
                    value={disciplineSummary.monthlyPct}
                    suffix="%"
                    formatOptions={INT_FORMAT}
                    glow={disciplineSummary.monthlyPct >= 75 ? 'green' : 'neutral'}
                    className="text-3xl sm:text-4xl font-bold tracking-tight"
                  />
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {disciplineSummary.todayCheckedCount}/{disciplineSummary.totalRules} {t('vr.today').toLowerCase()}
                    {disciplineSummary.streakDays > 0 ? ` · ${disciplineSummary.streakDays}d streak` : ''}
                  </span>
                </div>
              </div>
            </div>

            {/* 7-Day Adherence Mini Bar Strip */}
            <div className="grid grid-cols-7 gap-1.5 pt-1" aria-label="7-day discipline history">
              {disciplineSummary.last7Days.map((day) => {
                const ratio = Math.max(0.08, day.pct / 100);
                return (
                  <div key={day.dateKey} className="flex flex-col items-center gap-1.5 min-w-0">
                    <div className="w-full h-11 rounded-lg pv-track-bg bg-slate-900/[0.06] dark:bg-white/[0.05] overflow-hidden flex items-end p-0.5">
                      <div
                        className={`w-full h-full rounded-[5px] pv-analytics-bar-y ${
                          day.pct >= 75
                            ? 'bg-emerald-500 dark:bg-emerald-400'
                            : day.pct > 0
                            ? 'bg-emerald-500/55 dark:bg-emerald-400/55'
                            : 'bg-slate-400/20 dark:bg-white/10'
                        }`}
                        style={{ transform: `scaleY(${ratio})` }}
                      />
                    </div>
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        day.isToday
                          ? 'font-bold text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {day.dayLabel}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Daily Rule Check-ins */}
            <div className="space-y-1.5 pt-1">
              {effectiveRules.map((rule) => {
                const checked = disciplineSummary.todayChecked.includes(rule);
                return (
                  <button
                    key={rule}
                    type="button"
                    onClick={() => handleToggleDailyRule(rule)}
                    aria-pressed={checked}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-left transition-colors cursor-pointer border ${
                      checked
                        ? 'border-emerald-600/30 dark:border-emerald-400/25 bg-emerald-500/[0.09]'
                        : 'border-transparent hover:border-slate-900/10 dark:hover:border-white/10 hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? 'bg-emerald-600 dark:bg-emerald-500 text-white'
                          : 'border border-slate-400/50 dark:border-white/20 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" strokeWidth={3} />
                    </span>
                    <span
                      className={`text-sm leading-snug min-w-0 break-words ${
                        checked
                          ? 'text-[#0b1310] dark:text-emerald-100 font-medium'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {rule}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hairline-Separated Weekly Study & Stillness Ring Footer */}
          <div className="pt-4 border-t border-slate-900/10 dark:border-white/[0.08] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative w-14 h-14 shrink-0">
                <svg viewBox="0 0 56 56" className="w-full h-full -rotate-90" aria-hidden="true">
                  <circle
                    cx="28"
                    cy="28"
                    r={ringR}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3.5"
                    className="text-slate-900/10 dark:text-white/10"
                  />
                  <circle
                    cx="28"
                    cy="28"
                    r={ringR}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    className="pv-analytics-ring text-emerald-600 dark:text-emerald-400"
                  />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center font-mono text-[11px] font-semibold tabular-nums text-[#0b1310] dark:text-white">
                  {studySummary.weeklyProgressPct}%
                </span>
              </div>

              <div className="min-w-0">
                <p className="font-mono text-[10px] font-semibold tracking-[0.16em] uppercase text-slate-500 dark:text-slate-400">
                  {t('vr.thisWeekUpper')} · {studySummary.weeklyMins}/{WEEKLY_STUDY_GOAL_MINS}m
                </p>
                <p className="text-sm font-medium text-[#0b1310] dark:text-white tabular-nums mt-0.5">
                  {t('vr.today')} {studySummary.todayMins} min
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsStillnessOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors shrink-0 cursor-pointer"
            >
              <span>{t('vr.enterStillness')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* RIGHT 7 COLS: Goals Card (Preserves 100% existing Goal persistence + Privacy Mode masking) */}
        <div className="lg:col-span-7 min-w-0 pv-glass-card pv-roundable-card rounded-2xl border border-slate-900/10 dark:border-white/[0.08] p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-semibold tracking-[0.18em] uppercase text-slate-500 dark:text-slate-400">
                {t('vr.goals')}
              </p>
              <p className="font-mono text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {completedGoalsCount} / {goals.length} completed
              </p>
            </div>

            <button
              type="button"
              onClick={openNewGoalModal}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border border-slate-900/12 dark:border-white/12 bg-white/70 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/[0.1] text-[#0b1310] dark:text-white transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{t('vr.newGoal')}</span>
            </button>
          </div>

          {goals.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 rounded-xl border border-dashed border-slate-900/12 dark:border-white/10">
              <Target className="w-7 h-7 text-slate-400 dark:text-slate-500 mb-2.5" />
              <p className="text-sm font-medium text-[#0b1310] dark:text-slate-200">
                No active targets yet.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                Set a discipline, win-rate, or account milestone to track right beside your study room.
              </p>
              <button
                type="button"
                onClick={openNewGoalModal}
                className="mt-4 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-400 border border-emerald-600/30 dark:border-emerald-400/25 bg-emerald-500/[0.08] hover:bg-emerald-500/[0.14] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('vr.newGoal')}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {goals.map((goal) => {
                const rawPct =
                  goal.targetValue > 0 ? (goal.currentValue / goal.targetValue) * 100 : 0;
                const progressPct = goal.completed ? 100 : Math.max(0, Math.min(100, rawPct));
                const maskMoney = isPrivacyMode && isDollarGoal(goal);
                const prefixUnit = goal.unit === '$' ? '$' : '';
                const suffixUnit = goal.unit === '$' ? '' : goal.unit;

                return (
                  <div
                    key={goal.id}
                    className={`rounded-xl border p-4 transition-colors ${
                      goal.completed
                        ? 'border-emerald-600/25 dark:border-emerald-400/25 bg-emerald-500/[0.06]'
                        : 'border-slate-900/10 dark:border-white/[0.07] bg-white/45 dark:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onToggleGoal(goal.id)}
                          aria-label={goal.completed ? 'Mark goal incomplete' : 'Mark goal complete'}
                          className="min-w-[36px] min-h-[36px] -ml-1.5 -mt-1 flex items-center justify-center rounded-lg text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer shrink-0"
                        >
                          {goal.completed ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Circle className="w-5 h-5" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <h3
                            className={`text-sm sm:text-[15px] font-semibold leading-snug break-words ${
                              goal.completed
                                ? 'line-through text-slate-500 dark:text-slate-400'
                                : 'text-[#0b1310] dark:text-white'
                            }`}
                          >
                            {goal.title}
                          </h3>
                          <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                            {goal.category}
                            {goal.deadline ? ` · Due ${goal.deadline}` : ''}
                            {' · '}
                            {Math.round(progressPct)}%
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditGoalModal(goal)}
                          aria-label={`Edit ${goal.title}`}
                          className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-[#0b1310] dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({ kind: 'goal', id: goal.id, title: goal.title })
                          }
                          aria-label={`Delete ${goal.title}`}
                          className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Progress Value + GPU scaleX Bar */}
                    <div className="mt-3 space-y-2 pl-8">
                      <div className="flex items-baseline justify-between gap-2 font-mono text-xs tabular-nums">
                        <span className="font-semibold text-[#0b1310] dark:text-white">
                          {maskMoney ? (
                            <span className="pv-privacy-morph">••••</span>
                          ) : (
                            <AnimatedGlassNumber
                              value={goal.currentValue}
                              prefix={prefixUnit}
                              suffix={suffixUnit}
                              formatOptions={DEC_FORMAT}
                              tier="secondary"
                              glow={goal.completed ? 'green' : 'neutral'}
                              className="text-xs font-semibold"
                            />
                          )}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {maskMoney ? (
                            <span className="pv-privacy-morph">/ ••••</span>
                          ) : (
                            <>
                              / {prefixUnit}
                              {goal.targetValue.toLocaleString('en-US')}
                              {suffixUnit}
                            </>
                          )}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full pv-track-bg bg-slate-900/10 dark:bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full w-full rounded-full bg-emerald-600 dark:bg-emerald-400 pv-analytics-bar-x"
                          style={{ transform: `scaleX(${Math.max(0.015, progressPct / 100)})` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* D. CHART / MY TRADE STUDY BAR */}
      <section className="pv-glass-card pv-roundable-card rounded-2xl border border-slate-900/10 dark:border-white/[0.08] p-4 sm:p-5">
        <form onSubmit={handleStartStudy} className="flex flex-col md:flex-row md:items-center gap-3">
          {/* Segmented Chart | My Trade Switcher */}
          <div className="inline-flex items-center p-1 rounded-xl pv-seg-tray bg-slate-900/[0.05] dark:bg-white/[0.05] border border-slate-900/10 dark:border-white/10 self-start shrink-0">
            <button
              type="button"
              onClick={() => setStudyMode('chart')}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                studyMode === 'chart'
                  ? 'pv-seg-active bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t('vr.chart')}
            </button>
            <button
              type="button"
              onClick={() => setStudyMode('trade')}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                studyMode === 'trade'
                  ? 'pv-seg-active bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t('vr.myTrade')}
            </button>
          </div>

          {/* Input or Trade Selector */}
          <div className="flex-1 min-w-0">
            {studyMode === 'chart' ? (
              <input
                type="url"
                inputMode="url"
                value={chartUrl}
                onChange={(e) => setChartUrl(e.target.value)}
                placeholder="Paste a TradingView, YouTube, or Loom chart link to study…"
                className="pv-vaultroom-field w-full min-h-[44px] px-3.5 rounded-xl"
              />
            ) : (
              <select
                value={selectedTradeId}
                onChange={(e) => setSelectedTradeId(e.target.value)}
                aria-label="Select a trade to study"
                className="pv-vaultroom-field w-full min-h-[44px] px-3.5 rounded-xl"
              >
                {sortedTrades.length === 0 ? (
                  <option value="">No trades logged in this account yet</option>
                ) : (
                  sortedTrades.slice(0, 60).map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {formatTradeOptionLabel(tr, isPrivacyMode)}
                    </option>
                  ))
                )}
              </select>
            )}
          </div>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white preserve-white transition-colors shrink-0 cursor-pointer"
          >
            <span>{t('vr.study')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </section>

      {/* E. HORIZONTAL FOLDER BAR + INLINE SEARCH + NOTES / BOARDS STREAM */}
      <section className="space-y-4">
        {/* Horizontal Folder Rail (NO duplicate inner sidebar) */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pv-no-scrollbar py-0.5 min-w-0 flex-1">
            {(['All', ...allFolders] as string[]).map((folderName) => {
              const isSelected = activeTab === 'notes' && activeFolder === folderName;
              const label = folderName === 'All' ? t('vr.all') : folderName;
              const count =
                folderName === 'All'
                  ? notes.length
                  : notes.filter((n) => n.folder === folderName).length;

              return (
                <button
                  key={folderName}
                  type="button"
                  onClick={() => {
                    setActiveTab('notes');
                    setActiveFolder(folderName);
                  }}
                  className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-emerald-600/45 dark:border-emerald-400/40 bg-emerald-500/[0.13] text-emerald-800 dark:text-emerald-300 font-semibold'
                      : 'border-slate-900/10 dark:border-white/10 bg-white/55 dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08]'
                  }`}
                >
                  <span>{label}</span>
                  <span className="font-mono text-[11px] opacity-70 tabular-nums">{count}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setFolderModalOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 border border-dashed border-slate-900/20 dark:border-white/20 text-slate-600 dark:text-slate-300 hover:border-emerald-600/50 dark:hover:border-emerald-400/50 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>+ {t('vr.folder')}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('boards')}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                activeTab === 'boards'
                  ? 'border-emerald-600/45 dark:border-emerald-400/40 bg-emerald-500/[0.13] text-emerald-800 dark:text-emerald-300 font-semibold'
                  : 'border-slate-900/10 dark:border-white/10 bg-white/55 dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>{t('vr.boards')}</span>
            </button>
          </div>
        </div>

        {/* Expandable Inline Search Bar */}
        {isSearchOpen && (
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('vr.searchPlaceholder')}
              autoFocus
              className="pv-vaultroom-field w-full min-h-[46px] pl-10 pr-10 rounded-xl"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#0b1310] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Notes Stream or Boards Coming-Soon View */}
        {activeTab === 'boards' ? (
          <div className="pv-glass-card pv-roundable-card rounded-2xl border border-slate-900/10 dark:border-white/[0.08] px-6 py-14 text-center flex flex-col items-center justify-center gap-3">
            <div className="w-12 h-12 rounded-2xl border border-emerald-600/25 dark:border-emerald-400/25 bg-emerald-500/[0.09] flex items-center justify-center text-emerald-700 dark:text-emerald-400">
              <LayoutGrid className="w-5 h-5" />
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-[#0b1310] dark:text-white">
              {t('vr.boards')}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md leading-relaxed">
              {t('vr.boardsSoon')}
            </p>
          </div>
        ) : (
          <div className="pv-glass-card pv-roundable-card rounded-2xl border border-slate-900/10 dark:border-white/[0.08] overflow-hidden">
            {/* Hairline Stream Header */}
            <div className="px-5 py-3.5 border-b border-slate-900/10 dark:border-white/[0.07] flex items-center justify-between gap-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400 tabular-nums">
                {t('vr.recent')}
                <span className="mx-1.5 opacity-45">·</span>
                {filteredNotes.length} {t('vr.notes')}
                <span className="mx-1.5 opacity-45">·</span>
                <span className="text-[#0b1310] dark:text-slate-200 font-semibold">
                  {activeFolder === 'All' ? t('vr.all') : activeFolder}
                </span>
              </p>
            </div>

            {filteredNotes.length === 0 ? (
              <div className="px-6 py-12 text-center flex flex-col items-center gap-3">
                <FileText className="w-7 h-7 text-slate-400 dark:text-slate-500" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-[#0b1310] dark:text-slate-200">
                    {searchQuery ? 'No matching notes found.' : 'Your quiet desk is open.'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                    {searchQuery
                      ? 'Try a different keyword or switch back to All folders.'
                      : 'Capture a market observation, tape study, or post-session reflection.'}
                  </p>
                </div>
                {!searchQuery && (
                  <button
                    type="button"
                    onClick={() => openNewNoteModal()}
                    className="mt-1 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-400 border border-emerald-600/30 dark:border-emerald-400/25 bg-emerald-500/[0.08] hover:bg-emerald-500/[0.14] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('vr.newNote')}</span>
                  </button>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-slate-900/[0.08] dark:divide-white/[0.06]">
                {filteredNotes.map((note) => {
                  const words = countNoteWords(note.body);
                  const snippet = note.body.replace(/\s+/g, ' ').trim();
                  const dateLabel = formatDate(note.updatedAt);

                  return (
                    <li key={note.id} className="group">
                      <div className="px-4 sm:px-5 py-3.5 flex items-start sm:items-center justify-between gap-3 hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03] transition-colors">
                        <button
                          type="button"
                          onClick={() => openEditNoteModal(note)}
                          className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span className="mt-0.5 w-9 h-9 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-white/[0.04] flex items-center justify-center text-emerald-700 dark:text-emerald-400 shrink-0">
                            {note.link ? (
                              <Link2 className="w-4 h-4" />
                            ) : (
                              <FileText className="w-4 h-4" />
                            )}
                          </span>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-baseline justify-between gap-3">
                              <h3 className="text-sm sm:text-[15px] font-semibold text-[#0b1310] dark:text-white truncate">
                                {note.title}
                              </h3>
                              {/* Desktop inline metadata */}
                              <span className="hidden sm:inline-block font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                                {note.folder}
                                {dateLabel ? ` · ${dateLabel}` : ''}
                                {` · ${words}w`}
                              </span>
                            </div>

                            {snippet && (
                              <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-400 line-clamp-1">
                                {snippet}
                              </p>
                            )}

                            {/* Mobile stacked compact mono sub-line */}
                            <p className="sm:hidden font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {note.folder}
                              {dateLabel ? ` · ${dateLabel}` : ''}
                              {` · ${words}w`}
                              {note.link ? ` · ${extractDomainLabel(note.link)}` : ''}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          {note.link && (
                            <a
                              href={note.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="Open study link"
                              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-500/10 transition-colors"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({ kind: 'note', id: note.id, title: note.title })
                            }
                            aria-label={`Delete ${note.title}`}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* FULLSCREEN STILLNESS OVERLAY */}
      <StillnessOverlay
        isOpen={isStillnessOpen}
        quote={quoteState.quote}
        onLeave={handleLeaveStillness}
      />

      {/* NOTE EDITOR MODAL (.pv-popup-surface) */}
      {noteModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
            onClick={() => setNoteModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={editingNoteId ? 'Edit Note' : 'New Note'}
              className="pv-popup-surface pv-locked-frost w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-900/15 dark:border-white/15 p-5 sm:p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-900/10 dark:border-white/10">
                <h2 className="text-base sm:text-lg font-bold text-[#0b1310] dark:text-white">
                  {editingNoteId ? 'Edit Note' : t('vr.newNote')}
                </h2>
                <button
                  type="button"
                  onClick={() => setNoteModalOpen(false)}
                  aria-label="Close modal"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-[#0b1310] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveNote} className="mt-4 space-y-4">
                <div className="space-y-1.5">
                  <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                    Title
                  </label>
                  <input
                    type="text"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="London session liquidity study…"
                    autoFocus
                    className="pv-vaultroom-field w-full min-h-[46px] px-3.5 rounded-xl font-medium"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                      {t('vr.folder')}
                    </label>
                    <select
                      value={noteFolder}
                      onChange={(e) => setNoteFolder(e.target.value)}
                      className="pv-vaultroom-field w-full min-h-[46px] px-3.5 rounded-xl"
                    >
                      {allFolders.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                      Chart / Study Link (optional)
                    </label>
                    <input
                      type="url"
                      inputMode="url"
                      value={noteLink}
                      onChange={(e) => setNoteLink(e.target.value)}
                      placeholder="https://www.tradingview.com/x/..."
                      className="pv-vaultroom-field w-full min-h-[46px] px-3.5 rounded-xl"
                    />
                  </div>
                </div>

                {noteLinkedTradeLabel && (
                  <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                    Linked trade: {noteLinkedTradeLabel}
                  </p>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                      Notes
                    </label>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {countNoteWords(noteBody)} words
                    </span>
                  </div>
                  <textarea
                    rows={8}
                    value={noteBody}
                    onChange={(e) => setNoteBody(e.target.value)}
                    placeholder="Write clearly. Observe price, structure, and your state of mind without rush…"
                    className="pv-vaultroom-field w-full p-3.5 rounded-xl resize-y min-h-[180px]"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setNoteModalOpen(false)}
                    className="min-h-[44px] px-4 rounded-xl text-sm font-medium border border-slate-900/12 dark:border-white/12 text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    {t('vr.cancel')}
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white preserve-white transition-colors cursor-pointer"
                  >
                    {t('vr.save')}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* GOAL CREATE / EDIT MODAL (.pv-popup-surface) */}
      {goalModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
            onClick={() => setGoalModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={editingGoal ? 'Edit Goal' : 'New Goal'}
              className="pv-popup-surface pv-locked-frost w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-900/15 dark:border-white/15 p-5 sm:p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-900/10 dark:border-white/10">
                <h2 className="text-base sm:text-lg font-bold text-[#0b1310] dark:text-white">
                  {editingGoal ? 'Edit Goal' : t('vr.newGoal')}
                </h2>
                <button
                  type="button"
                  onClick={() => setGoalModalOpen(false)}
                  aria-label="Close modal"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-[#0b1310] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveGoal} className="mt-4 space-y-4">
                <div className="space-y-1.5">
                  <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                    Goal Title
                  </label>
                  <input
                    type="text"
                    required
                    value={goalTitle}
                    onChange={(e) => setGoalTitle(e.target.value)}
                    placeholder="e.g., 90% rule adherence this month"
                    autoFocus
                    className="pv-vaultroom-field w-full min-h-[46px] px-3.5 rounded-xl"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                      Category
                    </label>
                    <select
                      value={goalCategory}
                      onChange={(e) => handleGoalCategoryChange(e.target.value as GoalCategory)}
                      className="pv-vaultroom-field w-full min-h-[46px] px-3.5 rounded-xl"
                    >
                      {GOAL_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                      Unit
                    </label>
                    <input
                      type="text"
                      value={goalUnit}
                      onChange={(e) => setGoalUnit(e.target.value)}
                      placeholder="$, %, R, days"
                      className="pv-vaultroom-field w-full min-h-[46px] px-3.5 rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                      Current Progress
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={goalCurrent}
                      onChange={(e) => setGoalCurrent(e.target.value)}
                      className="pv-vaultroom-field w-full min-h-[46px] px-3.5 rounded-xl font-mono tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                      Target Value
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={goalTarget}
                      onChange={(e) => setGoalTarget(e.target.value)}
                      className="pv-vaultroom-field w-full min-h-[46px] px-3.5 rounded-xl font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                    Target Date (optional)
                  </label>
                  <input
                    type="date"
                    value={goalDeadline}
                    onChange={(e) => setGoalDeadline(e.target.value)}
                    className="pv-vaultroom-field w-full min-h-[46px] px-3.5 rounded-xl"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setGoalModalOpen(false)}
                    className="min-h-[44px] px-4 rounded-xl text-sm font-medium border border-slate-900/12 dark:border-white/12 text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    {t('vr.cancel')}
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white preserve-white transition-colors cursor-pointer"
                  >
                    {t('vr.save')}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* NEW FOLDER MINI MODAL (.pv-popup-surface — NO window.prompt) */}
      {folderModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
            onClick={() => setFolderModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="New Folder"
              className="pv-popup-surface pv-locked-frost w-full max-w-sm rounded-2xl border border-slate-900/15 dark:border-white/15 p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-900/10 dark:border-white/10">
                <h2 className="text-base font-bold text-[#0b1310] dark:text-white">
                  New {t('vr.folder')}
                </h2>
                <button
                  type="button"
                  onClick={() => setFolderModalOpen(false)}
                  aria-label="Close modal"
                  className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:text-[#0b1310] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateFolder} className="mt-4 space-y-4">
                <input
                  type="text"
                  required
                  maxLength={36}
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="e.g., NY Open, Tape Reading, Psychology"
                  autoFocus
                  className="pv-vaultroom-field w-full min-h-[46px] px-3.5 rounded-xl"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setFolderModalOpen(false)}
                    className="min-h-[44px] px-4 rounded-xl text-sm font-medium border border-slate-900/12 dark:border-white/12 text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    {t('vr.cancel')}
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white preserve-white transition-colors cursor-pointer"
                  >
                    {t('vr.save')}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* DELETE CONFIRMATION MODAL (.pv-popup-surface — NO window.confirm) */}
      {deleteTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
            onClick={() => setDeleteTarget(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Confirm deletion"
              className="pv-popup-surface pv-locked-frost w-full max-w-sm rounded-2xl border border-slate-900/15 dark:border-white/15 p-5 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="space-y-1.5">
                <h2 className="text-base font-bold text-[#0b1310] dark:text-white">
                  Delete {deleteTarget.kind === 'note' ? 'note' : 'goal'}?
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 break-words">
                  “{deleteTarget.title}” will be removed permanently.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="min-h-[44px] px-4 rounded-xl text-sm font-medium border border-slate-900/12 dark:border-white/12 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {t('vr.cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="min-h-[44px] px-4 rounded-xl text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white preserve-white transition-colors cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
