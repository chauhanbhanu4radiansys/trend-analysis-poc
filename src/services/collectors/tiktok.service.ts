import axios from 'axios';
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

export class TikTokService {
  async fetchTrends(): Promise<TrendCandidateDto[]> {
    if (!config.apiKeys.tiktok) {
      console.warn('⚠️  TikTok API key not configured. Skipping TikTok data collection.');
      return [];
    }

    try {
      console.log('🎵 Fetching TikTok trends...');
      
      // Note: TikTok Business API requires authentication
      // This is a placeholder - replace with actual API endpoint when available
      const response = await retryWithBackoff(async () => {
        return await axios.get('https://api.tiktok.com/v1/trends', {
          headers: {
            'Authorization': `Bearer ${config.apiKeys.tiktok}`,
          },
          timeout: 10000,
        });
      });

      const candidates: TrendCandidateDto[] = [];
      const now = new Date();

      // Transform API response to our DTO format
      // Adjust based on actual TikTok API response structure
      if (response.data?.data) {
        for (const trend of response.data.data) {
          const text = trend.hashtag || trend.name || '';
          if (text) {
            candidates.push({
              text,
              normalized: normalizeText(text),
              hashtagForm: toHashtagForm(text),
              source: TrendSource.TIKTOK,
              rawSignals: {
                tiktokViews: trend.viewCount || 0,
                tiktokGrowthRate: trend.growthRate || 0,
              },
              timestamp: now,
            });
          }
        }
      }

      console.log(`✅ TikTok: Found ${candidates.length} trends`);
      return candidates;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('❌ TikTok API error:', errorMessage);
      console.error('   TikTok API key may be invalid or API endpoint may have changed.');
      return [];
    }
  }
}

