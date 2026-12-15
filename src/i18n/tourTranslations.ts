import type { LanguageCode } from './translations';

export const TOUR_EN = {
  // Chrome & Controls
  'tour.stepCounter': 'Step {current} of {total}',
  'tour.skip': 'Skip',
  'tour.back': 'Back',
  'tour.next': 'Next',
  'tour.finish': 'Finish',
  'tour.example': 'EXAMPLE',
  'tour.doneTitle': "That's the tour",
  'tour.doneSubtitle': "You're ready to log your first trade, sync MT5, or dial in your VaultRoom.",
  'tour.doneBtn': 'Done',
  'tour.logTradeBtn': 'Log a trade',
  'tour.rewatch': 'Rewatch the tour',
  'tour.rewatchSub': 'Replay the interactive walkthrough of PipVault',

  // 12 PipVault-Only Steps (brand names PipVault, PipSurgeon, VaultRoom, MT5 stay untranslated)
  'tour.s1.title': 'Your command dock',
  'tour.s1.desc': 'Jump between Overview, Trades, Analytics, and More from anywhere in one tap.',

  'tour.s2.title': 'Log a trade in seconds',
  'tour.s2.desc': 'Tap + anytime to record entries with automatic P&L and R-multiple calculations.',

  'tour.s3.title': 'Forex, Futures & Crypto',
  'tour.s3.desc': "Instruments and tick, pip, or margin calculators adapt automatically to your account's market.",

  'tour.s4.title': 'Every execution, clean and searchable',
  'tour.s4.desc': 'Review entries, setups, sessions, and R-multiples at a glance.',

  'tour.s5.title': '1-tap Trade Certificates',
  'tour.s5.desc': 'Export Landscape, 4×4 Square, or Portrait certificates in F1, Wolf, or Obsidian themes.',

  'tour.s6.title': 'MT5 Auto-Sync & Screenshots',
  'tour.s6.desc': 'Connect the $0/mo MQL5 EA, upload history reports, or scan mobile MT5 screenshots with AI.',

  'tour.s7.title': 'Live equity & Privacy Mode',
  'tour.s7.desc': 'Track your curve in real time and tap the eye toggle to mask dollar balances when sharing.',

  'tour.s8.title': 'Open-Flow Analytics & PipSurgeon',
  'tour.s8.desc': 'Inspect session heatmaps, green strategy candlesticks, PDF/Excel dossiers, and ask PipSurgeon.',

  'tour.s9.title': 'Codify your A+ setups',
  'tour.s9.desc': 'Track win rate, expectancy, and rules for each strategy on your active account.',

  'tour.s10.title': 'Multi-account & Prop Guardrails',
  'tour.s10.desc': 'Switch accounts in one tap and monitor daily loss and max drawdown guardrails.',

  'tour.s11.title': 'VaultRoom',
  'tour.s11.desc': 'Your quiet room for trading notes, monthly discipline, goals, and distraction-free stillness.',

  'tour.s12.title': 'Dark Mode, Snow & Custom Glass',
  'tour.s12.desc': 'Flip between Dark Mode and Snow anytime, or unlock custom wallpapers and frosted glass tuning.',
} as const;

export type TourTranslationKey = keyof typeof TOUR_EN;
type TourDict = Record<TourTranslationKey, string>;

const TOUR_ES: TourDict = {
  'tour.stepCounter': 'Paso {current} de {total}',
  'tour.skip': 'Omitir',
  'tour.back': 'Atrás',
  'tour.next': 'Siguiente',
  'tour.finish': 'Finalizar',
  'tour.example': 'EJEMPLO',
  'tour.doneTitle': 'Ese fue el recorrido',
  'tour.doneSubtitle': 'Ya estás listo para registrar tu primer trade, sincronizar MT5 o configurar tu VaultRoom.',
  'tour.doneBtn': 'Listo',
  'tour.logTradeBtn': 'Registrar trade',
  'tour.rewatch': 'Volver a ver el recorrido',
  'tour.rewatchSub': 'Repite la guía interactiva de PipVault',

  'tour.s1.title': 'Tu barra de mando',
  'tour.s1.desc': 'Salta entre Resumen, Trades, Analíticas y Más desde cualquier lugar con un toque.',

  'tour.s2.title': 'Registra un trade en segundos',
  'tour.s2.desc': 'Pulsa + en cualquier momento para guardar entradas con cálculo automático de P&L y múltiplo R.',

  'tour.s3.title': 'Forex, Futures y Crypto',
  'tour.s3.desc': 'Los instrumentos y las calculadoras de ticks, pips o margen se adaptan automáticamente a tu cuenta.',

  'tour.s4.title': 'Cada ejecución, clara y buscable',
  'tour.s4.desc': 'Revisa entradas, setups, sesiones y múltiplos R de un vistazo.',

  'tour.s5.title': 'Certificados de Trade en 1 toque',
  'tour.s5.desc': 'Exporta certificados Horizontal, Cuadrado 4×4 o Vertical en temas F1, Wolf u Obsidian.',

  'tour.s6.title': 'Auto-Sync MT5 y Capturas',
  'tour.s6.desc': 'Conecta el EA MQL5 gratuito, sube reportes de historial o escanea capturas móviles de MT5 con IA.',

  'tour.s7.title': 'Equidad en vivo y Modo Privacidad',
  'tour.s7.desc': 'Sigue tu curva en tiempo real y toca el ojo para ocultar saldos al compartir.',

  'tour.s8.title': 'Analíticas Open-Flow y PipSurgeon',
  'tour.s8.desc': 'Explora mapas de sesión, velas verdes por estrategia, informes PDF/Excel y pregunta a PipSurgeon.',

  'tour.s9.title': 'Codifica tus setups A+',
  'tour.s9.desc': 'Mide tasa de acierto, esperanza matemática y reglas de cada estrategia en tu cuenta activa.',

  'tour.s10.title': 'Multicuenta y Límites Prop',
  'tour.s10.desc': 'Cambia de cuenta con un toque y vigila la pérdida diaria y el drawdown máximo.',

  'tour.s11.title': 'VaultRoom',
  'tour.s11.desc': 'Tu espacio tranquilo para notas de trading, disciplina mensual, metas y enfoque sin distracciones.',

  'tour.s12.title': 'Modo Oscuro, Snow y Cristal',
  'tour.s12.desc': 'Cambia entre Modo Oscuro y Snow al instante, o desbloquea fondos personalizados y vidrio esmerilado.',
};

const TOUR_DE: TourDict = {
  'tour.stepCounter': 'Schritt {current} von {total}',
  'tour.skip': 'Überspringen',
  'tour.back': 'Zurück',
  'tour.next': 'Weiter',
  'tour.finish': 'Fertig',
  'tour.example': 'BEISPIEL',
  'tour.doneTitle': 'Das war die Tour',
  'tour.doneSubtitle': 'Du bist bereit, deinen ersten Trade zu loggen, MT5 zu synchronisieren oder dein VaultRoom einzurichten.',
  'tour.doneBtn': 'Fertig',
  'tour.logTradeBtn': 'Trade loggen',
  'tour.rewatch': 'Tour erneut ansehen',
  'tour.rewatchSub': 'Interaktive Einführung in PipVault wiederholen',

  'tour.s1.title': 'Dein Kommando-Dock',
  'tour.s1.desc': 'Wechsle mit einem Tippen zwischen Übersicht, Trades, Analysen und Mehr.',

  'tour.s2.title': 'Trades in Sekunden loggen',
  'tour.s2.desc': 'Tippe jederzeit auf +, um Einstiege mit automatischer P&L- und R-Berechnung zu erfassen.',

  'tour.s3.title': 'Forex, Futures & Crypto',
  'tour.s3.desc': 'Instrumente sowie Tick-, Pip- und Margin-Rechner passen sich automatisch deinem Konto-Markt an.',

  'tour.s4.title': 'Jede Ausführung, sauber durchsuchbar',
  'tour.s4.desc': 'Prüfe Einstiege, Setups, Sessions und R-Multiples auf einen Blick.',

  'tour.s5.title': '1-Tap Trade-Zertifikate',
  'tour.s5.desc': 'Exportiere Querformat-, 4×4-Quadrat- oder Hochformat-Zertifikate in F1, Wolf oder Obsidian.',

  'tour.s6.title': 'MT5 Auto-Sync & Screenshots',
  'tour.s6.desc': 'Verbinde den kostenlosen MQL5 EA, lade Berichte hoch oder scanne mobile MT5-Screenshots per KI.',

  'tour.s7.title': 'Live-Equity & Privatsphäre',
  'tour.s7.desc': 'Verfolge deine Kurve live und tippe auf das Auge, um Beträge beim Teilen auszublenden.',

  'tour.s8.title': 'Open-Flow Analysen & PipSurgeon',
  'tour.s8.desc': 'Prüfe Session-Heatmaps, grüne Strategie-Kerzen, PDF/Excel-Berichte und frage PipSurgeon.',

  'tour.s9.title': 'Definiere deine A+ Setups',
  'tour.s9.desc': 'Verfolge Trefferquote, Erwartungswert und Regeln für jede Strategie deines aktiven Kontos.',

  'tour.s10.title': 'Multi-Konto & Prop-Regeln',
  'tour.s10.desc': 'Wechsle Konten mit einem Tippen und überwache Tagesverlust- und Drawdown-Grenzen.',

  'tour.s11.title': 'VaultRoom',
  'tour.s11.desc': 'Dein ruhiger Raum für Trading-Notizen, monatliche Disziplin, Ziele und Fokus.',

  'tour.s12.title': 'Dark Mode, Snow & Custom Glass',
  'tour.s12.desc': 'Wechsle jederzeit zwischen Dark Mode und Snow oder nutze eigene Hintergründe und Glas-Tuning.',
};

const TOUR_FR: TourDict = {
  'tour.stepCounter': 'Étape {current} sur {total}',
  'tour.skip': 'Ignorer',
  'tour.back': 'Retour',
  'tour.next': 'Suivant',
  'tour.finish': 'Terminer',
  'tour.example': 'EXEMPLE',
  'tour.doneTitle': 'Visite terminée',
  'tour.doneSubtitle': 'Vous êtes prêt à enregistrer votre premier trade, synchroniser MT5 ou préparer votre VaultRoom.',
  'tour.doneBtn': 'Terminé',
  'tour.logTradeBtn': 'Ajouter un trade',
  'tour.rewatch': 'Revoir la visite',
  'tour.rewatchSub': 'Relancer la découverte interactive de PipVault',

  'tour.s1.title': 'Votre barre de commande',
  'tour.s1.desc': 'Passez de Aperçu à Trades, Analyses et Plus en un seul geste.',

  'tour.s2.title': 'Enregistrez un trade en secondes',
  'tour.s2.desc': 'Touchez + à tout moment avec calcul automatique du P&L et du multiple R.',

  'tour.s3.title': 'Forex, Futures & Crypto',
  'tour.s3.desc': 'Les instruments et calculateurs de ticks, pips ou marge s’adaptent automatiquement à votre compte.',

  'tour.s4.title': 'Chaque exécution, claire et filtrable',
  'tour.s4.desc': 'Consultez vos entrées, setups, sessions et multiples R en un coup d’œil.',

  'tour.s5.title': 'Certificats de Trade en 1 clic',
  'tour.s5.desc': 'Exportez en Paysage, Carré 4×4 ou Portrait dans les thèmes F1, Wolf ou Obsidian.',

  'tour.s6.title': 'Auto-Sync MT5 & Captures',
  'tour.s6.desc': 'Connectez l’EA MQL5 gratuit, importez vos rapports ou scannez vos captures MT5 mobiles avec l’IA.',

  'tour.s7.title': 'Courbe en direct & Mode Privé',
  'tour.s7.desc': 'Suivez votre courbe en temps réel et touchez l’œil pour masquer vos montants lors du partage.',

  'tour.s8.title': 'Analyses Open-Flow & PipSurgeon',
  'tour.s8.desc': 'Explorez les cartes de session, chandeliers verts par stratégie, exports PDF/Excel et PipSurgeon.',

  'tour.s9.title': 'Codifiez vos setups A+',
  'tour.s9.desc': 'Suivez taux de réussite, espérance et règles de chaque stratégie sur votre compte actif.',

  'tour.s10.title': 'Multi-comptes & Limites Prop',
  'tour.s10.desc': 'Changez de compte en un clic et surveillez perte journalière et drawdown maximal.',

  'tour.s11.title': 'VaultRoom',
  'tour.s11.desc': 'Votre espace calme pour notes de trading, discipline mensuelle, objectifs et concentration.',

  'tour.s12.title': 'Mode Sombre, Snow & Verre',
  'tour.s12.desc': 'Basculez entre Mode Sombre et Snow à tout moment, ou personnalisez fonds et verre dépoli.',
};

const TOUR_PT: TourDict = {
  'tour.stepCounter': 'Etapa {current} de {total}',
  'tour.skip': 'Pular',
  'tour.back': 'Voltar',
  'tour.next': 'Próximo',
  'tour.finish': 'Concluir',
  'tour.example': 'EXEMPLO',
  'tour.doneTitle': 'Tour concluído',
  'tour.doneSubtitle': 'Você está pronto para registrar seu primeiro trade, sincronizar o MT5 ou ajustar seu VaultRoom.',
  'tour.doneBtn': 'Concluir',
  'tour.logTradeBtn': 'Registrar trade',
  'tour.rewatch': 'Rever o tour',
  'tour.rewatchSub': 'Reproduzir o guia interativo do PipVault',

  'tour.s1.title': 'Sua barra de comando',
  'tour.s1.desc': 'Alterne entre Visão Geral, Trades, Análises e Mais com um toque.',

  'tour.s2.title': 'Registre um trade em segundos',
  'tour.s2.desc': 'Toque em + a qualquer momento com cálculo automático de P&L e múltiplo R.',

  'tour.s3.title': 'Forex, Futures e Crypto',
  'tour.s3.desc': 'Instrumentos e calculadoras de ticks, pips ou margem se adaptam automaticamente à sua conta.',

  'tour.s4.title': 'Cada execução, limpa e pesquisável',
  'tour.s4.desc': 'Revise entradas, setups, sessões e múltiplos R rapidamente.',

  'tour.s5.title': 'Certificados de Trade em 1 toque',
  'tour.s5.desc': 'Exporte certificados Paisagem, Quadrado 4×4 ou Retrato nos temas F1, Wolf ou Obsidian.',

  'tour.s6.title': 'Auto-Sync MT5 e Capturas',
  'tour.s6.desc': 'Conecte o EA MQL5 gratuito, envie relatórios ou escaneie capturas móveis do MT5 com IA.',

  'tour.s7.title': 'Patrimônio ao vivo e Privacidade',
  'tour.s7.desc': 'Acompanhe sua curva em tempo real e toque no olho para ocultar saldos ao compartilhar.',

  'tour.s8.title': 'Análises Open-Flow e PipSurgeon',
  'tour.s8.desc': 'Inspecione mapas de sessão, candles verdes de estratégia, PDF/Excel e pergunte ao PipSurgeon.',

  'tour.s9.title': 'Codifique seus setups A+',
  'tour.s9.desc': 'Acompanhe taxa de acerto, expectativa e regras de cada estratégia na conta ativa.',

  'tour.s10.title': 'Multicontas e Limites Prop',
  'tour.s10.desc': 'Troque de conta com um toque e monitore perda diária e drawdown máximo.',

  'tour.s11.title': 'VaultRoom',
  'tour.s11.desc': 'Seu espaço silencioso para notas de trading, disciplina mensal, metas e foco.',

  'tour.s12.title': 'Modo Escuro, Snow e Vidro',
  'tour.s12.desc': 'Alterne entre Modo Escuro e Snow quando quiser ou personalize fundos e efeito de vidro.',
};

const TOUR_RU: TourDict = {
  'tour.stepCounter': 'Шаг {current} из {total}',
  'tour.skip': 'Пропустить',
  'tour.back': 'Назад',
  'tour.next': 'Далее',
  'tour.finish': 'Готово',
  'tour.example': 'ПРИМЕР',
  'tour.doneTitle': 'Обзор завершён',
  'tour.doneSubtitle': 'Вы готовы записать первую сделку, подключить MT5 или настроить свой VaultRoom.',
  'tour.doneBtn': 'Готово',
  'tour.logTradeBtn': 'Записать сделку',
  'tour.rewatch': 'Повторить тур',
  'tour.rewatchSub': 'Повторно пройти интерактивный обзор PipVault',

  'tour.s1.title': 'Панель навигации',
  'tour.s1.desc': 'Переключайтесь между Обзором, Сделками, Аналитикой и Ещё в одно касание.',

  'tour.s2.title': 'Запись сделки за секунды',
  'tour.s2.desc': 'Нажмите + в любой момент — P&L и R-мультипликатор рассчитаются автоматически.',

  'tour.s3.title': 'Forex, Futures и Crypto',
  'tour.s3.desc': 'Инструменты и калькуляторы тиков, пипсов и маржи подстраиваются под рынок вашего счёта.',

  'tour.s4.title': 'Все сделки под рукой',
  'tour.s4.desc': 'Просматривайте входы, сетапы, сессии и R-мультипликаторы с первого взгляда.',

  'tour.s5.title': 'Сертификаты сделок в 1 клик',
  'tour.s5.desc': 'Экспортируйте карточки 16:9, 4×4 или 9:16 в стилях F1, Wolf или Obsidian.',

  'tour.s6.title': 'Синхронизация MT5 и скриншоты',
  'tour.s6.desc': 'Подключите бесплатный MQL5 EA, загрузите отчёт или отсканируйте скриншот MT5 с ИИ.',

  'tour.s7.title': 'Кривая капитала и Приватность',
  'tour.s7.desc': 'Следите за балансом в реальном времени и скрывайте суммы нажатием на значок глаза.',

  'tour.s8.title': 'Аналитика Open-Flow и PipSurgeon',
  'tour.s8.desc': 'Изучайте карты сессий, свечи стратегий, отчёты PDF/Excel и советуйтесь с PipSurgeon.',

  'tour.s9.title': 'Систематизируйте A+ сетапы',
  'tour.s9.desc': 'Отслеживайте винрейт, матожидание и правила каждой стратегии на активном счёте.',

  'tour.s10.title': 'Мультисчета и Prop-лимиты',
  'tour.s10.desc': 'Переключайте счета в один клик и контролируйте дневную просадку и общий лимит.',

  'tour.s11.title': 'VaultRoom',
  'tour.s11.desc': 'Тихое пространство для заметок, месячной дисциплины, целей и спокойного фокуса.',

  'tour.s12.title': 'Тёмная, Snow и стекло',
  'tour.s12.desc': 'Переключайтесь между Тёмной темой и Snow или настраивайте свой фон и матовое стекло.',
};

const TOUR_JA: TourDict = {
  'tour.stepCounter': 'ステップ {current} / {total}',
  'tour.skip': 'スキップ',
  'tour.back': '戻る',
  'tour.next': '次へ',
  'tour.finish': '完了',
  'tour.example': 'プレビュー',
  'tour.doneTitle': 'ツアーは以上です',
  'tour.doneSubtitle': '最初のトレード記録、MT5同期、またはVaultRoomの設定を始められます。',
  'tour.doneBtn': '完了',
  'tour.logTradeBtn': 'トレードを記録',
  'tour.rewatch': 'ツアーをもう一度見る',
  'tour.rewatchSub': 'PipVaultのインタラクティブ案内を再生',

  'tour.s1.title': 'コマンドドック',
  'tour.s1.desc': '概要、トレード、分析、その他へどこからでもワンタップで移動できます。',

  'tour.s2.title': '数秒でトレード記録',
  'tour.s2.desc': 'いつでも + を押すだけで損益とR倍数を自動計算して記録できます。',

  'tour.s3.title': 'Forex・Futures・Crypto',
  'tour.s3.desc': '銘柄一覧やティック・ピップ・証拠金計算が口座の市場に合わせて自動で切り替わります。',

  'tour.s4.title': 'すべての売買を検索可能に',
  'tour.s4.desc': 'エントリー、手法、セッション、R倍数を一目で確認できます。',

  'tour.s5.title': 'ワンタップでトレード証明書',
  'tour.s5.desc': 'F1・Wolf・Obsidianデザインで横長・4×4正方形・縦長の証明書を出力できます。',

  'tour.s6.title': 'MT5自動同期＆スクショ読取',
  'tour.s6.desc': '無料のMQL5 EA連携、履歴レポート取込、モバイルMT5スクショのAI解析に対応。',

  'tour.s7.title': '資産推移＆プライバシーモード',
  'tour.s7.desc': '資産曲線をリアルタイムで確認し、目のアイコンで共有時の金額表示を隠せます。',

  'tour.s8.title': 'Open-Flow分析＆PipSurgeon',
  'tour.s8.desc': 'セッションヒートマップ、戦略ローソク足、PDF/Excel出力、PipSurgeonへの相談が可能です。',

  'tour.s9.title': 'A+セットアップを体系化',
  'tour.s9.desc': '口座ごとに各手法の勝率・期待値・ルールを追跡できます。',

  'tour.s10.title': '複数口座＆プロップ管理',
  'tour.s10.desc': 'ワンタップで口座を切り替え、日次損失や最大ドローダウンを監視できます。',

  'tour.s11.title': 'VaultRoom',
  'tour.s11.desc': 'トレードノート、月間規律、目標管理、静かな集中のための専用空間です。',

  'tour.s12.title': 'ダーク・Snow・カスタムガラス',
  'tour.s12.desc': 'ダークモードとSnowをいつでも切替でき、背景画像やフロストガラスも調整可能です。',
};

const TOUR_ZH: TourDict = {
  'tour.stepCounter': '第 {current} 步，共 {total} 步',
  'tour.skip': '跳过',
  'tour.back': '上一步',
  'tour.next': '下一步',
  'tour.finish': '完成',
  'tour.example': '示例',
  'tour.doneTitle': '导览完成',
  'tour.doneSubtitle': '现在即可记录第一笔交易、同步 MT5，或整理你的 VaultRoom。',
  'tour.doneBtn': '完成',
  'tour.logTradeBtn': '记录一笔交易',
  'tour.rewatch': '重新观看导览',
  'tour.rewatchSub': '重播 PipVault 交互式功能引导',

  'tour.s1.title': '你的快捷导航栏',
  'tour.s1.desc': '随时一键在总览、交易记录、分析与更多模块之间切换。',

  'tour.s2.title': '几秒内记录一笔交易',
  'tour.s2.desc': '随时点击 + 录入交易，自动计算盈亏与 R 倍数。',

  'tour.s3.title': 'Forex、Futures 与 Crypto',
  'tour.s3.desc': '品种列表以及跳动点、点值或保证金计算器会根据账户市场自动适配。',

  'tour.s4.title': '每笔执行清晰可查',
  'tour.s4.desc': '一目了然地复盘入场、策略形态、交易时段与 R 倍数。',

  'tour.s5.title': '一键生成交易证书',
  'tour.s5.desc': '支持横版、4×4 方形与竖版导出，提供 F1、Wolf 与 Obsidian 主题。',

  'tour.s6.title': 'MT5 自动同步与截图识别',
  'tour.s6.desc': '连接免费 MQL5 EA、上传历史报表，或用 AI 扫描手机端 MT5 历史截图。',

  'tour.s7.title': '实时净值与隐私模式',
  'tour.s7.desc': '实时追踪资金曲线，点击眼睛图标即可在分享时隐藏金额。',

  'tour.s8.title': 'Open-Flow 分析与 PipSurgeon',
  'tour.s8.desc': '查看时段热力图、策略绿色 K 线、PDF/Excel 报告，并向 PipSurgeon 提问。',

  'tour.s9.title': '固化你的 A+ 策略',
  'tour.s9.desc': '按当前账户追踪每套策略的胜率、期望值与执行规则。',

  'tour.s10.title': '多账户与自营风控护栏',
  'tour.s10.desc': '一键切换账户，实时监控每日亏损与最大回撤限额。',

  'tour.s11.title': 'VaultRoom',
  'tour.s11.desc': '专属于你的安静空间，用于交易笔记、月度纪律、目标与专注静心。',

  'tour.s12.title': '深色、Snow 与自定义玻璃',
  'tour.s12.desc': '随时切换深色与 Snow 浅色模式，或解锁自定义背景与磨砂玻璃微调。',
};

const TOUR_VI: TourDict = {
  'tour.stepCounter': 'Bước {current} / {total}',
  'tour.skip': 'Bỏ qua',
  'tour.back': 'Quay lại',
  'tour.next': 'Tiếp theo',
  'tour.finish': 'Hoàn tất',
  'tour.example': 'MẪU',
  'tour.doneTitle': 'Hoàn tất hướng dẫn',
  'tour.doneSubtitle': 'Bạn đã sẵn sàng ghi lệnh đầu tiên, đồng bộ MT5 hoặc tùy chỉnh VaultRoom.',
  'tour.doneBtn': 'Xong',
  'tour.logTradeBtn': 'Ghi một lệnh',
  'tour.rewatch': 'Xem lại hướng dẫn',
  'tour.rewatchSub': 'Phát lại hướng dẫn tương tác của PipVault',

  'tour.s1.title': 'Thanh điều hướng nhanh',
  'tour.s1.desc': 'Chuyển nhanh giữa Tổng quan, Lệnh, Phân tích và Thêm chỉ với một chạm.',

  'tour.s2.title': 'Ghi lệnh chỉ trong vài giây',
  'tour.s2.desc': 'Chạm + bất cứ lúc nào để ghi lệnh với tự động tính P&L và bội số R.',

  'tour.s3.title': 'Forex, Futures & Crypto',
  'tour.s3.desc': 'Danh sách cặp giao dịch và máy tính tick, pip hoặc ký quỹ tự động khớp theo thị trường tài khoản.',

  'tour.s4.title': 'Mọi lệnh rõ ràng và dễ tìm',
  'tour.s4.desc': 'Xem nhanh điểm vào, setup, phiên giao dịch và bội số R trong một góc nhìn.',

  'tour.s5.title': 'Chứng nhận lệnh chỉ 1 chạm',
  'tour.s5.desc': 'Xuất chứng nhận Ngang, Vuông 4×4 hoặc Dọc theo giao diện F1, Wolf hoặc Obsidian.',

  'tour.s6.title': 'Tự động đồng bộ MT5 & Ảnh chụp',
  'tour.s6.desc': 'Kết nối MQL5 EA miễn phí, tải báo cáo lịch sử hoặc quét ảnh chụp MT5 bằng AI.',

  'tour.s7.title': 'Đường vốn & Chế độ riêng tư',
  'tour.s7.desc': 'Theo dõi đường vốn trực tiếp và nhấn biểu tượng mắt để ẩn số tiền khi chia sẻ.',

  'tour.s8.title': 'Phân tích Open-Flow & PipSurgeon',
  'tour.s8.desc': 'Xem bản đồ phiên, nến chiến lược xanh, báo cáo PDF/Excel và hỏi PipSurgeon.',

  'tour.s9.title': 'Chuẩn hóa các setup A+',
  'tour.s9.desc': 'Theo dõi tỷ lệ thắng, kỳ vọng lợi nhuận và quy tắc từng chiến lược theo tài khoản.',

  'tour.s10.title': 'Đa tài khoản & Giới hạn Quỹ Prop',
  'tour.s10.desc': 'Chuyển tài khoản chỉ một chạm và giám sát lỗ ngày cùng giới hạn sụt giảm tối đa.',

  'tour.s11.title': 'VaultRoom',
  'tour.s11.desc': 'Không gian tĩnh lặng cho ghi chú giao dịch, kỷ luật tháng, mục tiêu và sự tập trung.',

  'tour.s12.title': 'Chế độ Tối, Snow & Kính mờ',
  'tour.s12.desc': 'Đổi giữa Chế độ Tối và Snow bất cứ lúc nào, hoặc mở khóa hình nền và kính mờ tùy chỉnh.',
};

export const TOUR_DICTIONARIES: Record<LanguageCode, TourDict> = {
  en: TOUR_EN,
  es: TOUR_ES,
  de: TOUR_DE,
  fr: TOUR_FR,
  pt: TOUR_PT,
  ru: TOUR_RU,
  ja: TOUR_JA,
  zh: TOUR_ZH,
  vi: TOUR_VI,
};
