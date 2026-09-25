export interface DailyQuote {
  quote: string;
  author: string;
  category: 'Mindset' | 'Discipline' | 'Risk Management' | 'Patience' | 'Execution' | 'Life Wisdom';
}

export const DAILY_QUOTES: DailyQuote[] = [
  {
    quote: "The goal of a successful trader is to make the best trades. Money is secondary.",
    author: "Alexander Elder",
    category: "Mindset",
  },
  {
    quote: "In trading as in life, discipline is the bridge between goals and accomplishment.",
    author: "Jim Rohn",
    category: "Discipline",
  },
  {
    quote: "The market is a device for transferring money from the impatient to the patient.",
    author: "Warren Buffett",
    category: "Patience",
  },
  {
    quote: "It's not whether you're right or wrong that's important, but how much money you make when you're right and how much you lose when you're wrong.",
    author: "George Soros",
    category: "Risk Management",
  },
  {
    quote: "You have power over your mind - not outside events. Realize this, and you will find strength.",
    author: "Marcus Aurelius",
    category: "Life Wisdom",
  },
  {
    quote: "Losses are a natural part of trading and life. Accept them quickly, protect your capital, and preserve your peace of mind.",
    author: "Mark Douglas",
    category: "Mindset",
  },
  {
    quote: "The elements of good trading are: 1) cutting losses, 2) cutting losses, and 3) cutting losses.",
    author: "Ed Seykota",
    category: "Risk Management",
  },
  {
    quote: "We do not rise to the level of our expectations; we fall to the level of our training and habits.",
    author: "Archilochus",
    category: "Discipline",
  },
  {
    quote: "Amateurs think about how much money they can make. Professionals obsess over how much money they could lose.",
    author: "Paul Tudor Jones",
    category: "Risk Management",
  },
  {
    quote: "Patience is not simply the ability to wait, but how you compose yourself while waiting.",
    author: "Joyce Meyer",
    category: "Patience",
  },
  {
    quote: "He who conquers himself is the mightiest warrior on both the charts and in life.",
    author: "Confucius",
    category: "Life Wisdom",
  },
  {
    quote: "Trade what you see, not what you think. The market has no memory of your expectations.",
    author: "Linda Bradford Raschke",
    category: "Execution",
  },
  {
    quote: "Discipline equals freedom. Master your impulses, and you master your destiny.",
    author: "Jocko Willink",
    category: "Discipline",
  },
  {
    quote: "Focus on the process and execution, not the immediate outcome. The scoreboard takes care of itself when habits are solid.",
    author: "James Clear",
    category: "Mindset",
  },
  {
    quote: "I'm always thinking about losing money as opposed to making money. Protect what you have first.",
    author: "Paul Tudor Jones",
    category: "Risk Management",
  },
  {
    quote: "A peak performance trader is calm, detached, and fully present in the current execution.",
    author: "Mark Douglas",
    category: "Execution",
  },
  {
    quote: "Don't wish it were easier; wish you were better. Journal your lessons and continuously refine.",
    author: "Jim Rohn",
    category: "Life Wisdom",
  },
  {
    quote: "Risk comes from not knowing what you are doing. Honor your trading plan and trust your rules.",
    author: "Warren Buffett",
    category: "Risk Management",
  },
  {
    quote: "Control your downside risk first, protect your equity second, and let probability compound your edge.",
    author: "Marty Schwartz",
    category: "Risk Management",
  },
  {
    quote: "Consistency is not about never being wrong; it is about never letting a single trade define or ruin your journey.",
    author: "Mark Douglas",
    category: "Mindset",
  },
  {
    quote: "Smooth seas do not make skillful sailors. Embrace the lessons in every drawdown.",
    author: "Proverb",
    category: "Life Wisdom",
  },
  {
    quote: "The desire for constant action irrespective of underlying conditions is the trader's greatest downfall.",
    author: "Jesse Livermore",
    category: "Patience",
  },
  {
    quote: "To know oneself is the beginning of wisdom. Master your emotions before entering any position.",
    author: "Aristotle",
    category: "Life Wisdom",
  },
  {
    quote: "Your trades are a mirror of your psychology. When your mind is clear and structured, execution is effortless.",
    author: "Brett Steenbarger",
    category: "Mindset",
  },
  {
    quote: "Accept the risk before clicking execute. When you genuinely accept risk, you will be at total peace with any outcome.",
    author: "Mark Douglas",
    category: "Execution",
  },
  {
    quote: "Courage is resistance to fear, mastery of fear — not absence of fear.",
    author: "Mark Twain",
    category: "Life Wisdom",
  },
  {
    quote: "Trade small enough so that emotions never cloud your strategy. Longevity in the market is the ultimate edge.",
    author: "Larry Hite",
    category: "Risk Management",
  },
  {
    quote: "Every master was once a beginner. Every seasoned pro was once an amateur who refused to surrender.",
    author: "Robin Sharma",
    category: "Life Wisdom",
  },
  {
    quote: "The secret to lasting success is: discipline, patience, execution, and accepting what the market offers.",
    author: "Michael Marcus",
    category: "Discipline",
  },
  {
    quote: "Life is 10% what happens to you and 90% how you react to it. Guard your capital and your confidence.",
    author: "Charles R. Swindoll",
    category: "Life Wisdom",
  },
  {
    quote: "Do not anticipate the market; wait for confirmation. Let the setup come to you, not the other way around.",
    author: "Jesse Livermore",
    category: "Patience",
  },
  {
    quote: "Confidence is not 'they will like me' or 'this trade will win'. Confidence is 'I will be fine either way'.",
    author: "Trading Psychology Wisdom",
    category: "Mindset",
  },
];

/**
 * Returns a stable daily quote based on the current calendar date (changes at midnight local time).
 */
export function getDailyQuote(date: Date = new Date()): DailyQuote {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  // Deterministic daily hash
  const dayKey = y * 10000 + m * 100 + d;
  const index = Math.abs((dayKey * 2654435761) ^ (dayKey >> 13)) % DAILY_QUOTES.length;
  return DAILY_QUOTES[index];
}
