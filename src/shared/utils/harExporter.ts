import type { CapturedNetworkLog } from '../types/module';

export function buildHarArchive(logs: CapturedNetworkLog[], pageUrl = 'about:blank'): string {
  const entries = logs.map((log) => {
    const headers = Object.entries(log.requestHeaders ?? {}).map(([name, value]) => ({
      name,
      value
    }));
    return {
      startedDateTime: new Date(log.timestamp).toISOString(),
      time: log.durationMs,
      request: {
        method: log.method,
        url: log.url,
        httpVersion: 'HTTP/1.1',
        cookies: [],
        headers,
        queryString: [],
        headersSize: -1,
        bodySize: log.requestBodySnippet ? log.requestBodySnippet.length : 0,
        ...(log.requestBodySnippet
          ? { postData: { mimeType: 'application/json', text: log.requestBodySnippet } }
          : {})
      },
      response: {
        status: log.status,
        statusText: String(log.status),
        httpVersion: 'HTTP/1.1',
        cookies: [],
        headers: [],
        content: {
          size: log.responseSnippet ? log.responseSnippet.length : 0,
          mimeType: 'application/json',
          text: log.responseSnippet || ''
        },
        redirectURL: '',
        headersSize: -1,
        bodySize: log.responseSnippet ? log.responseSnippet.length : 0
      },
      cache: {},
      timings: {
        send: 0,
        wait: log.durationMs,
        receive: 0
      },
      comment: log.mocked ? 'Mocked/Intercepted by SQA Hub' : undefined
    };
  });

  return JSON.stringify(
    {
      log: {
        version: '1.2',
        creator: { name: 'SQA Hub', version: '1.0.0' },
        pages: [
          {
            startedDateTime: new Date().toISOString(),
            id: 'page_1',
            title: pageUrl,
            pageTimings: {}
          }
        ],
        entries
      }
    },
    null,
    2
  );
}
