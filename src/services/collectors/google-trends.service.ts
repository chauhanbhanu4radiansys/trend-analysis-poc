import axios from 'axios';
import { XMLParser } from 'fast-xml-parser';
import { TrendCandidate } from '../../dto/trend-candidate.dto';
import { config } from '../../config';
import { retry } from '../../utils/retry.util';
import { logger } from '../../utils/logger';

export class GoogleTrendsService {
    private parser: XMLParser;

    constructor() {
        this.parser = new XMLParser({
            ignoreAttributes: false,
            attributeNamePrefix: '@_'
        });
    }

    async fetchTrends(): Promise<TrendCandidate[]> {
        const candidates: TrendCandidate[] = [];

        try {
            for (const country of config.sources.googleTrends.countries) {
                try {
                    const url = `${config.sources.googleTrends.rssEndpoint}?geo=${country}`;
                    const trends = await retry(
                        async () => {
                            const response = await axios.get(url, {
                                timeout: 10000,
                                headers: {
                                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                                }
                            });
                            return this.parseRSS(response.data);
                        },
                        { maxRetries: 3, delayMs: 1000 }
                    );

                    for (const trend of trends) {
                        candidates.push({
                            keyword: trend.title,
                            source: `google-trends-${country}`,
                            timestamp: new Date(),
                            metadata: {
                                title: trend.title,
                                description: trend.description,
                                traffic: trend.traffic
                            }
                        });
                    }
                } catch (error) {
                    logger.warn(`Failed to fetch Google Trends for ${country}:`, error);
                }
            }
        } catch (error) {
            logger.error('Google Trends collection failed:', error);
        }

        logger.info(`Collected ${candidates.length} candidates from Google Trends`);
        return candidates;
    }

    private parseRSS(xml: string): Array<{ title: string; description: string; traffic: number }> {
        try {
            const result = this.parser.parse(xml);
            const items = result.rss?.channel?.item || [];

            return items.map((item: any) => ({
                title: item.title || '',
                description: item.description || '',
                traffic: parseInt(item['ht:approx_traffic']?.['#text'] || '0', 10)
            }));
        } catch (error) {
            logger.error('Failed to parse Google Trends RSS:', error);
            return [];
        }
    }
}
