declare module 'google-trends-api' {
  interface DailyTrendsOptions {
    geo?: string;
  }

  interface GoogleTrendsApi {
    dailyTrends(options: DailyTrendsOptions): Promise<string>;
    autoComplete(keyword: string): Promise<string>;
    interestOverTime(options: any): Promise<string>;
    interestByRegion(options: any): Promise<string>;
    realTimeTrends(options: any): Promise<string>;
    relatedQueries(options: any): Promise<string>;
    relatedTopics(options: any): Promise<string>;
  }

  const googleTrends: GoogleTrendsApi;
  export default googleTrends;
}

