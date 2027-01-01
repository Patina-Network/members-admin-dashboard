function careerKey(career: string) {
  return career.toLowerCase();
}

function capitalizeFirst(career: string) {
  return career.charAt(0).toUpperCase() + career.slice(1);
}

export function careerOptions(careers: string[]) {
  const labels = new Map<string, string>();

  for (const career of careers) {
    const key = careerKey(career);

    if (!labels.has(key)) {
      labels.set(key, capitalizeFirst(career));
    }
  }

  return [...labels]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function careerKeys(careers: string[]) {
  return [...new Set(careers.map(careerKey))];
}

export function careersWithKeys(careers: string[], keys: string[]) {
  return careers.filter((career) => keys.includes(careerKey(career)));
}
