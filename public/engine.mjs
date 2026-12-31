export const storageKey = "nsc-edu-003.progress.v1";
export const studyKey = "nsc-edu-003.study.v1";

export function loadProgress(storage, scenes) {
  try {
    const saved = JSON.parse(storage.getItem(storageKey));
    return Object.fromEntries(scenes.map(({ id, spots }) => [
      id, spots.filter(spot => Array.isArray(saved?.[id]) && saved[id].includes(spot.id)).map(spot => spot.id),
    ]));
  } catch {
    return Object.fromEntries(scenes.map(({ id }) => [id, []]));
  }
}

export function saveProgress(storage, progress) {
  try {
    storage.setItem(storageKey, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

export function loadStudy(storage, scenes) {
  const empty = { lastScene: null, review: [], answers: {} };
  try {
    const raw = JSON.parse(storage.getItem(studyKey));
    const validAnswers = scenes.flatMap(({ spots }) => spots.flatMap(({ id, lesson }) => {
      const choice = raw?.answers?.[id];
      return Number.isInteger(choice) && choice >= 0 && choice < lesson.choices.length ? [[id, choice]] : [];
    }));
    return {
      answers: Object.fromEntries(validAnswers),
      lastScene: scenes.some(({ id }) => id === raw?.lastScene) ? raw.lastScene : null,
      review: scenes.flatMap(({ spots }) => spots.filter(({ id }) =>
        Array.isArray(raw?.review) && raw.review.includes(id)).map(({ id }) => id)),
    };
  } catch {
    return empty;
  }
}

export function saveStudy(storage, study) {
  try {
    storage.setItem(studyKey, JSON.stringify(study));
    return true;
  } catch {
    return false;
  }
}

export function hitSpot(spots, x, y) {
  let hit;
  let closest = Infinity;
  for (const spot of spots) {
    const distance = ((x - spot.x) / spot.rx) ** 2 + ((y - spot.y) / spot.ry) ** 2;
    if (distance <= 1 && distance < closest) {
      hit = spot;
      closest = distance;
    }
  }
  return hit;
}

export function percent(count, sampleSize) {
  return Math.round(count * 100 / sampleSize);
}
