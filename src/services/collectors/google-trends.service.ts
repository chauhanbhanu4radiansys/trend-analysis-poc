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

function convertTrafficToScore(traffic: string): number {
  const trafficMap: Record<string, number> = {
    'BREAKING': 1.0,
    'EXTREMELY_HIGH': 0.9,
    'VERY_HIGH': 0.8,
    'HIGH': 0.7,
    'MEDIUM': 0.5,
    'LOW': 0.3,
    'VERY_LOW': 0.1,
  };
  return trafficMap[traffic] || 0.5;
}

export class GoogleTrendsService {
  async fetchTrends(): Promise<TrendCandidateDto[]> {
    console.log('📊 Fetching Google Trends data...');
    
    // Try multiple methods in order of preference
    const methods = [
      () => this.fetchViaOfficialDailyTrends(),
      () => this.fetchViaRSSFeed(),
      () => this.fetchViaNpmPackage(),
    ];

    for (const method of methods) {
      try {
        const candidates = await method();
        if (candidates.length > 0) {
          console.log(`✅ Google Trends: Found ${candidates.length} trends`);
          return candidates;
        }
      } catch (error) {
        // Try next method
        continue;
      }
    }

    // All methods failed
    console.warn('⚠️  Google Trends: All methods failed. Google may have changed their API endpoints.');
    console.warn('   Continuing without Google Trends data. Consider using only YouTube and TikTok sources.');
    return [];
  }

  private async fetchViaOfficialDailyTrends(): Promise<TrendCandidateDto[]> {
    // Official Google Trends Daily Trending Searches endpoint
    // Note: This endpoint may require specific headers or cookies to work
    const API_URL = 'https://trends.google.com/trends/api/dailytrends';
    
    const params = new URLSearchParams({
      hl: 'en',
      geo: config.googleTrendsGeo,
    });

    try {
      const response = await retryWithBackoff(async () => {
        return await axios.get(`${API_URL}?${params.toString()}`, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'Accept-Language': 'en-US,en;q=0.9',
            'Referer': 'https://trends.google.com/',
            'Origin': 'https://trends.google.com',
          },
          timeout: 10000,
          validateStatus: (status) => status < 500, // Don't throw on 404, handle it manually
        });
      });

      // Check status code
      if (response.status === 404) {
        throw new Error('Official API endpoint returned 404 - endpoint may have changed');
      }

      let text = response.data;
      
      // Check if response is HTML (error page)
      if (typeof text === 'string' && (text.trim().startsWith('<!') || text.includes('404') || text.includes('Not Found'))) {
        throw new Error('Official API returned HTML error page');
      }

      // The API returns ")]}'," prefix → strip it, then parse
      if (typeof text === 'string' && text.startsWith(")]}',")) {
        text = text.replace(")]}',", "");
      }

      // Parse JSON
      let jsonData: any;
      try {
        jsonData = typeof text === 'string' ? JSON.parse(text) : text;
      } catch (parseError) {
        // Log first 200 chars for debugging
        const preview = typeof text === 'string' ? text.substring(0, 200) : String(text);
        throw new Error(`Failed to parse JSON response. Preview: ${preview}`);
      }

      const candidates: TrendCandidateDto[] = [];
      const now = new Date();

      // Extract trending searches from the response
      const trendingSearchesDays = jsonData?.default?.trendingSearchesDays || jsonData?.trendingSearchesDays || [];
      
      if (!Array.isArray(trendingSearchesDays) || trendingSearchesDays.length === 0) {
        throw new Error('No trending searches days found in response');
      }
      
      for (const day of trendingSearchesDays) {
        const trendingSearches = day?.trendingSearches || [];
        
        for (const search of trendingSearches) {
          // Extract query from various possible structures
          const query = search.title?.query || 
                       search.query || 
                       search.title || 
                       search.formattedTitle || 
                       '';
          
          if (query && typeof query === 'string' && query.trim()) {
            const text = query.trim();
            const normalized = normalizeText(text);
            const hashtagForm = toHashtagForm(text);
            
            // Extract traffic information
            const traffic = search.formattedTraffic || 
                           search.traffic || 
                           search.articles?.[0]?.traffic || 
                           'MEDIUM';
            const trafficStr = typeof traffic === 'string' ? traffic : String(traffic);
            
            candidates.push({
              text,
              normalized,
              hashtagForm,
              source: TrendSource.GOOGLE_TRENDS,
              rawSignals: {
                googleBreakoutScore: convertTrafficToScore(trafficStr),
              },
              timestamp: now,
            });
          }
        }
      }

      if (candidates.length === 0) {
        throw new Error('No trends found in official API response');
      }

      return candidates;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      // Don't log here - let the caller handle it
      throw new Error(`Official Daily Trends API failed: ${errorMsg}`);
    }
  }

  private async fetchViaRSSFeed(): Promise<TrendCandidateDto[]> {
    // Try RSS feed method
    const rssUrls = [
      `https://trends.google.com/trends/trendingsearches/daily/rss?geo=${config.googleTrendsGeo}`,
      `https://trends.google.com/trends/hottrends/atom/hourly?geo=${config.googleTrendsGeo}`,
    ];

    for (const rssUrl of rssUrls) {
      try {
        const response = await axios.get(rssUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Accept': 'application/rss+xml, application/xml, text/xml',
          },
          timeout: 10000,
        });

        const xmlData = response.data;
        
        // Check if response is HTML (error page)
        if (typeof xmlData === 'string' && (xmlData.trim().startsWith('<!') || xmlData.includes('404'))) {
          continue; // Try next URL
        }

        // Simple XML parsing (extract titles from RSS)
        const titles: string[] = [];
        const titleMatches = xmlData.match(/<title>(.*?)<\/title>/gi);
        if (titleMatches) {
          for (const match of titleMatches) {
            const title = match.replace(/<\/?title>/gi, '').trim();
            if (title && title !== 'Google Trends' && !title.includes('Google')) {
              titles.push(title);
            }
          }
        }

        if (titles.length > 0) {
          const candidates: TrendCandidateDto[] = [];
          const now = new Date();
          
          for (const title of titles.slice(0, 50)) { // Limit to 50 trends
            const text = title;
            const normalized = normalizeText(text);
            const hashtagForm = toHashtagForm(text);
            
            candidates.push({
              text,
              normalized,
              hashtagForm,
              source: TrendSource.GOOGLE_TRENDS,
              rawSignals: {
                googleBreakoutScore: 0.7, // Default score for RSS trends
              },
              timestamp: now,
            });
          }
          
          return candidates;
        }
      } catch (error) {
        continue; // Try next URL
      }
    }
    
    throw new Error('RSS feed methods failed');
  }

  private async fetchViaNpmPackage(): Promise<TrendCandidateDto[]> {
    // Try using google-trends-api package
    const googleTrends = require('google-trends-api');
    const response = await googleTrends.dailyTrends({
      geo: config.googleTrendsGeo,
    });

    // Check if response is HTML (error page)
    if (typeof response === 'string' && (response.trim().startsWith('<!') || response.includes('404'))) {
      throw new Error('NPM package returned HTML/404');
    }

    const results = typeof response === 'string' ? JSON.parse(response) : response;
    const candidates: TrendCandidateDto[] = [];
    const now = new Date();

    const trendingData = results.default || results;
    if (trendingData?.trendingSearchesDays) {
      for (const day of trendingData.trendingSearchesDays) {
        if (day.trendingSearches) {
          for (const search of day.trendingSearches) {
            const query = search.title?.query || search.query || search.title;
            if (query && typeof query === 'string') {
              candidates.push({
                text: query,
                normalized: normalizeText(query),
                hashtagForm: toHashtagForm(query),
                source: TrendSource.GOOGLE_TRENDS,
                rawSignals: {
                  googleBreakoutScore: convertTrafficToScore(
                    search.formattedTraffic || search.traffic || 'MEDIUM'
                  ),
                },
                timestamp: now,
              });
            }
          }
        }
      }
    }

    if (candidates.length === 0) {
      throw new Error('No trends found in NPM package response');
    }

    return candidates;
  }
}

