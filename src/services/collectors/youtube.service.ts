import { google } from 'googleapis';
import { TrendCandidateDto, TrendSource } from '../../dto/trend-candidate.dto';
import { config } from '../../config';
import { retryWithBackoff } from '../../utils/retry.util';

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ');
}

function toHashtagForm(text: string): string {
  const normalized = normalizeText(text);
  const hashtag = normalized.replace(/\s+/g, '');
  return `#${hashtag}`;
}

function extractTagsFromTitle(title: string): string[] {
  const words = title.toLowerCase().split(/\s+/);
  return words.filter(word => word.length > 3);
}

export class YouTubeService {
  private youtube: any;

  constructor() {
    this.youtube = google.youtube({
      version: 'v3',
      auth: config.apiKeys.youtube,
    });
  }

  async fetchTrends(): Promise<TrendCandidateDto[]> {
    if (!config.apiKeys.youtube) {
      console.warn('⚠️  YouTube API key not configured, skipping YouTube trends');
      return [];
    }

    try {
      console.log('📺 Fetching YouTube trending data...');
      
      const response = await retryWithBackoff(async () => {
        return await this.youtube.videos.list({
          part: ['snippet', 'statistics'],
          chart: 'mostPopular',
          regionCode: 'US',
          maxResults: 50,
        });
      });

      const tagFrequency: Map<string, number> = new Map();
      const now = new Date();

      if (response.data.items) {
        for (const video of response.data.items) {
          const snippet = video.snippet;
          
          // Extract tags from video tags
          if (snippet?.tags) {
            for (const tag of snippet.tags) {
              const normalized = normalizeText(tag);
              if (normalized.length > 2) {
                tagFrequency.set(normalized, (tagFrequency.get(normalized) || 0) + 1);
              }
            }
          }

          // Extract keywords from title
          if (snippet?.title) {
            const titleWords = extractTagsFromTitle(snippet.title);
            for (const word of titleWords) {
              const normalized = normalizeText(word);
              if (normalized.length > 2) {
                tagFrequency.set(normalized, (tagFrequency.get(normalized) || 0) + 1);
              }
            }
          }
        }
      }

      const candidates: TrendCandidateDto[] = [];
      for (const [text, frequency] of tagFrequency.entries()) {
        candidates.push({
          text,
          normalized: text,
          hashtagForm: toHashtagForm(text),
          source: TrendSource.YOUTUBE,
          rawSignals: {
            youtubeFrequency: frequency,
          },
          timestamp: now,
        });
      }

      console.log(`✅ YouTube: Found ${candidates.length} trends`);
      return candidates;
    } catch (error) {
      console.error('❌ YouTube API error:', error instanceof Error ? error.message : String(error));
      return [];
    }
  }
}

