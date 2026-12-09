const DEFAULT_TIMEOUT_MS = 10_000;

type Fetch = typeof globalThis.fetch;

export interface TagPlusClientOptions {
  baseUrl: string;
  apiVersion: string;
  accessToken: string;
  fetch?: Fetch;
  timeoutMs?: number;
}

export interface TagPlusResponse<T> {
  status: number;
  data: T;
  paginationHeaders: Record<string, string>;
}

export class TagPlusHttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly headers?: Headers,
  ) {
    super(`TagPlus request failed with HTTP ${status}`);
    this.name = "TagPlusHttpError";
  }
}

export class TagPlusTimeoutError extends Error {
  constructor() {
    super("TagPlus request timed out");
    this.name = "TagPlusTimeoutError";
  }
}

export class TagPlusInvalidResponseError extends Error {
  constructor() {
    super("TagPlus returned an invalid JSON response");
    this.name = "TagPlusInvalidResponseError";
  }
}

export class TagPlusNetworkError extends Error {
  constructor() {
    super("TagPlus request failed due to a network error");
    this.name = "TagPlusNetworkError";
  }
}

export interface TagPlusRequestOptions {
  headers?: Record<string, string>;
}

export interface TagPlusClient {
  get<T = unknown>(
    path: string,
    options?: TagPlusRequestOptions,
  ): Promise<TagPlusResponse<T>>;
}

export function createTagPlusClient(
  options: TagPlusClientOptions,
): TagPlusClient {
  const fetchImplementation = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const baseUrl = new URL(options.baseUrl);

  return {
    async get<T = unknown>(
      path: string,
      requestOptions?: TagPlusRequestOptions,
    ): Promise<TagPlusResponse<T>> {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      const url = new URL(path.replace(/^\/+/, ""), ensureTrailingSlash(baseUrl));

      try {
        const response = await fetchImplementation(url, {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${options.accessToken}`,
            "X-Api-Version": options.apiVersion,
            ...(requestOptions?.headers ?? {}),
          },
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new TagPlusHttpError(response.status, response.headers);
        }

        try {
          const data = (await response.json()) as T;
          return {
            status: response.status,
            data,
            paginationHeaders: extractPaginationHeaders(response.headers),
          };
        } catch {
          throw new TagPlusInvalidResponseError();
        }
      } catch (error: unknown) {
        if (controller.signal.aborted) {
          throw new TagPlusTimeoutError();
        }

        if (
          error instanceof TagPlusHttpError ||
          error instanceof TagPlusInvalidResponseError
        ) {
          throw error;
        }

        throw new TagPlusNetworkError();
      } finally {
        clearTimeout(timeout);
      }
    },
  };
}

const PAGINATION_HEADERS = [
  "link",
  "x-page",
  "x-per-page",
  "x-total",
  "x-total-count",
  "x-total-pages",
  "x-pagination-total",
] as const;

function extractPaginationHeaders(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  for (const name of PAGINATION_HEADERS) {
    const value = headers.get(name);
    if (value !== null) result[name] = value;
  }
  return result;
}

function ensureTrailingSlash(url: URL): URL {
  const normalized = new URL(url);
  if (!normalized.pathname.endsWith("/")) {
    normalized.pathname += "/";
  }
  return normalized;
}
