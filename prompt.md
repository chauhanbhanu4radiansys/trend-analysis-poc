# Instagram Trend Pipeline Builder — Coding Assistant Brief

## 🎯 Mission

Build an automated pipeline that discovers high-potential Instagram hashtags from legal data sources, scores them programmatically, and uses GPT-4o-mini to filter and optimize the final list.

**Critical Rule**: GPT-4o-mini must NEVER invent trends. It only filters, cleans, and ranks hashtags that were programmatically discovered.

---

## 📁 Project Structure

```
/ (root directory)
├── src/
│   ├── dto/
│   │   ├── trend-candidate.dto.ts
│   │   ├── scored-candidate.dto.ts
│   │   ├── llm-input.dto.ts
│   │   └── llm-output.dto.ts
│   ├── services/
│   │   ├── collectors/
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
│   └── index.ts
├── output/
│   └── (generated JSON files go here)
├── .env
├── .env.example
├── package.json
├── tsconfig.json
└── README.md
```

---

## 🔄 Pipeline Flow

```
Step 1: Data Collection (Parallel)
   ├─ TikTok Trends API → Raw hashtags + view counts + growth rates
   ├─ Google Trends API → Rising keywords + breakout scores
   └─ YouTube Data API → Trending video tags + titles

Step 2: Normalization
   └─ Merge all sources → Deduplicate → Clean text → Convert to hashtag format

Step 3: Programmatic Scoring
   └─ Calculate weighted score for each hashtag using:
      - TikTok metrics (views, growth rate)
      - Google breakout score
      - YouTube frequency
      - Recency boost
   └─ Sort by score → Take top 300 candidates

Step 4: GPT-4o-mini Refinement (NO HALLUCINATION ZONE)
   └─ Input: Top 300 programmatically discovered hashtags
   └─ GPT's job:
      - Remove spam/NSFW/banned hashtags
      - Cluster similar hashtags
      - Rank by Instagram aesthetic fit
      - Assess competition level
   └─ Output: 50-100 refined, Instagram-ready hashtags

Step 5: JSON Output
   └─ Save results to output/trends-{timestamp}.json
```

---

## 📦 Required Dependencies

```json
{
  "dependencies": {
    "openai": "^4.20.0",
    "axios": "^1.6.0",
    "googleapis": "^130.0.0",
    "google-trends-api": "^5.1.0",
    "dotenv": "^16.3.0",
    "express": "^4.18.2"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "@types/express": "^4.17.21",
    "typescript": "^5.0.0",
    "ts-node": "^10.9.0"
  }
}
```

---

## 🏗️ Architecture Pattern: DTO-Service-Controller

### DTOs (Data Transfer Objects)
Purpose: Define type-safe data structures for each pipeline stage

**trend-candidate.dto.ts**
- Should represent raw trend data from a single source
- Fields: text, normalized, hashtagForm, source (enum), rawSignals, timestamp
- rawSignals should contain: tiktokViews?, tiktokGrowthRate?, googleBreakoutScore?, youtubeFrequency?

**scored-candidate.dto.ts**
- Represents a hashtag with a calculated score
- Fields: hashtag, score (0-1), components (breakdown of score), sources[], metadata

**llm-input.dto.ts**
- The exact structure sent to GPT-4o-mini
- Must include: task description, candidates array, preferences, maxOutput limit
- Each candidate: hashtag, score, sources, relevant metadata

**llm-output.dto.ts**
- Expected structure from GPT-4o-mini response
- Should include: accepted[], removed[], clusters{}
- Each accepted hashtag: hashtag, cluster, finalRank, instagramReady, competitionEstimate, reason

### Services Layer
Purpose: Business logic isolated from controllers

**Collector Services** (TikTok, Google Trends, YouTube)
- Each service fetches data from one API
- Returns array of TrendCandidateDto
- Must handle errors gracefully (return empty array if API fails)
- Should use retry logic with exponential backoff
- Transform API responses to our DTO format

**NormalizerService**
- Takes array of TrendCandidateDto from all sources
- Deduplicates based on normalized text
- Merges signals when duplicates found (take max values)
- Returns deduplicated array

**ScorerService**
- Receives normalized candidates
- Calculates score for each using configurable weights
- Score components: tiktokViews, tiktokGrowth, googleBreakout, youtubeFrequency, recencyBoost
- Each component normalized to 0-1 range
- Final score = weighted sum of components
- Returns sorted array (highest score first)

**OpenAIService**
- Uses OpenAI SDK with gpt-4o-mini model
- Takes top N scored candidates as input
- Sends carefully crafted prompt with STRICT rules:
  * "Do NOT generate new hashtags"
  * "Only filter, cluster, and rerank provided candidates"
  * "Return JSON matching exact schema"
- Validates output to ensure no hallucinated hashtags
- Validation logic: Check that every returned hashtag exists in input list
- If GPT invents hashtags, remove them and log warning

**PipelineService** (Orchestrator)
- Coordinates the entire flow
- Calls collectors in parallel (Promise.all)
- Passes data through each stage sequentially
- Handles errors at each stage
- Builds final result object with metadata
- Writes JSON output file

### Controllers Layer
Purpose: HTTP API entry points

**PipelineController**
- POST /api/pipeline/run endpoint
- Accepts optional "niche" parameter in request body
- Calls PipelineService.execute()
- Returns JSON response with results or error

---

## ⚙️ Configuration (config.ts)

Load from environment variables:
- API keys: TIKTOK_API_KEY, YOUTUBE_API_KEY, OPENAI_API_KEY
- Scoring weights (with defaults):
  * tiktokViews: 0.25
  * tiktokGrowth: 0.30
  * googleBreakout: 0.20
  * youtubeFrequency: 0.15
  * recency: 0.10
- topCandidates: 300 (how many to send to GPT)
- OpenAI config:
  * model: "gpt-4o-mini"
  * maxTokens: 4000
  * temperature: 0.3
  * outputLimit: 100 (max final hashtags)

---

## 🔌 API Integration Guidelines

### TikTok Trends
- **Option 1**: Use TikTok Business API (if available)
- **Option 2**: Research public trend endpoints (document which you use)
- **Fallback**: Mock data for development if no API access
- Extract: hashtag name, view count, growth rate
- Handle rate limits and auth errors

### Google Trends
- Use `google-trends-api` npm package
- Method: `dailyTrends()` for recent trends
- Extract: query text, traffic level (convert to breakout score)
- Geographic filter: US by default (configurable)

### YouTube Data API
- Use `googleapis` package
- Endpoint: videos.list with chart='mostPopular'
- Extract tags from trending videos
- Aggregate tag frequency across results
- Requires API key from Google Cloud Console

---

## 🤖 GPT-4o-mini Integration Requirements

### Prompt Structure
```
SYSTEM CONTEXT:
- You are a hashtag optimization specialist
- Your job is ONLY to refine the provided list
- You cannot generate new hashtags

STRICT RULES:
1. Do NOT invent new hashtags
2. Only remove, cluster, or rerank existing candidates
3. Return valid JSON matching the schema

INPUT:
{JSON with candidates array}

TASKS:
1. Remove: spam, banned terms, NSFW, low-quality
2. Cluster: Group similar hashtags by theme
3. Assess: Instagram appropriateness and niche fit
4. Rank: By aesthetic appeal and engagement potential

REQUIRED OUTPUT SCHEMA:
{Exact JSON structure expected}
```

### Validation Logic
After receiving GPT response:
1. Parse JSON (handle parse errors)
2. Extract all input hashtags into a Set (lowercase for comparison)
3. Filter accepted hashtags: keep only if exists in input Set
4. Filter removed hashtags: keep only if exists in input Set
5. Filter clusters: remove any invented hashtags from cluster arrays
6. Log warnings for any invented hashtags found
7. Return validated LlmOutputDto

---

## 📤 Output Format

**output/trends-{timestamp}.json**
```json
{
  "metadata": {
    "timestamp": "ISO 8601 string",
    "totalCandidates": "number from all sources",
    "normalizedCandidates": "after dedup",
    "scoredCandidates": "top N sent to GPT",
    "finalHashtags": "count of accepted hashtags",
    "processingTimeMs": "total pipeline duration",
    "niche": "string or null"
  },
  "hashtags": [
    {
      "hashtag": "#example",
      "cluster": "category name",
      "finalRank": 1,
      "instagramReady": true,
      "competitionEstimate": "low|medium|high",
      "reason": "explanation from GPT"
    }
  ],
  "clusters": {
    "cluster_name": ["#hashtag1", "#hashtag2"]
  }
}
```

---

## 🚀 Entry Point (index.ts)

### Mode 1: API Server
- Initialize Express app
- Register POST /api/pipeline/run endpoint
- Register GET /api/health endpoint
- Listen on configured port
- Log server ready message

### Mode 2: CLI Execution
- Check for `--run-now` CLI argument
- If present, execute pipeline immediately
- Exit process after completion

### Usage Examples:
```bash
# API mode
npm run dev
curl -X POST http://localhost:3000/api/pipeline/run

# CLI mode
npm run dev -- --run-now

# CLI with niche
npm run dev -- --run-now --niche=beauty
```

---

## 🛡️ Error Handling Strategy

### At Collector Level:
- Try-catch around each API call
- Log error details
- Return empty array on failure
- Don't crash entire pipeline if one source fails

### At Service Level:
- Validate inputs before processing
- Handle edge cases (empty arrays, null values)
- Provide meaningful error messages

### At Pipeline Level:
- Wrap entire execution in try-catch
- Log each stage's success/failure
- If pipeline fails, log error and throw
- Return structured error response in API mode

### Retry Logic:
- Create utility for exponential backoff
- Retry failed API calls 3 times max
- Delay formula: `delayMs * 2^(attempt-1)`
- Log each retry attempt

---

## 📝 TypeScript Configuration

Enable:
- strict mode
- experimentalDecorators
- emitDecoratorMetadata
- esModuleInterop

Target: ES2022
Module: commonjs
OutDir: ./dist
RootDir: ./src

---

## 🎯 Success Criteria

Your implementation is complete when:

✅ Pipeline runs end-to-end without errors
✅ Collects data from all 3 sources (or fails gracefully)
✅ Produces JSON output in output/ directory
✅ GPT-4o-mini validation catches any hallucinated hashtags
✅ Final output contains 50-100 Instagram-ready hashtags
✅ Code follows DTO-Service-Controller pattern
✅ All services are typed with proper DTOs
✅ Can run as both API server and CLI script
✅ Error handling prevents crashes from API failures

---

## ⚠️ Critical Constraints

**DO NOT:**
- Scrape Instagram directly
- Let GPT generate new trends from imagination
- Hardcode API keys in source code
- Skip error handling to "move faster"
- Create database tables (use JSON files)
- Write test files (focus on working code)

**DO:**
- Use environment variables for all secrets
- Validate GPT output against input list
- Handle API failures gracefully
- Log important events and errors
- Follow the exact directory structure specified
- Use OpenAI SDK with gpt-4o-mini model

---

## 🏁 Getting Started

The coding assistant should:

1. Create the directory structure
2. Set up package.json with dependencies
3. Configure TypeScript (tsconfig.json)
4. Create .env.example with required variables
5. Implement DTOs with proper TypeScript interfaces
6. Build collector services (start with Google Trends - simplest)
7. Implement normalizer and scorer services
8. Integrate OpenAI service with validation
9. Create pipeline orchestrator
10. Add controller and Express setup
11. Test end-to-end with: `npm run dev -- --run-now`

---

## 💡 Implementation Tips

### For API Keys:
- TikTok: May need Business API approval (document workaround if needed)
- YouTube: Free tier available at Google Cloud Console
- OpenAI: Get from platform.openai.com

### For Scoring:
- Normalize each metric to 0-1 range before applying weights
- Use min-max normalization: `(value - min) / (max - min)`
- Recency boost decays linearly over 1 week

### For OpenAI:
- Use structured output if possible
- Set response_format to JSON mode
- Always validate output structure
- Log token usage for monitoring costs

### For Production:
- Add rate limiting to API endpoints
- Consider caching API responses
- Schedule with cron for daily updates
- Monitor output file sizes

---

## 📚 Example Flow (Pseudocode)

```typescript
// In pipeline.service.ts execute()

async execute(niche?: string) {
  // Stage 1: Collect
  const [tiktok, google, youtube] = await Promise.all([
    tiktokService.fetchTrends(),
    googleTrendsService.fetchTrends(),
    youtubeService.fetchTrends()
  ])
  const raw = [...tiktok, ...google, ...youtube]
  
  // Stage 2: Normalize
  const normalized = normalizerService.normalize(raw)
  
  // Stage 3: Score
  const scored = scorerService.scoreCandidates(normalized)
  const top300 = scored.slice(0, 300)
  
  // Stage 4: LLM Refine
  const refined = await openaiService.refineHashtags(top300, niche)
  
  // Stage 5: Output
  const result = buildFinalResult(refined, metadata)
  saveToFile(result)
  return result
}
```

---

## 🎓 Key Learnings for the Coding Assistant

1. **Type Safety**: Every data transformation should go through a DTO
2. **Separation of Concerns**: Collectors don't score, scorers don't validate
3. **Error Resilience**: One API failure shouldn't kill the entire pipeline
4. **LLM Validation**: Trust but verify - always validate GPT output
5. **Configuration**: Make weights and thresholds configurable, not hardcoded
6. **Logging**: Console.log key events for debugging and monitoring