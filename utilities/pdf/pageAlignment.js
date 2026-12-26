// @ts-check

/**
 * Computes a token-set fingerprint from raw text for fast page similarity.
 * @param {string} text
 * @returns {Set<string>}
 */
function getWordSet(text) {
  if (!text) return new Set();
  const words = text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
  return new Set(words);
}

/**
 * Jaccard similarity coefficient between two word sets.
 * @param {Set<string>} setA
 * @param {Set<string>} setB
 * @returns {number} 0.0 to 1.0
 */
function jaccardSimilarity(setA, setB) {
  if (setA.size === 0 && setB.size === 0) return 1.0;
  if (setA.size === 0 || setB.size === 0) return 0.0;

  let intersectionCount = 0;
  for (const item of setA) {
    if (setB.has(item)) intersectionCount++;
  }

  const unionCount = setA.size + setB.size - intersectionCount;
  return unionCount === 0 ? 0 : intersectionCount / unionCount;
}

/**
 * Aligns pages between Actual and Template documents using Sequence Similarity Matching.
 * Distinguishes:
 * - MATCHED_IDENTICAL (exact text match)
 * - MATCHED_MODIFIED (high similarity, corresponds to same section but has content edits)
 * - INSERTED (page exists in actual with no template counterpart)
 * - DELETED (page existed in template but was removed in actual)
 * - REORDERED (page exists in both but position shifted)
 *
 * NOTE: Page alignment NEVER suppresses downstream differences. It only establishes
 * paired comparison contexts. Paired pages marked MATCHED_MODIFIED or REORDERED
 * are thoroughly analyzed by downstream engines.
 *
 * @param {string[]} actualPageTexts - Array of extracted text per page (0-indexed)
 * @param {string[]} templatePageTexts - Array of extracted text per page (0-indexed)
 * @returns {import('./types').PageAlignmentResult}
 */
function alignDocumentPages(actualPageTexts, templatePageTexts) {
  const actualCount = actualPageTexts.length;
  const templateCount = templatePageTexts.length;

  // Fast path: Identical page counts and 1:1 match
  if (actualCount === templateCount) {
    let allIdentical = true;
    for (let i = 0; i < actualCount; i++) {
      if (actualPageTexts[i] !== templatePageTexts[i]) {
        allIdentical = false;
        break;
      }
    }

    if (allIdentical) {
      /** @type {import('./types').PageAlignmentEntry[]} */
      const alignedPairs = [];
      for (let i = 1; i <= actualCount; i++) {
        alignedPairs.push({
          actualPage: i,
          templatePage: i,
          similarity: 1.0,
          state: 'MATCHED_IDENTICAL',
        });
      }
      return {
        alignedPairs,
        insertedPages: [],
        deletedPages: [],
        reorderedPages: [],
        modifiedPages: [],
      };
    }
  }

  // Build word sets for all pages
  const actualSets = actualPageTexts.map(getWordSet);
  const templateSets = templatePageTexts.map(getWordSet);

  // Compute Similarity Matrix
  /** @type {number[][]} */
  const matrix = [];
  for (let a = 0; a < actualCount; a++) {
    matrix[a] = [];
    for (let t = 0; t < templateCount; t++) {
      if (actualPageTexts[a] === templatePageTexts[t]) {
        matrix[a][t] = 1.0;
      } else {
        matrix[a][t] = jaccardSimilarity(actualSets[a], templateSets[t]);
      }
    }
  }

  // Greedy best-match alignment with position penalty
  const SIMILARITY_THRESHOLD = 0.35;
  const usedActual = new Set();
  const usedTemplate = new Set();
  /** @type {import('./types').PageAlignmentEntry[]} */
  const alignedPairs = [];
  /** @type {Array<{ actualPage: number, templatePage: number }>} */
  const reorderedPages = [];
  /** @type {number[]} */
  const modifiedPages = [];

  // Pass 1: Look for exact or very high matches (>= 0.85)
  for (let a = 0; a < actualCount; a++) {
    if (usedActual.has(a)) continue;
    let bestT = -1;
    let bestScore = -1;

    for (let t = 0; t < templateCount; t++) {
      if (usedTemplate.has(t)) continue;
      const score = matrix[a][t];
      if (score >= 0.85 && score > bestScore) {
        bestScore = score;
        bestT = t;
      }
    }

    if (bestT !== -1) {
      usedActual.add(a);
      usedTemplate.add(bestT);
      const isIdentical = actualPageTexts[a] === templatePageTexts[bestT];
      const isReordered = a !== bestT;

      /** @type {'MATCHED_IDENTICAL' | 'MATCHED_MODIFIED' | 'REORDERED'} */
      const state = isIdentical
        ? (isReordered ? 'REORDERED' : 'MATCHED_IDENTICAL')
        : 'MATCHED_MODIFIED';

      alignedPairs.push({
        actualPage: a + 1,
        templatePage: bestT + 1,
        similarity: Math.round(bestScore * 1000) / 1000,
        state,
      });

      if (isReordered) {
        reorderedPages.push({ actualPage: a + 1, templatePage: bestT + 1 });
      }
      if (!isIdentical) {
        modifiedPages.push(a + 1);
      }
    }
  }

  // Pass 2: Map remaining pages above threshold
  for (let a = 0; a < actualCount; a++) {
    if (usedActual.has(a)) continue;
    let bestT = -1;
    let bestScore = -1;

    for (let t = 0; t < templateCount; t++) {
      if (usedTemplate.has(t)) continue;
      const score = matrix[a][t];
      if (score >= SIMILARITY_THRESHOLD && score > bestScore) {
        bestScore = score;
        bestT = t;
      }
    }

    if (bestT !== -1) {
      usedActual.add(a);
      usedTemplate.add(bestT);
      const isIdentical = actualPageTexts[a] === templatePageTexts[bestT];
      const isReordered = a !== bestT;

      alignedPairs.push({
        actualPage: a + 1,
        templatePage: bestT + 1,
        similarity: Math.round(bestScore * 1000) / 1000,
        state: isReordered ? 'REORDERED' : 'MATCHED_MODIFIED',
      });

      if (isReordered) {
        reorderedPages.push({ actualPage: a + 1, templatePage: bestT + 1 });
      }
      if (!isIdentical) {
        modifiedPages.push(a + 1);
      }
    }
  }

  // Identify inserted and deleted pages
  /** @type {number[]} */
  const insertedPages = [];
  for (let a = 0; a < actualCount; a++) {
    if (!usedActual.has(a)) {
      insertedPages.push(a + 1);
    }
  }

  /** @type {number[]} */
  const deletedPages = [];
  for (let t = 0; t < templateCount; t++) {
    if (!usedTemplate.has(t)) {
      deletedPages.push(t + 1);
    }
  }

  alignedPairs.sort((x, y) => x.actualPage - y.actualPage);

  return {
    alignedPairs,
    insertedPages,
    deletedPages,
    reorderedPages,
    modifiedPages,
  };
}

module.exports = {
  alignDocumentPages,
};
