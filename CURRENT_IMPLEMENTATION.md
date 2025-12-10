# Current Implementation: YouTube & TikTok Scoring

## Overview

This document explains the current implementation of YouTube and TikTok validation/scoring in the trend analysis pipeline, including the constraints and limitations due to regional restrictions (specifically India).

---

## Current Architecture

### Platform Validation Flow

```
Normalized Keywords
    ↓
YouTube Validator (YouTube Shorts Only)
    ↓
YouTube Metrics Collected
    ↓
Scoring Algorithm Applied
    ↓
TikTok Uses Same Data (Proxy)
```

**Key Point:** Currently, TikTok validation uses YouTube Shorts data as a proxy because TikTok API is unavailable in India.

---

## YouTube Validation Implementation

### 1. Data Collection Methods

#### A. YouTube Autocomplete API
- **Endpoint:** `https://suggestqueries.google.com/complete/search`
- **Parameters:**
  - `client=youtube`
  - `ds=yt` (YouTube domain)
  - `q={keyword}` (search query)
- **Purpose:** Measures search interest strength
- **Metric:** Number of autocomplete suggestions returned
- **Weight in Scoring:** 35%

#### B. YouTube Shorts Search Results
- **Endpoint:** `https://www.youtube.com/results?search_query={keyword}&sp=EgIYAw%3D%3D`
- **Key Parameter:** `sp=EgIYAw%3D%3D` filters results to **Shorts only**
- **Method:** HTML scraping (no API key required)
- **Data Extracted:**
  - Total number of Shorts results
  - View counts of top Shorts (first 20 results)
  - Upload dates (to determine recency)
  - View velocity calculation

**Important Limitation:** This only fetches **YouTube Shorts** data, NOT long-form YouTube videos.

#### C. YouTube Music Charts (Planned but Not Implemented)
- **Endpoint:** `https://charts.youtube.com/charts/TopSongs/in`
- **Status:** Mentioned in design but `musicChartMatch` is hardcoded to `0`
- **Intended Purpose:** Cross-reference keywords with trending music
- **Weight in Scoring:** 10% (currently unused)

### 2. Metrics Collected

```typescript
interface YouTubeMetrics {
  autocompleteSuggestions: number;      // Count of autocomplete suggestions
  shortsViewVelocity: number;            // Views per day on recent Shorts (normalized 0-1)
  uploadFrequency: number;                // Recent uploads indicator (normalized 0-1)
  musicChartMatch: number;               // Currently always 0 (not implemented)
  totalShortsResults: number;            // Total Shorts found for keyword
}
```

### 3. Scoring Algorithm

**Current Formula:**
```python
ytScore = (
    (autocompleteSuggestions / 10) * 0.35 +      # Search interest (normalized)
    shortsViewVelocity * 0.35 +                    # View velocity (already normalized)
    uploadFrequency * 0.20 +                      # Upload frequency (already normalized)
    musicChartMatch * 0.10                         # Music chart match (currently 0)
)
```

**Scoring Weights (from `config/scoring_weights.yaml`):**
- Autocomplete Suggestions: **35%**
- Shorts View Velocity: **35%**
- Upload Frequency: **20%**
- Music Chart Match: **10%** (unused)

---

## TikTok Implementation (Current)

### Proxy Approach

**TikTok uses YouTube Shorts data as a proxy** because:
1. TikTok API is **not available in India**
2. TikTok's official API requires business verification
3. Web scraping TikTok is unreliable and violates ToS

### Current Implementation

```typescript
// In pipeline.service.ts
const youtubeCandidates = scoredCandidates.filter(c => c.ytMetrics !== undefined);
const tiktokCandidates = youtubeCandidates; // Same data!
```

**Result:** TikTok gets **identical metrics** to YouTube Shorts:
- Same autocomplete suggestions
- Same Shorts view velocity
- Same upload frequency
- Same scoring algorithm

---

## Regional Limitations & Constraints

### 1. TikTok API Unavailability

**Problem:**
- TikTok's official API (`TikTok for Developers`) is **not available in India**
- Requires business verification and regional restrictions
- No public API access for trend data

**Workaround:**
- Using YouTube Shorts as proxy (similar short-form content)
- Assumes trends on YouTube Shorts correlate with TikTok trends

**Limitations:**
- Cannot access TikTok-specific metrics (music trends, algorithm signals)
- Cannot verify actual TikTok hashtag performance
- May miss TikTok-exclusive trends

### 2. YouTube API Limitations

**Current Approach:** HTML Scraping (No API Key Required)

**Why HTML Scraping?**
- YouTube Data API v3 requires API key and has strict quotas
- Free tier: 10,000 units/day (very limited)
- HTML scraping allows more requests but is fragile

**Rate Limits:**
- **Current:** 1,000 requests/day (configured in `config.ts`)
- **Reason:** To avoid IP blocking from YouTube
- **Cache:** 1 hour TTL to reduce redundant requests

**Limitations:**
- HTML structure can change (breaks scraping)
- No access to advanced metrics (watch time, retention, demographics)
- Can only parse publicly visible data
- Risk of IP blocking if rate limits exceeded

### 3. YouTube Long Form Not Validated

**Current Gap:**
- Only **YouTube Shorts** are validated (`&sp=EgIYAw%3D%3D` filter)
- **Long-form YouTube videos** (10+ minutes) are completely ignored
- No separate validation or scoring for long-form content

**Impact:**
- Misses educational/tutorial trends
- Ignores deep-dive content trends
- No distinction between Shorts and Long Form audiences

---

## Combined Scoring

### Final Score Calculation

```python
finalScore = (igScore * 0.5) + (ytScore * 0.5)
```

**Weights:**
- Instagram: **50%**
- YouTube (Shorts): **50%**

**Note:** TikTok uses the same `ytScore` but is exported separately.

---

## Current Export Behavior

### Platform-Specific Exports

When exporting, the system creates separate files for:
1. **Instagram** - Only hashtags with `igMetrics`
2. **YouTube** - Only hashtags with `ytMetrics` (Shorts data)
3. **TikTok** - Same as YouTube (identical `ytMetrics`)

**CSV Columns for YouTube/TikTok:**
- `rank`
- `hashtag`
- `yt_score`
- `final_score`
- `shorts_results`
- `view_velocity`
- `upload_frequency`
- `autocomplete_suggestions`
- `niche`
- `source`

---

## Key Issues with Current Implementation

### 1. **No YouTube Long Form Validation**
- Long-form videos (tutorials, documentaries, deep-dives) are ignored
- Different audience and trending patterns not captured

### 2. **TikTok = YouTube Shorts (Identical)**
- TikTok and YouTube Shorts treated as same platform
- No TikTok-specific metrics or scoring adjustments
- Misses TikTok-exclusive trends (music, challenges, memes)

### 3. **Single Scoring Algorithm**
- Same scoring weights for YouTube Shorts and TikTok
- No platform-specific optimization
- Ignores platform differences (algorithm behavior, audience demographics)

### 4. **Music Chart Not Implemented**
- `musicChartMatch` always returns `0`
- Missing important signal for TikTok (music-driven trends)

### 5. **Regional Constraints**
- TikTok API unavailable in India
- Limited to HTML scraping for YouTube
- Cannot access official APIs for better data quality

---

## Rate Limits & Performance

### Current Rate Limits

| Platform | Method | Rate Limit | Reset Period |
|----------|--------|------------|--------------|
| YouTube | HTML Scraping | 1,000 requests/day | 24 hours |
| Instagram | HTML Scraping | 50 requests/hour | 1 hour |
| TikTok | N/A (Proxy) | Same as YouTube | N/A |

### Caching Strategy

- **TTL:** 1 hour (configurable in `config.ts`)
- **Purpose:** Reduce redundant API calls
- **Cache Key Format:** `yt:{keyword}` or `ig:{hashtag}`

---

## Code References

### Key Files

1. **YouTube Validator:** `src/services/validation/youtube-validator.service.ts`
   - Line 85: Shorts-only filter (`&sp=EgIYAw%3D%3D`)
   - Lines 33-36: Data collection (autocomplete + Shorts HTML)

2. **Scorer:** `src/services/scorer.service.ts`
   - Lines 90-102: YouTube scoring algorithm
   - Line 18: Combined scoring (50/50 Instagram/YouTube)

3. **Pipeline:** `src/services/pipeline.service.ts`
   - Lines 218-220: TikTok uses YouTube candidates as proxy

4. **Config:** `src/config.ts`
   - Lines 177-179: YouTube rate limits
   - Lines 151-155: Scoring weights

---

## Summary

**Current State:**
- ✅ YouTube Shorts validation working (HTML scraping)
- ✅ TikTok using YouTube Shorts as proxy
- ❌ YouTube Long Form not validated
- ❌ TikTok-specific metrics unavailable
- ❌ Music chart integration not implemented
- ⚠️ Regional limitations (TikTok API unavailable in India)

**Next Steps:** See `SUGGESTED_CHANGES.md` for proposed improvements.
