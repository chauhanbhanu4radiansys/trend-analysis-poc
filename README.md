# Instagram Trend Analysis Pipeline

An automated pipeline that discovers high-potential Instagram hashtags from legal data sources (TikTok, Google Trends, YouTube), scores them programmatically, and uses GPT-4o-mini to filter and optimize the final list.

## 🎯 Features

- **Multi-source data collection**: Aggregates trends from TikTok, Google Trends, and YouTube
- **Programmatic scoring**: Weighted scoring algorithm based on multiple signals
- **AI-powered refinement**: GPT-4o-mini filters, clusters, and ranks hashtags
- **Hallucination prevention**: Strict validation ensures GPT never invents new hashtags
- **Dual execution modes**: Run as API server or CLI script
- **Error resilience**: Graceful handling of API failures

## 📋 Prerequisites

- Node.js 18+ and npm
- TypeScript 5.0+
- API keys for:
  - OpenAI (required)
  - YouTube Data API (required)
  - TikTok API (optional - uses mock data if not provided)

## 🔑 Required Secrets & API Keys

### 1. OpenAI API Key (Required)

**Why needed**: Used by GPT-4o-mini to refine and optimize hashtags.

**How to get**:
1. Go to [platform.openai.com](https://platform.openai.com)
2. Sign up or log in
3. Navigate to API Keys section
4. Create a new secret key
5. Copy the key (starts with `sk-`)

**Environment variable**: `OPENAI_API_KEY`

**Cost**: Pay-as-you-go. GPT-4o-mini is cost-effective (~$0.15 per 1M input tokens, ~$0.60 per 1M output tokens)

---

### 2. YouTube Data API Key (Required)

**Why needed**: Fetches trending video tags and titles from YouTube.

**How to get**:
1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create a new project (or select existing)
3. Enable "YouTube Data API v3"
4. Go to "Credentials" → "Create Credentials" → "API Key"
5. Copy the API key
6. (Optional) Restrict the key to YouTube Data API v3 for security

**Environment variable**: `YOUTUBE_API_KEY`

**Cost**: Free tier includes 10,000 units/day (1 search = 100 units, 1 video list = 1 unit)

**Quota Consumption**: 
- Each pipeline run makes **1 API call** to fetch trending videos (~1 unit)
- You can run the pipeline **~10,000 times per day** for free
- Quota resets daily at midnight Pacific Time
- Monitor usage: Google Cloud Console → APIs & Services → Dashboard
- If you exceed quota, the pipeline will fail gracefully and continue with other data sources

---

### 3. TikTok API Key (Optional)

**Why needed**: Fetches trending hashtags and metrics from TikTok.

**How to get**:
- **Option 1**: TikTok Business API (requires business account approval)
  - Apply at [developers.tiktok.com](https://developers.tiktok.com)
  - May take several days for approval
- **Option 2**: Leave empty - the pipeline will use mock data for development

**Environment variable**: `TIKTOK_API_KEY`

**Note**: If not provided, the pipeline uses realistic mock data for testing.

---

## 🚀 Installation

1. **Clone the repository** (if applicable) or navigate to the project directory:
   ```bash
   cd trend-analysis-poc
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Set up environment variables**:
   Create a `.env` file in the root directory:
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env` and add your API keys:
   ```env
   OPENAI_API_KEY=sk-your-openai-key-here
   YOUTUBE_API_KEY=your-youtube-api-key-here
   TIKTOK_API_KEY=your-tiktok-key-here-or-leave-empty
   ```

4. **Build the project** (optional - TypeScript will compile on-the-fly with ts-node):
   ```bash
   npm run build
   ```

## 🏃 Running the Project

### Mode 1: API Server

Start the Express server:

```bash
npm run dev
```

The server will start on `http://localhost:3000` (or the port specified in `PORT` env variable).

**Available endpoints**:
- `GET /api/health` - Health check
- `POST /api/pipeline/run` - Execute the pipeline

**Example API call**:
```bash
# Run pipeline
curl -X POST http://localhost:3000/api/pipeline/run \
  -H "Content-Type: application/json" \
  -d '{"niche": "beauty"}'

# Health check
curl http://localhost:3000/api/health
```

---

### Mode 2: CLI Execution

Run the pipeline directly from the command line:

```bash
# Run immediately
npm run dev -- --run-now

# Run with niche filter
npm run dev -- --run-now --niche=beauty

# Run with fitness niche
npm run dev -- --run-now --niche=fitness
```

The pipeline will execute and save results to `output/trends-{timestamp}.json`.

---

## 📁 Project Structure

```
trend-analysis-poc/
├── src/
│   ├── dto/                    # Data Transfer Objects
│   │   ├── trend-candidate.dto.ts
│   │   ├── scored-candidate.dto.ts
│   │   ├── llm-input.dto.ts
│   │   └── llm-output.dto.ts
│   ├── services/
│   │   ├── collectors/          # Data collection services
│   │   │   ├── tiktok.service.ts
│   │   │   ├── google-trends.service.ts
│   │   │   └── youtube.service.ts
│   │   ├── normalizer.service.ts
│   │   ├── scorer.service.ts
│   │   ├── openai.service.ts
│   │   └── pipeline.service.ts
│   ├── controllers/
│   │   └── pipeline.controller.ts
│   ├── utils/
│   │   └── retry.util.ts
│   ├── config.ts
│   └── index.ts                # Entry point
├── output/                      # Generated JSON files
├── .env                        # Your API keys (gitignored)
├── .env.example                # Template for environment variables
├── package.json
├── tsconfig.json
└── README.md
```

## ⚙️ Configuration

All configuration is done via environment variables in `.env`:

### API Keys (Required)
- `OPENAI_API_KEY` - OpenAI API key
- `YOUTUBE_API_KEY` - YouTube Data API key
- `TIKTOK_API_KEY` - TikTok API key (optional)

### Server Configuration
- `PORT` - Server port (default: 3000)

### Scoring Weights (Optional - defaults provided)
- `SCORING_WEIGHT_TIKTOK_VIEWS` - Weight for TikTok views (default: 0.25)
- `SCORING_WEIGHT_TIKTOK_GROWTH` - Weight for TikTok growth rate (default: 0.30)
- `SCORING_WEIGHT_GOOGLE_BREAKOUT` - Weight for Google breakout score (default: 0.20)
- `SCORING_WEIGHT_YOUTUBE_FREQUENCY` - Weight for YouTube frequency (default: 0.15)
- `SCORING_WEIGHT_RECENCY` - Weight for recency boost (default: 0.10)

### Pipeline Configuration (Optional - defaults provided)
- `TOP_CANDIDATES` - Number of candidates to send to GPT (default: 300)
- `OPENAI_MODEL` - OpenAI model to use (default: gpt-4o-mini)
- `OPENAI_MAX_TOKENS` - Max tokens for GPT response (default: 4000)
- `OPENAI_TEMPERATURE` - GPT temperature (default: 0.3)
- `OPENAI_OUTPUT_LIMIT` - Max final hashtags (default: 100)

### Google Trends Configuration (Optional)
- `GOOGLE_TRENDS_GEO` - Geographic region (default: US)

**Note**: The `google-trends-api` npm package may return 404 errors as Google has changed their API endpoints. The pipeline will gracefully handle this and continue with other data sources (YouTube, TikTok). If Google Trends fails, you'll still get results from other sources.

## 📊 Pipeline Flow

1. **Data Collection** (Parallel)
   - TikTok Trends API → Raw hashtags + view counts + growth rates
   - Google Trends API → Rising keywords + breakout scores
   - YouTube Data API → Trending video tags + titles

2. **Normalization**
   - Merge all sources → Deduplicate → Clean text → Convert to hashtag format

3. **Programmatic Scoring**
   - Calculate weighted score using multiple signals
   - Sort by score → Take top 300 candidates

4. **GPT-4o-mini Refinement**
   - Remove spam/NSFW/banned hashtags
   - Cluster similar hashtags
   - Rank by Instagram aesthetic fit
   - Assess competition level

5. **JSON Output**
   - Save results to `output/trends-{timestamp}.json`

## 📤 Output Format

Results are saved to `output/trends-{timestamp}.json`:

```json
{
  "metadata": {
    "timestamp": "2024-01-15T10:30:00.000Z",
    "totalCandidates": 150,
    "normalizedCandidates": 120,
    "scoredCandidates": 300,
    "finalHashtags": 75,
    "processingTimeMs": 45000,
    "niche": "beauty"
  },
  "hashtags": [
    {
      "hashtag": "#beautytips",
      "cluster": "beauty",
      "finalRank": 1,
      "instagramReady": true,
      "competitionEstimate": "medium",
      "reason": "High engagement potential, appropriate for Instagram"
    }
  ],
  "clusters": {
    "beauty": ["#beautytips", "#makeup", "#skincare"],
    "fitness": ["#workout", "#fitness", "#gym"]
  }
}
```

## 🛡️ Error Handling

- **API Failures**: Individual API failures don't crash the pipeline. The service returns empty arrays and continues.
- **Retry Logic**: Failed API calls are retried up to 3 times with exponential backoff.
- **GPT Validation**: All GPT outputs are validated to ensure no hallucinated hashtags.
- **Graceful Degradation**: Pipeline works even if one or more data sources fail.

## 🔍 Troubleshooting

### "OPENAI_API_KEY not set"
- Ensure `.env` file exists and contains `OPENAI_API_KEY=sk-...`
- Check that the key starts with `sk-`

### "YouTube API error"
- Verify your YouTube API key is correct
- Check that YouTube Data API v3 is enabled in Google Cloud Console
- Ensure you haven't exceeded the free tier quota

### "No candidates collected"
- Check your internet connection
- Verify API keys are correct
- Check console logs for specific error messages

### "GPT invented hashtags"
- The validation system automatically removes invented hashtags
- Check console logs for warnings
- This is expected behavior - the system prevents hallucinations

## 📝 Development

### Build TypeScript
```bash
npm run build
```

### Run compiled JavaScript
```bash
npm start
```

### Clean build artifacts
```bash
npm run clean
```

## 💰 API Costs & Quota Usage

### Per Pipeline Run Consumption:

**YouTube Data API**:
- **Cost**: FREE (within quota)
- **Quota consumed**: ~1 unit per run
- **Daily limit**: 10,000 units (free tier)
- **Practical limit**: ~10,000 runs/day
- **Resets**: Daily at midnight Pacific Time

**OpenAI API**:
- **Cost**: Pay-as-you-go
- **Model**: GPT-4o-mini (~$0.15 per 1M input tokens, ~$0.60 per 1M output tokens)
- **Typical cost per run**: ~$0.01-0.05 (depends on candidate count)
- **No daily quota limit** (billed per usage)

**TikTok API**:
- **Cost**: Varies by plan (if using real API)
- **Mock data**: FREE (no quota consumed)

### Best Practices:
- ✅ Monitor YouTube quota in Google Cloud Console
- ✅ Cache results if running frequently (results saved to `output/` directory)
- ✅ Run during off-peak hours if hitting quota limits
- ✅ Use mock TikTok data for development/testing
- ✅ Monitor OpenAI costs in OpenAI dashboard

### Example Monthly Costs (100 runs/day):
- YouTube: **$0** (within free tier)
- OpenAI: **~$30-150** (depends on token usage)
- TikTok: **$0** (using mock data)
- **Total**: ~$30-150/month

## ⚠️ Important Notes

- **Never commit `.env` file** - It contains sensitive API keys
- **GPT-4o-mini never invents trends** - It only filters and refines provided candidates
- **Mock data is used** for TikTok if API key is not provided
- **Rate limits apply** - Be mindful of API quotas
- **Costs**: OpenAI API usage incurs costs based on token usage

## 📚 API Documentation

### POST /api/pipeline/run

Execute the trend analysis pipeline.

**Request Body**:
```json
{
  "niche": "beauty"  // Optional: filter by niche
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "metadata": { ... },
    "hashtags": [ ... ],
    "clusters": { ... }
  }
}
```

## 🎓 Key Features

- ✅ Type-safe DTOs for all data transformations
- ✅ Separation of concerns (DTO-Service-Controller pattern)
- ✅ Error resilience (one API failure doesn't kill the pipeline)
- ✅ LLM validation (trust but verify GPT output)
- ✅ Configurable weights and thresholds
- ✅ Comprehensive logging for debugging

## 📄 License

MIT

