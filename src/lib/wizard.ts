import { Exercise } from "../db";

export interface WizardFilterOptions {
  silent: boolean | null;
  energy: string | null;
  noSweat: boolean | null;
  tools: string[];
}

export function filterExercises(
  exercises: Exercise[],
  options: WizardFilterOptions,
): Exercise[] {
  let result = [...exercises];

  if (options.silent) {
    result = result.filter(
      (ex) =>
        ["High", "Moderate"].includes(ex.discreetness) &&
        ["Silent", "Low"].includes(ex.noise_level),
    );
  }

  if (options.energy) {
    result = result.filter((ex) => ex.energy_type === options.energy);
  }

  if (options.noSweat) {
    result = result.filter((ex) =>
      ["None", "Low"].includes(ex.sweat_factor),
    );
  }

  if (options.tools.length > 0) {
    const mappedTools = options.tools.map((t) => (t === "Freehand" ? "None" : t));
    result = result.filter((ex) => mappedTools.includes(ex.tools));
  }

  return result;
}

export function buildRoutinePool(
  allExercises: Exercise[],
  options: WizardFilterOptions,
): Exercise[] {
  let pool = filterExercises(allExercises, options);

  // Over-constrained fallback (0 matches):
  // Step 1: relax energy only while keeping tools, silent, and noSweat strict
  if (pool.length === 0 && options.energy) {
    pool = filterExercises(allExercises, {
      ...options,
      energy: null,
    });
  }

  // Step 2: if still empty, restrict strictly to selected tools before full library fallback
  if (pool.length === 0) {
    const toolFiltered =
      options.tools.length > 0
        ? filterExercises(allExercises, {
            silent: null,
            energy: null,
            noSweat: null,
            tools: options.tools,
          })
        : allExercises;

    const base = toolFiltered.length > 0 ? toolFiltered : allExercises;
    pool = base.filter(
      (ex) => ex.difficulty === "Easy" || ex.sweat_factor === "None",
    );
    if (pool.length === 0) pool = base;
  }

  // Diversity padding: only add exercises that still respect selected tools, silent, and noSweat
  if (pool.length > 0 && pool.length < 3) {
    const relaxedEnergyPool = filterExercises(allExercises, {
      ...options,
      energy: null,
    });

    for (const candidate of relaxedEnergyPool) {
      if (!pool.some((p) => p.exercise_id === candidate.exercise_id)) {
        pool.push(candidate);
      }
      if (pool.length >= 4) break;
    }
  }

  return pool;
}
