import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Search, Filter, Download, Plus, Trash2, Eye, ChevronLeft, ChevronRight, FileSpreadsheet, FileText, CheckSquare, Square, Zap, Sparkles, Layers, Tag, X } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { Trade } from '../../types';
import { ConfirmationModal } from '../ConfirmationModal';
import { containerVariants, itemVariants } from '../../utils/motionVariants';

interface TradesViewProps {
  trades: Trade[];
  onSelectTrade: (trade: Trade) => void;
  onNavigateAddTrade: () => void;
  onDeleteTrade: (id: string) => void;
  onBulkDeleteTrades?: (ids: string[]) => void;
  onAuditTradeWithAi?: (trade: Trade) => void;
  onAskCoach?: (trade?: Trade | null, prompt?: string) => void;
}

export const TradesView: React.FC<TradesViewProps> = ({
  trades,
  onSelectTrade,
  onNavigateAddTrade,
  onDeleteTrade,
  onBulkDeleteTrades,
  onAuditTradeWithAi,
  onAskCoach,
}) => {
  const [search, setSearch] = useState('');
  const [assetFilter, setAssetFilter] = useState<string>('ALL');
  const [directionFilter, setDirectionFilter] = useState<string>('ALL');
  const [resultFilter, setResultFilter] = useState<string>('ALL');
  const [setupFilter, setSetupFilter] = useState<string>('ALL');
  const [tagFilter, setTagFilter] = useState<string>('ALL');
  const [sessionFilter, setSessionFilter] = useState<string>('ALL');
  const [selectedTradeIds, setSelectedTradeIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const itemsPerPage = 10;

  // Extract all distinct custom tags and count their frequencies
  const allUniqueTags = Array.from(
    new Set(
      trades
        .flatMap((t) => t.tags || [])
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b));

  const tagCounts: Record<string, number> = {};
  trades.forEach((t) => {
    (t.tags || []).forEach((tag) => {
      tagCounts[tag] = (tagCounts[tag] || 0) + 1;
    });
  });

  // Filtering
  const filtered = trades.filter((t) => {
    if (search) {
      const q = search.toLowerCase();
      const matchSymbol = t.instrument.toLowerCase().includes(q);
      const matchSetup = t.setup.toLowerCase().includes(q);
      const matchNotes = (t.whyEntered || '').toLowerCase().includes(q);
      const matchTags = (t.tags || []).some((tag) => tag.toLowerCase().includes(q));
      if (!matchSymbol && !matchSetup && !matchNotes && !matchTags) return false;
    }
    if (assetFilter !== 'ALL' && t.assetClass !== assetFilter) return false;
    if (directionFilter !== 'ALL' && t.direction !== directionFilter) return false;
    if (resultFilter !== 'ALL' && t.result !== resultFilter) return false;
    if (setupFilter !== 'ALL' && t.setup !== setupFilter) return false;
    if (sessionFilter !== 'ALL' && t.session !== sessionFilter) return false;
    if (tagFilter !== 'ALL' && !(t.tags || []).includes(tagFilter)) return false;
    return true;
  });

  const totalPages = Math.ceil(filtered.length / itemsPerPage) || 1;
  const paginatedTrades = filtered.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const toggleSelectAll = () => {
    if (selectedTradeIds.size === paginatedTrades.length) {
      setSelectedTradeIds(new Set());
    } else {
      setSelectedTradeIds(new Set(paginatedTrades.map((t) => t.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    const next = new Set(selectedTradeIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedTradeIds(next);
  };

  const handleExportCSV = () => {
    const headers = ['UUID', 'Date', 'Instrument', 'AssetClass', 'Direction', 'Entry', 'Exit', 'SL', 'TP', 'LotSize', 'RiskAmount', 'RMultiple', 'NetPnL', 'Result', 'Setup', 'Session', 'Tags'];
    const rows = filtered.map((t) => [
      t.id,
      t.date,
      t.instrument,
      t.assetClass,
      t.direction,
      t.entry,
      t.exit,
      t.sl,
      t.tp,
      t.lotSize,
      t.riskAmount,
      t.rMultiple,
      t.netPnL,
      t.result,
      t.setup,
      t.session,
      (t.tags || []).join(' '),
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `pipvault_trades_export_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('PipVAULT - Trades Report', 14, 20);
    doc.setFontSize(10);
    doc.text(`Generated on ${new Date().toLocaleDateString()} • Total Trades: ${filtered.length}`, 14, 28);

    let y = 38;
    doc.setFontSize(9);
    doc.text('Date       Instrument   Dir   Setup              Entry      Exit       PnL        Result', 14, y);
    y += 6;
    doc.line(14, y, 196, y);
    y += 6;

    filtered.forEach((t) => {
      if (y > 280) {
        doc.addPage();
        y = 20;
      }
      const line = `${t.date}  ${t.instrument.padEnd(10)}  ${t.direction.padEnd(4)}  ${t.setup.padEnd(16)}  ${t.entry}  ${t.exit}  $${t.netPnL}  ${t.result}`;
      doc.text(line, 14, y);
      y += 6;
    });

    doc.save(`pipvault_trades_report_${Date.now()}.pdf`);
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-[#f5f5f5]"
    >
      {/* Header Controls */}
      <motion.div
        variants={itemVariants}
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 glass-card rounded-2xl p-3.5 sm:p-4 shadow-xl"
      >
        {/* Search */}
        <div className="relative flex-1 w-full lg:max-w-md">
          <Search className="w-4 h-4 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by symbol, setup, notes..."
            className="w-full bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl pl-9 pr-4 py-2 text-xs text-[#f5f5f5] placeholder-[#6b7280] focus:outline-none focus:border-[rgba(255,255,255,0.15)] transition-colors"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <select
            value={assetFilter}
            onChange={(e) => setAssetFilter(e.target.value)}
            className="flex-1 sm:flex-none min-w-[120px] bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-2.5 py-2 text-xs text-[#9ca3af] focus:outline-none focus:border-[rgba(255,255,255,0.15)]"
          >
            <option value="ALL">All Assets</option>
            <option value="Forex">Forex</option>
            <option value="XAUUSD">XAUUSD / Gold</option>
            <option value="Crypto">Crypto</option>
            <option value="Indices">Indices</option>
            <option value="Stocks">Stocks</option>
          </select>

          <select
            value={directionFilter}
            onChange={(e) => setDirectionFilter(e.target.value)}
            className="flex-1 sm:flex-none min-w-[110px] bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-2.5 py-2 text-xs text-[#9ca3af] focus:outline-none focus:border-[rgba(255,255,255,0.15)]"
          >
            <option value="ALL">All Directions</option>
            <option value="BUY">BUY</option>
            <option value="SELL">SELL</option>
          </select>

          <select
            value={resultFilter}
            onChange={(e) => setResultFilter(e.target.value)}
            className="flex-1 sm:flex-none min-w-[100px] bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-2.5 py-2 text-xs text-[#9ca3af] focus:outline-none focus:border-[rgba(255,255,255,0.15)]"
          >
            <option value="ALL">All Results</option>
            <option value="WIN">WIN</option>
            <option value="LOSS">LOSS</option>
            <option value="BE">BE</option>
          </select>

          {/* Session Filter Dropdown */}
          <select
            value={sessionFilter}
            onChange={(e) => {
              setSessionFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="flex-1 sm:flex-none min-w-[110px] bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-2.5 py-2 text-xs text-[#9ca3af] focus:outline-none focus:border-[rgba(255,255,255,0.15)]"
          >
            <option value="ALL">All Sessions</option>
            <option value="London">London</option>
            <option value="New York">New York</option>
            <option value="Asia">Asia</option>
            <option value="Overlap">Overlap</option>
          </select>

          {/* Tag Filter Dropdown */}
          <div className="flex-1 sm:flex-none relative">
            <select
              value={tagFilter}
              onChange={(e) => {
                setTagFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full sm:w-auto min-w-[130px] bg-[#1f1f23]/80 border border-[rgba(255,255,255,0.08)] rounded-xl px-2.5 py-2 text-xs text-[#9ca3af] focus:outline-none focus:border-[rgba(56,189,248,0.4)] transition-colors"
            >
              <option value="ALL">All Tags {allUniqueTags.length > 0 ? `(${allUniqueTags.length})` : ''}</option>
              {allUniqueTags.map((t) => (
                <option key={t} value={t}>
                  {t} ({tagCounts[t] || 0})
                </option>
              ))}
            </select>
          </div>

          {/* Export & Action Buttons */}
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end mt-1 sm:mt-0">
            {selectedTradeIds.size > 0 && (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => setIsBulkDeleteModalOpen(true)}
                className="flex-1 sm:flex-none flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-[rgba(239,68,68,0.1)] border border-[rgba(239,68,68,0.2)] text-[#ef4444] hover:bg-[rgba(239,68,68,0.15)] text-xs font-semibold transition-colors cursor-pointer"
                title="Delete Selected Trades"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete ({selectedTradeIds.size})</span>
              </motion.button>
            )}

            {onAskCoach && (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => onAskCoach(null, 'Audit my recent trades for patterns and leaks')}
                title="Audit batch with AI Coach"
                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[rgba(52,211,153,0.1)] border border-[rgba(52,211,153,0.2)] hover:bg-[rgba(52,211,153,0.15)] text-[#34d399] text-xs font-semibold transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#34d399]" />
                <span>Coach Audit</span>
              </motion.button>
            )}

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleExportCSV}
              title="Export CSV"
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] hover:bg-[#26262b] text-[#9ca3af] hover:text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#22c55e]" />
              <span>CSV</span>
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleExportPDF}
              title="Export PDF Report"
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] hover:bg-[#26262b] text-[#9ca3af] hover:text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#ef4444]" />
              <span>PDF</span>
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={onNavigateAddTrade}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#e5e5e5] hover:bg-[#f0f0f0] text-[#0a0a0b] text-xs font-semibold shadow-sm transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </motion.button>
          </div>
        </div>

        {/* Active Tag Filter Indicator */}
        {tagFilter !== 'ALL' && (
          <div className="flex items-center gap-2 pt-2 border-t border-[rgba(255,255,255,0.06)] w-full">
            <span className="text-[11px] text-[#9ca3af]">Filtered by tag:</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[rgba(56,189,248,0.12)] border border-[rgba(56,189,248,0.3)] text-[#38bdf8] text-xs font-semibold font-mono">
              <Tag className="w-3 h-3" />
              <span>{tagFilter}</span>
              <button
                type="button"
                onClick={() => {
                  setTagFilter('ALL');
                  setCurrentPage(1);
                }}
                className="hover:text-white p-0.5 rounded transition-colors cursor-pointer"
                title="Clear tag filter"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          </div>
        )}

        {/* Active Session Filter Indicator */}
        {sessionFilter !== 'ALL' && (
          <div className="flex items-center gap-2 pt-2 border-t border-[rgba(255,255,255,0.06)] w-full">
            <span className="text-[11px] text-[#9ca3af]">Filtered by session:</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[rgba(168,85,247,0.12)] border border-[rgba(168,85,247,0.3)] text-[#c084fc] text-xs font-semibold font-mono">
              <span>{sessionFilter} Session</span>
              <button
                type="button"
                onClick={() => {
                  setSessionFilter('ALL');
                  setCurrentPage(1);
                }}
                className="hover:text-white p-0.5 rounded transition-colors cursor-pointer"
                title="Clear session filter"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          </div>
        )}
      </motion.div>

      {/* Trades Table */}
      <motion.div variants={itemVariants} className="glass-card rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-xs text-[#9ca3af] border-collapse">
            <thead>
              <tr className="border-b border-[rgba(255,255,255,0.08)] bg-[#131315]/80 text-[#8b8b93] uppercase text-[10px] font-bold tracking-wider">
                <th className="p-3.5 pl-5 w-10">
                  <button onClick={toggleSelectAll} className="p-1">
                    {selectedTradeIds.size === paginatedTrades.length && paginatedTrades.length > 0 ? (
                      <CheckSquare className="w-4 h-4 text-white" />
                    ) : (
                      <Square className="w-4 h-4 text-[#6b7280]" />
                    )}
                  </button>
                </th>
                <th className="p-3.5">Date</th>
                <th className="p-3.5">Instrument</th>
                <th className="p-3.5">Direction</th>
                <th className="p-3.5">Setup</th>
                <th className="p-3.5">Entry</th>
                <th className="p-3.5">Exit</th>
                <th className="p-3.5">Risk $</th>
                <th className="p-3.5">Net P&L</th>
                <th className="p-3.5">R Multiple</th>
                <th className="p-3.5">Result</th>
                <th className="p-3.5 pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(255,255,255,0.08)]">
              {paginatedTrades.length > 0 ? (
                paginatedTrades.map((trade) => (
                  <tr key={trade.id} className="hover:bg-white/5 transition-colors group">
                    <td className="p-3.5 pl-5">
                      <button onClick={() => toggleSelectOne(trade.id)} className="p-1">
                        {selectedTradeIds.has(trade.id) ? (
                          <CheckSquare className="w-4 h-4 text-white" />
                        ) : (
                          <Square className="w-4 h-4 text-[#6b7280]" />
                        )}
                      </button>
                    </td>
                    <td className="p-3.5 font-mono text-[#9ca3af]">{trade.date}</td>
                    <td className="p-3.5">
                      <div className="font-bold text-[#f5f5f5]">{trade.instrument}</div>
                      {/* Show session or tag badge ONLY when user filters */}
                      {sessionFilter !== 'ALL' && trade.session === sessionFilter && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[rgba(168,85,247,0.12)] text-[#c084fc] text-[9px] font-mono border border-[rgba(168,85,247,0.25)]">
                            {trade.session} Session
                          </span>
                        </div>
                      )}
                      {tagFilter !== 'ALL' && trade.tags && trade.tags.includes(tagFilter) && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[rgba(56,189,248,0.12)] text-[#38bdf8] text-[9px] font-mono border border-[rgba(56,189,248,0.25)]">
                            {tagFilter}
                          </span>
                        </div>
                      )}
                      {search && (
                        trade.session.toLowerCase().includes(search.toLowerCase()) ? (
                          <div className="flex flex-wrap gap-1 mt-1">
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[rgba(168,85,247,0.12)] text-[#c084fc] text-[9px] font-mono border border-[rgba(168,85,247,0.25)]">
                              {trade.session} Session
                            </span>
                          </div>
                        ) : trade.tags && trade.tags.some((t) => t.toLowerCase().includes(search.toLowerCase())) ? (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {trade.tags
                              .filter((t) => t.toLowerCase().includes(search.toLowerCase()))
                              .slice(0, 2)
                              .map((t) => (
                                <span
                                  key={t}
                                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-[rgba(56,189,248,0.12)] text-[#38bdf8] text-[9px] font-mono border border-[rgba(56,189,248,0.25)]"
                                >
                                  {t}
                                </span>
                              ))}
                          </div>
                        ) : null
                      )}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          trade.direction === 'BUY'
                            ? 'bg-[rgba(34,197,94,0.1)] text-[#22c55e]'
                            : 'bg-[rgba(239,68,68,0.1)] text-[#ef4444]'
                        }`}
                      >
                        {trade.direction}
                      </span>
                    </td>
                    <td className="p-3.5 font-medium text-[#9ca3af]">{trade.setup}</td>
                    <td className="p-3.5 font-mono text-[#f5f5f5]">{trade.entry}</td>
                    <td className="p-3.5 font-mono text-[#f5f5f5]">{trade.exit}</td>
                    <td className="p-3.5 font-mono text-[#9ca3af]">${trade.riskAmount}</td>
                    <td
                      className={`p-3.5 font-mono font-bold ${
                        trade.netPnL >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'
                      }`}
                    >
                      {trade.netPnL >= 0 ? `+${trade.netPnL.toFixed(2)}` : `-${Math.abs(trade.netPnL).toFixed(2)}`}
                    </td>
                    <td className="p-3.5 font-mono font-semibold text-[#9ca3af]">
                      {trade.rMultiple >= 0 ? `+${trade.rMultiple}R` : `${trade.rMultiple}R`}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          trade.result === 'WIN'
                            ? 'bg-[rgba(34,197,94,0.1)] text-[#22c55e]'
                            : trade.result === 'LOSS'
                            ? 'bg-[rgba(239,68,68,0.1)] text-[#ef4444]'
                            : 'bg-[rgba(255,255,255,0.08)] text-[#9ca3af]'
                        }`}
                      >
                        {trade.result}
                      </span>
                    </td>
                    <td className="p-3.5 pr-5 text-right space-x-1.5 whitespace-nowrap">
                      {(onAskCoach || onAuditTradeWithAi) && (
                        <button
                          onClick={() => (onAskCoach ? onAskCoach(trade) : onAuditTradeWithAi?.(trade))}
                          className="p-1.5 text-[#34d399] hover:text-[#34d399] hover:bg-[rgba(52,211,153,0.1)] rounded-md transition-colors"
                          title="Ask AI Coach about this trade"
                        >
                          <Sparkles className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => onSelectTrade(trade)}
                        className="p-1.5 text-[#9ca3af] hover:text-white rounded-md hover:bg-[#1f1f23] transition-colors"
                        title="View Trade Detail"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onDeleteTrade(trade.id)}
                        className="p-1.5 text-[#9ca3af] hover:text-[#ef4444] rounded-md hover:bg-[rgba(239,68,68,0.1)] transition-colors cursor-pointer"
                        title="Delete Trade"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={12} className="p-12 text-center text-[#6b7280]">
                    No trades match your search criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="p-4 border-t border-[rgba(255,255,255,0.08)] bg-[#131315]/80 flex items-center justify-between text-xs text-[#9ca3af]">
          <div>
            Showing <strong className="text-white">{filtered.length}</strong> trades total
          </div>
          <div className="flex items-center gap-3">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => p - 1)}
              className="p-1.5 rounded-lg bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] disabled:opacity-40 hover:bg-[#26262b] text-[#f5f5f5] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </motion.button>
            <span className="font-medium font-mono text-[#f5f5f5]">
              Page {currentPage} of {totalPages}
            </span>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => p + 1)}
              className="p-1.5 rounded-lg bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] disabled:opacity-40 hover:bg-[#26262b] text-[#f5f5f5] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </motion.button>
          </div>
        </div>
      </motion.div>

      {/* Bulk Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={isBulkDeleteModalOpen}
        title="Delete Multiple Trades"
        itemName={`${selectedTradeIds.size} trades selected`}
        description={`Are you sure you want to delete all ${selectedTradeIds.size} selected trades? This action cannot be undone.`}
        confirmText={`Delete ${selectedTradeIds.size} Trades`}
        cancelText="Cancel"
        variant="danger"
        onConfirm={() => {
          const ids = Array.from(selectedTradeIds);
          if (onBulkDeleteTrades) {
            onBulkDeleteTrades(ids);
          } else {
            ids.forEach((id) => onDeleteTrade(id));
          }
          setSelectedTradeIds(new Set());
          setIsBulkDeleteModalOpen(false);
        }}
        onCancel={() => setIsBulkDeleteModalOpen(false)}
      />
    </motion.div>
  );
};
