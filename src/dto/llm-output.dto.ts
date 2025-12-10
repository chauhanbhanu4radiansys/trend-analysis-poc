export interface HashtagRefinement {
    tag: string;
    score: number;
    reason: string;
}

export interface NicheHashtags {
    niche: string;
    hashtags: HashtagRefinement[];
    best_for: string;
}

export interface LLMOutputDTO {
    niches: NicheHashtags[];
}
