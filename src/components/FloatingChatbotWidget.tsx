import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Send,
  Maximize2,
  Bot,
  Zap,
  RefreshCw,
} from 'lucide-react';
import { Trade, Account, TradingPlan, JournalEntry, PsychologyLog, ChatMessage } from '../types';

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
          className="h-12 px-4 rounded-2xl bg-[#18181b] hover:bg-[#1f1f23] text-white font-bold text-xs shadow-2xl flex items-center gap-2.5 transition-all transform hover:scale-105 active:scale-95 cursor-pointer border border-[rgba(255,255,255,0.12)]"
          title="Open PipVAULT AI Assistant"
        >
          <Zap className="w-4 h-4 text-white" />
          <span className="font-bold tracking-wide">PipVAULT AI</span>
          <span className="w-2 h-2 rounded-full bg-[#22c55e]" />
        </button>
      )}

      {/* Floating Popup Window */}
      {isOpen && (
        <div className="w-[340px] sm:w-[400px] h-[520px] max-h-[85vh] bg-[#18181b] border border-[rgba(255,255,255,0.08)] rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-fade-in">
          {/* Header */}
          <div className="p-3.5 bg-[#131315] border-b border-[rgba(255,255,255,0.08)] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-white flex items-center justify-center">
                <Zap className="w-4 h-4 text-white" />
              </div>
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  PipVAULT AI
                  <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e]" />
                </div>
                <div className="text-[10px] text-[#9ca3af]">Mistake Auditor & Mindset Coach</div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => {
                  setIsOpen(false);
                  handleOpenFull();
                }}
                className="p-1.5 text-[#9ca3af] hover:text-white rounded-lg hover:bg-[#1f1f23] transition-colors cursor-pointer"
                title="Expand to Full View"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-[#9ca3af] hover:text-white rounded-lg hover:bg-[#1f1f23] transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Context Tag if trade attached */}
          {selectedTradeForAudit && (
            <div className="px-3 py-1.5 bg-[#1f1f23] border-b border-[rgba(255,255,255,0.08)] text-[10px] font-bold text-white flex items-center justify-between">
              <span className="truncate">Auditing: {selectedTradeForAudit.instrument} ({selectedTradeForAudit.direction})</span>
              <span className="font-mono text-[#22c55e]">${selectedTradeForAudit.netPnL.toFixed(1)}</span>
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 p-3.5 overflow-y-auto space-y-3">
            {messages.map((m) => {
              const isBot = m.role === 'assistant';
              return (
                <div key={m.id} className={`flex gap-2 ${isBot ? 'justify-start' : 'justify-end'}`}>
                  {isBot && (
                    <div className="w-6 h-6 rounded-lg bg-[#1f1f23] text-white flex items-center justify-center shrink-0 mt-0.5 border border-[rgba(255,255,255,0.08)]">
                      <Bot className="w-3.5 h-3.5 text-[#9ca3af]" />
                    </div>
                  )}
                  <div
                    className={`max-w-[85%] rounded-2xl p-3 text-xs leading-relaxed ${
                      isBot
                        ? 'bg-[#1f1f23] text-[#f5f5f5] border border-[rgba(255,255,255,0.08)]'
                        : 'bg-[#26262b] text-white border border-[rgba(255,255,255,0.12)]'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.content}</p>
                    <div className="text-[9px] text-right text-[#9ca3af] mt-1">{m.timestamp}</div>
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex gap-2 items-center text-xs text-[#9ca3af] p-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-white" />
                <span>PipVAULT AI analyzing journal...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Questions */}
          <div className="p-2 bg-[#131315] border-t border-[rgba(255,255,255,0.08)] flex gap-1.5 overflow-x-auto scrollbar-none">
            <button
              onClick={() => handleSendMessage('What is my biggest trading mistake right now?')}
              className="px-2 py-1 rounded-lg bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-[10px] font-semibold text-[#f5f5f5] hover:border-[rgba(255,255,255,0.2)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Top Mistake
            </button>
            <button
              onClick={() => handleSendMessage('Give me a quick psychological reset & motivation.')}
              className="px-2 py-1 rounded-lg bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-[10px] font-semibold text-[#f5f5f5] hover:border-[rgba(255,255,255,0.2)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Mindset Reset
            </button>
            <button
              onClick={() => handleSendMessage('Summarize my win rate and setup performance.')}
              className="px-2 py-1 rounded-lg bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] text-[10px] font-semibold text-[#f5f5f5] hover:border-[rgba(255,255,255,0.2)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Performance
            </button>
          </div>

          {/* Input */}
          <div className="p-2.5 bg-[#131315] border-t border-[rgba(255,255,255,0.08)] flex items-center gap-2">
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
              className="flex-1 bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] focus:border-[rgba(255,255,255,0.15)] rounded-xl px-3 py-2 text-xs text-white placeholder-[#9ca3af] outline-none"
            />
            <button
              onClick={() => handleSendMessage()}
              disabled={!inputPrompt.trim() || isLoading}
              className="p-2 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-[#0a0a0b]" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
