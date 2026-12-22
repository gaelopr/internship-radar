export interface SandboxTestCase {
  id: string;
  label: string;
  expression: string;
  expectedJson: string;
}

export interface SandboxTestResult {
  id: string;
  label: string;
  passed: boolean;
  actualJson: string;
  expectedJson: string;
  error?: string;
}

/**
 * Executes JavaScript candidate code against deterministic test cases inside
 * an isolated Blob Web Worker with a hard timeout. Zero DOM/fetch/cookie access
 * and zero server execution.
 */
export function runJsCodeInSandbox(
  userCode: string,
  testCases: SandboxTestCase[],
  timeoutMs = 2000,
): Promise<{
  results: SandboxTestResult[];
  passedCount: number;
  totalCount: number;
  timedOut: boolean;
}> {
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined') {
    return Promise.resolve({
      results: testCases.map((tc) => ({
        id: tc.id,
        label: tc.label,
        passed: false,
        actualJson: 'null',
        expectedJson: tc.expectedJson,
        error: 'Web Worker no disponible en este navegador.',
      })),
      passedCount: 0,
      totalCount: testCases.length,
      timedOut: false,
    });
  }

  return new Promise((resolve) => {
    const casesLiteral = testCases
      .map(
        (tc) => `{
          id: ${JSON.stringify(tc.id)},
          label: ${JSON.stringify(tc.label)},
          expectedJson: ${JSON.stringify(tc.expectedJson)},
          run: function() { return (${tc.expression}); }
        }`,
      )
      .join(',\n');

    const safeCasesFallback = JSON.stringify(
      testCases.map((tc) => ({
        id: tc.id,
        label: tc.label,
        expectedJson: tc.expectedJson,
      })),
    );

    const workerScript = `
      (function(realPostMessage) {
        'use strict';
        self.onmessage = function() {
          var fetch = undefined;
          var XMLHttpRequest = undefined;
          var WebSocket = undefined;
          var EventSource = undefined;
          var importScripts = undefined;
          var __results = [];
          try {
            ${userCode}

            var __cases = [${casesLiteral}];
            for (var i = 0; i < __cases.length; i++) {
              var __tc = __cases[i];
              try {
                var __actualVal = __tc.run();
                var __actualJson = JSON.stringify(__actualVal);
                var __expectedJson = JSON.stringify(JSON.parse(__tc.expectedJson));
                __results.push({
                  id: __tc.id,
                  label: __tc.label,
                  passed: __actualJson === __expectedJson,
                  actualJson: __actualJson === undefined ? 'undefined' : __actualJson,
                  expectedJson: __expectedJson
                });
              } catch (__caseErr) {
                __results.push({
                  id: __tc.id,
                  label: __tc.label,
                  passed: false,
                  actualJson: 'error',
                  expectedJson: __tc.expectedJson,
                  error: __caseErr && __caseErr.message ? String(__caseErr.message) : 'Error de ejecución'
                });
              }
            }
          } catch (__runtimeErr) {
            var __fallback = ${safeCasesFallback};
            for (var j = 0; j < __fallback.length; j++) {
              __results.push({
                id: __fallback[j].id,
                label: __fallback[j].label,
                passed: false,
                actualJson: 'error',
                expectedJson: __fallback[j].expectedJson,
                error: __runtimeErr && __runtimeErr.message ? String(__runtimeErr.message) : 'Error de ejecución'
              });
            }
          }
          realPostMessage(__results);
        };
      })(function(results) {
        self.postMessage({ results: results });
      });
    `;

    const blob = new Blob([workerScript], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);

    let settled = false;
    const finish = (
      results: SandboxTestResult[],
      timedOut: boolean,
    ) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      const passedCount = results.filter((r) => r.passed).length;
      resolve({
        results,
        passedCount,
        totalCount: testCases.length,
        timedOut,
      });
    };

    const timer = setTimeout(() => {
      finish(
        testCases.map((tc) => ({
          id: tc.id,
          label: tc.label,
          passed: false,
          actualJson: 'timeout',
          expectedJson: tc.expectedJson,
          error: `Tiempo límite excedido (${timeoutMs} ms). Verifica bucles infinitos.`,
        })),
        true,
      );
    }, timeoutMs);

    worker.onmessage = (ev: MessageEvent<{ results?: SandboxTestResult[] }>) => {
      finish(ev.data?.results ?? [], false);
    };

    worker.onerror = (err) => {
      if (typeof err.preventDefault === 'function') {
        err.preventDefault();
      }
      finish(
        testCases.map((tc) => ({
          id: tc.id,
          label: tc.label,
          passed: false,
          actualJson: 'syntax_error',
          expectedJson: tc.expectedJson,
          error: err.message || 'Error de sintaxis o ejecución en sandbox',
        })),
        false,
      );
    };

    worker.postMessage({ start: true });
  });
}
