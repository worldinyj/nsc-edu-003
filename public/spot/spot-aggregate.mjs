// CULTURE SPOT · SP track aggregation (track C). Pure functions only: no DOM, no network.
// Input is per-region choice counts only; no per-person records are accepted or returned.
// Suppression keeps small or lopsided distributions from pointing back to individuals.

import { CHOICE_IDS } from "./spot-engine.mjs";

const isCount = value => Number.isInteger(value) && value >= 0;

// aggregate({participants, responses}, {minGroup, minCell})
// responses: { [regionId]: { practice: n, opportunity: n } }
export function aggregate({ participants, responses } = {}, { minGroup = 5, minCell = 3 } = {}) {
  const regionIds = Object.keys(responses ?? {});
  const people = isCount(participants) ? participants : 0;
  if (people < minGroup) {
    return {
      participants: null,
      suppressed: true,
      reason: "small-group",
      // Whole result hidden: regions carry no numbers and no per-region reason.
      regions: Object.fromEntries(regionIds.map(id => [id, { shown: false }])),
    };
  }
  const regions = {};
  for (const regionId of regionIds) {
    const counts = responses[regionId] ?? {};
    const cells = CHOICE_IDS.map(choiceId => (isCount(counts[choiceId]) ? counts[choiceId] : 0));
    const total = cells.reduce((sum, n) => sum + n, 0);
    const missing = people - total;
    let reason = null;
    if (total < minGroup) reason = "sparse-region";
    else if (cells.some(n => n > 0 && n < minCell)) reason = "rare-cell";
    else if (missing > 0 && missing < minCell) reason = "complement";
    else if (missing < 0) reason = "sparse-region"; // inconsistent input: never publish it
    regions[regionId] = reason
      ? { shown: false, reason }
      : { shown: true, total, ...Object.fromEntries(CHOICE_IDS.map((choiceId, i) => [choiceId, cells[i]])) };
  }
  return { participants: people, suppressed: false, regions };
}

// Server helper: turn {token: {regionId: choiceId}} into per-region counts for the given regions.
// Returns counts only; tokens are not carried into the result.
export function regionCountsFromSubmissions(submissionsByToken, regionIds) {
  const responses = Object.fromEntries(regionIds.map(id => [id, Object.fromEntries(CHOICE_IDS.map(c => [c, 0]))]));
  const maps = submissionsByToken instanceof Map ? submissionsByToken.values() : Object.values(submissionsByToken ?? {});
  for (const submitted of maps) {
    const entries = submitted instanceof Map ? submitted.entries() : Object.entries(submitted ?? {});
    for (const [regionId, choiceId] of entries) {
      if (responses[regionId] && CHOICE_IDS.includes(choiceId)) responses[regionId][choiceId] += 1;
    }
  }
  return responses;
}
