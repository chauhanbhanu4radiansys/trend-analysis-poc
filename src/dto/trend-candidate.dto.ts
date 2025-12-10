export interface TrendCandidate {
    keyword: string;
    source: string;
    timestamp: Date;
    metadata?: {
        title?: string;
        description?: string;
        traffic?: number;
        score?: number;
        url?: string;
    };
}

export interface NormalizedCandidate extends TrendCandidate {
    normalizedKeyword: string;
    frequency: number;
    variants: string[];
    firstSeen: Date;
    igMetrics?: InstagramMetrics;
    ytMetrics?: YouTubeMetrics;
    ytLongFormMetrics?: YouTubeLongFormMetrics;
    tiktokMetrics?: TikTokMetrics;
}

export interface InstagramMetrics {
    hashtagId?: string;
    mediaCount: number;
    recentPosts24h: number;
    recentPosts7d: number;
    avgEngagement: number;
    reelsRatio: number;
    growthIndicator: number;
}

export interface YouTubeMetrics {
    autocompleteSuggestions: number;
    shortsViewVelocity: number;
    uploadFrequency: number;
    musicChartMatch: number;
    totalShortsResults: number;
    viralSignal?: number;
    commentVelocity?: number;
    creatorDiversity?: number;
}

export interface YouTubeLongFormMetrics {
    totalLongFormResults: number;
    averageWatchTime: number;
    searchVolume: number;
    engagementRate: number;
    educationalKeywordMatch: number;
    uploadFrequency: number;
    subscriberGrowthSignal: number;
}

export interface TikTokMetrics {
    shortsViewVelocity: number;
    uploadFrequency: number;
    musicChartMatch: number;
    creativePatternMatch: number;
    hashtagFormatScore: number;
    viralPotential: number;
    regionalRelevance: number;
}

export interface ScoredCandidate extends NormalizedCandidate {
    igScore: number;
    ytScore: number;
    ytLongFormScore?: number;
    tiktokScore?: number;
    finalScore: number;
    igMetrics?: InstagramMetrics;
    ytMetrics?: YouTubeMetrics;
    ytLongFormMetrics?: YouTubeLongFormMetrics;
    tiktokMetrics?: TikTokMetrics;
}

export interface HashtagCandidate {
    hashtag: string;
    keyword: string;
    score: number;
    variants: string[];
    sourceKeywords: string[];
}
