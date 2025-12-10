export interface AcceptedHashtag {
  hashtag: string;
  cluster: string;
  finalRank: number;
  instagramReady: boolean;
  competitionEstimate: 'low' | 'medium' | 'high';
  reason: string;
}

export interface LlmOutputDto {
  accepted: AcceptedHashtag[];
  removed: Array<{
    hashtag: string;
    reason: string;
  }>;
  clusters: Record<string, string[]>;
}

