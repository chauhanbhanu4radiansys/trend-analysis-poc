import { ScoredCandidate } from './trend-candidate.dto';

export interface ScoredCandidateDTO extends ScoredCandidate {
    hashtag: string;
    variants: string[];
}
