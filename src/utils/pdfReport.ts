import { jsPDF } from 'jspdf';
import { Trade, Account } from '../types';
import { calculateMetrics, calculateMistakeCost } from './calculations';

export function generatePerformancePdfReport(
  trades: Trade[],
  account: Account,
  traderName: string = 'Alex Rivers',
  timeframeLabel: string = 'ALL'
) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const activeTrades = trades.filter((t) => !t.deleted);
  const metrics = calculateMetrics(activeTrades, account.initialBalance);
  const mistakeStats = calculateMistakeCost(activeTrades);

  // Group by session
  const sessionData = ['London', 'New York', 'Asia', 'Overlap'].map((sess) => {
    const sessionTrades = activeTrades.filter((t) => t.session === sess);
    const winCount = sessionTrades.filter((t) => t.result === 'WIN').length;
    const total = sessionTrades.length;
    const winRate = total > 0 ? (winCount / total) * 100 : 0;
    const pnl = sessionTrades.reduce((acc, t) => acc + t.netPnL, 0);
    return { name: sess, total, winRate: Number(winRate.toFixed(1)), pnl: Number(pnl.toFixed(2)) };
  });

  const currentBalance = account.initialBalance + metrics.totalPnL;
  const returnOnAccount = account.initialBalance > 0 ? ((metrics.totalPnL / account.initialBalance) * 100).toFixed(2) : '0.00';
  const currentDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // PAGE 1: HEADER BANNER
  // Dark Indigo Header Background
  doc.setFillColor(15, 23, 42); // #0f172a slate-900
  doc.rect(0, 0, 210, 38, 'F');

  // Accent Line
  doc.setFillColor(99, 102, 241); // #6366f1 indigo-500
  doc.rect(0, 38, 210, 2, 'F');

  // Title & Subtitle
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('PipVault. TRADING JOURNAL', 14, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(199, 210, 254); // indigo-200
  doc.text(`ACCOUNT PERFORMANCE REPORT (${timeframeLabel})`, 14, 23);

  // Metadata Right Aligned
  doc.setTextColor(226, 232, 240); // slate-200
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(`Trader: ${traderName}`, 196, 13, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.text(`Account: ${account.name}`, 196, 18, { align: 'right' });
  doc.text(`Period: ${timeframeLabel}`, 196, 23, { align: 'right' });
  doc.text(`Generated: ${currentDate}`, 196, 28, { align: 'right' });

  let y = 48;

  // SECTION 1: ACCOUNT SUMMARY & KEY METRICS CARDS
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Executive Performance Summary', 14, y);

  y += 6;

  // Metric Card Grid (4 Cards across)
  const cardWidth = 43;
  const cardHeight = 22;
  const cardGap = 4;
  const startX = 14;

  const kpis = [
    {
      title: 'NET P&L',
      value: `${metrics.totalPnL >= 0 ? '+' : ''}$${metrics.totalPnL.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      sub: `${returnOnAccount}% Return`,
      color: metrics.totalPnL >= 0 ? [16, 185, 129] : [239, 68, 68], // Emerald / Red
    },
    {
      title: 'WIN RATE',
      value: `${metrics.winRate}%`,
      sub: `${metrics.winCount}W / ${metrics.lossCount}L / ${metrics.beCount}BE`,
      color: [16, 185, 129],
    },
    {
      title: 'PROFIT FACTOR',
      value: `${metrics.profitFactor}`,
      sub: `Total Trades: ${metrics.totalTrades}`,
      color: [99, 102, 241], // Indigo
    },
    {
      title: 'AVG R-MULTIPLE',
      value: `+${metrics.avgR}R`,
      sub: `Current Bal: $${currentBalance.toLocaleString('en-US', { minimumFractionDigits: 0 })}`,
      color: [14, 165, 233], // Cyan
    },
  ];

  kpis.forEach((kpi, idx) => {
    const cx = startX + idx * (cardWidth + cardGap);
    
    // Card background
    doc.setFillColor(248, 250, 252); // slate-50
    doc.setDrawColor(226, 232, 240); // slate-200
    doc.roundedRect(cx, y, cardWidth, cardHeight, 2, 2, 'FD');

    // Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139); // slate-500
    doc.text(kpi.title, cx + 4, y + 6);

    // Value
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    doc.text(kpi.value, cx + 4, y + 13);

    // Sub
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184); // slate-400
    doc.text(kpi.sub, cx + 4, y + 18);
  });

  y += cardHeight + 10;

  // SECTION 2: SESSION PROFITABILITY & MISTAKES BREAKDOWN (2 Column Grid)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Trading Sessions & Execution Discipline', 14, y);

  y += 5;

  const colWidth = 88;
  const colGap = 6;

  // LEFT COLUMN: Session Profitability
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(startX, y, colWidth, 48, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(79, 70, 229); // Indigo
  doc.text('Session Profitability Breakdown', startX + 4, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);

  let sy = y + 14;
  sessionData.forEach((sess) => {
    doc.setTextColor(51, 65, 85);
    doc.setFont('helvetica', 'bold');
    doc.text(sess.name, startX + 4, sy);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(`${sess.total} trades (${sess.winRate}% WR)`, startX + 30, sy);

    const isPos = sess.pnl >= 0;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(isPos ? 16 : 225, isPos ? 185 : 29, isPos ? 129 : 72);
    doc.text(`${isPos ? '+' : ''}$${sess.pnl.toFixed(2)}`, startX + colWidth - 4, sy, { align: 'right' });

    sy += 8;
  });

  // RIGHT COLUMN: Cost of Mistakes
  const rx = startX + colWidth + colGap;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(rx, y, colWidth, 48, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(225, 29, 72); // Rose
  doc.text('Cost of Discipline Mistakes', rx + 4, y + 7);

  let my = y + 14;
  if (mistakeStats.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Zero mistakes recorded in trading history!', rx + 4, my);
  } else {
    mistakeStats.slice(0, 4).forEach((m) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(153, 27, 27); // dark rose
      doc.text(m.name, rx + 4, my);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(`${m.count} trades`, rx + 52, my);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(225, 29, 72);
      doc.text(`-$${m.cost.toFixed(2)}`, rx + colWidth - 4, my, { align: 'right' });

      my += 8;
    });
  }

  y += 56;

  // SECTION 3: TRADE EXECUTIONS LOG
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('3. Recent Trade Executions Log', 14, y);

  y += 5;

  // Recent Trades Table Header
  const tableWidth = 182;
  doc.setFillColor(30, 41, 59);
  doc.roundedRect(startX, y, tableWidth, 8, 1, 1, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text('DATE', startX + 4, y + 5.5);
  doc.text('PAIR', startX + 32, y + 5.5);
  doc.text('DIR', startX + 65, y + 5.5);
  doc.text('SESSION', startX + 90, y + 5.5);
  doc.text('TIMEFRAME', startX + 125, y + 5.5);
  doc.text('R-MULT', startX + 155, y + 5.5, { align: 'center' });
  doc.text('P&L ($)', startX + 178, y + 5.5, { align: 'right' });

  y += 8;

  const recentTrades = activeTrades.slice(0, 10);
  if (recentTrades.length === 0) {
    doc.setFillColor(248, 250, 252);
    doc.rect(startX, y, tableWidth, 8, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('No trades logged in this period.', startX + 4, y + 5.5);
    y += 8;
  } else {
    recentTrades.forEach((t, idx) => {
      const isAlt = idx % 2 === 1;
      if (isAlt) {
        doc.setFillColor(248, 250, 252);
        doc.rect(startX, y, tableWidth, 6.5, 'F');
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(51, 65, 85);
      doc.text(t.date, startX + 4, y + 4.5);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(t.instrument, startX + 32, y + 4.5);

      const isBuy = t.direction === 'BUY';
      doc.setTextColor(isBuy ? 16 : 225, isBuy ? 185 : 29, isBuy ? 129 : 72);
      doc.text(t.direction, startX + 65, y + 4.5);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(t.session, startX + 90, y + 4.5);
      doc.text(t.timeframe || '5M', startX + 125, y + 4.5);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(14, 165, 233);
      doc.text(`${t.rMultiple >= 0 ? '+' : ''}${t.rMultiple}R`, startX + 155, y + 4.5, { align: 'center' });

      const isPos = t.netPnL >= 0;
      doc.setTextColor(isPos ? 16 : 225, isPos ? 185 : 29, isPos ? 129 : 72);
      doc.text(`${isPos ? '+' : ''}$${t.netPnL.toFixed(2)}`, startX + 178, y + 4.5, { align: 'right' });

      y += 6.5;
    });
  }

  // FOOTER BANNER AT BOTTOM OF PAGE
  doc.setFillColor(241, 245, 249); // slate-100
  doc.rect(0, 283, 210, 14, 'F');

  doc.setDrawColor(203, 213, 225); // slate-300
  doc.line(0, 283, 210, 283);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Confidential Performance Report • PipVault.', 14, 290);
  doc.text('Page 1 of 1', 196, 290, { align: 'right' });

  // SAVE FILE
  const safeAccountName = account.name.replace(/[^a-zA-Z0-9]/g, '_');
  const filename = `${safeAccountName}_Performance_Report_${timeframeLabel}_${new Date().toISOString().split('T')[0]}.pdf`;
  doc.save(filename);
}
