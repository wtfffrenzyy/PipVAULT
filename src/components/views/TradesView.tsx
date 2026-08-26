import React, { useState } from 'react';
import { Search, Filter, Download, Plus, Trash2, Eye, ChevronLeft, ChevronRight, FileSpreadsheet, FileText, CheckSquare, Square, Zap, Sparkles, Layers } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { Trade } from '../../types';
import { ConfirmDeleteModal } from '../ConfirmDeleteModal';

interface TradesViewProps {
  trades: Trade[];
  onSelectTrade: (trade: Trade) => void;
  onNavigateAddTrade: () => void;
  onDeleteTrade: (id: string) => void;
  onAuditTradeWithAi?: (trade: Trade) => void;
  onAskCoach?: (trade?: Trade | null, prompt?: string) => void;
}

export const TradesView: React.FC<TradesViewProps> = ({
  trades,
  onSelectTrade,
  onNavigateAddTrade,
  onDeleteTrade,
  onAuditTradeWithAi,
  onAskCoach,
}) => {
  const [search, setSearch] = useState('');
  const [assetFilter, setAssetFilter] = useState<string>('ALL');
  const [directionFilter, setDirectionFilter] = useState<string>('ALL');
  const [resultFilter, setResultFilter] = useState<string>('ALL');
  const [setupFilter, setSetupFilter] = useState<string>('ALL');
  const [selectedTradeIds, setSelectedTradeIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [tradeToDelete, setTradeToDelete] = useState<Trade | null>(null);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const itemsPerPage = 10;

  // Filtering
  const filtered = trades.filter((t) => {
    if (search) {
      const q = search.toLowerCase();
      const matchSymbol = t.instrument.toLowerCase().includes(q);
      const matchSetup = t.setup.toLowerCase().includes(q);
      const matchNotes = (t.whyEntered || '').toLowerCase().includes(q);
      if (!matchSymbol && !matchSetup && !matchNotes) return false;
    }
    if (assetFilter !== 'ALL' && t.assetClass !== assetFilter) return false;
    if (directionFilter !== 'ALL' && t.direction !== directionFilter) return false;
    if (resultFilter !== 'ALL' && t.result !== resultFilter) return false;
    if (setupFilter !== 'ALL' && t.setup !== setupFilter) return false;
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
    const headers = ['UUID', 'Date', 'Instrument', 'AssetClass', 'Direction', 'Entry', 'Exit', 'SL', 'TP', 'LotSize', 'RiskAmount', 'RMultiple', 'NetPnL', 'Result', 'Setup', 'Session'];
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
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `surgex_trades_export_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('SURGEX - Trades Report', 14, 20);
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

    doc.save(`surgex_trades_report_${Date.now()}.pdf`);
  };

  return (
    <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-6 max-w-7xl mx-auto font-sans text-slate-800 dark:text-slate-200">
      {/* Header Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-3.5 sm:p-4 shadow-xl">
        {/* Search */}
        <div className="relative flex-1 w-full lg:max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by symbol, setup, notes..."
            className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <select
            value={assetFilter}
            onChange={(e) => setAssetFilter(e.target.value)}
            className="flex-1 sm:flex-none min-w-[120px] bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-2.5 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-indigo-500"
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
            className="flex-1 sm:flex-none min-w-[110px] bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-2.5 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-indigo-500"
          >
            <option value="ALL">All Directions</option>
            <option value="BUY">BUY</option>
            <option value="SELL">SELL</option>
          </select>

          <select
            value={resultFilter}
            onChange={(e) => setResultFilter(e.target.value)}
            className="flex-1 sm:flex-none min-w-[100px] bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-2.5 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-indigo-500"
          >
            <option value="ALL">All Results</option>
            <option value="WIN">WIN</option>
            <option value="LOSS">LOSS</option>
            <option value="BE">BE</option>
          </select>

          {/* Export & Action Buttons */}
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end mt-1 sm:mt-0">
            {selectedTradeIds.size > 0 && (
              <button
                onClick={() => setIsBulkDeleteModalOpen(true)}
                className="flex-1 sm:flex-none flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 text-xs font-semibold transition-colors"
                title="Delete Selected Trades"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete ({selectedTradeIds.size})</span>
              </button>
            )}

            {onAskCoach && (
              <button
                onClick={() => onAskCoach(null, 'Audit my recent trades for patterns and leaks')}
                title="Audit batch with AI Coach"
                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/50 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-300 text-xs font-semibold transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                <span>Coach Audit</span>
              </button>
            )}

            <button
              onClick={handleExportCSV}
              title="Export CSV"
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] hover:bg-slate-100 dark:hover:bg-[#22293c] text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>CSV</span>
            </button>

            <button
              onClick={handleExportPDF}
              title="Export PDF Report"
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] hover:bg-slate-100 dark:hover:bg-[#22293c] text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              <span>PDF</span>
            </button>

            <button
              onClick={onNavigateAddTrade}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </div>
        </div>
      </div>

      {/* Trades Table */}
      <div className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-xs text-slate-700 dark:text-slate-300 border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#232a3c] bg-slate-50 dark:bg-[#11141e] text-slate-500 dark:text-slate-400 uppercase text-[10px] font-bold tracking-wider">
                <th className="p-3.5 pl-5 w-10">
                  <button onClick={toggleSelectAll} className="p-1">
                    {selectedTradeIds.size === paginatedTrades.length && paginatedTrades.length > 0 ? (
                      <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 dark:text-slate-600" />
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
            <tbody className="divide-y divide-slate-200 dark:divide-[#1f2536]">
              {paginatedTrades.length > 0 ? (
                paginatedTrades.map((trade) => (
                  <tr key={trade.id} className="hover:bg-slate-50 dark:hover:bg-[#1a202d] transition-colors group">
                    <td className="p-3.5 pl-5">
                      <button onClick={() => toggleSelectOne(trade.id)} className="p-1">
                        {selectedTradeIds.has(trade.id) ? (
                          <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 dark:text-slate-600" />
                        )}
                      </button>
                    </td>
                    <td className="p-3.5 font-mono text-slate-500 dark:text-slate-400">{trade.date}</td>
                    <td className="p-3.5 font-bold text-slate-900 dark:text-white">{trade.instrument}</td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          trade.direction === 'BUY' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400' : 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400'
                        }`}
                      >
                        {trade.direction}
                      </span>
                    </td>
                    <td className="p-3.5 font-medium text-slate-700 dark:text-slate-300">{trade.setup}</td>
                    <td className="p-3.5 font-mono">{trade.entry}</td>
                    <td className="p-3.5 font-mono">{trade.exit}</td>
                    <td className="p-3.5 font-mono text-slate-500 dark:text-slate-400">${trade.riskAmount}</td>
                    <td className={`p-3.5 font-mono font-bold ${trade.netPnL >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {trade.netPnL >= 0 ? `+${trade.netPnL.toFixed(2)}` : `-${Math.abs(trade.netPnL).toFixed(2)}`}
                    </td>
                    <td className="p-3.5 font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {trade.rMultiple >= 0 ? `+${trade.rMultiple}R` : `${trade.rMultiple}R`}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          trade.result === 'WIN'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : trade.result === 'LOSS'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                            : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {trade.result}
                      </span>
                    </td>
                    <td className="p-3.5 pr-5 text-right space-x-1.5 whitespace-nowrap">
                      {(onAskCoach || onAuditTradeWithAi) && (
                        <button
                          onClick={() => (onAskCoach ? onAskCoach(trade) : onAuditTradeWithAi?.(trade))}
                          className="p-1.5 text-indigo-500 hover:text-indigo-600 dark:text-indigo-400 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-md transition-colors"
                          title="Ask AI Coach about this trade"
                        >
                          <Sparkles className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => onSelectTrade(trade)}
                        className="p-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-md hover:bg-slate-100 dark:hover:bg-[#202738] transition-colors"
                        title="View Trade Detail"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setTradeToDelete(trade)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                        title="Delete Trade"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={12} className="p-12 text-center text-slate-500">
                    No trades match your search criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-[#232a3c] bg-slate-50 dark:bg-[#11141e] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <div>
            Showing <strong className="text-slate-900 dark:text-white">{filtered.length}</strong> trades total
          </div>
          <div className="flex items-center gap-3">
            <button
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => p - 1)}
              className="p-1.5 rounded-lg bg-white dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-[#202738] text-slate-700 dark:text-white"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-medium font-mono">
              Page {currentPage} of {totalPages}
            </span>
            <button
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => p + 1)}
              className="p-1.5 rounded-lg bg-white dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-[#202738] text-slate-700 dark:text-white"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Single Trade Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={!!tradeToDelete}
        title="Delete Trade"
        itemName={tradeToDelete ? `${tradeToDelete.instrument} ${tradeToDelete.direction} (${tradeToDelete.date})` : ''}
        description={
          tradeToDelete
            ? `Are you sure you want to permanently delete this trade (${tradeToDelete.instrument} ${tradeToDelete.direction}, Net P&L: ${tradeToDelete.netPnL >= 0 ? '+' : ''}$${tradeToDelete.netPnL.toFixed(2)})? This action cannot be undone.`
            : ''
        }
        confirmText="Delete Trade"
        onConfirm={() => {
          if (tradeToDelete) {
            onDeleteTrade(tradeToDelete.id);
            if (selectedTradeIds.has(tradeToDelete.id)) {
              const next = new Set(selectedTradeIds);
              next.delete(tradeToDelete.id);
              setSelectedTradeIds(next);
            }
            setTradeToDelete(null);
          }
        }}
        onCancel={() => setTradeToDelete(null)}
      />

      {/* Bulk Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={isBulkDeleteModalOpen}
        title="Delete Multiple Trades"
        itemName={`${selectedTradeIds.size} trades selected`}
        description={`Are you sure you want to delete all ${selectedTradeIds.size} selected trades? This action cannot be undone.`}
        confirmText={`Delete ${selectedTradeIds.size} Trades`}
        onConfirm={() => {
          selectedTradeIds.forEach((id) => onDeleteTrade(id));
          setSelectedTradeIds(new Set());
          setIsBulkDeleteModalOpen(false);
        }}
        onCancel={() => setIsBulkDeleteModalOpen(false)}
      />
    </div>
  );
};
