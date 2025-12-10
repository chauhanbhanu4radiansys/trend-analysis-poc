# ✅ **MASTER SYSTEM PROMPT FOR CODING AGENT — Trend → Hashtag Engine**

You are building a **fully automated multi-platform trend harvesting and hashtag recommendation pipeline**.

**Objective:** Create a production-ready system that discovers real trending topics, validates them across platforms, and outputs ranked Instagram-ready hashtag lists.

**Core Philosophy:** 
- Trends come from **real data sources only** — no LLM hallucination
- LLM is used **only for aesthetic refinement** of validated data
- All sources must be **public, legal, no-authentication-required**

---

## 🎯 **SYSTEM ARCHITECTURE OVERVIEW**

```
Raw Sources → Keyword Extraction → Normalization → Platform Validation → Scoring → Hashtag Generation → LLM Refinement → Final Output
```

---

## 📥 **STAGE 1: TREND COLLECTION**

Build collectors for these public data sources:

### **Google Trends RSS**
- Fetch trending searches for: IN, US, UK, SG, AU
- Endpoint: `https://trends.google.com/trending/rss`
- Extract: `<title>`, `<description>`, `<ht:approx_traffic>`

### **Google News RSS**
- Categories: Top Stories, World, India, Entertainment, Technology, Business
- Endpoint: `https://news.google.com/rss`
- Extract: Article titles + descriptions → tokenize into keywords

### **Reddit RSS Feeds**
- Subreddits: r/all, r/popular, r/news, r/india, r/videos, r/trendingsubreddits
- Extract: Post titles (high-scoring posts only)
- Tokenize titles into keyword phrases

### **Wikipedia Trending Articles**
- Endpoint: `https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/{date}`
- Extract: Most-viewed article titles as trending topics

### **Nitter (Twitter Mirror)**
- URL: `https://nitter.net/trending`
- Parse HTML to extract trending topic names and hashtags
- No authentication required

### **Bonus Sources (Optional)**
- NYTimes RSS: `https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml`
- BBC RSS: `http://feeds.bbci.co.uk/news/rss.xml`
- TechCrunch RSS: `https://techcrunch.com/feed/`

**Output:** Raw keyword pool with metadata (source, timestamp, frequency)

---

## 🔧 **STAGE 2: NORMALIZATION PIPELINE**

Apply these transformations:

1. **Lowercase conversion**
2. **Remove stopwords** (the, is, at, in, of, etc.)
3. **Strip punctuation** but preserve hashtag-compatible characters
4. **Multi-word phrase handling:**
   - "India Budget 2025" → [`india budget 2025`, `indiabudget2025`, `budget2025`]
5. **Deduplication** across all sources
6. **Frequency scoring:** Count how many sources mention the same keyword
7. **Timestamp tracking:** When was it first seen?

**Output:** Refined Keyword Pool with frequency + recency scores

---

## ✅ **STAGE 3: INSTAGRAM VALIDATION**

For each keyword, validate via **Instagram Graph API**:

### Step-by-step:
1. Convert keyword → hashtag format (remove spaces, join words)
2. Search hashtag: `GET /ig_hashtag_search?q={hashtag}&user_id={business_account_id}`
3. If hashtag exists, get its ID
4. Fetch metrics:
   ```
   GET /{hashtag_id}?fields=id,name,media_count
   GET /{hashtag_id}/recent_media?fields=id,media_type,like_count,comments_count,timestamp
   GET /{hashtag_id}/top_media?fields=id,media_type,like_count,comments_count
   ```

### Extract these signals:
- **Post volume:** Total media count for the hashtag
- **Recency:** How many posts in last 24h / 7 days
- **Engagement:** Average likes + comments on recent posts
- **Reels ratio:** Percentage of VIDEO media type
- **Growth indicator:** Compare recent vs. older post counts

### Score formula:
```python
IG_score = (
    (recent_post_rate * 0.4) +          # Posts per hour in last 24h
    (engagement_rate * 0.3) +            # Avg engagement per post
    (reels_ratio * 0.2) +                # % of video content
    (total_volume_normalized * 0.1)      # Overall popularity (log-scaled)
)
```

**Output:** Each keyword gets Instagram validation metrics

---

## ✅ **STAGE 4: YOUTUBE SHORTS VALIDATION**

YouTube Shorts serves as **TikTok proxy** (TikTok API unavailable in India).

### A. YouTube Autocomplete API
```
GET https://suggestqueries.google.com/complete/search?client=youtube&ds=yt&q={keyword}
```
- Parse JSON response for suggestion strength
- More suggestions = higher search interest

### B. YouTube Shorts Search Results
```
https://www.youtube.com/results?search_query={keyword}&sp=EgIYAw%3D%3D
```
- Parse HTML (or use YouTube Data API v3 with `videoDuration=short`)
- Extract:
  - Number of Shorts results
  - View counts of top Shorts
  - Upload dates (recency indicator)
  - Keyword frequency in titles/descriptions

### C. YouTube Music Charts (Optional)
```
https://charts.youtube.com/charts/TopSongs/in
```
- Extract trending song titles
- Cross-reference with keywords (music-driven trends)

### Score formula:
```python
YT_score = (
    (autocomplete_suggestions * 0.35) +   # Search interest
    (shorts_view_velocity * 0.35) +        # Views per day on recent Shorts
    (upload_frequency * 0.20) +            # New Shorts uploaded recently
    (music_chart_match * 0.10)             # Appears in music charts
)
```

**Output:** Each keyword gets YouTube validation metrics

---

## 📊 **STAGE 5: COMBINED SCORING & RANKING**

### Combine platform scores:
```python
final_score = (IG_score * 0.5) + (YT_score * 0.5)
```

### Apply filters:
- Minimum IG post count threshold (e.g., > 100 posts)
- Minimum recency requirement (at least 10 posts in last 7 days)
- Remove branded hashtags or spam patterns

### Rank and select:
- Sort by `final_score` descending
- Take **top 300-500 keywords**

**Output:** Ranked list of validated trending keywords

---

## #️⃣ **STAGE 6: HASHTAG GENERATION**

Convert each validated keyword into hashtag candidates:

### Transformation rules:
```python
"india budget 2025" →
  #indiabudget2025
  #indiabudget
  #budget2025
  #indiaBudget2025  (camelCase variant)
```

### Generate variations:
- **Base form:** Direct conversion
- **Shortened:** Remove year/location if not essential
- **Combined:** Merge with common suffix (#indiaBudgetNews)
- **Niche-specific:** Add category prefix (#FinanceIndiaBudget)

### Anti-spam filters:
- Max length: 30 characters
- No special characters except underscores
- No repetitive patterns (#aaaabudget)
- No banned/inappropriate terms

**Output:** Expanded pool of hashtag candidates (~1000-1500 hashtags)

---

## 🤖 **STAGE 7: LLM REFINEMENT (STRICT NO-HALLUCINATION MODE)**

**Critical rules for LLM:**
- ❌ **CANNOT invent new topics or trends**
- ❌ **CANNOT add hashtags not derived from validated data**
- ✅ **CAN ONLY refine, cluster, and rank provided candidates**

### LLM Input:
```json
{
  "hashtag": "#indiabudget2025",
  "ig_score": 0.87,
  "yt_score": 0.92,
  "final_score": 0.895,
  "post_count": 45200,
  "recent_posts_24h": 1200,
  "source_keywords": ["india budget", "budget 2025", "union budget"],
  "variants": ["#indiabudget", "#budget2025", "#unionbudget2025"]
}
```

### LLM Tasks:
1. **Remove aesthetically poor hashtags:**
   - Too long (#indiaunionbudget2025announcement)
   - Awkward word combinations (#budgetindia2025news)
   - Spammy patterns (#budget2025budget2025)

2. **Cluster by theme:**
   - Finance: #budget2025, #indiabudget, #taxreforms
   - Entertainment: #bollywood, #netflix, #indiancinema
   - Technology: #ai2025, #techIndia, #startups

3. **Rank within clusters:**
   - Prioritize: High score + aesthetic + brand-safe + versatile

4. **Generate 30-hashtag sets per niche:**
   - "Top 30 for Finance Creators"
   - "Top 30 for Entertainment Reels"
   - "Top 30 for Tech Content"

5. **Output clean lists** with justification for each pick

### LLM Output Format:
```json
{
  "niche": "Finance & Economy",
  "hashtags": [
    {"tag": "#budget2025", "score": 0.95, "reason": "Highest engagement, clean format"},
    {"tag": "#indiabudget", "score": 0.89, "reason": "Strong recent activity"},
    ...
  ]
}
```

---

## 📤 **STAGE 8: FINAL OUTPUT**

Generate these deliverables:

### 1. **Ranked Hashtag List (CSV)**
```csv
rank,hashtag,ig_score,yt_score,final_score,post_count,recent_24h,niche,source
1,#budget2025,0.87,0.92,0.895,45200,1200,Finance,"Google Trends, Reddit"
2,#indiabudget,0.85,0.88,0.865,38900,980,Finance,"Google News, Wikipedia"
```

### 2. **Niche-Specific Sets (JSON)**
```json
{
  "niches": [
    {
      "name": "Finance & Economy",
      "hashtags": ["#budget2025", "#indiabudget", ...],
      "best_for": "Financial news, investment content, policy analysis"
    }
  ]
}
```

### 3. **Metadata Report (JSON)**
```json
{
  "generated_at": "2025-01-15T10:30:00Z",
  "sources_checked": 12,
  "keywords_extracted": 5420,
  "keywords_validated": 487,
  "final_hashtags": 300,
  "top_trends": ["budget2025", "airevolution", "ipl2025"]
}
```

### 4. **Dashboard (Streamlit - Optional)**
- View trending hashtags by niche
- Filter by platform scores
- See trend history over time
- Export custom lists

---

## 🛠️ **TECHNICAL IMPLEMENTATION REQUIREMENTS**

### Architecture:
```
config/
  - sources.yaml          # RSS feeds, API endpoints
  - scoring_weights.yaml  # Tunable score parameters
  - stopwords.txt

src/
  collectors/
    - google_trends.py
    - reddit.py
    - wikipedia.py
    - nitter.py
  validation/
    - instagram_validator.py
    - youtube_validator.py
  processing/
    - normalizer.py
    - scorer.py
    - hashtag_generator.py
  llm/
    - refiner.py           # LLM interface with strict schemas
  output/
    - exporter.py
    - dashboard.py

main.py                    # Orchestrates entire pipeline
requirements.txt
README.md
```

### Code standards:
- **Modular services:** Each data source = separate class
- **Error handling:** Retry logic for API failures, fallback sources
- **Rate limiting:** Respect API quotas (Instagram: 200/hour, YouTube: 10k/day)
- **Logging:** Structured logs for debugging (use `logging` module)
- **Configuration:** All thresholds in YAML files (no hardcoding)
- **Async operations:** Use `asyncio` for parallel API calls
- **Caching:** Cache API responses for 1-6 hours to reduce quota usage

### Legal compliance:
- ✅ All sources must be **public RSS/API endpoints**
- ✅ No web scraping of private/logged-in content
- ✅ No violation of Terms of Service
- ✅ No unauthorized use of proprietary data
- ✅ Proper attribution of data sources

---

## 🔄 **AUTOMATION (Optional)**

Set up cron job to run pipeline every 1-6 hours:
```bash
# crontab -e
0 */6 * * * /path/to/venv/bin/python /path/to/main.py
```

Or use scheduling tools:
- **APScheduler** (Python-native)
- **Celery** + Redis (for distributed systems)
- **GitHub Actions** (for cloud automation)

---

## 🎯 **SUCCESS CRITERIA**

The system is complete when it can:

1. ✅ Automatically fetch trends from 10+ sources
2. ✅ Validate trends on Instagram + YouTube
3. ✅ Generate 300+ ranked hashtags every run
4. ✅ Produce niche-specific hashtag sets
5. ✅ Export clean CSV + JSON outputs
6. ✅ Run end-to-end without manual intervention
7. ✅ Handle API failures gracefully
8. ✅ Respect all platform rate limits and ToS

---

## 🚀 **START BUILDING**

Your task: Implement this entire pipeline as described. Use clean, production-ready code. Make it modular so each component can be tested and updated independently.

**Begin with Stage 1 (collectors) and work sequentially through all stages.**