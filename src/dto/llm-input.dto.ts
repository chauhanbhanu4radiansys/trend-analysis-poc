import { ScoredCandidateDto } from './scored-candidate.dto';

export interface LlmInputDto {
  task: string;
  candidates: Array<{
    hashtag: string;
    score: number;
    sources: string[];
    metadata: {
      originalText: string;
      signalCount: number;
    };
  }>;
  preferences?: {
    niche?: string;
    maxOutput?: number;
  };
  maxOutput: number;
}

