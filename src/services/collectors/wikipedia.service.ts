import axios from 'axios';
import { TrendCandidate } from '../../dto/trend-candidate.dto';
import { config } from '../../config';
import { retry } from '../../utils/retry.util';
import { logger } from '../../utils/logger';

export class WikipediaService {
  async fetchTrends(): Promise<TrendCandidate[]> {
    const candidates: TrendCandidate[] = [];

    try {
      const date = new Date();
      date.setDate(date.getDate() - 1);
      const dateStr = date.toISOString().split('T')[0].replace(/-/g, '/');

      const url = `${config.sources.wikipedia.endpoint}/${dateStr}`;

      const data = await retry(
        async () => {
          const response = await axios.get(url, {
            timeout: 10000,
            headers: {
              'User-Agent': 'TrendAnalysisBot/1.0 (contact@example.com)'
            }
          });
          return response.data;
        },
        { maxRetries: 3, delayMs: 1000 }
      );

      const articles = data?.items?.[0]?.articles || [];

      for (const article of articles.slice(0, 50)) {
        candidates.push({
          keyword: article.article,
          source: 'wikipedia',
          timestamp: new Date(),
          metadata: {
            title: article.article,
            traffic: article.views || 0
          }
        });
      }
    } catch (error) {
      logger.error('Wikipedia collection failed:', error);
    }

    logger.info(`Collected ${candidates.length} candidates from Wikipedia`);
    return candidates;
  }
}
