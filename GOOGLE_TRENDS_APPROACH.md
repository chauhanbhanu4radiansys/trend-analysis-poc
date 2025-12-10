# Google Trends Data Fetching Approach

## Overview

The `GoogleTrendsService` uses a **multi-method fallback strategy** to fetch trending searches. It tries three different approaches in order of preference, falling back to the next method if the previous one fails.

---

## Strategy: Cascading Fallback Methods

```
Method 1: Official Daily Trends API (Primary)
    ↓ (if fails)
Method 2: RSS Feed Endpoints
    ↓ (if fails)
Method 3: NPM Package (google-trends-api)
    ↓ (if all fail)
Return empty array (graceful degradation)
```

---

## Method 1: Official Daily Trends API (Primary)

**Endpoint**: `https://trends.google.com/trends/api/dailytrends`

**Implementation** (`fetchViaOfficialDailyTrends()`):

```typescript
// URL Construction
const API_URL = 'https://trends.google.com/trends/api/dailytrends';
const params = new URLSearchParams({
  hl: 'en',                    // Language: English
  geo: config.googleTrendsGeo  // Geographic region (default: US)
});

// Request Headers
headers: {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  'Referer': 'https://trends.google.com/',
  'Origin': 'https://trends.google.com',
}

// Response Processing
1. Check for 404 status code
2. Check if response is HTML (error page)
3. Strip ")]}'," prefix if present (Google's JSON security prefix)
4. Parse JSON response
5. Extract: jsonData.default.trendingSearchesDays or jsonData.trendingSearchesDays
6. Iterate through days → trendingSearches → extract queries
7. Extract traffic data: formattedTraffic, traffic, or articles[0].traffic
8. Convert to TrendCandidateDto format
```

**Response Structure Expected**:
```json
{
  "default": {
    "trendingSearchesDays": [
      {
        "trendingSearches": [
          {
            "title": { "query": "trending topic" },
            "formattedTraffic": "HIGH",
            "traffic": "...",
            "articles": [...]
          }
        ]
      }
    ]
  }
}
```

**Status**: ⚠️ Currently returns 404 (Google may have restricted access)

---

## Method 2: RSS Feed Endpoints (Fallback)

**Endpoints**:
1. `https://trends.google.com/trends/trendingsearches/daily/rss?geo={geo}`
2. `https://trends.google.com/trends/hottrends/atom/hourly?geo={geo}`

**Implementation** (`fetchViaRSSFeed()`):

```typescript
// For each RSS URL:
1. Send GET request with User-Agent header
2. Check if response is HTML/404 (skip if so)
3. Parse XML using regex: /<title>(.*?)<\/title>/gi
4. Filter out "Google Trends" titles
5. Extract up to 50 trending titles
6. Convert to TrendCandidateDto with default score (0.7)
```

**Parsing Logic**:
- Uses regex to extract `<title>` tags from XML
- Filters out generic titles containing "Google"
- Assigns default `googleBreakoutScore: 0.7` (no traffic data in RSS)

**Status**: ⚠️ Currently returns 404

---

## Method 3: NPM Package (Last Resort)

**Package**: `google-trends-api` (v4.9.2)

**Implementation** (`fetchViaNpmPackage()`):

```typescript
const googleTrends = require('google-trends-api');
const response = await googleTrends.dailyTrends({
  geo: config.googleTrendsGeo,
});

// Processing:
1. Check if response is HTML/404
2. Parse JSON (if string)
3. Extract: results.default.trendingSearchesDays
4. Iterate through days → trendingSearches
5. Extract query from: search.title.query || search.query || search.title
6. Extract traffic: search.formattedTraffic || search.traffic || 'MEDIUM'
7. Convert traffic to score using convertTrafficToScore()
```

**Status**: ⚠️ Currently returns 404 (package may be outdated)

---

## Error Handling Flow

```typescript
async fetchTrends() {
  const methods = [
    () => this.fetchViaOfficialDailyTrends(),  // Try first
    () => this.fetchViaRSSFeed(),              // Try second
    () => this.fetchViaNpmPackage(),           // Try third
  ];

  for (const method of methods) {
    try {
      const candidates = await method();
      if (candidates.length > 0) {
        return candidates;  // Success! Return immediately
      }
    } catch (error) {
      continue;  // Try next method
    }
  }

  // All methods failed
  console.warn('All methods failed');
  return [];  // Graceful degradation
}
```

---

## Data Transformation

### Query Extraction (Multiple Fallbacks)
```typescript
const query = search.title?.query || 
             search.query || 
             search.title || 
             search.formattedTitle || 
             '';
```

### Traffic Score Conversion
```typescript
function convertTrafficToScore(traffic: string): number {
  const trafficMap = {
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
```

### Text Normalization
```typescript
function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s]/g, '')  // Remove special chars
    .replace(/\s+/g, ' ');         // Normalize whitespace
}

function toHashtagForm(text: string): string {
  const normalized = normalizeText(text);
  const hashtag = normalized.replace(/\s+/g, '');  // Remove spaces
  return `#${hashtag}`;
}
```

---

## Retry Logic

All methods use `retryWithBackoff()` utility:
- **Max attempts**: 3
- **Initial delay**: 1000ms
- **Backoff formula**: `delayMs * 2^(attempt-1)`
- **Delays**: 1s, 2s, 4s

---

## Current Status

| Method | Status | Notes |
|--------|--------|-------|
| Official Daily Trends API | ❌ 404 Error | Google may have restricted public access |
| RSS Feed Endpoints | ❌ 404 Error | Endpoints may have been deprecated |
| NPM Package | ❌ 404 Error | Package may be outdated |

**Result**: All methods currently fail, but pipeline continues gracefully with other data sources (YouTube, TikTok).

---

## Configuration

**Environment Variable**: `GOOGLE_TRENDS_GEO`
- **Default**: `US`
- **Usage**: Geographic region code (e.g., `IN`, `GB`, `CA`)

---

## Output Format

Each successful fetch returns an array of `TrendCandidateDto`:

```typescript
{
  text: "trending topic",
  normalized: "trending topic",
  hashtagForm: "#trendingtopic",
  source: TrendSource.GOOGLE_TRENDS,
  rawSignals: {
    googleBreakoutScore: 0.7  // 0.0 - 1.0
  },
  timestamp: Date
}
```

---

## Future Improvements

1. **Authentication**: If Google provides API keys, add OAuth/service account support
2. **Alternative Endpoints**: Research newer Google Trends endpoints
3. **Web Scraping**: As last resort, consider scraping trends.google.com (with rate limiting)
4. **Caching**: Cache successful responses to reduce API calls
5. **Monitoring**: Add metrics to track which method succeeds most often

