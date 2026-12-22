import type { AssessmentDomain, HandsOnAssessmentTask } from '../types/radar';

export interface AssessmentCatalogItem {
  id: string;
  domain: AssessmentDomain;
  difficulty: 'easy' | 'medium' | 'hard';
  companyStyles: string[];
  categoryLabel: string;
  timeLimitMinutes: number;
  expectedComplexity?: string;
  titleEs: string;
  titleEn: string;
  scenarioEs: string;
  scenarioEn: string;
  instructionsEs: string[];
  instructionsEn: string[];
  criteriaEs: string[];
  criteriaEn: string[];
  constraints?: string[];
  examples?: Array<{ input: string; output: string; explanation?: string }>;
  hintsEs: string[];
  hintsEn: string[];
  starterCode?: string;
  referenceSolution?: string;
  testCases?: HandsOnAssessmentTask['testCases'];
  spreadsheetRows?: HandsOnAssessmentTask['spreadsheetRows'];
  structuredPromptsEs?: HandsOnAssessmentTask['structuredPrompts'];
  structuredPromptsEn?: HandsOnAssessmentTask['structuredPrompts'];
}

export interface InterviewerPersona {
  name: string;
  titleEs: string;
  titleEn: string;
  styleEs: string;
  styleEn: string;
  initials: string;
}

export type InterviewStrictness = 'standard' | 'realistic' | 'bar-raiser';

export const ASSESSMENT_CATALOG: AssessmentCatalogItem[] = [
  {
    id: 'lc-two-sum',
    domain: 'coding',
    difficulty: 'easy',
    companyStyles: ['Google', 'Amazon', 'Meta', 'Microsoft'],
    categoryLabel: 'Arrays & Hash Map',
    timeLimitMinutes: 20,
    expectedComplexity: 'Tiempo O(n) · Espacio O(n)',
    titleEs: '1. Two Sum — Búsqueda de pares con Hash Map',
    titleEn: '1. Two Sum — Hash Map Pair Lookup',
    scenarioEs:
      'Problema clásico de rondas técnicas iniciales (tipo LeetCode #1). Dado un arreglo de enteros `nums` y un objetivo `target`, devuelve los índices de los dos números distintos cuya suma sea exactamente `target`.',
    scenarioEn:
      'Classic screening problem (LeetCode #1 style). Given an integer array `nums` and an integer `target`, return indices of the two distinct numbers such that they add up to `target`.',
    instructionsEs: [
      'Implementa `twoSum(nums, target)` y devuelve `[i, j]` en orden ascendente.',
      'Evita usar dos bucles anidados O(n²); usa un Map para lograr O(n).',
      'No reutilices el mismo índice dos veces. Si no existe solución, devuelve `[]`.',
    ],
    instructionsEn: [
      'Implement `twoSum(nums, target)` returning `[i, j]` in ascending order.',
      'Avoid nested O(n²) loops; use a hash map to achieve O(n) time.',
      'Do not use the same index twice. Return `[]` if no pair exists.',
    ],
    criteriaEs: [
      'Complejidad O(n) usando Hash Map en una sola pasada.',
      'Manejo correcto de números duplicados y negativos.',
      'Sin errores de índice ni mutación del arreglo original.',
    ],
    criteriaEn: [
      'Single-pass O(n) Hash Map implementation.',
      'Handles duplicate and negative integers accurately.',
      'No index errors or input array mutation.',
    ],
    constraints: [
      '2 <= nums.length <= 10^4',
      '-10^9 <= nums[i], target <= 10^9',
      'Al menos un par válido en los casos principales',
    ],
    examples: [
      { input: 'nums = [2, 7, 11, 15], target = 9', output: '[0, 1]', explanation: 'nums[0] + nums[1] = 2 + 7 = 9' },
      { input: 'nums = [3, 2, 4], target = 6', output: '[1, 2]' },
      { input: 'nums = [3, 3], target = 6', output: '[0, 1]' },
    ],
    hintsEs: [
      'Mientras recorres `nums`, calcula el complemento `need = target - nums[i]`.',
      'Guarda cada número visto junto con su índice en un `Map` antes de continuar.',
    ],
    hintsEn: [
      'As you scan `nums`, compute `need = target - nums[i]`.',
      'Store each seen value and its index in a `Map` before advancing.',
    ],
    starterCode: `function twoSum(nums, target) {
  // Escribe tu solución O(n) usando un Map
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    // TODO: verifica si (target - nums[i]) ya está en seen
  }
  return [];
}`,
    referenceSolution: `function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need), i];
    seen.set(nums[i], i);
  }
  return [];
}`,
    testCases: [
      { id: 'ts1', label: 'Ejemplo clásico [2,7,11,15], 9', expression: 'twoSum([2,7,11,15], 9)', expectedJson: '[0,1]' },
      { id: 'ts2', label: 'Números duplicados [3,3], 6', expression: 'twoSum([3,3], 6)', expectedJson: '[0,1]' },
      { id: 'ts3', label: 'Negativos y cero [-3,4,3,90], 0', expression: 'twoSum([-3,4,3,90], 0)', expectedJson: '[0,2]' },
      { id: 'ts4', label: 'Sin solución retorna []', expression: 'twoSum([1,2,3], 10)', expectedJson: '[]' },
    ],
  },
  {
    id: 'lc-valid-parentheses',
    domain: 'coding',
    difficulty: 'easy',
    companyStyles: ['Microsoft', 'Amazon', 'Bloomberg', 'Apple'],
    categoryLabel: 'Stack & Strings',
    timeLimitMinutes: 15,
    expectedComplexity: 'Tiempo O(n) · Espacio O(n)',
    titleEs: '2. Valid Parentheses — Validación de paréntesis con Stack',
    titleEn: '2. Valid Parentheses — Stack Bracket Validator',
    scenarioEs:
      'Ejercicio frecuente en entrevistas técnicas de Microsoft y Amazon (tipo LeetCode #20). Determina si una cadena compuesta por `(`, `)`, `{`, `}`, `[` y `]` está balanceada y cerrada en el orden correcto.',
    scenarioEn:
      'Common Microsoft and Amazon screening exercise (LeetCode #20 style). Determine whether a string containing `(`, `)`, `{`, `}`, `[`, and `]` is validly balanced and closed in the exact order.',
    instructionsEs: [
      'Implementa `isValid(s)` retornando `true` o `false`.',
      'Usa una pila (stack) para emparejar cada cierre con el último símbolo abierto.',
      'Recuerda validar al final que la pila quede vacía.',
    ],
    instructionsEn: [
      'Implement `isValid(s)` returning a boolean.',
      'Use a stack to match each closing bracket against the most recent opening bracket.',
      'Verify that the stack is empty at the end.',
    ],
    criteriaEs: [
      'Manejo correcto de casos anidados (`{[()]}`) y secuencias inválidas (`([)]`).',
      'Caso límite de cadena vacía y longitud impar.',
      'Complejidad lineal O(n) sin expresiones regulares frágiles.',
    ],
    criteriaEn: [
      'Handles nested (`{[()]}`) and interleaved invalid (`([)]`) cases.',
      'Handles empty strings and odd lengths cleanly.',
      'Linear O(n) time without brittle regex hacks.',
    ],
    constraints: ['0 <= s.length <= 10^4', 'Solo caracteres: ()[]{}'],
    examples: [
      { input: 's = "({[]})"', output: 'true' },
      { input: 's = "(]"', output: 'false' },
      { input: 's = "([)]"', output: 'false' },
    ],
    hintsEs: [
      'Crea un diccionario que mapee cada cierre (`)`, `]`, `}`) a su apertura correspondiente.',
      'Si encuentras un cierre y la pila está vacía o el tope no coincide, devuelve `false` de inmediato.',
    ],
    hintsEn: [
      'Create a map from each closing character (`)`, `]`, `}`) to its opening match.',
      'If a closing bracket sees an empty stack or mismatch on top, return `false` immediately.',
    ],
    starterCode: `function isValid(s) {
  const stack = [];
  const pairs = { ')': '(', ']': '[', '}': '{' };
  for (const ch of s) {
    // TODO: maneja aperturas y cierres con stack
  }
  return stack.length === 0;
}`,
    referenceSolution: `function isValid(s) {
  const stack = [];
  const pairs = { ')': '(', ']': '[', '}': '{' };
  for (const ch of s) {
    if (ch in pairs) {
      if (stack.pop() !== pairs[ch]) return false;
    } else {
      stack.push(ch);
    }
  }
  return stack.length === 0;
}`,
    testCases: [
      { id: 'vp1', label: 'Anidados válidos "({[]})"', expression: 'isValid("({[]})")', expectedJson: 'true' },
      { id: 'vp2', label: 'Secuencia intercalada inválida "([)]"', expression: 'isValid("([)]")', expectedJson: 'false' },
      { id: 'vp3', label: 'Solo cierre "]"', expression: 'isValid("]")', expectedJson: 'false' },
      { id: 'vp4', label: 'Cadena vacía ""', expression: 'isValid("")', expectedJson: 'true' },
    ],
  },
  {
    id: 'lc-merge-intervals',
    domain: 'coding',
    difficulty: 'medium',
    companyStyles: ['Meta', 'Google', 'Pinterest', 'Uber'],
    categoryLabel: 'Intervals & Sorting',
    timeLimitMinutes: 25,
    expectedComplexity: 'Tiempo O(n log n) · Espacio O(n)',
    titleEs: '3. Merge Intervals — Fusión de ventanas de tiempo',
    titleEn: '3. Merge Intervals — Overlapping Schedule Merger',
    scenarioEs:
      'Problema muy frecuente en Meta, Google y Pinterest (tipo LeetCode #56). Dado un arreglo de intervalos `[inicio, fin]`, fusiona todos los intervalos solapados y devuelve la lista resultante ordenada.',
    scenarioEn:
      'Frequent Meta, Google, and Pinterest coding question (LeetCode #56 style). Given an array of `[start, end]` intervals, merge all overlapping intervals and return the sorted non-overlapping list.',
    instructionsEs: [
      'Implementa `merge(intervals)` sin mutar el arreglo original.',
      'Dos intervalos se solapan si `nextStart <= currentEnd`.',
      'Al fusionar, actualiza el final al máximo entre ambos extremos.',
    ],
    instructionsEn: [
      'Implement `merge(intervals)` without mutating the original array.',
      'Two intervals overlap when `nextStart <= currentEnd`.',
      'When merging, extend the end to the maximum of both ends.',
    ],
    criteriaEs: [
      'Ordena correctamente por tiempo de inicio antes de recorrer.',
      'Maneja intervalos contenidos (`[1,10]` y `[2,5]`) y límites iguales (`[1,4]` y `[4,5]`).',
      'No muta los sub-arreglos de entrada.',
    ],
    criteriaEn: [
      'Sorts by start time prior to merging.',
      'Handles nested intervals (`[1,10]` and `[2,5]`) and touching edges (`[1,4]` and `[4,5]`).',
      'Avoids mutating input sub-arrays.',
    ],
    constraints: ['0 <= intervals.length <= 10^4', 'intervals[i].length == 2', 'start <= end'],
    examples: [
      { input: 'intervals = [[1,3],[2,6],[8,10],[15,18]]', output: '[[1,6],[8,10],[15,18]]' },
      { input: 'intervals = [[1,4],[4,5]]', output: '[[1,5]]' },
    ],
    hintsEs: [
      'Clona cada par `[s, e]` y ordena por `a[0] - b[0]`.',
      'Mantén un arreglo `merged` y compara solo contra el último elemento `merged[merged.length - 1]`.',
    ],
    hintsEn: [
      'Clone each `[s, e]` pair and sort by `a[0] - b[0]`.',
      'Keep a `merged` array and compare each interval only against its tail element.',
    ],
    starterCode: `function merge(intervals) {
  if (!intervals.length) return [];
  const sorted = intervals.map(([s, e]) => [s, e]).sort((a, b) => a[0] - b[0]);
  const out = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    // TODO: fusiona si sorted[i][0] <= out[out.length - 1][1]
  }
  return out;
}`,
    referenceSolution: `function merge(intervals) {
  if (!intervals.length) return [];
  const sorted = intervals.map(([s, e]) => [s, e]).sort((a, b) => a[0] - b[0]);
  const out = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const last = out[out.length - 1];
    if (sorted[i][0] <= last[1]) {
      last[1] = Math.max(last[1], sorted[i][1]);
    } else {
      out.push(sorted[i]);
    }
  }
  return out;
}`,
    testCases: [
      { id: 'mi1', label: 'Múltiples solapamientos', expression: 'merge([[1,3],[2,6],[8,10],[15,18]])', expectedJson: '[[1,6],[8,10],[15,18]]' },
      { id: 'mi2', label: 'Extremos contiguos [[1,4],[4,5]]', expression: 'merge([[1,4],[4,5]])', expectedJson: '[[1,5]]' },
      { id: 'mi3', label: 'Intervalo contenido [[1,10],[2,5]]', expression: 'merge([[1,10],[2,5]])', expectedJson: '[[1,10]]' },
      { id: 'mi4', label: 'Arreglo desordenado', expression: 'merge([[4,7],[1,4],[9,10]])', expectedJson: '[[1,7],[9,10]]' },
    ],
  },
  {
    id: 'stripe-rate-limiter',
    domain: 'coding',
    difficulty: 'medium',
    companyStyles: ['Stripe', 'OpenAI', 'Cloudflare', 'Anthropic'],
    categoryLabel: 'Real-World Backend / Sliding Window',
    timeLimitMinutes: 25,
    expectedComplexity: 'Tiempo O(n) · Espacio O(limit)',
    titleEs: '4. Sliding Window Rate Limiter — Backend Real',
    titleEn: '4. Sliding Window Rate Limiter — Production Backend',
    scenarioEs:
      'Estilo práctico de ingeniería backend en Stripe y OpenAI (muy común en entrevistas sin acertijos abstractos). Dada una secuencia ordenada de timestamps (ms), permite como máximo `limit` solicitudes dentro de una ventana móvil estricta de `windowMs` milisegundos.',
    scenarioEn:
      'Practical backend interview problem inspired by Stripe and OpenAI. Given sorted request timestamps (ms), allow at most `limit` accepted requests inside any sliding window of `windowMs` milliseconds.',
    instructionsEs: [
      'Implementa `filterAllowedRequests(timestamps, limit, windowMs)` devolviendo un arreglo de booleanos (`true` = aceptada, `false` = HTTP 429).',
      'Antes de decidir para `t`, expira los timestamps aceptados cuya antigüedad sea `t - prev >= windowMs`.',
      'Solo las solicitudes aceptadas consumen cuota dentro de la ventana.',
    ],
    instructionsEn: [
      'Implement `filterAllowedRequests(timestamps, limit, windowMs)` returning booleans (`true` = allowed, `false` = HTTP 429).',
      'Before checking `t`, evict accepted timestamps where `t - prev >= windowMs`.',
      'Only accepted requests consume quota in the sliding window.',
    ],
    criteriaEs: [
      'Solo contabiliza requests aceptadas (no las rechazadas con 429).',
      'Límite exacto de ventana: `t - prev >= windowMs` libera el cupo.',
      'Complejidad amortizada O(n) usando cola o puntero de inicio.',
    ],
    criteriaEn: [
      'Only accepted requests count toward the quota.',
      'Exact boundary semantics: `t - prev >= windowMs` expires old entries.',
      'Amortized O(n) time via queue head pointer.',
    ],
    constraints: ['timestamps ordenado ascendentemente', 'limit >= 0', 'windowMs > 0'],
    examples: [
      { input: 'timestamps = [0, 100, 200, 1000], limit = 2, windowMs = 1000', output: '[true, true, false, true]', explanation: 'En t=200 ya hay 2 activas (0 y 100). En t=1000 expira t=0.' },
    ],
    hintsEs: [
      'Mantén un arreglo `accepted` con un índice `head = 0` para evitar `shift()` en O(n).',
      'Mientras `head < accepted.length && t - accepted[head] >= windowMs`, incrementa `head`.',
    ],
    hintsEn: [
      'Track `accepted` timestamps with a moving `head` index instead of calling `shift()`.',
      'Advance `head` while `head < accepted.length && t - accepted[head] >= windowMs`.',
    ],
    starterCode: `function filterAllowedRequests(timestamps, limit, windowMs) {
  const accepted = [];
  let head = 0;
  const result = [];
  for (const t of timestamps) {
    // TODO: expira solicitudes antiguas y verifica (accepted.length - head < limit)
  }
  return result;
}`,
    referenceSolution: `function filterAllowedRequests(timestamps, limit, windowMs) {
  const accepted = [];
  let head = 0;
  const result = [];
  for (const t of timestamps) {
    while (head < accepted.length && t - accepted[head] >= windowMs) {
      head++;
    }
    if (accepted.length - head < limit) {
      accepted.push(t);
      result.push(true);
    } else {
      result.push(false);
    }
  }
  return result;
}`,
    testCases: [
      { id: 'rl1', label: 'Expira exactamente al cumplir windowMs', expression: 'filterAllowedRequests([0,100,200,1000], 2, 1000)', expectedJson: '[true,true,false,true]' },
      { id: 'rl2', label: 'Rechazadas no bloquean cupo futuro', expression: 'filterAllowedRequests([0,10,20,1000,1005], 1, 1000)', expectedJson: '[true,false,false,true,false]' },
      { id: 'rl3', label: 'Límite 0 rechaza todo', expression: 'filterAllowedRequests([0,100], 0, 500)', expectedJson: '[false,false]' },
      { id: 'rl4', label: 'Arreglo vacío', expression: 'filterAllowedRequests([], 3, 1000)', expectedJson: '[]' },
    ],
  },
  {
    id: 'lc-lru-cache',
    domain: 'coding',
    difficulty: 'medium',
    companyStyles: ['Amazon', 'Google', 'OpenAI', 'Stripe'],
    categoryLabel: 'System Design & Data Structures',
    timeLimitMinutes: 30,
    expectedComplexity: 'O(1) por operación get/put',
    titleEs: '5. LRU Cache — Caché de uso menos reciente',
    titleEn: '5. LRU Cache — Least Recently Used Cache',
    scenarioEs:
      'Uno de los problemas más preguntados en entrevistas de sistemas y backend (tipo LeetCode #146). Procesa una lista de operaciones `["put", key, val]` y `["get", key]` sobre una caché LRU de capacidad fija y devuelve los resultados de cada `get` (`-1` si no existe).',
    scenarioEn:
      'One of the highest-frequency system/backend interview tasks (LeetCode #146 style). Execute a sequence of `["put", key, val]` and `["get", key]` operations against a fixed-capacity LRU cache and return the array of `get` outputs (`-1` on miss).',
    instructionsEs: [
      'Implementa `runLruOps(capacity, ops)`.',
      'En JavaScript, `Map` mantiene orden de inserción: reinsertar una clave la mueve al final (más reciente).',
      'Cuando se excede `capacity`, expulsa la clave menos reciente (`cache.keys().next().value`).',
    ],
    instructionsEn: [
      'Implement `runLruOps(capacity, ops)`.',
      'In JavaScript, `Map` preserves insertion order: deleting and re-setting moves a key to most recently used.',
      'When over `capacity`, evict the least recently used key (`cache.keys().next().value`).',
    ],
    criteriaEs: [
      'Operaciones `get` y `put` en tiempo O(1).',
      'Actualizar una clave existente también refresca su recencia.',
      'Retorna `-1` cuando la clave fue expulsada o no existe.',
    ],
    criteriaEn: [
      'O(1) `get` and `put` operations.',
      'Updating an existing key refreshes its recency.',
      'Returns `-1` on evicted or missing keys.',
    ],
    constraints: ['capacity >= 1', 'ops contiene ["put", k, v] o ["get", k]'],
    examples: [
      { input: 'capacity = 2, ops = [["put",1,1],["put",2,2],["get",1],["put",3,3],["get",2]]', output: '[1, -1]', explanation: 'get(1) renueva 1, por eso put(3,3) expulsa la clave 2.' },
    ],
    hintsEs: [
      'Al hacer `get(k)` con hit, borra `k` y vuelve a insertarla para marcarla como reciente.',
      'Al hacer `put(k, v)`, si `cache.has(k)` bórrala antes de hacer `cache.set(k, v)`.',
    ],
    hintsEn: [
      'On a `get(k)` hit, delete and re-insert `k` so it becomes most recently used.',
      'On `put(k, v)`, delete `k` first if present, then check `cache.size > capacity`.',
    ],
    starterCode: `function runLruOps(capacity, ops) {
  const cache = new Map();
  const outputs = [];
  for (const op of ops) {
    if (op[0] === 'get') {
      const k = op[1];
      // TODO: si existe, renueva recencia y guarda valor; si no, guarda -1
    } else if (op[0] === 'put') {
      const [, k, v] = op;
      // TODO: actualiza/inserta y expulsa LRU si excede capacity
    }
  }
  return outputs;
}`,
    referenceSolution: `function runLruOps(capacity, ops) {
  const cache = new Map();
  const outputs = [];
  for (const op of ops) {
    if (op[0] === 'get') {
      const k = op[1];
      if (!cache.has(k)) {
        outputs.push(-1);
      } else {
        const v = cache.get(k);
        cache.delete(k);
        cache.set(k, v);
        outputs.push(v);
      }
    } else if (op[0] === 'put') {
      const [, k, v] = op;
      if (cache.has(k)) cache.delete(k);
      cache.set(k, v);
      if (cache.size > capacity) {
        const oldestKey = cache.keys().next().value;
        cache.delete(oldestKey);
      }
    }
  }
  return outputs;
}`,
    testCases: [
      {
        id: 'lru1',
        label: 'Expulsión correcta tras get',
        expression: 'runLruOps(2, [["put",1,1],["put",2,2],["get",1],["put",3,3],["get",2],["put",4,4],["get",1],["get",3],["get",4]])',
        expectedJson: '[1,-1,-1,3,4]',
      },
      {
        id: 'lru2',
        label: 'Actualización de valor renueva recencia',
        expression: 'runLruOps(2, [["put",1,10],["put",2,20],["put",1,15],["put",3,30],["get",1],["get",2]])',
        expectedJson: '[15,-1]',
      },
      {
        id: 'lru3',
        label: 'Capacidad 1',
        expression: 'runLruOps(1, [["put",5,50],["get",5],["put",6,60],["get",5],["get",6]])',
        expectedJson: '[50,-1,60]',
      },
    ],
  },
  {
    id: 'lc-top-k-frequent',
    domain: 'coding',
    difficulty: 'medium',
    companyStyles: ['Amazon', 'Pinterest', 'Google', 'Meta'],
    categoryLabel: 'Frequency Map & Bucket Sort',
    timeLimitMinutes: 25,
    expectedComplexity: 'Tiempo O(n) con buckets · Espacio O(n)',
    titleEs: '6. Top K Frequent Elements — Elementos más frecuentes',
    titleEn: '6. Top K Frequent Elements — Frequency Ranking',
    scenarioEs:
      'Problema clave para ranking, analítica y recomendaciones (tipo LeetCode #347, muy usado en Pinterest y Amazon). Dado un arreglo `nums` y un entero `k`, devuelve los `k` elementos más frecuentes (en orden descendente de frecuencia; desempate ascendente por valor).',
    scenarioEn:
      'Core ranking and analytics problem (LeetCode #347 style, common at Pinterest and Amazon). Return the `k` most frequent elements ordered by descending frequency (breaking ties by ascending numeric value).',
    instructionsEs: [
      'Implementa `topKFrequent(nums, k)`.',
      'Cuenta frecuencias con un `Map` en O(n).',
      'Ordena por frecuencia descendente y, en empate, por valor ascendente.',
    ],
    instructionsEn: [
      'Implement `topKFrequent(nums, k)`.',
      'Count element frequencies with a `Map` in O(n).',
      'Sort by descending count, breaking ties by ascending numeric value.',
    ],
    criteriaEs: [
      'Conteo preciso incluyendo números negativos.',
      'Manejo de empates determinista.',
      'No muta `nums`.',
    ],
    criteriaEn: [
      'Accurate frequency counting including negative values.',
      'Deterministic tie-breaking.',
      'Does not mutate `nums`.',
    ],
    constraints: ['1 <= nums.length <= 10^4', '1 <= k <= cantidad de valores únicos'],
    examples: [
      { input: 'nums = [1,1,1,2,2,3], k = 2', output: '[1, 2]' },
      { input: 'nums = [4,1,-1,2,-1,2,3], k = 2', output: '[-1, 2]' },
    ],
    hintsEs: [
      'Usa `const counts = new Map()` para contar ocurrencias.',
      'Convierte `[...counts.entries()]` y ordena por `(b[1] - a[1]) || (a[0] - b[0])`.',
    ],
    hintsEn: [
      'Use `const counts = new Map()` to aggregate frequencies.',
      'Sort `[...counts.entries()]` by `(b[1] - a[1]) || (a[0] - b[0])`.',
    ],
    starterCode: `function topKFrequent(nums, k) {
  const counts = new Map();
  // TODO: cuenta frecuencias y retorna las k claves principales
  return [];
}`,
    referenceSolution: `function topKFrequent(nums, k) {
  const counts = new Map();
  for (const n of nums) counts.set(n, (counts.get(n) || 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, k)
    .map(([val]) => val);
}`,
    testCases: [
      { id: 'tk1', label: 'Ejemplo clásico k=2', expression: 'topKFrequent([1,1,1,2,2,3], 2)', expectedJson: '[1,2]' },
      { id: 'tk2', label: 'Empate y negativos', expression: 'topKFrequent([4,1,-1,2,-1,2,3], 2)', expectedJson: '[-1,2]' },
      { id: 'tk3', label: 'Elemento único', expression: 'topKFrequent([7], 1)', expectedJson: '[7]' },
    ],
  },
  {
    id: 'fin-saas-unit-econ',
    domain: 'finance-sheet',
    difficulty: 'medium',
    companyStyles: ['Goldman Sachs', 'JPMorgan', 'Morgan Stanley'],
    categoryLabel: '3-Year FCF & Margins',
    timeLimitMinutes: 20,
    titleEs: 'Modelo Financiero: Unit Economics SaaS B2B y FCF',
    titleEn: 'Financial Model: B2B SaaS Unit Economics & FCF',
    scenarioEs:
      'Analiza la proyección a 3 años de una división SaaS B2B para banca de inversión o Corporate Finance. Ajusta las partidas editables para lograr flujo de caja libre positivo en el Año 3 manteniendo crecimiento sostenible.',
    scenarioEn:
      'Analyze a 3-year B2B SaaS operating forecast used in IB and Corporate Finance internships. Adjust editable line items to reach positive Free Cash Flow by Year 3 with disciplined margin expansion.',
    instructionsEs: [
      'Revisa ingresos, COGS, OpEx y CapEx en la tabla editable.',
      'Evalúa la expansión de margen EBITDA del Año 1 al Año 3.',
      'Redacta tu recomendación ejecutiva y principales riesgos.',
    ],
    instructionsEn: [
      'Review revenue, COGS, OpEx, and CapEx in the editable sheet.',
      'Evaluate EBITDA margin expansion from Year 1 through Year 3.',
      'Draft your executive recommendation and key risks.',
    ],
    criteriaEs: [
      'Coherencia numérica entre crecimiento, margen EBITDA y FCF.',
      'Análisis de sensibilidad (retención neta, CAC/LTV, CapEx).',
      'Síntesis ejecutiva clara.',
    ],
    criteriaEn: [
      'Numerical consistency across growth, EBITDA margin, and FCF.',
      'Sensitivity analysis (NDR, CAC/LTV, CapEx intensity).',
      'Concise executive synthesis.',
    ],
    hintsEs: [
      'Empieza verificando el margen bruto ((Revenue - COGS) / Revenue): en SaaS B2B suele superar 65%.',
      'Menciona qué palanca (precio, churn o eficiencia OpEx) genera mayor impacto en FCF.',
    ],
    hintsEn: [
      'Check gross margin first ((Revenue - COGS) / Revenue): B2B SaaS benchmarks typically exceed 65%.',
      'Identify which lever (pricing, churn, or OpEx discipline) drives the largest FCF lift.',
    ],
    spreadsheetRows: [
      { id: 'rev', metric: 'Ingresos Netos / Revenue', year1: 1200, year2: 1680, year3: 2350, unit: 'K USD', editable: true },
      { id: 'cogs', metric: 'Costo de Ventas (COGS)', year1: 420, year2: 540, year3: 705, unit: 'K USD', editable: true },
      { id: 'opex', metric: 'Gastos Operativos (OpEx)', year1: 680, year2: 820, year3: 980, unit: 'K USD', editable: true },
      { id: 'capex', metric: 'CapEx / Inversión', year1: 180, year2: 200, year3: 210, unit: 'K USD', editable: true },
    ],
    structuredPromptsEs: [
      { id: 'thesis', label: 'Tesis y recomendación financiera', placeholder: '¿Aprobarías o ajustarías la inversión con base en EBITDA y FCF?' },
      { id: 'risks', label: 'Principales riesgos y métricas a monitorear', placeholder: 'Retención neta, margen bruto, payback de CAC...' },
    ],
    structuredPromptsEn: [
      { id: 'thesis', label: 'Investment thesis & recommendation', placeholder: 'Would you approve or adjust the plan based on EBITDA and FCF?' },
      { id: 'risks', label: 'Key risks & metrics to monitor', placeholder: 'Net dollar retention, gross margin, CAC payback...' },
    ],
  },
  {
    id: 'case-mckinsey-profitability',
    domain: 'case-strategy',
    difficulty: 'medium',
    companyStyles: ['McKinsey', 'BCG', 'Bain', 'Deloitte'],
    categoryLabel: 'Profitability & MECE Tree',
    timeLimitMinutes: 25,
    titleEs: 'Caso de Consultoría: Caída de márgenes y plan 90 días',
    titleEn: 'Consulting Case: Margin Decline & 90-Day Turnaround',
    scenarioEs:
      'Una plataforma global de suscripción aumentó ingresos 18% el último año, pero su margen operativo cayó 6 puntos porcentuales. Tu equipo debe diagnosticar la causa raíz y presentar un plan de 90 días.',
    scenarioEn:
      'A global subscription platform grew revenue 18% YoY, yet operating margin dropped 6 percentage points. Diagnose the root cause and outline a 90-day turnaround plan.',
    instructionsEs: [
      'Estructura el diagnóstico usando un árbol MECE (Ingresos vs. Costos fijos/variables).',
      'Propón 3 iniciativas priorizadas por impacto vs. esfuerzo.',
      'Define métricas semanales y riesgos operativos.',
    ],
    instructionsEn: [
      'Structure your diagnosis using a MECE tree (Revenue vs. Fixed/Variable Costs).',
      'Prioritize 3 initiatives by impact vs. effort.',
      'Define weekly KPIs and operational risks.',
    ],
    criteriaEs: [
      'Estructura MECE sin solapamientos.',
      'Cuantificación clara de supuestos y trade-offs.',
      'Recomendación accionable en 30 segundos.',
    ],
    criteriaEn: [
      'Clean MECE structure without overlaps.',
      'Explicit assumptions and trade-off reasoning.',
      'Actionable 30-second executive recommendation.',
    ],
    hintsEs: [
      'Distingue entre deterioro de precio/mix, aumento en costo de adquisición y sobrecosto de infraestructura.',
      'Propón victorias rápidas (Días 1–30) antes de cambios estructurales.',
    ],
    hintsEn: [
      'Separate price/mix compression, rising CAC, and infrastructure cost overruns.',
      'Sequence quick wins (Days 1–30) ahead of structural shifts.',
    ],
    structuredPromptsEs: [
      { id: 'mece', label: '1. Árbol de diagnóstico (MECE)', placeholder: 'Descompón el margen en ingresos y costos...' },
      { id: 'plan', label: '2. Plan priorizado a 90 días', placeholder: 'Iniciativas, responsables y trade-offs...' },
      { id: 'kpi', label: '3. KPIs y mitigación de riesgos', placeholder: 'North Star metric y señales de alerta temprana...' },
    ],
    structuredPromptsEn: [
      { id: 'mece', label: '1. Diagnostic tree (MECE)', placeholder: 'Break down margin into revenue and cost drivers...' },
      { id: 'plan', label: '2. Prioritized 90-day plan', placeholder: 'Initiatives, owners, and trade-offs...' },
      { id: 'kpi', label: '3. KPIs & risk mitigation', placeholder: 'North Star metric and early warning signals...' },
    ],
  },
  {
    id: 'design-airbnb-onboarding',
    domain: 'design-critique',
    difficulty: 'medium',
    companyStyles: ['Pinterest', 'Airbnb', 'Figma', 'Apple'],
    categoryLabel: 'Mobile UX & Conversion',
    timeLimitMinutes: 20,
    titleEs: 'Crítica UX: Reducir abandono 42% en onboarding móvil',
    titleEn: 'UX Critique: Cut 42% Mobile Onboarding Drop-Off',
    scenarioEs:
      'El paso 2 del onboarding móvil (importar CV y elegir preferencias) registra un 42% de abandono. Diagnostica la fricción y diseña una experiencia más directa sin sacrificar la calidad del perfil.',
    scenarioEn:
      'Step 2 of mobile onboarding (resume import + preferences) sees a 42% drop-off. Diagnose friction and propose a streamlined flow without losing profile quality.',
    instructionsEs: [
      'Enumera 3 causas concretas de fricción cognitiva o técnica.',
      'Rediseña el paso aplicando divulgación progresiva.',
      'Define métricas A/B y criterios WCAG AA.',
    ],
    instructionsEn: [
      'Identify 3 concrete cognitive or technical friction causes.',
      'Redesign the flow using progressive disclosure.',
      'Define A/B success metrics and WCAG AA requirements.',
    ],
    criteriaEs: [
      'Diagnóstico centrado en usuario y móvil.',
      'Balance práctico entre velocidad y captura de datos.',
      'Rigor en accesibilidad y experimentación.',
    ],
    criteriaEn: [
      'User-centered mobile diagnosis.',
      'Pragmatic balance between speed and data quality.',
      'Accessibility and experimentation rigor.',
    ],
    hintsEs: [
      'Evalúa qué campos pueden ser opcionales o autocompletados con el CV.',
      'Mide tanto la tasa de finalización como el tiempo hasta la primera acción útil.',
    ],
    hintsEn: [
      'Decide which fields can be deferred or auto-filled from the resume.',
      'Track both completion rate and time-to-first-value.',
    ],
    structuredPromptsEs: [
      { id: 'diag', label: 'Diagnóstico de fricción', placeholder: 'Carga cognitiva, teclados móviles, expectativas...' },
      { id: 'flow', label: 'Nuevo flujo propuesto', placeholder: 'Pasos, valores predeterminados y feedback...' },
      { id: 'metrics', label: 'Accesibilidad y experimento A/B', placeholder: 'Métricas primarias, contraste y navegación...' },
    ],
    structuredPromptsEn: [
      { id: 'diag', label: 'Friction diagnosis', placeholder: 'Cognitive load, mobile input effort, expectations...' },
      { id: 'flow', label: 'Proposed redesigned flow', placeholder: 'Steps, smart defaults, and immediate feedback...' },
      { id: 'metrics', label: 'Accessibility & A/B plan', placeholder: 'Primary metrics, contrast, and keyboard support...' },
    ],
  },
  {
    id: 'sales-stripe-enterprise',
    domain: 'sales-roleplay',
    difficulty: 'medium',
    companyStyles: ['Stripe', 'Salesforce', 'HubSpot'],
    categoryLabel: 'Objection Handling',
    timeLimitMinutes: 15,
    titleEs: 'Roleplay Comercial: Objeción de presupuesto y migración',
    titleEn: 'Sales Roleplay: Budget Freeze & Migration Objection',
    scenarioEs:
      'Una VP de Operaciones te dice: "Ya tenemos proveedor, el presupuesto está congelado este trimestre y migrar nos tomaría demasiado tiempo."',
    scenarioEn:
      'A VP of Operations tells you: "We already have a vendor, our budget is frozen this quarter, and migrating would drain my team."',
    instructionsEs: [
      'Formula 2 preguntas de descubrimiento para cuantificar el costo de no cambiar.',
      'Responde a las 3 objeciones con empatía y evidencia.',
      'Cierra proponiendo un siguiente paso de bajo riesgo.',
    ],
    instructionsEn: [
      'Ask 2 discovery questions to quantify the cost of inaction.',
      'Address all 3 objections with empathy and evidence.',
      'Close with a concrete low-risk next step.',
    ],
    criteriaEs: [
      'Diagnóstico antes de vender.',
      'Reencuadre hacia ROI y riesgo.',
      'Cierre concreto con fecha.',
    ],
    criteriaEn: [
      'Discovery before pitching.',
      'Reframes around ROI and risk reduction.',
      'Concrete next step with timeline.',
    ],
    hintsEs: [
      'No discutas el presupuesto directamente; valida y plantea un piloto sin costo de migración inicial.',
    ],
    hintsEn: [
      'Don’t fight the budget freeze directly; acknowledge it and propose a zero-disruption pilot.',
    ],
    structuredPromptsEs: [
      { id: 'disc', label: 'Preguntas de descubrimiento', placeholder: '¿Cuántas horas semanales consume el proceso actual?' },
      { id: 'resp', label: 'Respuesta a objeciones', placeholder: 'Reconoce preocupaciones y cuantifica ROI...' },
      { id: 'close', label: 'Cierre y siguiente paso', placeholder: 'Fecha, asistentes y objetivo de la revisión...' },
    ],
    structuredPromptsEn: [
      { id: 'disc', label: 'Discovery questions', placeholder: 'How many hours weekly does the current process take?' },
      { id: 'resp', label: 'Objection handling', placeholder: 'Validate concerns and quantify ROI...' },
      { id: 'close', label: 'Concrete close', placeholder: 'Date, attendees, and pilot scope...' },
    ],
  },
  {
    id: 'research-ml-ablation',
    domain: 'research-design',
    difficulty: 'hard',
    companyStyles: ['OpenAI', 'DeepMind', 'Anthropic', 'NVIDIA'],
    categoryLabel: 'ML Evaluation & Ablations',
    timeLimitMinutes: 25,
    titleEs: 'Diseño de Investigación: Reducción de falsos positivos en ML',
    titleEn: 'Research Design: Reducing False Positives & Ablation Plan',
    scenarioEs:
      'Tu laboratorio quiere probar si un nuevo clasificador reduce falsos positivos en datos ruidosos sin degradar sensibilidad ni introducir fuga de datos (data leakage).',
    scenarioEn:
      'Your research lab wants to verify whether a new classifier cuts false positives on noisy real-world data without degrading recall or introducing data leakage.',
    instructionsEs: [
      'Define hipótesis nula/alternativa y métricas principales (PR-AUC, F1, ECE).',
      'Diseña partición de datos, baselines y estudio de ablación.',
      'Documenta amenazas a validez externa y reproducibilidad.',
    ],
    instructionsEn: [
      'Formulate null/alternative hypotheses and primary metrics (PR-AUC, F1, ECE).',
      'Design data splits, baselines, and ablation studies.',
      'Document threats to external validity and reproducibility.',
    ],
    criteriaEs: [
      'Falsabilidad y rigor estadístico.',
      'Prevención explícita de data leakage.',
      'Plan de reproducibilidad y semillas.',
    ],
    criteriaEn: [
      'Falsifiability and statistical rigor.',
      'Explicit leakage prevention.',
      'Reproducibility and variance reporting.',
    ],
    hintsEs: [
      'Reporta intervalos de confianza sobre múltiples semillas aleatorias, no solo una corrida.',
    ],
    hintsEn: [
      'Report confidence intervals across multiple random seeds rather than a single run.',
    ],
    structuredPromptsEs: [
      { id: 'hyp', label: 'Hipótesis y métricas', placeholder: 'Hipótesis medible y umbrales de significancia...' },
      { id: 'exp', label: 'Protocolo y ablaciones', placeholder: 'Split temporal/estratificado, baseline y controles...' },
      { id: 'val', label: 'Amenazas a validez', placeholder: 'Data leakage, sesgo de selección, varianza...' },
    ],
    structuredPromptsEn: [
      { id: 'hyp', label: 'Hypothesis & metrics', placeholder: 'Measurable hypothesis and significance thresholds...' },
      { id: 'exp', label: 'Protocol & ablations', placeholder: 'Temporal/stratified split, baseline, and controls...' },
      { id: 'val', label: 'Threats to validity', placeholder: 'Data leakage, selection bias, seed variance...' },
    ],
  },
];

export function materializeCatalogTask(
  item: AssessmentCatalogItem,
  params: { company: string; roleTitle: string; language: 'es' | 'en' },
): HandsOnAssessmentTask {
  const isEn = params.language === 'en';
  return {
    id: item.id,
    domain: item.domain,
    title: isEn ? item.titleEn : item.titleEs,
    company: params.company || item.companyStyles[0] || 'Company',
    roleTitle: params.roleTitle || 'Intern',
    timeLimitMinutes: item.timeLimitMinutes,
    difficulty: item.difficulty,
    companyStyles: item.companyStyles,
    categoryLabel: item.categoryLabel,
    expectedComplexity: item.expectedComplexity,
    constraints: item.constraints,
    examples: item.examples,
    hints: isEn ? item.hintsEn : item.hintsEs,
    referenceSolution: item.referenceSolution,
    scenario: isEn ? item.scenarioEn : item.scenarioEs,
    instructions: isEn ? item.instructionsEn : item.instructionsEs,
    evaluationCriteria: isEn ? item.criteriaEn : item.criteriaEs,
    starterCode: item.starterCode,
    testCases: item.testCases,
    spreadsheetRows: item.spreadsheetRows,
    structuredPrompts: isEn ? item.structuredPromptsEn : item.structuredPromptsEs,
  };
}

export function getInterviewerPersona(
  company: string,
  format: string,
): InterviewerPersona {
  const c = (company || '').toLowerCase();
  if (/(amazon|aws)/.test(c)) {
    return {
      name: 'David Morales',
      titleEs: 'Senior SDE · Bar Raiser en Amazon',
      titleEn: 'Senior SDE · Bar Raiser at Amazon',
      styleEs: 'Directo, enfocado en métricas STAR, Ownership y Dive Deep.',
      styleEn: 'Direct, focused on measurable STAR impact, Ownership, and Dive Deep.',
      initials: 'DM',
    };
  }
  if (/(google|alphabet|deepmind)/.test(c)) {
    return {
      name: 'Hannah Chen',
      titleEs: 'Staff Engineer · Hiring Committee en Google',
      titleEn: 'Staff Engineer · Hiring Committee at Google',
      styleEs: 'Colaborativa pero rigurosa en complejidad, edge cases y ambigüedad.',
      styleEn: 'Collaborative yet thorough on complexity, edge cases, and ambiguity.',
      initials: 'HC',
    };
  }
  if (/(stripe)/.test(c)) {
    return {
      name: 'Daniel Brooks',
      titleEs: 'Engineering Manager · Payments en Stripe',
      titleEn: 'Engineering Manager · Payments at Stripe',
      styleEs: 'Pragmático; valora código legible, debugging real e idempotencia.',
      styleEn: 'Pragmatic; values readable production code, debugging, and API clarity.',
      initials: 'DB',
    };
  }
  if (/(openai|anthropic)/.test(c)) {
    return {
      name: 'Elena Park',
      titleEs: 'Research Engineer en ' + company,
      titleEn: 'Research Engineer at ' + company,
      styleEs: 'Técnica y concisa; evalúa intuición de sistemas, ML y rigor experimental.',
      styleEn: 'Technical and concise; probes systems intuition, ML trade-offs, and rigor.',
      initials: 'EP',
    };
  }
  if (/(meta|facebook|pinterest)/.test(c)) {
    return {
      name: 'Marcos Rivera',
      titleEs: 'Senior Software Engineer en ' + company,
      titleEn: 'Senior Software Engineer at ' + company,
      styleEs: 'Rápido ritmo; espera solución funcional limpia y verificación manual de casos.',
      styleEn: 'Fast-paced; expects a clean working solution and manual edge-case walkthrough.',
      initials: 'MR',
    };
  }
  if (/(goldman|jpmorgan|morgan stanley|citadel|jane street|optiver)/.test(c)) {
    return {
      name: 'Laura Álvarez',
      titleEs: 'VP · Recruiting Panel en ' + company,
      titleEn: 'VP · Recruiting Panel at ' + company,
      styleEs: 'Exigente con exactitud numérica, tesis clara y calma bajo presión.',
      styleEn: 'Demanding on quantitative precision, crisp thesis, and poise under pressure.',
      initials: 'LÁ',
    };
  }
  if (/(mckinsey|bcg|bain|deloitte)/.test(c) || format === 'case') {
    return {
      name: 'Tomás Navarro',
      titleEs: 'Engagement Manager en ' + (company || 'Consulting'),
      titleEn: 'Engagement Manager at ' + (company || 'Consulting'),
      styleEs: 'Evalúa hipótesis inicial, árbol MECE y síntesis ejecutiva en 30 segundos.',
      styleEn: 'Assesses initial hypothesis, MECE tree, and 30-second executive synthesis.',
      initials: 'TN',
    };
  }
  return {
    name: 'Sofía Herrera',
    titleEs: 'Hiring Manager en ' + (company || 'Equipo'),
    titleEn: 'Hiring Manager at ' + (company || 'Team'),
    styleEs: 'Atenta y realista; profundiza en decisiones propias y aprendizajes concretos.',
    styleEn: 'Attentive and realistic; probes personal ownership and concrete takeaways.',
    initials: 'SH',
  };
}
