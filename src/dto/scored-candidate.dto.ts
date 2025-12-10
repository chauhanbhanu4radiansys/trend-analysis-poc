import { TrendSource } from './trend-candidate.dto';

export interface ScoreComponents {
  tiktokViews: number;
  tiktokGrowth: number;
  googleBreakout: number;
  youtubeFrequency: number;
  recencyBoost: number;
}

export interface ScoredCandidateDto {
  hashtag: string;
  score: number;
  components: ScoreComponents;
  sources: TrendSource[];
  metadata: {
    originalText: string;
    normalizedText: string;
    firstSeen: Date;
    signalCount: number;
  };
}

