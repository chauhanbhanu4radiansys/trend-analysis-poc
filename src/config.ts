import * as dotenv from 'dotenv';

dotenv.config();

export interface ScoringWeights {
  tiktokViews: number;
  tiktokGrowth: number;
  googleBreakout: number;
  youtubeFrequency: number;
  recency: number;
}

export interface OpenAIConfig {
  model: string;
  maxTokens: number;
  temperature: number;
  outputLimit: number;
}

export interface Config {
  apiKeys: {
    openai: string;
    youtube: string;
    tiktok?: string;
  };
  scoringWeights: ScoringWeights;
  topCandidates: number;
  openai: OpenAIConfig;
  googleTrendsGeo: string;
  port: number;
}

function getEnvNumber(key: string, defaultValue: number): number {
  const value = process.env[key];
  return value ? parseFloat(value) : defaultValue;
}

function getEnvString(key: string, defaultValue: string): string {
  return process.env[key] || defaultValue;
}

export const config: Config = {
  apiKeys: {
    openai: getEnvString('OPENAI_API_KEY', ''),
    youtube: getEnvString('YOUTUBE_API_KEY', ''),
    tiktok: getEnvString('TIKTOK_API_KEY', ''),
  },
  scoringWeights: {
    tiktokViews: getEnvNumber('SCORING_WEIGHT_TIKTOK_VIEWS', 0.25),
    tiktokGrowth: getEnvNumber('SCORING_WEIGHT_TIKTOK_GROWTH', 0.30),
    googleBreakout: getEnvNumber('SCORING_WEIGHT_GOOGLE_BREAKOUT', 0.20),
    youtubeFrequency: getEnvNumber('SCORING_WEIGHT_YOUTUBE_FREQUENCY', 0.15),
    recency: getEnvNumber('SCORING_WEIGHT_RECENCY', 0.10),
  },
  topCandidates: getEnvNumber('TOP_CANDIDATES', 300),
  openai: {
    model: getEnvString('OPENAI_MODEL', 'gpt-4o-mini'),
    maxTokens: getEnvNumber('OPENAI_MAX_TOKENS', 4000),
    temperature: getEnvNumber('OPENAI_TEMPERATURE', 0.3),
    outputLimit: getEnvNumber('OPENAI_OUTPUT_LIMIT', 100),
  },
  googleTrendsGeo: getEnvString('GOOGLE_TRENDS_GEO', 'US'),
  port: getEnvNumber('PORT', 3000),
};

// Validate required API keys
if (!config.apiKeys.openai) {
  console.warn('⚠️  WARNING: OPENAI_API_KEY not set. OpenAI service will fail.');
}

if (!config.apiKeys.youtube) {
  console.warn('⚠️  WARNING: YOUTUBE_API_KEY not set. YouTube service will fail.');
}

