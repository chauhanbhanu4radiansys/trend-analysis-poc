import axios from 'axios';
import * as cheerio from 'cheerio';
import { TrendCandidate } from '../../dto/trend-candidate.dto';
import { config } from '../../config';
import { retry } from '../../utils/retry.util';
import { logger } from '../../utils/logger';

export class NitterService {
  async fetchTrends(): Promise<TrendCandidate[]> {
    const candidates: TrendCandidate[] = [];

    try {
      const html = await retry(
        async () => {
          const response = await axios.get(config.sources.nitter.url, {
            timeout: 10000,
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
          });
          return response.data;
        },
        { maxRetries: 3, delayMs: 1000 }
      );

      const $ = cheerio.load(html);

      $('.trend-item, .trending-item, .trend').each((_, element) => {
        const text = $(element).text().trim();
        if (text && text.length > 0) {
          candidates.push({
            keyword: text,
            source: 'nitter',
            timestamp: new Date(),
            metadata: {
              title: text
            }
          });
        }
      });

      $('a[href*="/hashtag/"]').each((_, element) => {
        const hashtag = $(element).text().trim();
        if (hashtag && hashtag.startsWith('#')) {
          candidates.push({
            keyword: hashtag.replace('#', ''),
            source: 'nitter-hashtag',
            timestamp: new Date(),
            metadata: {
              title: hashtag
            }
          });
        }
      });
    } catch (error) {
      logger.error('Nitter collection failed:', error);
    }

    logger.info(`Collected ${candidates.length} candidates from Nitter`);
    return candidates;
  }
}
