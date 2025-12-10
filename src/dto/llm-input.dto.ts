import { ScoredCandidate } from './trend-candidate.dto';
import { HashtagCandidate } from '../services/hashtag-generator.service';

export interface LLMInputDTO {
    hashtag: string;
    ig_score: number;
    yt_score: number;
    final_score: number;
    post_count: number;
    recent_posts_24h: number;
    source_keywords: string[];
    variants: string[];
}

export function toLLMInput(candidate: HashtagCandidate): LLMInputDTO {
    return {
        hashtag: candidate.hashtag,
        ig_score: candidate.score,
        yt_score: candidate.score,
        final_score: candidate.score,
        post_count: 0,
        recent_posts_24h: 0,
        source_keywords: candidate.sourceKeywords,
        variants: candidate.variants
    };
}
