import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Send,
  Sparkles,
  Bot,
  User,
  Trash2,
  Maximize2,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  Layers,
  ArrowRight,
  RefreshCw,
  Target,
  ShieldAlert,
  ChevronDown,
  HelpCircle,
  Zap,
  MessageSquare,
  Flame,
  Award,
} from 'lucide-react';
import Markdown from 'react-markdown';
import { Trade, Account, TradingPlan, PsychologyLog, JournalEntry } from '../types';
import { geminiKeyService } from '../services/geminiKey';

export interface CoachMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  tradeId?: string;
  isStreaming?: boolean;
}

interface CoachDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  selectedTrade: Trade | null;
  trades: Trade[];
  activeAccount?: Account;
  tradingPlan?: TradingPlan;
  psychologyLogs?: PsychologyLog[];
  journalEntries?: JournalEntry[];
  onSelectTrade: (trade: Trade | null) => void;
  onOpenFullView?: () => void;
  initialPrompt?: string;
}

export const CoachDrawer: React.FC<CoachDrawerProps> = ({
  isOpen,
  onClose,
  selectedTrade,
  trades,
  activeAccount,
  tradingPlan,
  psychologyLogs = [],
  journalEntries = [],
  onSelectTrade,
  onOpenFullView,
  initialPrompt,
}) => {
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isTradePickerOpen, setIsTradePickerOpen] = useState(false);
  const [isBatchMode, setIsBatchMode] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Storage key based on trade or general
  const currentStorageKey = selectedTrade
    ? `pipvault_coach_trade_${selectedTrade.id}`
    : isBatchMode
    ? `pipvault_coach_batch_session`
    : `pipvault_coach_general_chat`;

  // Load chat history for the active trade or session
  useEffect(() => {
    if (!isOpen) return;

    const saved = localStorage.getItem(currentStorageKey) || (selectedTrade ? localStorage.getItem(`surgex_coach_trade_${selectedTrade.id}`) : localStorage.getItem('surgex_coach_general_chat'));
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const cleaned = parsed.filter((m: CoachMessage) => m && m.content && m.content.trim().length > 0);
          setMessages(cleaned);
        } else {
          setMessages([]);
        }
      } catch (e) {
        console.warn('Failed to parse coach chat:', e);
        setMessages([]);
      }
    } else {
      // Default welcome message from Coach
      let welcomeText = '';
      if (selectedTrade) {
        const isWin = selectedTrade.netPnL > 0;
        const pnlFormatted = selectedTrade.netPnL >= 0 ? `+$${selectedTrade.netPnL.toFixed(2)}` : `-$${Math.abs(selectedTrade.netPnL).toFixed(2)}`;
        welcomeText = `Looking at your **${selectedTrade.instrument}** ${selectedTrade.direction} (${pnlFormatted}, ${selectedTrade.rMultiple >= 0 ? '+' : ''}${selectedTrade.rMultiple}R on ${selectedTrade.setup || 'setup'}).\n\nI've pulled your execution data, risk levels, and recent journal history. Click **"Analyze This Trade"** below or ask me anything directly about this execution, sizing, or whether you stuck to your plan.`;
      } else if (isBatchMode) {
        welcomeText = `Ready to audit your recent batch of trades. I'll look for recurring leaks across your last 5-10 trades — like moving stops, sizing up on tilt, or skipping setups. Click **"Audit Last 5 Trades"** to get started.`;
      } else {
        welcomeText = `What's on your mind today? We can dissect any trade from your journal, run a batch review of recent executions, or talk mindset and risk discipline.`;
      }

      setMessages([
        {
          id: 'welcome-msg',
          role: 'assistant',
          content: welcomeText,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          tradeId: selectedTrade?.id,
        },
      ]);
    }
  }, [isOpen, selectedTrade?.id, isBatchMode]);

  // Handle auto-initial prompt (e.g. from trade detail or save)
  useEffect(() => {
    if (isOpen && initialPrompt && !isStreaming) {
      handleSendMessage(initialPrompt);
    }
  }, [isOpen, initialPrompt]);

  // Auto-scroll to bottom of chat
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isStreaming]);

  // Persist messages to storage
  const persistMessages = (newMessages: CoachMessage[]) => {
    try {
      localStorage.setItem(currentStorageKey, JSON.stringify(newMessages));
    } catch (e) {
      console.warn('Storage save failed:', e);
    }
  };

  // Compile trade context and stats
  const buildContextPayload = () => {
    const totalTrades = trades.length;
    const wins = trades.filter((t) => t.result === 'WIN').length;
    const losses = trades.filter((t) => t.result === 'LOSS').length;
    const winRate = totalTrades > 0 ? ((wins / totalTrades) * 100).toFixed(1) : '0';
    const totalPnL = trades.reduce((acc, t) => acc + (t.netPnL || 0), 0);
    const avgRR = totalTrades > 0 ? (trades.reduce((acc, t) => acc + (t.rMultiple || 0), 0) / totalTrades).toFixed(2) : '0';

    // Streak calculation
    let currentStreak = '0';
    if (trades.length > 0) {
      const sorted = [...trades].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      const firstResult = sorted[0].result;
      let count = 0;
      for (const t of sorted) {
        if (t.result === firstResult) count++;
        else break;
      }
      currentStreak = `${count} ${firstResult === 'WIN' ? 'Wins' : firstResult === 'LOSS' ? 'Losses' : 'Break-evens'} in a row`;
    }

    // Frequent mistakes
    const mistakeCounts: Record<string, number> = {};
    trades.forEach((t) => {
      if (Array.isArray(t.mistakes)) {
        t.mistakes.forEach((m) => {
          mistakeCounts[m] = (mistakeCounts[m] || 0) + 1;
        });
      }
    });
    const topMistakes = Object.entries(mistakeCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([m, c]) => `${m} (${c}x)`);

    // Recent trades summaries (last 8)
    const recentTradesSummary = trades
      .slice(0, 8)
      .map(
        (t, idx) =>
          `#${idx + 1} [${t.date} ${t.session || ''}] ${t.instrument} ${t.direction} -> ${t.result} (PnL: $${t.netPnL.toFixed(2)}, ${t.rMultiple}R, Risk: $${t.riskAmount || 0}) | Setup: ${t.setup} | Mistakes: ${t.mistakes?.join(', ') || 'None'}`
      )
      .join('\n');

    return {
      selectedTrade: selectedTrade || null,
      recentStats: {
        totalTrades,
        winRate,
        totalPnL: totalPnL.toFixed(2),
        avgRR,
        currentStreak,
        topMistakes,
      },
      recentTradesSummary,
      account: activeAccount,
      plan: tradingPlan,
      recentJournals: journalEntries.slice(0, 3).map((j) => `[${j.date}] How Traded: "${j.howTraded}" | Improvements: "${j.improvements}"`).join('\n'),
      recentPsychLogs: psychologyLogs.slice(0, 3).map((p) => `[${p.date}] Mood: ${p.mood} | Stress: ${p.stressLevel}/5 | Notes: "${p.notes}"`).join('\n'),
    };
  };

  // Send message and stream response
  const handleSendMessage = async (customPrompt?: string) => {
    const textToSend = (customPrompt || inputValue).trim();
    if (!textToSend || isStreaming) return;

    const userMessageId = `user-${Date.now()}`;
    const assistantMessageId = `asst-${Date.now() + 1}`;

    const newUserMessage: CoachMessage = {
      id: userMessageId,
      role: 'user',
      content: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      tradeId: selectedTrade?.id,
    };

    const initialAssistantMessage: CoachMessage = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      tradeId: selectedTrade?.id,
      isStreaming: true,
    };

    const updatedHistory = [...messages, newUserMessage];
    setMessages([...updatedHistory, initialAssistantMessage]);
    setInputValue('');
    setIsStreaming(true);

    // Abort previous if any
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch('/api/coach/chat', {
        method: 'POST',
        headers: geminiKeyService.getHeaders(),
        body: JSON.stringify({
          message: textToSend,
          history: updatedHistory.slice(-8).map((m) => ({
            role: m.role,
            text: m.content,
          })),
          context: buildContextPayload(),
          preferredModel: geminiKeyService.getPreferredModel(),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Server returned ${response.status}`);
      }

      if (!response.body) {
        throw new Error('ReadableStream not supported in response.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let accumulatedText = '';
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const trimmed = rawLine.trim();
          if (!trimmed || !trimmed.startsWith('data:')) continue;
          const dataStr = trimmed.replace(/^data:\s*/, '').trim();
          if (!dataStr || dataStr === '[DONE]') continue;

          try {
            const parsed = JSON.parse(dataStr);
            if (parsed.text) {
              accumulatedText += parsed.text;
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantMessageId
                    ? { ...msg, content: accumulatedText, isStreaming: true }
                    : msg
                )
              );
            }
          } catch (jsonErr) {
            // ignore partial JSON or fragmented chunk
          }
        }
      }

      // Finalize message
      const finalAssistantMessage: CoachMessage = {
        id: assistantMessageId,
        role: 'assistant',
        content: accumulatedText || "Got your trade data. Let's dig in.",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        tradeId: selectedTrade?.id,
        isStreaming: false,
      };

      const finalMessagesList = [...updatedHistory, finalAssistantMessage];
      setMessages(finalMessagesList);
      persistMessages(finalMessagesList);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        console.log('Stream request aborted.');
        return;
      }
      console.warn('Coach stream error, attempting fallback:', err);

      let fallbackText = '';
      try {
        const fallbackRes = await fetch('/api/chat', {
          method: 'POST',
          headers: geminiKeyService.getHeaders(),
          body: JSON.stringify({
            message: textToSend,
            history: updatedHistory.slice(-8).map((m) => ({ role: m.role, text: m.content })),
            context: buildContextPayload(),
            preferredModel: geminiKeyService.getPreferredModel(),
          }),
        });
        if (fallbackRes.ok) {
          const fallbackData = await fallbackRes.json();
          if (fallbackData?.reply) {
            fallbackText = fallbackData.reply;
          }
        }
      } catch (fallbackErr) {
        console.error('Fallback error:', fallbackErr);
      }

      const errorMessage: CoachMessage = {
        id: assistantMessageId,
        role: 'assistant',
        content: fallbackText || "Couldn't complete that analysis right this second. Check that your trade parameters are in order and shoot me that question again.",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        tradeId: selectedTrade?.id,
        isStreaming: false,
      };

      const finalMessagesList = [...updatedHistory, errorMessage];
      setMessages(finalMessagesList);
      persistMessages(finalMessagesList);
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const handleClearHistory = () => {
    localStorage.removeItem(currentStorageKey);
    setMessages([]);
  };

  // Contextual chips for easy 1-click coaching
  const getPromptSuggestions = () => {
    if (selectedTrade) {
      const isWin = selectedTrade.netPnL > 0;
      if (isWin) {
        return [
          'Audit my execution on this winner',
          'Did I follow my plan or just get lucky?',
          'Could I have let this run for more R?',
          'Check if my stop loss was placed correctly',
        ];
      } else {
        return [
          'Dissect why this trade lost',
          'Did I oversize or revenge trade here?',
          'Was my entry premature?',
          'What is the #1 rule I broke on this trade?',
        ];
      }
    }

    if (isBatchMode) {
      return [
        'Audit my last 5 trades for bad habits',
        'Am I revenge trading after losses?',
        'Which setup is giving me the most trouble?',
        'Give me a pre-market mindset reset',
      ];
    }

    return [
      'Audit my biggest losing trade',
      'What setup has my highest win rate?',
      'Am I taking too much risk on average?',
      'Give me straight motivation for tomorrow',
    ];
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 overflow-hidden font-sans">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-xs transition-opacity"
        />

        {/* Slide-In Drawer Panel */}
        <div className="fixed inset-y-0 right-0 max-w-full flex pl-6 sm:pl-10">
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="w-screen max-w-xl bg-white dark:bg-[#0f131c] border-l border-slate-200 dark:border-[#222838] shadow-2xl flex flex-col h-full overflow-hidden"
          >
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-[#202636] bg-slate-50/80 dark:bg-[#131722]/90 backdrop-blur-md flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {/* Seasoned Mentor Avatar */}
                <div className="relative w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-sky-400 p-0.5 shadow-md flex-shrink-0 flex items-center justify-center">
                  <div className="w-full h-full rounded-[14px] bg-[#0c1018] flex items-center justify-center">
                    <Sparkles className="w-5 h-5 text-indigo-400" />
                  </div>
                  <div className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-[#0f131c]" />
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-wide truncate">
                      PipVAULT AI Coach
                    </h2>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-bold text-[10px] uppercase tracking-wider border border-indigo-200 dark:border-indigo-800/60">
                      Veteran Trader
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    Straight-talking trade breakdown & mindset mentor
                  </p>
                </div>
              </div>

              {/* Header Action Buttons */}
              <div className="flex items-center gap-1.5 flex-shrink-0">
                {onOpenFullView && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenFullView();
                    }}
                    className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-xl hover:bg-slate-200/60 dark:hover:bg-[#1e2434] transition-colors"
                    title="Open Full Screen Coach"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                )}

                <button
                  onClick={handleClearHistory}
                  className="p-2 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                  title="Clear Chat History"
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <button
                  onClick={onClose}
                  className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-xl hover:bg-slate-200/60 dark:hover:bg-[#1e2434] transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Pinned Trade Card or Mode Switcher */}
            <div className="p-3 bg-slate-100/70 dark:bg-[#151926] border-b border-slate-200 dark:border-[#222838] transition-all">
              {selectedTrade ? (
                <div className="rounded-xl bg-white dark:bg-[#101420] border border-indigo-200/80 dark:border-indigo-900/50 p-3 shadow-xs">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                          selectedTrade.direction === 'BUY'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                        }`}
                      >
                        {selectedTrade.direction}
                      </span>
                      <span className="font-bold text-xs text-slate-900 dark:text-white font-mono">
                        {selectedTrade.instrument}
                      </span>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        • {selectedTrade.date} {selectedTrade.session}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="text-right font-mono">
                        <span
                          className={`text-xs font-black ${
                            selectedTrade.netPnL >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {selectedTrade.netPnL >= 0
                            ? `+$${selectedTrade.netPnL.toFixed(2)}`
                            : `-$${Math.abs(selectedTrade.netPnL).toFixed(2)}`}
                        </span>
                        <span className="text-[10px] text-slate-400 ml-1">
                          ({selectedTrade.rMultiple >= 0 ? `+${selectedTrade.rMultiple}R` : `${selectedTrade.rMultiple}R`})
                        </span>
                      </div>

                      <button
                        onClick={() => onSelectTrade(null)}
                        className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded hover:bg-slate-100 dark:hover:bg-[#1a202e]"
                        title="Detach trade"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Compact Trade Metrics */}
                  <div className="grid grid-cols-4 gap-1.5 text-[10px] bg-slate-50 dark:bg-[#0c0f17] p-2 rounded-lg border border-slate-200/60 dark:border-[#1d2332]">
                    <div>
                      <span className="text-slate-400 block">Entry:</span>
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{selectedTrade.entry}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Exit:</span>
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{selectedTrade.exit}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Stop Loss:</span>
                      <span className="font-mono font-semibold text-rose-500">{selectedTrade.sl}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Target (TP):</span>
                      <span className="font-mono font-semibold text-emerald-500">{selectedTrade.tp}</span>
                    </div>
                  </div>

                  {/* Mistakes or Setup tag */}
                  <div className="mt-2 flex items-center justify-between text-[10px]">
                    <span className="text-slate-500 dark:text-slate-400 truncate">
                      Setup: <span className="font-semibold text-indigo-600 dark:text-indigo-400">{selectedTrade.setup || 'General'}</span>
                    </span>
                    {selectedTrade.mistakes && selectedTrade.mistakes.length > 0 && (
                      <span className="text-rose-500 font-semibold truncate max-w-[50%]">
                        ⚠️ {selectedTrade.mistakes.join(', ')}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setIsBatchMode(false)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        !isBatchMode
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-white dark:bg-[#101420] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-[#222838]'
                      }`}
                    >
                      General Coach
                    </button>
                    <button
                      onClick={() => setIsBatchMode(true)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                        isBatchMode
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-white dark:bg-[#101420] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-[#222838]'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Batch Review (5 Trades)
                    </button>
                  </div>

                  {/* Pick trade dropdown */}
                  <div className="relative">
                    <button
                      onClick={() => setIsTradePickerOpen(!isTradePickerOpen)}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#101420] border border-slate-200 dark:border-[#222838] text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-indigo-500 flex items-center gap-1 shadow-xs"
                    >
                      <span>Attach Trade</span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                    </button>

                    {isTradePickerOpen && (
                      <div className="absolute right-0 top-full mt-1 w-64 bg-white dark:bg-[#141824] border border-slate-200 dark:border-[#283044] rounded-xl shadow-xl z-30 max-h-60 overflow-y-auto p-1">
                        <div className="p-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          Select a trade to dissect:
                        </div>
                        {trades.slice(0, 15).map((t) => (
                          <button
                            key={t.id}
                            onClick={() => {
                              onSelectTrade(t);
                              setIsTradePickerOpen(false);
                            }}
                            className="w-full text-left p-2 rounded-lg hover:bg-indigo-50 dark:hover:bg-[#1c2234] transition-colors flex items-center justify-between text-xs"
                          >
                            <div>
                              <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">
                                {t.instrument} {t.direction}
                              </span>
                              <span className="text-[10px] text-slate-400 block">{t.date} • {t.setup}</span>
                            </div>
                            <span
                              className={`font-mono text-[11px] font-bold ${
                                t.netPnL >= 0 ? 'text-emerald-500' : 'text-rose-500'
                              }`}
                            >
                              {t.netPnL >= 0 ? `+$${t.netPnL.toFixed(2)}` : `-$${Math.abs(t.netPnL).toFixed(2)}`}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Chat Message Scrollable Container */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    className={`flex items-start gap-2.5 sm:gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    {/* Avatar */}
                    {isUser ? (
                      <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center text-xs font-bold flex-shrink-0 shadow-xs">
                        <User className="w-4 h-4" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center flex-shrink-0 shadow-xs">
                        <Sparkles className="w-4 h-4" />
                      </div>
                    )}

                    {/* Bubble Content */}
                    <div
                      className={`max-w-[85%] rounded-2xl p-3.5 sm:p-4 text-xs sm:text-sm leading-relaxed shadow-sm ${
                        isUser
                          ? 'bg-indigo-600 text-white rounded-tr-xs'
                          : 'bg-slate-100 dark:bg-[#161a26] text-slate-800 dark:text-slate-200 border border-slate-200/80 dark:border-[#22283a] rounded-tl-xs'
                      }`}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap font-medium">{msg.content}</p>
                      ) : msg.content ? (
                        <div className="markdown-body prose dark:prose-invert max-w-none text-xs sm:text-sm space-y-2">
                          <Markdown>{msg.content}</Markdown>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-500 py-1">
                          <Sparkles className="w-4 h-4 animate-spin text-indigo-500" />
                          <span>Coach is analyzing journal data...</span>
                        </div>
                      )}

                      {(msg.content || isUser) && (
                        <div
                          className={`text-[10px] mt-1.5 text-right font-mono ${
                            isUser ? 'text-indigo-200' : 'text-slate-400'
                          }`}
                        >
                          {msg.timestamp}
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}

              <div ref={messagesEndRef} />
            </div>

            {/* Quick Prompt Chips */}
            <div className="px-4 py-2 bg-slate-50/50 dark:bg-[#0c0f16]/60 border-t border-slate-200/60 dark:border-[#1d2332] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex-shrink-0 flex items-center gap-1">
                <Zap className="w-3 h-3 text-amber-500" />
                Prompt:
              </span>
              {getPromptSuggestions().map((promptText, i) => (
                <button
                  key={i}
                  disabled={isStreaming}
                  onClick={() => handleSendMessage(promptText)}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#151926] border border-slate-200 dark:border-[#252c3e] hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-300 text-slate-600 dark:text-slate-300 text-[11px] font-medium transition-all whitespace-nowrap active:scale-95 disabled:opacity-50"
                >
                  {promptText}
                </button>
              ))}
            </div>

            {/* Bottom Input Area */}
            <div className="p-3 sm:p-4 bg-white dark:bg-[#101420] border-t border-slate-200 dark:border-[#222838]">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="flex items-end gap-2"
              >
                <div className="flex-1 relative">
                  <textarea
                    ref={textareaRef}
                    rows={2}
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder={
                      selectedTrade
                        ? `Ask coach about this ${selectedTrade.instrument} execution or rules...`
                        : isBatchMode
                        ? 'Ask coach about your recent batch performance...'
                        : 'Ask your coach about mindset, trades, or execution...'
                    }
                    className="w-full bg-slate-100 dark:bg-[#161a26] border border-slate-200 dark:border-[#252c3e] rounded-xl px-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isStreaming || !inputValue.trim()}
                  className="h-11 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-indigo-600/20 transition-all cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>Send</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </motion.div>
        </div>
      </div>
    </AnimatePresence>
  );
};
