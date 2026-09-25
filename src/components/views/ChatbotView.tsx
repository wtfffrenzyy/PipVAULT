import React, { useState, useRef, useEffect } from 'react';
import Markdown from 'react-markdown';
import {
  Send,
  Trash2,
  Copy,
  Check,
  Bot,
  User,
  AlertTriangle,
  Flame,
  ShieldCheck,
  Target,
  Brain,
  Layers,
  ChevronDown,
  X,
  RefreshCw,
  Zap,
  Globe,
  ExternalLink,
  Sliders,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { Trade, Account, TradingPlan, JournalEntry, PsychologyLog, ChatMessage } from '../../types';
import { geminiKeyService } from '../../services/geminiKey';

interface ChatbotViewProps {
  trades: Trade[];
  activeAccount?: Account;
  account?: Account;
  tradingPlan?: TradingPlan;
  plan?: TradingPlan;
  journalEntries?: JournalEntry[];
  journals?: JournalEntry[];
  psychologyLogs?: PsychologyLog[];
  psychLogs?: PsychologyLog[];
  selectedTradeForAudit?: Trade | null;
  initialSelectedTrade?: Trade | null;
  onClearSelectedTrade?: () => void;
  onSelectTradeForAudit?: (trade: Trade | null) => void;
}

export type ChatbotRole = 'coach' | 'macro_analyst' | 'psychologist' | 'strategy_auditor';

export interface RoleConfig {
  id: ChatbotRole;
  name: string;
  tagline: string;
  defaultModel: string;
  badge: string;
  icon: typeof Bot;
  searchGroundingRecommended: boolean;
}

export const CHATBOT_ROLES: RoleConfig[] = [
  {
    id: 'coach',
    name: 'Veteran Risk Coach',
    tagline: 'Prop-firm risk manager auditing stop losses & trade leaks',
    defaultModel: 'gemini-3.5-flash',
    badge: 'Direct & Surgical',
    icon: ShieldCheck,
    searchGroundingRecommended: false,
  },
  {
    id: 'macro_analyst',
    name: 'Live Macro & News Analyst',
    tagline: 'Real-time Google Search Grounding for CPI, NFP, Fed rates & market sentiment',
    defaultModel: 'gemini-3.5-flash',
    badge: 'Google Search Grounded',
    icon: Globe,
    searchGroundingRecommended: true,
  },
  {
    id: 'psychologist',
    name: 'Mindset & Tilt Specialist',
    tagline: 'Emotional resets, loss spirals, fear of pulling trigger & discipline',
    defaultModel: 'gemini-3.5-flash',
    badge: 'Performance Mindset',
    icon: Brain,
    searchGroundingRecommended: false,
  },
  {
    id: 'strategy_auditor',
    name: 'Execution & Setup Auditor',
    tagline: 'Deep forensic breakdown of order flow, liquidity sweeps & precision R:R',
    defaultModel: 'gemini-3.5-flash',
    badge: 'Deep Reasoning',
    icon: Target,
    searchGroundingRecommended: false,
  },
];

export const AVAILABLE_MODELS = [
  { id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash', tag: 'Fast, General & Google Search' },
  { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite', tag: 'Low Latency & Rapid Pre-Trade Checks' },
  { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', tag: 'Balanced Reasoning & Audits' },
];

const DEFAULT_WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome-msg',
  role: 'assistant',
  content: `**Welcome to PipVAULT AI — Your Multi-Role Trading Mentor & Mistake Auditor.**

I have direct, real-time access to your journal data, account risk parameters, and execution history:
- 🛡️ **Veteran Risk Coach:** Dissect any execution to pinpoint stop-loss errors, oversizing, or moving stops.
- 🌐 **Live Macro Analyst:** Grounded with **Google Search** for live CPI, NFP, Fed decisions, and macro news.
- 🧠 **Mindset Specialist:** Psychological reframing and tilt resets after tough losses or win streaks.
- 🎯 **Execution Auditor:** Forensic technical review of liquidity sweeps, session timing, and R-multiples.

*Select a role above, toggle Google Search Grounding, attach any trade, or ask me anything directly.*`,
  timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
};

export const ChatbotView: React.FC<ChatbotViewProps> = ({
  trades,
  activeAccount,
  account,
  tradingPlan,
  plan,
  journalEntries,
  journals,
  psychologyLogs,
  psychLogs,
  selectedTradeForAudit,
  initialSelectedTrade,
  onClearSelectedTrade,
  onSelectTradeForAudit,
}) => {
  const currentAccount = activeAccount || account || {
    id: 'default',
    name: 'Primary Account',
    accountNumber: 'ACC-01',
    broker: 'Manual / Prop Firm',
    type: 'CFD',
    currency: 'USD',
    initialBalance: 10000,
    currentBalance: 10000,
    status: 'ACTIVE',
    riskPerTradePct: 1,
    createdAt: new Date().toISOString(),
  };

  const currentPlan = tradingPlan || plan || {
    riskPerTradePercentage: 1,
    maxDailyLossAmount: 500,
    maxDrawdownPercentage: 5,
    minRiskRewardRatio: 1.5,
    maxConcurrentTrades: 2,
    allowedSessions: ['LONDON', 'NEW_YORK'],
    tradingStyle: 'DAY_TRADING',
    instruments: ['EURUSD', 'NAS100', 'XAUUSD'],
    checklistRules: ['Check higher timeframe trend', 'Wait for key liquidity sweep', 'Calculate precise lot size'],
    psychologyRules: ['Never revenge trade after loss', 'Step away after 2 consecutive losses'],
    updatedAt: new Date().toISOString(),
  };

  const currentJournals = journalEntries || journals || [];
  const currentPsychLogs = psychologyLogs || psychLogs || [];

  // Local state for attached trade
  const [localSelectedTrade, setLocalSelectedTrade] = useState<Trade | null>(
    selectedTradeForAudit || initialSelectedTrade || null
  );

  useEffect(() => {
    if (selectedTradeForAudit !== undefined) {
      setLocalSelectedTrade(selectedTradeForAudit);
    } else if (initialSelectedTrade !== undefined) {
      setLocalSelectedTrade(initialSelectedTrade);
    }
  }, [selectedTradeForAudit, initialSelectedTrade]);

  const activeTrade = selectedTradeForAudit ?? localSelectedTrade;

  const handleSelectTrade = (trade: Trade | null) => {
    setLocalSelectedTrade(trade);
    if (onSelectTradeForAudit) {
      onSelectTradeForAudit(trade);
    }
  };

  const handleClearTrade = () => {
    setLocalSelectedTrade(null);
    if (onClearSelectedTrade) {
      onClearSelectedTrade();
    } else if (onSelectTradeForAudit) {
      onSelectTradeForAudit(null);
    }
  };

  // Role and Model selection state
  const [selectedRole, setSelectedRole] = useState<ChatbotRole>('coach');
  const [selectedModel, setSelectedModel] = useState<string>(() => geminiKeyService.getPreferredModel());
  const [useSearchGrounding, setUseSearchGrounding] = useState<boolean>(false);
  const [isRoleDropdownOpen, setIsRoleDropdownOpen] = useState(false);
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);

  // Synchronize search grounding when role changes
  const handleRoleChange = (role: ChatbotRole) => {
    setSelectedRole(role);
    setIsRoleDropdownOpen(false);
    const roleConfig = CHATBOT_ROLES.find((r) => r.id === role);
    if (roleConfig) {
      setSelectedModel(roleConfig.defaultModel);
      geminiKeyService.setPreferredModel(roleConfig.defaultModel);
      if (roleConfig.searchGroundingRecommended) {
        setUseSearchGrounding(true);
      }
    }
  };

  const handleModelChange = (model: string) => {
    setSelectedModel(model);
    geminiKeyService.setPreferredModel(model);
    setIsModelDropdownOpen(false);
  };

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = localStorage.getItem('pipvault_chat_history_v2') || localStorage.getItem('pipvault_chat_history');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cleaned = parsed.filter((m: ChatMessage) => m && m.content && m.content.trim().length > 0);
          if (cleaned.length > 0) return cleaned;
        }
      } catch (e) {
        // fallback
      }
    }
    return [DEFAULT_WELCOME_MESSAGE];
  });

  const [inputPrompt, setInputPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isTradeSelectorOpen, setIsTradeSelectorOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Persist messages to local storage
  useEffect(() => {
    try {
      localStorage.setItem('pipvault_chat_history_v2', JSON.stringify(messages));
    } catch (e) {
      // ignore
    }
  }, [messages]);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleClearChat = () => {
    if (window.confirm('Clear all conversation history with PipVAULT AI?')) {
      setMessages([DEFAULT_WELCOME_MESSAGE]);
      localStorage.removeItem('pipvault_chat_history_v2');
      localStorage.removeItem('pipvault_chat_history');
    }
  };

  // Compile summarized journal stats to feed into context
  const buildContextPayload = () => {
    const totalTrades = trades.length;
    const wins = trades.filter((t) => t.result === 'WIN').length;
    const losses = trades.filter((t) => t.result === 'LOSS').length;
    const winRate = totalTrades > 0 ? ((wins / totalTrades) * 100).toFixed(1) : '0';
    const totalPnL = trades.reduce((acc, t) => acc + (t.netPnL || 0), 0);
    const winTradesPnL = trades.filter((t) => (t.netPnL || 0) > 0).reduce((acc, t) => acc + t.netPnL, 0);
    const lossTradesPnL = Math.abs(trades.filter((t) => (t.netPnL || 0) < 0).reduce((acc, t) => acc + t.netPnL, 0));
    const profitFactor = lossTradesPnL > 0 ? (winTradesPnL / lossTradesPnL).toFixed(2) : 'N/A';

    // Mistake occurrences
    const mistakeMap: Record<string, number> = {};
    trades.forEach((t) => {
      if (Array.isArray(t.mistakes)) {
        t.mistakes.forEach((m) => {
          mistakeMap[m] = (mistakeMap[m] || 0) + 1;
        });
      }
    });

    const recentTradesFormatted = trades
      .slice(0, 15)
      .map(
        (t) =>
          `[${t.date} ${t.session}] ${t.instrument} ${t.direction} | Result: ${t.result} | PnL: $${t.netPnL} (${t.rMultiple}R) | Setup: ${t.setup} | Mistakes: ${t.mistakes?.join(', ') || 'None'} | Notes: "${t.whyEntered || ''}"`
      )
      .join('\n');

    const recentJournalsFormatted = currentJournals
      .slice(0, 5)
      .map((j) => `[${j.date} ${j.title || 'Review'}] How Traded: "${j.howTraded}" | Learned: "${j.whatLearned}" | Improvements: "${j.improvements}"`)
      .join('\n');

    const recentPsychFormatted = currentPsychLogs
      .slice(0, 5)
      .map((p) => `[${p.date}] Mood: ${p.mood} | Stress: ${p.stressLevel}/5 | Energy: ${p.energyLevel}/5 | Notes: "${p.notes}"`)
      .join('\n');

    const summaryText = `Total Trades: ${totalTrades} (Wins: ${wins}, Losses: ${losses}, Win Rate: ${winRate}%, Profit Factor: ${profitFactor}, Net PnL: $${totalPnL.toFixed(2)})
Top Mistakes: ${Object.entries(mistakeMap)
      .map(([k, v]) => `${k}: ${v}x`)
      .join(', ') || 'None recorded'}
Recent Trades:
${recentTradesFormatted || 'No trades recorded yet.'}`;

    return {
      selectedTrade: activeTrade || null,
      account: currentAccount,
      plan: currentPlan,
      recentTradesSummary: summaryText,
      recentJournals: recentJournalsFormatted || 'No journal reflections yet.',
      recentPsychLogs: recentPsychFormatted || 'No psychology logs yet.',
    };
  };

  const handleSendMessage = async (customPrompt?: string) => {
    const textToSend = (customPrompt || inputPrompt).trim();
    if (!textToSend || isLoading) return;

    const userMessageId = `msg_${Date.now()}`;
    const newUserMsg: ChatMessage = {
      id: userMessageId,
      role: 'user',
      content: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      selectedTradeId: activeTrade ? activeTrade.id : undefined,
      selectedTradeSummary: activeTrade
        ? `${activeTrade.instrument} ${activeTrade.direction} ($${activeTrade.netPnL.toFixed(2)})`
        : undefined,
    };

    const botMsgId = `msg_bot_${Date.now()}`;
    const initialBotMsg: ChatMessage = {
      id: botMsgId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      modelUsed: selectedModel,
      roleUsed: selectedRole,
    };

    const updatedHistory = [...messages, newUserMsg];
    setMessages([...updatedHistory, initialBotMsg]);
    setInputPrompt('');
    setIsLoading(true);

    let accumulatedGroundingChunks: any[] = [];

    try {
      // Build history for backend
      const historyPayload = updatedHistory.slice(-8).map((m) => ({
        role: m.role,
        text: m.content,
      }));

      const contextPayload = buildContextPayload();

      const response = await fetch('/api/coach/chat', {
        method: 'POST',
        headers: geminiKeyService.getHeaders(),
        body: JSON.stringify({
          message: textToSend,
          history: historyPayload,
          context: contextPayload,
          preferredModel: selectedModel,
          role: selectedRole,
          useSearchGrounding: useSearchGrounding || selectedRole === 'macro_analyst',
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Server responded with status ${response.status}`);
      }

      if (!response.body) {
        throw new Error('ReadableStream not supported.');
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
            if (parsed.groundingChunks && Array.isArray(parsed.groundingChunks)) {
              accumulatedGroundingChunks = parsed.groundingChunks;
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === botMsgId
                    ? { ...msg, groundingChunks: accumulatedGroundingChunks }
                    : msg
                )
              );
            }
            if (parsed.text) {
              accumulatedText += parsed.text;
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === botMsgId
                    ? { ...msg, content: accumulatedText, groundingChunks: accumulatedGroundingChunks.length > 0 ? accumulatedGroundingChunks : msg.groundingChunks }
                    : msg
                )
              );
            }
          } catch (jsonErr) {
            // ignore parse errors on fragmented chunks
          }
        }
      }

      const finalBotMsg: ChatMessage = {
        id: botMsgId,
        role: 'assistant',
        content: accumulatedText || 'Analysis complete.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        groundingChunks: accumulatedGroundingChunks.length > 0 ? accumulatedGroundingChunks : undefined,
        modelUsed: selectedModel,
        roleUsed: selectedRole,
      };

      setMessages((prev) =>
        prev.map((msg) => (msg.id === botMsgId ? finalBotMsg : msg))
      );
    } catch (err: any) {
      console.warn('Streaming chat error, attempting fallback endpoint:', err);

      try {
        const fallbackRes = await fetch('/api/chat', {
          method: 'POST',
          headers: geminiKeyService.getHeaders(),
          body: JSON.stringify({
            message: textToSend,
            history: updatedHistory.slice(-8).map((m) => ({ role: m.role, text: m.content })),
            context: buildContextPayload(),
            preferredModel: selectedModel,
            role: selectedRole,
            useSearchGrounding: useSearchGrounding || selectedRole === 'macro_analyst',
          }),
        });

        if (fallbackRes.ok) {
          const fallbackData = await fallbackRes.json();
          if (fallbackData?.reply) {
            const fallbackBotMsg: ChatMessage = {
              id: botMsgId,
              role: 'assistant',
              content: fallbackData.reply,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              groundingChunks: fallbackData.groundingChunks,
              modelUsed: fallbackData.modelUsed || selectedModel,
              roleUsed: selectedRole,
            };
            setMessages((prev) =>
              prev.map((msg) => (msg.id === botMsgId ? fallbackBotMsg : msg))
            );
            return;
          }
        }
      } catch (fallbackErr) {
        console.error('Fallback chat error:', fallbackErr);
      }

      const errorMsg: ChatMessage = {
        id: botMsgId,
        role: 'assistant',
        content: `**Connection Notice:** ${err.message || 'Unable to reach the AI model.'}\n\nPlease verify your connection or try another model in the dropdown above.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev.filter((m) => m.id !== botMsgId), errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Quick Prompt Presets
  const QUICK_PROMPTS = [
    {
      title: 'Analyze Costliest Mistakes',
      icon: AlertTriangle,
      color: 'text-[#ef4444]',
      prompt: 'Analyze all my recorded mistakes across my journal. What is my single most expensive mistake, when does it happen, and give me a strict 3-point rule to eliminate it forever.',
    },
    {
      title: 'Live Macro & News Drivers',
      icon: Globe,
      color: 'text-[#38bdf8]',
      prompt: 'Search Google for the latest macroeconomic drivers, central bank interest rate expectations, and key economic calendar releases (CPI, NFP, Fed speak) impacting FX and indices today.',
    },
    {
      title: 'Audit Selected Trade',
      icon: Target,
      color: 'text-[#f5f5f5]',
      disabled: !activeTrade,
      prompt: activeTrade
        ? `Audit my attached trade on ${activeTrade.instrument} (${activeTrade.direction}, Net: $${activeTrade.netPnL.toFixed(2)}, Setup: ${activeTrade.setup}). Break down why this outcome occurred, evaluate if I followed proper R:R and risk management, and pinpoint every mistake I made.`
        : 'Please select a trade first.',
    },
    {
      title: 'Post-Loss Psychology Reset',
      icon: Flame,
      color: 'text-[#ef4444]',
      prompt: 'I just took a frustrating loss and feel the urge to revenge trade or double my lot size. Give me an elite trader psychological reset to calm my nervous system, protect my capital, and restore peak discipline.',
    },
    {
      title: 'Trading Plan Rule Check',
      icon: ShieldCheck,
      color: 'text-[#22c55e]',
      prompt: 'Review my trading plan rules against my recent trades. Am I respecting my maximum risk per trade, allowed sessions, and setup criteria? What violations are occurring?',
    },
  ];

  const currentRoleConfig = CHATBOT_ROLES.find((r) => r.id === selectedRole) || CHATBOT_ROLES[0];
  const CurrentRoleIcon = currentRoleConfig.icon;

  return (
    <div className="p-3 sm:p-6 space-y-4 max-w-7xl mx-auto font-sans text-[#f5f5f5] min-h-[calc(100vh-100px)] flex flex-col">
      {/* Top Banner, Role Selector, Model & Grounding Controls */}
      <div className="bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] flex items-center justify-center text-white shrink-0 shadow-sm">
              <CurrentRoleIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                  PipVAULT AI — {currentRoleConfig.name}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#1f1f23] text-[#38bdf8] border border-[rgba(56,189,248,0.2)]">
                  {currentRoleConfig.badge}
                </span>
              </div>
              <p className="text-xs text-[#9ca3af] mt-0.5">
                {currentRoleConfig.tagline}
              </p>
            </div>
          </div>

          {/* Right Status Controls */}
          <div className="flex items-center flex-wrap gap-2 text-xs">
            <div className="px-3 py-1.5 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#9ca3af]" />
              <span className="font-semibold text-[#f5f5f5]">
                {trades.length} Trades Synced
              </span>
            </div>
            <button
              onClick={handleClearChat}
              className="p-2 text-[#9ca3af] hover:text-[#ef4444] rounded-xl hover:bg-[#1f1f23] transition-colors"
              title="Clear Conversation History"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Multi-Role & Tool Configuration Bar */}
        <div className="pt-3 border-t border-[rgba(255,255,255,0.08)] flex flex-wrap items-center justify-between gap-3">
          {/* Role Tabs */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold text-[#9ca3af] uppercase tracking-wider mr-1">Role:</span>
            {CHATBOT_ROLES.map((role) => {
              const isSelected = selectedRole === role.id;
              const Icon = role.icon;
              return (
                <button
                  key={role.id}
                  onClick={() => handleRoleChange(role.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-white text-black shadow-sm font-bold'
                      : 'bg-[#1f1f23] text-[#a1a1aa] hover:text-white border border-[rgba(255,255,255,0.08)] hover:bg-[#26262b]'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isSelected ? 'text-black' : 'text-[#9ca3af]'}`} />
                  <span>{role.name}</span>
                </button>
              );
            })}
          </div>

          {/* Model & Google Search Toggle */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Google Search Grounding Toggle */}
            <button
              onClick={() => setUseSearchGrounding((prev) => !prev)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                useSearchGrounding || selectedRole === 'macro_analyst'
                  ? 'bg-[rgba(56,189,248,0.15)] text-[#38bdf8] border-[rgba(56,189,248,0.3)] shadow-xs'
                  : 'bg-[#1f1f23] text-[#9ca3af] hover:text-white border-[rgba(255,255,255,0.08)]'
              }`}
              title="Ground response with live Google Search data (gemini-3.5-flash)"
            >
              <Globe className={`w-3.5 h-3.5 ${useSearchGrounding || selectedRole === 'macro_analyst' ? 'text-[#38bdf8] animate-pulse' : 'text-[#9ca3af]'}`} />
              <span>Google Search Grounding</span>
              {useSearchGrounding || selectedRole === 'macro_analyst' ? (
                <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8]" />
              ) : null}
            </button>

            {/* Model Dropdown */}
            <div className="relative">
              <button
                onClick={() => setIsModelDropdownOpen((prev) => !prev)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#1f1f23] text-white border border-[rgba(255,255,255,0.08)] hover:bg-[#26262b] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#eab308]" />
                <span>{AVAILABLE_MODELS.find((m) => m.id === selectedModel)?.name || selectedModel}</span>
                <ChevronDown className="w-3 h-3 text-[#9ca3af]" />
              </button>

              {isModelDropdownOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-64 bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-xl shadow-2xl z-50 py-1">
                  <div className="px-3 py-1.5 text-[10px] font-bold text-[#9ca3af] uppercase tracking-wider border-b border-[rgba(255,255,255,0.08)]">
                    Select Gemini Model
                  </div>
                  {AVAILABLE_MODELS.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => handleModelChange(m.id)}
                      className={`w-full text-left px-3 py-2 text-xs flex flex-col hover:bg-[#1f1f23] transition-colors border-b border-[rgba(255,255,255,0.04)] last:border-0 ${
                        selectedModel === m.id ? 'bg-[#1f1f23] font-bold text-white' : 'text-[#a1a1aa]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span>{m.name}</span>
                        {selectedModel === m.id && <Check className="w-3.5 h-3.5 text-[#22c55e]" />}
                      </div>
                      <span className="text-[10px] text-[#9ca3af] font-normal">{m.tag}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Selected Trade Banner for Deep Inspection (if active) */}
      <div className="bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-[#1f1f23] text-white flex items-center justify-center shrink-0 border border-[rgba(255,255,255,0.08)]">
            <Target className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-white flex items-center gap-2">
              <span>Attached Trade for Deep Mistake Audit:</span>
              {activeTrade ? (
                <span className="font-mono bg-[#1f1f23] px-2 py-0.5 rounded text-white font-bold truncate border border-[rgba(255,255,255,0.08)]">
                  {activeTrade.instrument} ({activeTrade.direction}) • PnL: ${activeTrade.netPnL.toFixed(2)}
                </span>
              ) : (
                <span className="text-[#9ca3af] italic">None selected</span>
              )}
            </div>
            <p className="text-[11px] text-[#9ca3af] mt-0.5 truncate">
              {activeTrade
                ? `Setup: ${activeTrade.setup} | Mistakes: ${activeTrade.mistakes?.join(', ') || 'None tagged'}`
                : 'Select any trade from your journal to perform a deep surgical review.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          {activeTrade ? (
            <>
              <button
                onClick={() =>
                  handleSendMessage(
                    `Audit my selected trade on ${activeTrade.instrument} (${activeTrade.direction}, Result: ${activeTrade.result}, Net: $${activeTrade.netPnL.toFixed(2)}). Dissect all execution mistakes, risk violations, and psychological slips, and give me the surgical fix.`
                  )
                }
                disabled={isLoading}
                className="px-3 py-1.5 bg-[#e5e5e5] hover:bg-[#f0f0f0] text-[#0a0a0b] rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-[#ef4444]" />
                Run Mistake Audit
              </button>
              <button
                onClick={handleClearTrade}
                className="p-1.5 text-[#9ca3af] hover:text-white rounded-lg hover:bg-[#1f1f23] transition-colors"
                title="Detach Trade"
              >
                <X className="w-4 h-4" />
              </button>
            </>
          ) : (
            <div className="relative">
              <button
                onClick={() => setIsTradeSelectorOpen((prev) => !prev)}
                className="px-3 py-1.5 bg-[#1f1f23] hover:bg-[#26262b] border border-[rgba(255,255,255,0.08)] text-[#f5f5f5] rounded-xl text-xs font-semibold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Target className="w-3.5 h-3.5 text-[#9ca3af]" />
                Select Trade from Journal
                <ChevronDown className="w-3.5 h-3.5 text-[#9ca3af]" />
              </button>

              {isTradeSelectorOpen && (
                <div className="absolute right-0 top-full mt-2 w-72 max-h-60 overflow-y-auto bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-xl shadow-2xl z-50 py-1.5">
                  <div className="px-3 py-1.5 text-[10px] font-bold text-[#9ca3af] uppercase tracking-wider border-b border-[rgba(255,255,255,0.08)]">
                    Pick Trade to Audit
                  </div>
                  {trades.length === 0 ? (
                    <div className="p-3 text-xs text-[#9ca3af] text-center">No trades available in journal</div>
                  ) : (
                    trades.slice(0, 15).map((t) => (
                      <button
                        key={t.id}
                        onClick={() => {
                          handleSelectTrade(t);
                          setIsTradeSelectorOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-[#1f1f23] transition-colors border-b border-[rgba(255,255,255,0.08)] last:border-0 flex items-center justify-between"
                      >
                        <div>
                          <div className="text-xs font-bold text-white flex items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                                t.direction === 'BUY' ? 'bg-[rgba(34,197,94,0.15)] text-[#22c55e]' : 'bg-[rgba(239,68,68,0.15)] text-[#ef4444]'
                              }`}
                            >
                              {t.direction}
                            </span>
                            {t.instrument}
                          </div>
                          <div className="text-[10px] text-[#9ca3af] font-mono">
                            {t.date} • {t.setup}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-bold font-mono ${
                            t.netPnL >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'
                          }`}
                        >
                          {t.netPnL >= 0 ? `+$${t.netPnL.toFixed(1)}` : `-$${Math.abs(t.netPnL).toFixed(1)}`}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Suggested Quick Prompt Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {QUICK_PROMPTS.map((qp, index) => {
          const Icon = qp.icon;
          return (
            <button
              key={index}
              onClick={() => handleSendMessage(qp.prompt)}
              disabled={isLoading || qp.disabled}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border shrink-0 ${
                qp.disabled
                  ? 'opacity-40 cursor-not-allowed bg-[#18181b] border-[rgba(255,255,255,0.08)] text-[#9ca3af]'
                  : 'bg-[#18181b] hover:bg-[#1f1f23] border-[rgba(255,255,255,0.08)] text-[#f5f5f5] shadow-xs cursor-pointer active:scale-95'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${qp.color}`} />
              <span>{qp.title}</span>
            </button>
          );
        })}
      </div>

      {/* Main Chat Conversation Container */}
      <div className="flex-1 bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-2xl shadow-xl flex flex-col overflow-hidden min-h-[420px]">
        {/* Messages List Area (Scrollable Thread) */}
        <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-4">
          {messages.map((msg) => {
            const isBot = msg.role === 'assistant';
            return (
              <div
                key={msg.id}
                className={`flex gap-3 sm:gap-4 ${isBot ? 'justify-start' : 'justify-end'} animate-in fade-in duration-200`}
              >
                {isBot && (
                  <div className="w-8 h-8 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-white flex items-center justify-center shrink-0 mt-1">
                    <Bot className="w-4 h-4 text-white" />
                  </div>
                )}

                <div
                  className={`max-w-[90%] sm:max-w-[80%] rounded-2xl p-4 shadow-sm relative group ${
                    isBot
                      ? 'bg-[#131315] border border-[rgba(255,255,255,0.08)] text-[#f5f5f5]'
                      : 'bg-[#1f1f23] border border-[rgba(255,255,255,0.15)] text-white'
                  }`}
                >
                  {/* Selected Trade Tag Header inside message */}
                  {msg.selectedTradeSummary && (
                    <div
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md mb-2 inline-flex items-center gap-1 ${
                        isBot
                          ? 'bg-[#1f1f23] text-[#9ca3af] border border-[rgba(255,255,255,0.08)]'
                          : 'bg-[#26262b] text-white'
                      }`}
                    >
                      <Target className="w-3 h-3 text-[#9ca3af]" />
                      Auditing Trade: {msg.selectedTradeSummary}
                    </div>
                  )}

                  {/* Message Content */}
                  <div className="space-y-1">
                    {isBot ? (
                      msg.content ? (
                        <div className="markdown-body text-xs sm:text-sm leading-relaxed text-[#f5f5f5]">
                          <Markdown>{msg.content}</Markdown>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2.5 py-1 text-xs text-[#9ca3af] font-semibold">
                          <RefreshCw className="w-4 h-4 text-[#9ca3af] animate-spin" />
                          <span>
                            {useSearchGrounding || selectedRole === 'macro_analyst'
                              ? 'Searching Google & analyzing market data with Gemini...'
                              : 'PipVAULT AI is analyzing your journal data and diagnosing execution...'}
                          </span>
                        </div>
                      )
                    ) : (
                      <p className="text-xs sm:text-sm font-medium whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    )}
                  </div>

                  {/* Verified Google Search Grounding Citations */}
                  {msg.groundingChunks && msg.groundingChunks.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-[rgba(255,255,255,0.08)]">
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
                              className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-[#1f1f23] hover:bg-[#26262b] text-[#38bdf8] hover:text-[#7dd3fc] border border-[rgba(56,189,248,0.2)] transition-colors truncate max-w-[260px]"
                            >
                              <span className="truncate">{title}</span>
                              <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Footer with Timestamp and Copy */}
                  {(msg.content || !isBot) && (
                    <div
                      className={`mt-2.5 pt-2 border-t flex items-center justify-between text-[10px] border-[rgba(255,255,255,0.08)] text-[#9ca3af]`}
                    >
                      <div className="flex items-center gap-2">
                        <span>{msg.timestamp}</span>
                        {msg.modelUsed && (
                          <span className="font-mono text-[9px] px-1 py-0.2 rounded bg-[#1f1f23] text-[#71717a]">
                            {msg.modelUsed}
                          </span>
                        )}
                      </div>
                      {isBot && msg.content && (
                        <button
                          onClick={() => handleCopy(msg.content, msg.id)}
                          className="flex items-center gap-1 opacity-60 hover:opacity-100 transition-opacity text-[#9ca3af] hover:text-white cursor-pointer"
                          title="Copy Response"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-[#22c55e]" />
                              <span className="text-[#22c55e]">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {!isBot && (
                  <div className="w-8 h-8 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-white flex items-center justify-center shrink-0 mt-1">
                    <User className="w-4 h-4 text-[#9ca3af]" />
                  </div>
                )}
              </div>
            );
          })}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <div className="p-3 sm:p-4 bg-[#131315] border-t border-[rgba(255,255,255,0.08)]">
          <div className="flex items-end gap-2 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-2xl p-2 focus-within:border-[rgba(255,255,255,0.15)] transition-all">
            <textarea
              ref={textareaRef}
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                selectedRole === 'macro_analyst'
                  ? 'Ask about live CPI data, upcoming central bank decisions, market news... (Enter to send)'
                  : activeTrade
                  ? `Ask about ${activeTrade.instrument} (${activeTrade.direction}) execution or journal insights... (Enter to send)`
                  : 'Ask about trade leaks, psychology, setups, or market intelligence... (Enter to send)'
              }
              rows={2}
              className="flex-1 bg-transparent resize-none outline-none text-xs sm:text-sm text-white placeholder:text-[#9ca3af] px-2 py-1 max-h-32 min-h-[44px]"
            />

            <button
              onClick={() => handleSendMessage()}
              disabled={!inputPrompt.trim() || isLoading}
              className={`p-2.5 rounded-xl font-bold transition-all flex items-center justify-center shrink-0 ${
                !inputPrompt.trim() || isLoading
                  ? 'bg-[#18181b] text-[#9ca3af] cursor-not-allowed border border-[rgba(255,255,255,0.08)]'
                  : 'bg-[#e5e5e5] hover:bg-[#f0f0f0] text-[#0a0a0b] shadow-sm cursor-pointer active:scale-95'
              }`}
              title="Send to PipVAULT AI"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center justify-between mt-2 px-1 text-[11px] text-[#9ca3af]">
            <span>
              Role: <strong className="text-white">{currentRoleConfig.name}</strong> • Model:{' '}
              <strong className="text-white">{selectedModel}</strong>
              {useSearchGrounding && ' • 🌐 Google Search Grounded'}
            </span>
            <span className="hidden sm:inline">Shift + Enter for new line</span>
          </div>
        </div>
      </div>
    </div>
  );
};
