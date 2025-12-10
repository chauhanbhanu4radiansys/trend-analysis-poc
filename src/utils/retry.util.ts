export interface RetryOptions {
    maxRetries?: number;
    delayMs?: number;
    backoffMultiplier?: number;
    onRetry?: (error: Error, attempt: number) => void;
}

export async function retry<T>(
    fn: () => Promise<T>,
    options: RetryOptions = {}
): Promise<T> {
    const {
        maxRetries = 3,
        delayMs = 1000,
        backoffMultiplier = 2,
        onRetry
    } = options;

    let lastError: Error;
    let delay = delayMs;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await fn();
        } catch (error) {
            lastError = error instanceof Error ? error : new Error(String(error));

            if (attempt < maxRetries) {
                if (onRetry) {
                    onRetry(lastError, attempt + 1);
                }
                await new Promise(resolve => setTimeout(resolve, delay));
                delay *= backoffMultiplier;
            }
        }
    }

    throw lastError!;
}
