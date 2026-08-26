import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  MessageSquare,
  X,
  Send,
  Trash2,
  Maximize2,
  Bot,
  User,
  Zap,
  Target,
  RefreshCw,
} from 'lucide-react';
import { Trade, Account, TradingPlan, JournalEntry, PsychologyLog, ChatMessage, ActiveView } from '../types';

interface FloatingChatbotWidgetProps {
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
  onNavigateToChatbotView?: () => void;
  onOpenFullCoach?: () => void;
}

export const FloatingChatbotWidget: React.FC<FloatingChatbotWidgetProps> = ({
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
  onNavigateToChatbotView,
  onOpenFullCoach,
}) => {
  const currentAccount = activeAccount || account;
  const currentPlan = tradingPlan || plan;
  const handleOpenFull = () => {
    if (onNavigateToChatbotView) {
      onNavigateToChatbotView();
    } else if (onOpenFullCoach) {
      onOpenFullCoach();
    }
  };
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = localStorage.getItem('pipvault_chat_history') || localStorage.getItem('surgex_chat_history');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {
        // fallback
      }
    }
    return [
      {
        id: 'widget-welcome',
        role: 'assistant',
        content: `**PipVAULT AI Quick Assistant**\nAsk about any trade mistake, win rates, or ask for a psychological reset!`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ];
  });

  const [inputPrompt, setInputPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isLoading]);

  const handleSendMessage = async (customText?: string) => {
    const text = (customText || inputPrompt).trim();
    if (!text || isLoading) return;

    const userMsg: ChatMessage = {
      id: `widget_u_${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const newHistory = [...messages, userMsg];
    setMessages(newHistory);
    setInputPrompt('');
    setIsLoading(true);

    try {
      // Build summary for prompt
      const totalTrades = trades.length;
      const wins = trades.filter((t) => t.result === 'WIN').length;
      const winRate = totalTrades > 0 ? ((wins / totalTrades) * 100).toFixed(1) : '0';
      const totalPnL = trades.reduce((acc, t) => acc + (t.netPnL || 0), 0);

      const recentTradesSummary = `Total Trades: ${totalTrades} | Win Rate: ${winRate}% | Net PnL: $${totalPnL.toFixed(2)}`;

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: newHistory.slice(-6).map((m) => ({ role: m.role, text: m.content })),
          context: {
            selectedTrade: selectedTradeForAudit || null,
            account: currentAccount,
            plan: currentPlan,
            recentTradesSummary,
          },
        }),
      });

      if (!response.ok) {
        throw new Error('API request failed');
      }

      const data = await response.json();
      const botMsg: ChatMessage = {
        id: `widget_b_${Date.now()}`,
        role: 'assistant',
        content: data.reply || 'Analysis complete.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch (e: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `widget_err_${Date.now()}`,
          role: 'assistant',
          content: '⚠️ Failed to connect to PipVAULT AI. Check Gemini API key in Settings.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 font-sans select-none">
      {/* Floating Action Trigger Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="h-13 px-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-sky-500 hover:from-indigo-500 hover:to-sky-400 text-white font-bold text-xs shadow-2xl shadow-indigo-600/40 flex items-center gap-2.5 transition-all transform hover:scale-105 active:scale-95 cursor-pointer border border-white/20"
          title="Open PipVAULT AI Mistake & Journal Assistant"
        >
          <Zap className="w-4.5 h-4.5 text-sky-200 animate-pulse" />
          <span className="font-extrabold tracking-wide">PipVAULT AI</span>
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
        </button>
      )}

      {/* Floating Popup Window */}
      {isOpen && (
        <div className="w-[340px] sm:w-[400px] h-[520px] max-h-[85vh] bg-white dark:bg-[#121622] border border-slate-200 dark:border-[#262d40] rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-5 duration-200">
          {/* Header */}
          <div className="p-3.5 bg-slate-50 dark:bg-[#0e111a] border-b border-slate-200 dark:border-[#202636] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white flex items-center justify-center shadow-xs">
                <Zap className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  Pip<span className="text-emerald-500">VAULT</span> <span className="text-indigo-500">AI</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                </div>
                <div className="text-[10px] text-slate-400">Mistake Auditor & Mindset Coach</div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => {
                  setIsOpen(false);
                  handleOpenFull();
                }}
                className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-[#1c2232] transition-colors"
                title="Expand to Full View"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-[#1c2232] transition-colors"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Context Tag if trade attached */}
          {selectedTradeForAudit && (
            <div className="px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/40 border-b border-indigo-100 dark:border-indigo-900/40 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 flex items-center justify-between">
              <span className="truncate">Auditing: {selectedTradeForAudit.instrument} ({selectedTradeForAudit.direction})</span>
              <span className="font-mono text-emerald-500">${selectedTradeForAudit.netPnL.toFixed(1)}</span>
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 p-3.5 overflow-y-auto space-y-3">
            {messages.map((m) => {
              const isBot = m.role === 'assistant';
              return (
                <div key={m.id} className={`flex gap-2 ${isBot ? 'justify-start' : 'justify-end'}`}>
                  {isBot && (
                    <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-3.5 h-3.5" />
                    </div>
                  )}
                  <div
                    className={`max-w-[85%] rounded-2xl p-3 text-xs leading-relaxed ${
                      isBot
                        ? 'bg-slate-100 dark:bg-[#181d2a] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-[#242b3d]'
                        : 'bg-indigo-600 text-white'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.content}</p>
                    <div className="text-[9px] text-right opacity-60 mt-1">{m.timestamp}</div>
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex gap-2 items-center text-xs text-slate-400 p-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                <span>PipVAULT AI analyzing journal...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Questions */}
          <div className="p-2 bg-slate-50 dark:bg-[#0e111a] border-t border-slate-200 dark:border-[#202636] flex gap-1.5 overflow-x-auto scrollbar-none">
            <button
              onClick={() => handleSendMessage('What is my biggest trading mistake right now?')}
              className="px-2 py-1 rounded-lg bg-white dark:bg-[#161a26] border border-slate-200 dark:border-[#262d40] text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:border-indigo-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              🚨 Top Mistake
            </button>
            <button
              onClick={() => handleSendMessage('Give me a quick psychological reset & motivation.')}
              className="px-2 py-1 rounded-lg bg-white dark:bg-[#161a26] border border-slate-200 dark:border-[#262d40] text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:border-indigo-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              🧠 Mindset Reset
            </button>
            <button
              onClick={() => handleSendMessage('Summarize my win rate and setup performance.')}
              className="px-2 py-1 rounded-lg bg-white dark:bg-[#161a26] border border-slate-200 dark:border-[#262d40] text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:border-indigo-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              📊 Performance
            </button>
          </div>

          {/* Input */}
          <div className="p-2.5 bg-white dark:bg-[#121622] border-t border-slate-200 dark:border-[#202636] flex items-center gap-2">
            <input
              type="text"
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              placeholder="Ask PipVAULT AI anything..."
              className="flex-1 bg-slate-100 dark:bg-[#181d2a] border border-slate-200 dark:border-[#242b3d] rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-indigo-500"
            />
            <button
              onClick={() => handleSendMessage()}
              disabled={!inputPrompt.trim() || isLoading}
              className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
