export enum TrendSource {
  TIKTOK = 'tiktok',
  GOOGLE_TRENDS = 'google_trends',
  YOUTUBE = 'youtube'
}

export interface RawSignals {
  tiktokViews?: number;
  tiktokGrowthRate?: number;
  googleBreakoutScore?: number;
  youtubeFrequency?: number;
}

export interface TrendCandidateDto {
  text: string;
  normalized: string;
  hashtagForm: string;
  source: TrendSource;
  rawSignals: RawSignals;
  timestamp: Date;
}

