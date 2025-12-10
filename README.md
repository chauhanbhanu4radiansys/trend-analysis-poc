# Trend Analysis POC - Hashtag Recommendation Engine

A fully automated multi-platform trend harvesting and hashtag recommendation pipeline built with TypeScript.

## Overview

This system discovers real trending topics from multiple public data sources, validates them across Instagram and YouTube, and outputs ranked Instagram-ready hashtag lists. The system uses LLM only for aesthetic refinement of validated data - no hallucination of trends.

## Architecture

```
Raw Sources → Keyword Extraction → Normalization → Platform Validation → Scoring → Hashtag Generation → LLM Refinement → Final Output
```

## Features

- **Multi-Source Trend Collection**: Google Trends, Google News, Reddit, Wikipedia, Nitter, and bonus sources (NYTimes, BBC, TechCrunch)
- **Platform Validation**: Instagram Graph API and YouTube Shorts validation
- **Intelligent Scoring**: Combined scoring algorithm based on engagement, recency, and volume
- **Hashtag Generation**: Automatic hashtag variant generation with spam filtering
- **LLM Refinement**: GPT-4o-mini refinement for aesthetic improvement and clustering
- **Multiple Export Formats**: CSV, JSON, and metadata reports

## Installation

```bash
npm install
```

## Configuration

1. **Create `.env` file** (optional - only needed for OpenAI LLM refinement):

```bash
# Only OpenAI API key is required (for LLM refinement)
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL=gpt-4o-mini

# Server port (optional, defaults to 3000)
PORT=3000
```

**Note:** Instagram and YouTube API keys are NOT needed - the system uses public HTML scraping!

2. Configure sources in `config/sources.yaml` (optional)
3. Adjust scoring weights in `config/scoring_weights.yaml` (optional)

## Usage

### CLI Mode

Run the pipeline immediately:

```bash
npm run dev -- --run-now
```

Run with a specific niche:

```bash
npm run dev -- --run-now --niche="Finance"
```

### API Mode

Start the server:

```bash
npm run dev
```

Then make a POST request to run the pipeline:

```bash
curl -X POST http://localhost:3000/api/pipeline/run \
  -H "Content-Type: application/json" \
  -d '{"niche": "Technology"}'
```

### Build for Production

```bash
npm run build
npm start
```

## Output

The pipeline generates three types of output files in the `output/` directory:

1. **JSON Output** (`trends-{timestamp}.json`): Complete hashtag data with clusters and metadata
2. **CSV Output** (`trends-{timestamp}.csv`): Ranked hashtag list with scores
3. **Metadata Report** (`trends-{timestamp}.metadata.json`): Processing statistics

## Project Structure

```
src/
  collectors/          # Data source collectors
  validation/          # Platform validators (Instagram, YouTube)
  processing/          # Normalization, scoring, hashtag generation
  output/              # Export services
  dto/                 # Data transfer objects
  utils/               # Utilities (retry, logging, cache)
  config.ts            # Configuration loader
  index.ts             # Main entry point
  pipeline.service.ts  # Pipeline orchestrator

config/
  sources.yaml         # Data source configuration
  scoring_weights.yaml # Scoring algorithm weights
  stopwords.txt        # Stopword list
```

## Rate Limits

The system respects platform rate limits:
- Instagram: 50 requests/hour (public scraping)
- YouTube: 1,000 requests/day (public scraping)
- Caching: 1 hour TTL by default

## Legal Compliance

- ✅ All sources are public RSS/API endpoints
- ✅ No web scraping of private/logged-in content
- ✅ No violation of Terms of Service
- ✅ Proper attribution of data sources

## Development

```bash
# Install dependencies
npm install

# Run in development mode
npm run dev

# Build TypeScript
npm run build

# Run compiled code
npm start
```

## License

MIT
