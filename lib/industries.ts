// Industry registry for the research/trending agent.
//
// Each industry declares WHERE to look: which subreddits to pull, an optional
// Hacker News query (HN is strongest for tech/business), Tavily web queries,
// and keyword filters for the Google Trends daily feed. Mirror the shape/spirit
// of lib/personas.ts. Add an industry = add an entry here; no other file changes.

export interface Industry {
  id: string;              // 'food'
  name: string;            // 'Food & Dining'
  subreddits: string[];    // pulled via reddit adapter
  hnQuery?: string;        // Algolia HN query; omit when HN is irrelevant
  tavilyQueries: string[]; // web breadth searches
  trendsKeywords: string[]; // filter terms for the Google Trends RSS feed
}

export const INDUSTRIES: Industry[] = [
  {
    id: 'food',
    name: 'Food & Dining',
    subreddits: ['food', 'Cooking', 'KitchenConfidential', 'FoodPorn', 'AskCulinary'],
    hnQuery: 'restaurant OR food OR cooking',
    tavilyQueries: ['food industry trends this week', 'restaurant news 2026', 'viral food trend'],
    trendsKeywords: ['food', 'restaurant', 'recipe', 'chef', 'cooking', 'dish', 'menu', 'coffee', 'wine'],
  },
  {
    id: 'travel',
    name: 'Travel & Tourism',
    subreddits: ['travel', 'solotravel', 'backpacking', 'digitalnomad', 'TravelHacks'],
    hnQuery: 'travel OR airline OR tourism',
    tavilyQueries: ['travel industry trends this week', 'tourism news 2026', 'trending travel destination'],
    trendsKeywords: ['travel', 'flight', 'airline', 'hotel', 'tourism', 'destination', 'passport', 'visa', 'cruise'],
  },
  {
    id: 'business',
    name: 'Business & Finance',
    subreddits: ['business', 'Entrepreneur', 'smallbusiness', 'startups', 'investing'],
    hnQuery: 'startup OR business OR funding OR IPO',
    tavilyQueries: ['business news this week', 'startup funding trends 2026', 'market trend'],
    trendsKeywords: ['business', 'startup', 'stock', 'market', 'economy', 'ceo', 'ipo', 'funding', 'layoffs'],
  },
  {
    id: 'tech',
    name: 'Technology',
    subreddits: ['technology', 'programming', 'artificial', 'gadgets', 'Futurology'],
    hnQuery: 'AI OR software OR technology OR launch',
    tavilyQueries: ['technology news this week', 'AI trend 2026', 'new product launch tech'],
    trendsKeywords: ['tech', 'ai', 'app', 'software', 'iphone', 'google', 'chatgpt', 'robot', 'chip'],
  },
  {
    id: 'health-fitness',
    name: 'Health & Fitness',
    subreddits: ['Fitness', 'nutrition', 'loseit', 'running', 'HealthyFood'],
    hnQuery: 'health OR fitness OR nutrition OR longevity',
    tavilyQueries: ['health and fitness trends this week', 'nutrition news 2026', 'wellness trend'],
    trendsKeywords: ['health', 'fitness', 'diet', 'workout', 'nutrition', 'wellness', 'ozempic', 'protein', 'sleep'],
  },
  {
    id: 'general',
    name: 'General (Everything)',
    subreddits: ['popular', 'news', 'todayilearned', 'InterestingAsFuck'],
    hnQuery: undefined,
    tavilyQueries: ['trending topics this week', 'most discussed news today'],
    trendsKeywords: [], // empty = no filter, take all trending searches
  },
];

export const DEFAULT_INDUSTRY_ID = 'food';

export function getIndustry(id: string): Industry {
  return INDUSTRIES.find(i => i.id === id) ?? INDUSTRIES[0];
}
