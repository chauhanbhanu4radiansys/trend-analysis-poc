# Quick Start Guide

## 🚀 Get Running in 5 Minutes

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Get Your API Keys

#### OpenAI (Required)
1. Visit https://platform.openai.com
2. Create account/login
3. Go to API Keys → Create new secret key
4. Copy key (starts with `sk-`)

#### YouTube (Required)
1. Visit https://console.cloud.google.com
2. Create/select project
3. Enable "YouTube Data API v3"
4. Create API Key in Credentials
5. Copy the key

**Quota Note**: Each pipeline run consumes ~1 unit from your daily quota. Free tier includes 10,000 units/day, so you can run ~10,000 times per day for free. Monitor usage in Google Cloud Console.

#### TikTok (Optional)
- Leave empty for mock data, or
- Apply at https://developers.tiktok.com (requires approval)

### Step 3: Configure Environment
```bash
# Copy the example file
cp .env.example .env

# Edit .env and add your keys:
# OPENAI_API_KEY=sk-your-key-here
# YOUTUBE_API_KEY=your-youtube-key-here
```

### Step 4: Run the Pipeline

**Option A: CLI Mode (Recommended for first run)**
```bash
npm run dev -- --run-now
```

**Option B: API Server Mode**
```bash
# Start server
npm run dev

# In another terminal, trigger pipeline
curl -X POST http://localhost:3000/api/pipeline/run
```

### Step 5: Check Results
Results are saved to `output/trends-{timestamp}.json`

## 🔍 Verify Installation

Check that everything works:
```bash
# Health check (if running as API)
curl http://localhost:3000/api/health

# Should return: {"status":"healthy","timestamp":"..."}
```

## ⚠️ Common Issues

**"OPENAI_API_KEY not set"**
- Make sure `.env` file exists in project root
- Check that key starts with `sk-`

**"YouTube API error"**
- Verify API key is correct
- Ensure YouTube Data API v3 is enabled
- Check quota limits in Google Cloud Console

**"No candidates collected"**
- Check internet connection
- Review console logs for specific errors
- Verify at least one API key is set correctly

## 📚 Next Steps

- Read full [README.md](README.md) for detailed documentation
- Customize scoring weights in `.env`
- Add niche filtering: `npm run dev -- --run-now --niche=beauty`

