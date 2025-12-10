import * as fs from 'fs';
import * as path from 'path';
import { load as yamlLoad } from 'js-yaml';
import * as dotenv from 'dotenv';

dotenv.config();

export interface SourceConfig {
    googleTrends: {
        countries: string[];
        rssEndpoint: string;
    };
    googleNews: {
        categories: string[];
        rssEndpoint: string;
    };
    reddit: {
        subreddits: string[];
    };
    wikipedia: {
        endpoint: string;
    };
    nitter: {
        url: string;
    };
    bonusSources: {
        nytimes: string;
        bbc: string;
        techcrunch: string;
        variety: string;
        hollywoodreporter: string;
        deadline: string;
        reuters: string;
        verge: string;
        arstechnica: string;
    };
}

export interface ScoringWeights {
    instagram: {
        recentPostRate: number;
        engagementRate: number;
        reelsRatio: number;
        totalVolumeNormalized: number;
    };
    youtube?: {
        autocompleteSuggestions: number;
        shortsViewVelocity: number;
        uploadFrequency: number;
        musicChartMatch: number;
    };
    youtube_shorts?: {
        autocompleteSuggestions: number;
        shortsViewVelocity: number;
        uploadFrequency: number;
        musicChartMatch: number;
        viralSignal?: number;
        commentVelocity?: number;
    };
    youtube_longform?: {
        searchVolume: number;
        averageWatchTime: number;
        engagementRate: number;
        educationalKeywordMatch: number;
        uploadFrequency: number;
    };
    tiktok?: {
        shortsViewVelocity: number;
        uploadFrequency: number;
        musicChartMatch: number;
        creativePatternMatch: number;
        hashtagFormatScore: number;
        viralPotential: number;
    };
    final: {
        instagram: number;
        youtube?: number;
        youtube_shorts?: number;
        youtube_longform?: number;
        tiktok?: number;
    };
}

export interface Config {
    port: number;
    topCandidates: number;
    minIgPostCount: number;
    minRecentPosts7Days: number;
    maxHashtagLength: number;
    sources: SourceConfig;
    scoring: ScoringWeights;
    instagram: {
        accessToken: string;
        businessAccountId: string;
        apiBaseUrl: string;
        rateLimitPerHour: number;
    };
    youtube: {
        apiKey: string;
        rateLimitPerDay: number;
    };
    openai: {
        apiKey: string;
        model: string;
    };
    cache: {
        ttlHours: number;
    };
}

function loadYamlConfig<T>(filename: string, defaultConfig: T): T {
    const configPath = path.join(__dirname, '..', 'config', filename);
    try {
        if (fs.existsSync(configPath)) {
            const fileContents = fs.readFileSync(configPath, 'utf8');
            return yamlLoad(fileContents) as T;
        }
    } catch (error) {
        console.warn(`Warning: Could not load ${filename}, using defaults`);
    }
    return defaultConfig;
}

function loadStopwords(): string[] {
    const stopwordsPath = path.join(__dirname, '..', 'config', 'stopwords.txt');
    try {
        if (fs.existsSync(stopwordsPath)) {
            return fs.readFileSync(stopwordsPath, 'utf8')
                .split('\n')
                .map(line => line.trim())
                .filter(line => line.length > 0);
        }
    } catch (error) {
        console.warn('Warning: Could not load stopwords.txt, using defaults');
    }
    return ['the', 'is', 'at', 'in', 'of', 'on', 'a', 'an', 'as', 'are', 'was', 'were', 'been', 'be', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'should', 'could', 'may', 'might', 'must', 'can'];
}

const defaultSources: SourceConfig = {
    googleTrends: {
        countries: ['IN', 'US', 'UK', 'SG', 'AU'],
        rssEndpoint: 'https://trends.google.com/trending/rss'
    },
    googleNews: {
        categories: ['Top Stories', 'World', 'India', 'Entertainment', 'Technology', 'Business'],
        rssEndpoint: 'https://news.google.com/rss'
    },
    reddit: {
        subreddits: ['all', 'popular', 'news', 'india', 'videos', 'trendingsubreddits', 'anime_titties', 'entertainment', 'movies', 'television', 'boxoffice', 'stocks']
    },
    wikipedia: {
        endpoint: 'https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access'
    },
    nitter: {
        url: 'https://nitter.net/trending'
    },
    bonusSources: {
        nytimes: 'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml',
        bbc: 'http://feeds.bbci.co.uk/news/rss.xml',
        techcrunch: 'https://techcrunch.com/feed/',
        variety: 'https://variety.com/feed/',
        hollywoodreporter: 'https://www.hollywoodreporter.com/feed/',
        deadline: 'https://deadline.com/feed/',
        reuters: '', // Requires authentication - disabled
        verge: 'https://www.theverge.com/rss/index.xml',
        arstechnica: 'https://feeds.arstechnica.com/arstechnica/index'
    }
};

const defaultScoring: ScoringWeights = {
    instagram: {
        recentPostRate: 0.4,
        engagementRate: 0.3,
        reelsRatio: 0.2,
        totalVolumeNormalized: 0.1
    },
    youtube: {
        autocompleteSuggestions: 0.35,
        shortsViewVelocity: 0.35,
        uploadFrequency: 0.20,
        musicChartMatch: 0.10
    },
    youtube_shorts: {
        autocompleteSuggestions: 0.30,
        shortsViewVelocity: 0.30,
        uploadFrequency: 0.20,
        musicChartMatch: 0.10,
        viralSignal: 0.05,
        commentVelocity: 0.05
    },
    youtube_longform: {
        searchVolume: 0.30,
        averageWatchTime: 0.25,
        engagementRate: 0.20,
        educationalKeywordMatch: 0.15,
        uploadFrequency: 0.10
    },
    tiktok: {
        shortsViewVelocity: 0.25,
        uploadFrequency: 0.20,
        musicChartMatch: 0.25,
        creativePatternMatch: 0.15,
        hashtagFormatScore: 0.10,
        viralPotential: 0.05
    },
    final: {
        instagram: 0.33,
        youtube: 0.5, // Keep for backward compatibility
        youtube_shorts: 0.22,
        youtube_longform: 0.22,
        tiktok: 0.23
    }
};

export const config: Config = {
    port: parseInt(process.env.PORT || '3000', 10),
    topCandidates: 300,
    minIgPostCount: 10, // Lowered threshold for public scraping
    minRecentPosts7Days: 1, // Lowered threshold - at least 1 post in 7 days
    maxHashtagLength: 30,
    sources: loadYamlConfig<SourceConfig>('sources.yaml', defaultSources),
    scoring: loadYamlConfig<ScoringWeights>('scoring_weights.yaml', defaultScoring),
    instagram: {
        accessToken: '', // Not needed - using public HTML scraping
        businessAccountId: '', // Not needed - using public HTML scraping
        apiBaseUrl: 'https://www.instagram.com',
        rateLimitPerHour: 50 // Lower rate limit for HTML scraping
    },
    youtube: {
        apiKey: '', // Not needed - using public HTML scraping
        rateLimitPerDay: 1000 // Lower rate limit for HTML scraping
    },
    openai: {
        apiKey: process.env.OPENAI_API_KEY || '',
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini'
    },
    cache: {
        ttlHours: 1
    }
};

export const stopwords = loadStopwords();
