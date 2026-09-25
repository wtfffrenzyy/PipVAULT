import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Send,
  Sparkles,
  User,
  Trash2,
  Maximize2,
  Layers,
  ChevronDown,
  Zap,
  Globe,
  ExternalLink,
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
  groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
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
          `#${idx + 1} [${t.date} ${t.session || ''}] ${t.instrument} ${t.direction} -> ${t.result} (PnL: $${t.netPnL.toFixed(2)}, ${t.rMultiple}R, Risk: $${t.riskAmount || 0}) | Setup: ${t.setup} | Tags: ${t.tags?.join(' ') || 'None'} | Mistakes: ${t.mistakes?.join(', ') || 'None'}`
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

      let accumulatedGroundingChunks: any[] = [];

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
            if (parsed.groundingChunks && Array.isArray(parsed.groundingChunks)) {
              accumulatedGroundingChunks = parsed.groundingChunks;
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantMessageId
                    ? { ...msg, groundingChunks: accumulatedGroundingChunks }
                    : msg
                )
              );
            }
            if (parsed.text) {
              accumulatedText += parsed.text;
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantMessageId
                    ? { ...msg, content: accumulatedText, isStreaming: true, groundingChunks: accumulatedGroundingChunks.length > 0 ? accumulatedGroundingChunks : msg.groundingChunks }
                    : msg
                )
              );
            }
          } catch (jsonErr) {
            // ignore partial JSON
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
        groundingChunks: accumulatedGroundingChunks.length > 0 ? accumulatedGroundingChunks : undefined,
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
          className="absolute inset-0 bg-black/80 backdrop-blur-xs transition-opacity"
        />

        {/* Slide-In Drawer Panel */}
        <div className="fixed inset-y-0 right-0 max-w-full flex pl-6 sm:pl-10">
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="w-screen max-w-xl bg-[#0a0a0b] border-l border-[rgba(255,255,255,0.08)] shadow-2xl flex flex-col h-full overflow-hidden"
          >
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-[rgba(255,255,255,0.08)] bg-[#131315] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {/* Mentor Avatar */}
                <div className="w-10 h-10 rounded-2xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] flex-shrink-0 flex items-center justify-center relative">
                  <Sparkles className="w-5 h-5 text-white" />
                  <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#22c55e] border-2 border-[#131315]" />
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm sm:text-base font-bold text-white tracking-wide truncate">
                      PipVAULT AI Coach
                    </h2>
                    <span className="px-2 py-0.5 rounded-md bg-[#1f1f23] text-[#f5f5f5] font-bold text-[10px] uppercase tracking-wider border border-[rgba(255,255,255,0.08)]">
                      Veteran Trader
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9ca3af] truncate">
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
                    className="p-2 text-[#9ca3af] hover:text-white rounded-xl hover:bg-[#1f1f23] transition-colors cursor-pointer"
                    title="Open Full Screen Coach"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                )}

                <button
                  onClick={handleClearHistory}
                  className="p-2 text-[#9ca3af] hover:text-[#ef4444] rounded-xl hover:bg-[#1f1f23] transition-colors cursor-pointer"
                  title="Clear Chat History"
                >
                  <Trash2 className="w-4 h-4" />
                </button>

                <button
                  onClick={onClose}
                  className="p-2 text-[#9ca3af] hover:text-white rounded-xl hover:bg-[#1f1f23] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Pinned Trade Card or Mode Switcher */}
            <div className="p-3 bg-[#131315] border-b border-[rgba(255,255,255,0.08)] transition-all">
              {selectedTrade ? (
                <div className="rounded-xl bg-[#18181b] border border-[rgba(255,255,255,0.08)] p-3 shadow-xs">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          selectedTrade.direction === 'BUY'
                            ? 'bg-[#22c55e]/15 text-[#22c55e] border border-[#22c55e]/30'
                            : 'bg-[#ef4444]/15 text-[#ef4444] border border-[#ef4444]/30'
                        }`}
                      >
                        {selectedTrade.direction}
                      </span>
                      <span className="font-bold text-xs text-white font-mono">
                        {selectedTrade.instrument}
                      </span>
                      <span className="text-[11px] text-[#9ca3af]">
                        • {selectedTrade.date} {selectedTrade.session}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="text-right font-mono">
                        <span
                          className={`text-xs font-bold ${
                            selectedTrade.netPnL >= 0
                              ? 'text-[#22c55e]'
                              : 'text-[#ef4444]'
                          }`}
                        >
                          {selectedTrade.netPnL >= 0
                            ? `+$${selectedTrade.netPnL.toFixed(2)}`
                            : `-$${Math.abs(selectedTrade.netPnL).toFixed(2)}`}
                        </span>
                        <span className="text-[10px] text-[#9ca3af] ml-1">
                          ({selectedTrade.rMultiple >= 0 ? `+${selectedTrade.rMultiple}R` : `${selectedTrade.rMultiple}R`})
                        </span>
                      </div>

                      <button
                        onClick={() => onSelectTrade(null)}
                        className="p-1 text-[#9ca3af] hover:text-white rounded hover:bg-[#1f1f23] cursor-pointer"
                        title="Detach trade"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Compact Trade Metrics */}
                  <div className="grid grid-cols-4 gap-1.5 text-[10px] bg-[#1f1f23] p-2 rounded-lg border border-[rgba(255,255,255,0.08)]">
                    <div>
                      <span className="text-[#9ca3af] block">Entry:</span>
                      <span className="font-mono font-semibold text-white">{selectedTrade.entry}</span>
                    </div>
                    <div>
                      <span className="text-[#9ca3af] block">Exit:</span>
                      <span className="font-mono font-semibold text-white">{selectedTrade.exit}</span>
                    </div>
                    <div>
                      <span className="text-[#9ca3af] block">Stop Loss:</span>
                      <span className="font-mono font-semibold text-[#ef4444]">{selectedTrade.sl}</span>
                    </div>
                    <div>
                      <span className="text-[#9ca3af] block">Target (TP):</span>
                      <span className="font-mono font-semibold text-[#22c55e]">{selectedTrade.tp}</span>
                    </div>
                  </div>

                  {/* Mistakes or Setup tag */}
                  <div className="mt-2 flex items-center justify-between text-[10px]">
                    <span className="text-[#9ca3af] truncate">
                      Setup: <span className="font-semibold text-white">{selectedTrade.setup || 'General'}</span>
                    </span>
                    {selectedTrade.mistakes && selectedTrade.mistakes.length > 0 && (
                      <span className="text-[#ef4444] font-semibold truncate max-w-[50%]">
                        ⚠️ {selectedTrade.mistakes.join(', ')}
                      </span>
                    )}
                  </div>

                  {selectedTrade.tags && selectedTrade.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5 pt-1.5 border-t border-[rgba(255,255,255,0.06)]">
                      {selectedTrade.tags.map((t) => (
                        <span
                          key={t}
                          className="px-1.5 py-0.5 rounded bg-[rgba(56,189,248,0.12)] text-[#38bdf8] text-[9px] font-mono border border-[rgba(56,189,248,0.25)]"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setIsBatchMode(false)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        !isBatchMode
                          ? 'bg-[#e5e5e5] text-[#0a0a0b]'
                          : 'bg-[#18181b] text-[#9ca3af] border border-[rgba(255,255,255,0.08)]'
                      }`}
                    >
                      General Coach
                    </button>
                    <button
                      onClick={() => setIsBatchMode(true)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                        isBatchMode
                          ? 'bg-[#e5e5e5] text-[#0a0a0b]'
                          : 'bg-[#18181b] text-[#9ca3af] border border-[rgba(255,255,255,0.08)]'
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
                      className="px-2.5 py-1.5 rounded-lg bg-[#18181b] border border-[rgba(255,255,255,0.08)] text-xs font-semibold text-white hover:border-[rgba(255,255,255,0.2)] flex items-center gap-1 cursor-pointer"
                    >
                      <span>Attach Trade</span>
                      <ChevronDown className="w-3.5 h-3.5 text-[#9ca3af]" />
                    </button>

                    {isTradePickerOpen && (
                      <div className="absolute right-0 top-full mt-1 w-64 bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-xl shadow-xl z-30 max-h-60 overflow-y-auto p-1">
                        <div className="p-2 text-[10px] font-bold text-[#9ca3af] uppercase tracking-wider">
                          Select a trade to dissect:
                        </div>
                        {trades.slice(0, 15).map((t) => (
                          <button
                            key={t.id}
                            onClick={() => {
                              onSelectTrade(t);
                              setIsTradePickerOpen(false);
                            }}
                            className="w-full text-left p-2 rounded-lg hover:bg-[#1f1f23] transition-colors flex items-center justify-between text-xs cursor-pointer"
                          >
                            <div>
                              <span className="font-bold text-white font-mono">
                                {t.instrument} {t.direction}
                              </span>
                              <span className="text-[10px] text-[#9ca3af] block">{t.date} • {t.setup}</span>
                            </div>
                            <span
                              className={`font-mono text-[11px] font-bold ${
                                t.netPnL >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'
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
                      <div className="w-8 h-8 rounded-xl bg-[#1f1f23] text-white flex items-center justify-center text-xs font-bold flex-shrink-0 border border-[rgba(255,255,255,0.08)]">
                        <User className="w-4 h-4 text-[#9ca3af]" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-xl bg-[#18181b] text-white flex items-center justify-center flex-shrink-0 border border-[rgba(255,255,255,0.08)]">
                        <Sparkles className="w-4 h-4 text-white" />
                      </div>
                    )}

                    {/* Bubble Content */}
                    <div
                      className={`max-w-[85%] rounded-2xl p-3.5 sm:p-4 text-xs sm:text-sm leading-relaxed ${
                        isUser
                          ? 'bg-[#1f1f23] text-white border border-[rgba(255,255,255,0.12)] rounded-tr-xs'
                          : 'bg-[#18181b] text-[#f5f5f5] border border-[rgba(255,255,255,0.08)] rounded-tl-xs'
                      }`}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap font-medium">{msg.content}</p>
                      ) : msg.content ? (
                        <>
                          <div className="markdown-body prose dark:prose-invert max-w-none text-xs sm:text-sm space-y-2">
                            <Markdown>{msg.content}</Markdown>
                          </div>
                          {msg.groundingChunks && msg.groundingChunks.length > 0 && (
                            <div className="mt-2.5 pt-2 border-t border-[rgba(255,255,255,0.08)]">
                              <div className="text-[10px] font-semibold text-[#a1a1aa] flex items-center gap-1.5 mb-1.5">
                                <Globe className="w-3 h-3 text-[#38bdf8]" />
                                <span>Verified Google Search Sources:</span>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {msg.groundingChunks.map((chunk, cIdx) => {
                                  const uri = chunk.web?.uri;
                                  const title = chunk.web?.title || uri;
                                  if (!uri) return null;
                                  return (
                                    <a
                                      key={cIdx}
                                      href={uri}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-[#1f1f23] hover:bg-[#26262b] text-[#38bdf8] hover:text-[#7dd3fc] border border-[rgba(56,189,248,0.2)] transition-colors truncate max-w-[200px]"
                                    >
                                      <span className="truncate">{title}</span>
                                      <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                                    </a>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="flex items-center gap-2 text-xs font-semibold text-white py-1">
                          <Sparkles className="w-4 h-4 animate-spin text-white" />
                          <span>Coach is analyzing journal data...</span>
                        </div>
                      )}

                      {(msg.content || isUser) && (
                        <div
                          className={`text-[10px] mt-1.5 text-right font-mono ${
                            isUser ? 'text-[#9ca3af]' : 'text-[#9ca3af]'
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
            <div className="px-4 py-2 bg-[#131315] border-t border-[rgba(255,255,255,0.08)] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <span className="text-[10px] font-bold text-[#9ca3af] uppercase tracking-wider flex-shrink-0 flex items-center gap-1">
                <Zap className="w-3 h-3 text-[#9ca3af]" />
                Prompt:
              </span>
              {getPromptSuggestions().map((promptText, i) => (
                <button
                  key={i}
                  disabled={isStreaming}
                  onClick={() => handleSendMessage(promptText)}
                  className="px-2.5 py-1 rounded-lg bg-[#18181b] border border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.2)] text-[#f5f5f5] hover:text-white text-[11px] font-medium transition-all whitespace-nowrap active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  {promptText}
                </button>
              ))}
            </div>

            {/* Bottom Input Area */}
            <div className="p-3 sm:p-4 bg-[#131315] border-t border-[rgba(255,255,255,0.08)]">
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
                    className="w-full bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] focus:border-[rgba(255,255,255,0.15)] rounded-xl px-3 py-2.5 text-xs sm:text-sm text-white placeholder-[#9ca3af] focus:outline-none resize-none font-medium"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isStreaming || !inputValue.trim()}
                  className="h-11 px-4 rounded-xl bg-[#e5e5e5] hover:bg-white disabled:opacity-40 text-[#0a0a0b] font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>Send</span>
                  <Send className="w-3.5 h-3.5 text-[#0a0a0b]" />
                </button>
              </form>
            </div>
          </motion.div>
        </div>
      </div>
    </AnimatePresence>
  );
};
