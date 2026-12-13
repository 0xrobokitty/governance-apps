/** Cleanup must not delay an error or replace it with a cancellation failure. */
export function cancelBody(body: { cancel(reason?: unknown): Promise<unknown> } | null, reason?: unknown) {
  try { void body?.cancel(reason).catch(() => undefined); } catch { /* Best effort. */ }
}

export type FeedRequestContext = {
  deadlineAt: number;
  signal: AbortSignal;
};

export type FeedTransportPolicy = {
  createPayloadTooLargeError: () => Error;
  createTimeoutError: () => Error;
  fetchOptions?: Omit<RequestInit, "signal">;
  maximumPayloadBytes: number;
  fatalUtf8?: boolean;
  payloadTooLargeCancelReason: string;
  requestTimeoutMs: number;
  timeoutCancelReason: string;
};

/**
 * Gives the upstream fetch and its response body one shared elapsed-time
 * budget. The explicit race also bounds mocked or non-compliant fetch
 * implementations that do not settle when their AbortSignal fires.
 */
export async function withFeedRequest<T>(
  url: string,
  policy: FeedTransportPolicy,
  handleResponse: (
    response: Response,
    context: FeedRequestContext
  ) => Promise<T>,
  fetcher: (url: string, init: RequestInit) => Promise<Response> = fetch,
  signal?: AbortSignal
): Promise<T> {
  signal?.throwIfAborted();
  const abortController = new AbortController();
  const deadlineAt = Date.now() + policy.requestTimeoutMs;
  const timeoutError = policy.createTimeoutError();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let abortRequest: (() => void) | undefined;

  const deadline = new Promise<never>((_resolve, reject) => {
    const stop = (reason: unknown) => {
      abortController.abort(reason);
      reject(reason);
    };
    abortRequest = () => stop(signal!.reason);
    signal?.addEventListener("abort", abortRequest, { once: true });
    timeout = setTimeout(() => stop(timeoutError), policy.requestTimeoutMs);
  });

  try {
    const response = await Promise.race([
      fetcher(url, {
        // Same-origin API calls need the browser's Access session on beta hosts.
        // Never follow a feed redirect or send cookies to a third party.
        redirect: "manual",
        credentials: typeof window === "undefined" ? "omit" : "same-origin",
        ...policy.fetchOptions,
        signal: abortController.signal,
      }).then((response) => {
        // A non-compliant fetch can resolve after cancellation. Do not retain its body.
        if (abortController.signal.aborted) {
          cancelBody(response.body);
          throw abortController.signal.reason;
        }
        return response;
      }),
      deadline,
    ]);

    return await Promise.race([
      handleResponse(response, {
        deadlineAt,
        signal: abortController.signal,
      }),
      deadline,
    ]);
  } finally {
    if (timeout !== undefined) {
      clearTimeout(timeout);
    }
    if (abortRequest) signal?.removeEventListener("abort", abortRequest);
  }
}

export async function readBoundedJson(
  response: Response,
  context: FeedRequestContext,
  policy: FeedTransportPolicy
): Promise<unknown> {
  const contentLength = response.headers.get("content-length");
  if (contentLength !== null) {
    const declaredBytes = Number(contentLength);
    if (
      Number.isFinite(declaredBytes) &&
      declaredBytes > policy.maximumPayloadBytes
    ) {
      cancelBody(response.body);
      throw policy.createPayloadTooLargeError();
    }
  }

  if (!response.body) {
    return JSON.parse("") as unknown;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let payloadBytes = 0;
  const cancelReader = () => {
    cancelBody(reader, context.signal.reason ?? policy.timeoutCancelReason);
  };
  context.signal.addEventListener("abort", cancelReader, { once: true });

  try {
    while (true) {
      if (Date.now() >= context.deadlineAt || context.signal.aborted) {
        cancelReader();
        throw policy.createTimeoutError();
      }

      const { done, value } = await readBeforeDeadline(
        reader,
        context.deadlineAt,
        policy
      );
      if (done) break;
      payloadBytes += value.byteLength;
      if (payloadBytes > policy.maximumPayloadBytes) {
        cancelBody(reader, policy.payloadTooLargeCancelReason);
        throw policy.createPayloadTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    context.signal.removeEventListener("abort", cancelReader);
    try {
      reader.releaseLock();
    } catch {
      // A late, non-compliant stream may still have a pending read.
    }
  }

  const payload = new Uint8Array(payloadBytes);
  let offset = 0;
  for (const chunk of chunks) {
    payload.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return JSON.parse(new TextDecoder("utf-8", { fatal: policy.fatalUtf8 ?? false }).decode(payload)) as unknown;
}

async function readBeforeDeadline(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  deadlineAt: number,
  policy: FeedTransportPolicy
): Promise<ReadableStreamReadResult<Uint8Array>> {
  const remainingMs = deadlineAt - Date.now();
  if (remainingMs <= 0) {
    cancelBody(reader, policy.timeoutCancelReason);
    throw policy.createTimeoutError();
  }

  let timeout: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timeout = setTimeout(() => {
      cancelBody(reader, policy.timeoutCancelReason);
      reject(policy.createTimeoutError());
    }, remainingMs);
  });

  try {
    return await Promise.race([reader.read(), deadline]);
  } finally {
    if (timeout !== undefined) {
      clearTimeout(timeout);
    }
  }
}
