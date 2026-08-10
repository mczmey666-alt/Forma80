export type DailyState = {
  breakfast: boolean;
  lunch: boolean;
  dinner: boolean;
  water: boolean;
  walk: boolean;
  workout: boolean;
  sleep: boolean;
};

export type DailyEntry = {
  date: string;
  tasks: DailyState;
  weight?: number;
  waist?: number;
  note?: string;
  meals?: PlannedMeal[];
  workout?: WorkoutLog;
  quickWorkouts?: string[];
  updatedAt: string;
};

export type PlannedMeal = {
  id: string;
  type: "breakfast" | "lunch" | "dinner";
  title: string;
  components: string[];
  calories: number;
  protein: number;
  customDish?: {
    name: string;
    grams: number;
    caloriesPer100: number;
    proteinPer100: number;
    allergens?: string[];
  };
  recipe?: {
    id: string;
    name: string;
    servings: number;
    ingredients: Array<{
      productId: string;
      name: string;
      grams: number;
      caloriesPer100: number;
      proteinPer100: number;
      allergens?: string[];
    }>;
  };
};

export type WorkoutLog = {
  completed: string[];
  finished: boolean;
  updatedAt: string;
};

export type Journal = Record<string, DailyEntry>;

export type CheckIn = {
  date: string;
  hunger: number;
  energy: number;
  difficulty: number;
  stress?: number;
  sleepQuality?: number;
  cycle?: "not_applicable" | "before" | "period" | "after" | "other";
  bloating?: boolean;
  note: string;
};

export const emptyTasks = (): DailyState => ({
  breakfast: false,
  lunch: false,
  dinner: false,
  water: false,
  walk: false,
  workout: false,
  sleep: false,
});

export function dateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dateFromKey(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function fullDate(key: string) {
  return dateFromKey(key).toLocaleDateString("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export function shortDate(key: string) {
  return dateFromKey(key).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
}

export function completion(tasks: DailyState) {
  const values = Object.values(tasks);
  return Math.round((values.filter(Boolean).length / values.length) * 100);
}

export function weightEntries(journal: Journal) {
  return Object.values(journal)
    .filter((entry): entry is DailyEntry & { weight: number } => typeof entry.weight === "number")
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function averageWeight(entries: Array<{ weight: number }>) {
  if (!entries.length) return null;
  return entries.reduce((sum, entry) => sum + entry.weight, 0) / entries.length;
}

export function calculatePortionNutrition(grams: number, caloriesPer100: number, proteinPer100 = 0) {
  return {
    calories: Number.isFinite(grams) && Number.isFinite(caloriesPer100) ? Math.round((grams * caloriesPer100) / 100) : 0,
    protein: Number.isFinite(grams) && Number.isFinite(proteinPer100) ? Math.round((grams * proteinPer100) / 100) : 0,
  };
}

export function sumMealNutrition(meals: PlannedMeal[] = []) {
  return meals.reduce((total, meal) => ({
    calories: total.calories + meal.calories,
    protein: total.protein + meal.protein,
  }), { calories: 0, protein: 0 });
}

export function lastDays(count: number, end = new Date()) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(end);
    date.setDate(end.getDate() - (count - 1 - index));
    return dateKey(date);
  });
}
