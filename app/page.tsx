"use client";

/* Brand assets are tiny local SVGs; image optimization would add overhead here. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState } from "react";
import { analyzeCoach, type CoachDecision } from "./lib/coach";
import {
  averageWeight,
  calculatePortionNutrition,
  completion,
  dateFromKey,
  dateKey,
  emptyTasks,
  fullDate,
  lastDays,
  shortDate,
  sumMealNutrition,
  weightEntries,
  type CheckIn,
  type DailyState,
  type Journal,
  type PlannedMeal,
} from "./lib/journal";

type Profile = {
  name: string;
  age: number;
  height: number;
  weight: number;
  target: number;
  activity: "low" | "medium" | "high";
  pace: number;
  calorieAdjustment: number;
  stepTarget: number;
  recoveryUntil?: string;
};

type CoachRecord = {
  date: string;
  status: CoachDecision["status"];
  title: string;
  action: string;
  applied?: string;
};

type PilotFeedback = {
  date: string;
  rating: "hard" | "okay" | "easy";
  note: string;
  page: "today" | "plan" | "coach" | "progress";
};

type CustomDishDraft = {
  name: string;
  grams: string;
  caloriesPer100: string;
  proteinPer100: string;
};

type FavoriteDish = {
  id: string;
  name: string;
  grams: number;
  caloriesPer100: number;
  proteinPer100: number;
  allergens?: FoodAllergen[];
};

type SavedProduct = {
  id: string;
  name: string;
  caloriesPer100: number;
  proteinPer100: number;
  allergens?: FoodAllergen[];
};

type RecipeIngredientDraft = SavedProduct & {
  grams: string;
  productId: string;
};

type SavedRecipe = {
  id: string;
  name: string;
  servings: number;
  ingredients: Array<{
    productId: string;
    name: string;
    grams: number;
    caloriesPer100: number;
    proteinPer100: number;
    allergens?: FoodAllergen[];
  }>;
};

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type FoodExclusion = "meat" | "fish" | "dairy" | "eggs";
type DietProfile = "balanced" | "vegetarian" | "pescatarian" | "vegan";
type FoodAllergen = "milk" | "eggs_allergen" | "fish_allergen" | "soy" | "wheat" | "nuts" | "sesame";

type AccountUser = { displayName: string; email: string };
type SyncStatus = "local" | "checking" | "saving" | "saved" | "error";
type SyncedState = {
  version: 1;
  profile: Profile;
  journal: Journal;
  checkIns: CheckIn[];
  coachHistory: CoachRecord[];
  foodExclusions: FoodExclusion[];
  dietProfile: DietProfile;
  foodAllergens: FoodAllergen[];
  pilotFeedback: PilotFeedback[];
  favoriteDishes: FavoriteDish[];
  savedProducts: SavedProduct[];
  savedRecipes: SavedRecipe[];
  workoutPlace: WorkoutPlace;
  workoutLimits: WorkoutLimit[];
  onboardingComplete: boolean;
  eveningReminder: boolean;
};

const dietProfileLabels: Record<DietProfile, { title: string; hint: string }> = {
  balanced: { title: "Обычный", hint: "Все группы" },
  vegetarian: { title: "Без мяса", hint: "Без мяса и рыбы" },
  pescatarian: { title: "С рыбой", hint: "Без мяса" },
  vegan: { title: "Растительный", hint: "Без животных продуктов" },
};

const dietProfileExclusions: Record<DietProfile, FoodExclusion[]> = {
  balanced: [],
  vegetarian: ["meat", "fish"],
  pescatarian: ["meat"],
  vegan: ["meat", "fish", "dairy", "eggs"],
};

const foodAllergenLabels: Record<FoodAllergen, string> = {
  milk: "Молоко",
  eggs_allergen: "Яйца",
  fish_allergen: "Рыба",
  soy: "Соя",
  wheat: "Пшеница",
  nuts: "Орехи",
  sesame: "Кунжут",
};

const foodExclusionLabels: Record<FoodExclusion, string> = {
  meat: "Без мяса",
  fish: "Без рыбы",
  dairy: "Без молочного",
  eggs: "Без яиц",
};

const foodTags: Record<string, Array<FoodExclusion | FoodAllergen>> = {
  "Куриное филе": ["meat"],
  "Индейка": ["meat"],
  "Белая рыба": ["fish", "fish_allergen"],
  "Творог 5%": ["dairy", "milk"],
  "Греческий йогурт": ["dairy", "milk"],
  "Кефир 1%": ["dairy", "milk"],
  "Яйца и белки": ["eggs", "eggs_allergen"],
  "Тофу": ["soy"],
  "Соевый напиток": ["soy"],
  "Булгур": ["wheat"],
  "Цельнозерновой хлеб": ["wheat"],
  "Цельнозерновая паста": ["wheat"],
  "Орехи": ["nuts"],
  "Тахини": ["sesame"],
  "Хумус": ["sesame"],
};

const initialProfile: Profile = {
  name: "",
  age: 35,
  height: 165,
  weight: 70,
  target: 65,
  activity: "medium",
  pace: 0.35,
  calorieAdjustment: 0,
  stepTarget: 7000,
};

const dayPlan = [
  { id: "breakfast", time: "08:00", icon: "◒", title: "Соберите сытный завтрак", text: "Яйца или творог + цельнозерновой хлеб + овощи", meta: "≈ 390 ккал · 28 г белка" },
  { id: "walk", time: "12:30", icon: "↗", title: "10 минут пройдитесь", text: "Небольшая прогулка после еды сгладит усталость", meta: "Спокойный темп" },
  { id: "lunch", time: "13:30", icon: "◐", title: "Тарелка без подсчётов", text: "½ овощей · ¼ белка · ¼ крупы или картофеля", meta: "≈ 510 ккал · 36 г белка" },
  { id: "workout", time: "18:30", icon: "◇", title: "Мягкая силовая — 22 минуты", text: "Присед к стулу, тяга резинки, ягодичный мост, жим", meta: "2 круга · без боли и рывков" },
  { id: "dinner", time: "20:00", icon: "◓", title: "Лёгкий ужин", text: "Рыба или птица + тёплые овощи + ложка масла", meta: "≈ 430 ккал · 34 г белка" },
  { id: "sleep", time: "22:45", icon: "☾", title: "Начните замедляться", text: "Уберите яркий экран и подготовьте вещи на завтра", meta: "Цель: 7–8 часов" },
] as const;

const week = [
  { day: "Пн", kind: "Шаги", detail: "7 000" },
  { day: "Вт", kind: "Силовая", detail: "22 мин" },
  { day: "Ср", kind: "Шаги", detail: "7 500" },
  { day: "Чт", kind: "Мобилити", detail: "15 мин" },
  { day: "Пт", kind: "Силовая", detail: "25 мин" },
  { day: "Сб", kind: "Прогулка", detail: "45 мин" },
  { day: "Вс", kind: "Восстановление", detail: "без цели" },
];

const foods = {
  protein: [
    { name: "Куриное филе", portion: "130 г", calories: 215, protein: 40 },
    { name: "Белая рыба", portion: "160 г", calories: 175, protein: 35 },
    { name: "Тофу", portion: "180 г", calories: 220, protein: 27 },
    { name: "Творог 5%", portion: "200 г", calories: 242, protein: 34 },
    { name: "Индейка", portion: "140 г", calories: 210, protein: 39 },
    { name: "Яйца и белки", portion: "2 яйца + 2 белка", calories: 210, protein: 26 },
    { name: "Чечевица", portion: "220 г готовой", calories: 250, protein: 20 },
    { name: "Греческий йогурт", portion: "250 г", calories: 185, protein: 25 },
  ],
  vegetables: [
    { name: "Овощной салат", portion: "250 г", calories: 75, protein: 3 },
    { name: "Запечённые овощи", portion: "250 г", calories: 125, protein: 4 },
    { name: "Брокколи и фасоль", portion: "220 г", calories: 105, protein: 7 },
    { name: "Овощной суп", portion: "300 мл", calories: 110, protein: 4 },
    { name: "Капуста с морковью", portion: "250 г", calories: 90, protein: 4 },
    { name: "Замороженная смесь", portion: "250 г", calories: 115, protein: 6 },
    { name: "Томаты и огурцы", portion: "300 г", calories: 70, protein: 3 },
  ],
  carbs: [
    { name: "Гречка", portion: "150 г готовой", calories: 165, protein: 6 },
    { name: "Картофель", portion: "200 г", calories: 160, protein: 4 },
    { name: "Булгур", portion: "150 г готового", calories: 170, protein: 5 },
    { name: "Цельнозерновой хлеб", portion: "60 г", calories: 145, protein: 6 },
    { name: "Бурый рис", portion: "150 г готового", calories: 170, protein: 4 },
    { name: "Цельнозерновая паста", portion: "160 г готовой", calories: 225, protein: 9 },
    { name: "Овсянка", portion: "50 г сухой", calories: 185, protein: 6 },
  ],
  fats: [
    { name: "Оливковое масло", portion: "1 ч. л.", calories: 45, protein: 0 },
    { name: "Авокадо", portion: "50 г", calories: 80, protein: 1 },
    { name: "Орехи", portion: "15 г", calories: 95, protein: 3 },
    { name: "Семена", portion: "15 г", calories: 85, protein: 3 },
    { name: "Хумус", portion: "35 г", calories: 85, protein: 3 },
    { name: "Тахини", portion: "15 г", calories: 90, protein: 3 },
  ],
  side: [
    { name: "Без добавки", portion: "по желанию", calories: 0, protein: 0 },
    { name: "Яблоко или груша", portion: "1 средний плод", calories: 80, protein: 0 },
    { name: "Ягоды", portion: "150 г", calories: 70, protein: 1 },
    { name: "Кефир 1%", portion: "200 мл", calories: 80, protein: 6 },
    { name: "Соевый напиток", portion: "200 мл", calories: 75, protein: 7 },
  ],
} as const;

type FoodGroup = keyof typeof foods;

const foodGroupLabels: Record<FoodGroup, { number: string; title: string; hint: string }> = {
  protein: { number: "01", title: "Белок", hint: "Основа сытости" },
  vegetables: { number: "02", title: "Овощи", hint: "Половина тарелки" },
  carbs: { number: "03", title: "Гарнир", hint: "Энергия на день" },
  fats: { number: "04", title: "Дополнение", hint: "Вкус и насыщение" },
  side: { number: "05", title: "По желанию", hint: "Фрукт или кисломолочное" },
};

const mealTemplates = [
  { title: "Тёплая домашняя", subtitle: "Курица · гречка · овощи", picks: { protein: 0, vegetables: 1, carbs: 0, fats: 0, side: 0 } },
  { title: "Рыбная лёгкая", subtitle: "Рыба · картофель · салат", picks: { protein: 1, vegetables: 0, carbs: 1, fats: 0, side: 0 } },
  { title: "Без мяса", subtitle: "Тофу · булгур · брокколи", picks: { protein: 2, vegetables: 2, carbs: 2, fats: 2, side: 2 } },
];

const workoutExercises = [
  { id: "squat", name: "Присед к стулу", reps: "10–12 повторов", seconds: 45, cue: "Таз назад, колени смотрят в сторону носков. Коснитесь стула и спокойно встаньте.", alternatives: ["Подъём со стула", "Ягодичный мост"] },
  { id: "row", name: "Тяга полотенца", reps: "12 повторов", seconds: 45, cue: "Сведите лопатки, плечи держите далеко от ушей. Не прогибайтесь в пояснице.", alternatives: ["Тяга резинки", "Лодочка лёжа"] },
  { id: "bridge", name: "Ягодичный мост", reps: "12–15 повторов", seconds: 45, cue: "Толкайтесь пятками, поднимайте таз без рывка. Остановитесь до прогиба в пояснице.", alternatives: ["Отведение ноги стоя", "Разгибание бедра"] },
  { id: "push", name: "Отжимание от стены", reps: "8–12 повторов", seconds: 40, cue: "Корпус остаётся прямым, локти идут немного вниз. Двигайтесь в комфортной амплитуде.", alternatives: ["Жим бутылок лёжа", "Отжимание от стола"] },
  { id: "core", name: "Мёртвый жук", reps: "8 на сторону", seconds: 50, cue: "Поясница мягко прижата. Двигайте рукой и ногой только пока корпус остаётся стабильным.", alternatives: ["Марш лёжа", "Планка у стены"] },
];

const gymWorkoutExercises = [
  { id: "gym-leg", name: "Жим ногами в тренажёре", reps: "10–12 повторов", seconds: 50, cue: "Поставьте стопы устойчиво, выберите лёгкий вес и не выпрямляйте колени резко. Оставляйте 2–3 повтора в запасе.", alternatives: ["Сгибание ног сидя", "Ягодичный мост"] },
  { id: "gym-row", name: "Тяга блока сидя", reps: "10–12 повторов", seconds: 45, cue: "Сядьте устойчиво, ведите локти назад и не тяните вес рывком. Плечи остаются далеко от ушей.", alternatives: ["Тяга с опорой грудью", "Тяга резинки"] },
  { id: "gym-hips", name: "Ягодичный мост в тренажёре", reps: "10–12 повторов", seconds: 50, cue: "Начните с небольшого веса. Поднимайте таз плавно и остановитесь до дискомфорта в пояснице.", alternatives: ["Отведение бедра сидя", "Разгибание бедра в кроссовере"] },
  { id: "gym-chest", name: "Жим от груди в тренажёре", reps: "8–12 повторов", seconds: 45, cue: "Настройте сиденье так, чтобы рукояти были на уровне груди. Держите запястья ровно и не бросайте вес.", alternatives: ["Сведение рук в тренажёре", "Жим гантелей нейтральным хватом"] },
  { id: "gym-core", name: "Жим Палоффа у блока", reps: "8 на сторону", seconds: 50, cue: "Встаньте боком к блоку, держите корпус ровно и медленно выпрямляйте руки перед собой.", alternatives: ["Марш с опорой", "Мёртвый жук на коврике"] },
];

type WorkoutPlace = "home" | "gym";
type WorkoutLimit = "knees" | "back" | "wrists" | "no_jumps";
type WorkoutExercise = { id: string; name: string; reps: string; seconds: number; cue: string; alternatives: readonly string[] };

const workoutLimitLabels: Record<WorkoutLimit, string> = { knees: "Беречь колени", back: "Беречь спину", wrists: "Беречь запястья", no_jumps: "Без прыжков" };

function adaptWorkoutExercises(exercises: readonly WorkoutExercise[], limits: WorkoutLimit[]): WorkoutExercise[] {
  return exercises.map((exercise) => {
    if (limits.includes("knees") && (exercise.id === "squat" || exercise.id === "gym-leg")) return { ...exercise, name: "Ягодичный мост без веса", reps: "10 спокойных повторов", seconds: 40, cue: "Стопы устойчиво на полу. Поднимайте таз плавно и остановитесь при любом дискомфорте.", alternatives: ["Отведение ноги стоя", "Сгибание ног сидя"] };
    if (limits.includes("back") && (exercise.id === "row" || exercise.id === "gym-row")) return { ...exercise, name: exercise.id === "gym-row" ? "Тяга с опорой грудью" : "Тяга резинки сидя", reps: "10 спокойных повторов", seconds: 40, cue: "Используйте опору и лёгкое сопротивление. Не работайте через боль и не увеличивайте амплитуду силой.", alternatives: ["Сведение лопаток без веса", "Спокойная ходьба"] };
    if (limits.includes("wrists") && (exercise.id === "push" || exercise.id === "gym-chest")) return { ...exercise, name: exercise.id === "gym-chest" ? "Сведение рук в тренажёре" : "Жим бутылок лёжа", reps: "8–10 повторов", seconds: 40, cue: "Держите кисть в нейтральном положении и выбирайте только комфортную амплитуду.", alternatives: ["Сведение ладоней без давления", "Разведение рук без веса"] };
    return { ...exercise, alternatives: [...exercise.alternatives] };
  });
}

type QuickCategory = "all" | "low" | "cardio" | "dance" | "boxing" | "fullbody" | "legs" | "core" | "mobility";

const quickCategoryLabels: Record<QuickCategory, string> = { all: "Все", low: "Без прыжков", cardio: "Кардио", dance: "Танцы", boxing: "Бокс", fullbody: "Всё тело", legs: "Ноги", core: "Пресс", mobility: "Мобилити" };

const quickWorkouts = [
  { id: "gentle-cardio", platform: "youtube", category: "low", style: "Без прыжков", title: "Мягкое кардио", duration: "3:00", level: "Лёгкий старт", videoId: "YraWLoZH-QQ", start: 18, end: 198, color: "mint", source: "HASfit" },
  { id: "easy-cardio", platform: "youtube", category: "low", style: "Без прыжков", title: "Кардио для начинающих", duration: "3:00", level: "Спокойно", videoId: "xrOWWN4Rp3k", start: 18, end: 198, color: "sand", source: "Rovena" },
  { id: "cardio-warmup", platform: "youtube", category: "cardio", style: "Кардио", title: "Быстрый разогрев", duration: "3:00", level: "Средний темп", videoId: "X4motwsBq7I", start: 10, end: 190, color: "coral", source: "Flex Fitness" },
  { id: "cardio-burn", platform: "youtube", category: "cardio", style: "Кардио", title: "Три минуты энергии", duration: "3:00", level: "Активно", videoId: "s6VJrVqFuoQ", start: 0, end: 180, color: "dark", source: "Danette May" },
  { id: "solo-daily-cardio", platform: "tiktok", category: "cardio", style: "Табата", title: "Кардио по интервалам", duration: "4:00", level: "Как в примере", videoId: "7594137678971538695", start: 0, end: 239, color: "tiktok", source: "SoloFit" },
  { id: "solo-fatburn-cardio", platform: "tiktok", category: "cardio", style: "Кардио", title: "Кардио без инвентаря", duration: "3:00", level: "Активно", videoId: "7670591469740100882", start: 0, end: 180, color: "tiktok", source: "SoloFit" },
  { id: "dance", platform: "youtube", category: "dance", style: "Танцы", title: "Танцевальный заряд", duration: "3:00", level: "Весело", videoId: "RFfbZV3bwys", start: 10, end: 190, color: "coral", source: "STEEZY" },
  { id: "dance-fun", platform: "youtube", category: "dance", style: "Танцы", title: "Простые движения", duration: "3:00", level: "Начинающим", videoId: "58Qp_aa5ync", start: 5, end: 185, color: "mint", source: "Quick Fit" },
  { id: "dance-low", platform: "youtube", category: "dance", style: "Танцы", title: "Танцы без прыжков", duration: "3:00", level: "Низкая нагрузка", videoId: "LcxzO9FSLfQ", start: 10, end: 190, color: "sand", source: "Pamela Reif" },
  { id: "dance-hiphop", platform: "youtube", category: "dance", style: "Хип-хоп", title: "Хип-хоп кардио", duration: "3:00", level: "Ритмично", videoId: "QKV-KhMjOWA", start: 12, end: 192, color: "dark", source: "PS Fit" },
  { id: "dance-latin", platform: "youtube", category: "dance", style: "Латина", title: "Латина для начинающих", duration: "3:00", level: "Простые шаги", videoId: "9OF-JMekec8", start: 10, end: 190, color: "coral", source: "Fitjessie" },
  { id: "dance-salsa", platform: "youtube", category: "dance", style: "Сальса", title: "Домашняя сальса", duration: "3:00", level: "Начинающим", videoId: "IHTN7RRbJjg", start: 17, end: 197, color: "sand", source: "Ballroom Feed" },
  { id: "dance-afro", platform: "youtube", category: "dance", style: "Афро", title: "Африканский танец", duration: "3:00", level: "Энергично", videoId: "tupILlsZIOM", start: 10, end: 190, color: "mint", source: "BBC Africa · Kukuwa" },
  { id: "dance-zumba", platform: "youtube", category: "dance", style: "Зумба", title: "Быстрая зумба", duration: "3:00", level: "Весело", videoId: "OpQfVC63lmY", start: 5, end: 185, color: "coral", source: "Pure Countdown" },
  { id: "boxing", platform: "youtube", category: "boxing", style: "Бокс", title: "Кардио-бокс", duration: "3:00", level: "Активно", videoId: "9n_WPXgglvc", start: 257, end: 437, color: "dark", source: "fitness__kaykay" },
  { id: "shadow-boxing", platform: "youtube", category: "boxing", style: "Бокс", title: "Шэдоу-бокс", duration: "3:00", level: "Техника", videoId: "yEH_sMUbL30", start: 12, end: 192, color: "coral", source: "Roy King" },
  { id: "boxing-basics", platform: "youtube", category: "boxing", style: "Бокс", title: "Базовые комбинации", duration: "3:00", level: "Начинающим", videoId: "so_bEQS91hE", start: 210, end: 390, color: "dark", source: "Tony Jeffries" },
  { id: "solo-fullbody", platform: "tiktok", category: "fullbody", style: "Всё тело", title: "Три минуты на всё тело", duration: "3:00", level: "Без инвентаря", videoId: "7667632263839960338", start: 0, end: 180, color: "tiktok", source: "SoloFit" },
  { id: "solo-legs", platform: "tiktok", category: "legs", style: "Ноги", title: "Быстрые ноги", duration: "3:00", level: "Без инвентаря", videoId: "7669493543265766663", start: 0, end: 180, color: "tiktok", source: "SoloFit" },
  { id: "solo-core", platform: "tiktok", category: "core", style: "Пресс", title: "Три минуты на пресс", duration: "3:00", level: "На коврике", videoId: "7665426750268017927", start: 0, end: 180, color: "tiktok", source: "SoloFit" },
  { id: "mobility", platform: "youtube", category: "mobility", style: "Мобилити", title: "Разбудить тело", duration: "3:00", level: "Восстановление", videoId: "kvqcPgGSXPE", start: 0, end: 180, color: "sand", source: "Leonardo Fioravanti" },
  { id: "morning-mobility", platform: "youtube", category: "mobility", style: "Мобилити", title: "Утренняя подвижность", duration: "3:00", level: "Мягко", videoId: "cacwri2wio4", start: 8, end: 188, color: "mint", source: "Tom Merrick" },
] as const;

type QuickWorkout = (typeof quickWorkouts)[number];

export default function Home() {
  const todayKey = dateKey();
  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [journal, setJournal] = useState<Journal>({});
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [active, setActive] = useState<"today" | "plan" | "coach" | "progress">("today");
  const [showSetup, setShowSetup] = useState(false);
  const [setupStep, setSetupStep] = useState(1);
  const [onboardingComplete, setOnboardingComplete] = useState(false);
  const [pilotConsent, setPilotConsent] = useState(false);
  const [setupMessage, setSetupMessage] = useState("");
  const [saved, setSaved] = useState(false);
  const [weightDraft, setWeightDraft] = useState(String(initialProfile.weight));
  const [waistDraft, setWaistDraft] = useState("");
  const [weightDate, setWeightDate] = useState(todayKey);
  const [weightNote, setWeightNote] = useState("");
  const [entryMessage, setEntryMessage] = useState("");
  const [checkInDraft, setCheckInDraft] = useState({ hunger: 2, energy: 4, difficulty: 2, stress: 2, sleepQuality: 4, cycle: "not_applicable" as NonNullable<CheckIn["cycle"]>, bloating: false, note: "" });
  const [planMode, setPlanMode] = useState<"week" | "food" | "workout">("week");
  const [mealType, setMealType] = useState<PlannedMeal["type"]>("lunch");
  const [foodPicks, setFoodPicks] = useState<Record<FoodGroup, number>>({ protein: 0, vegetables: 0, carbs: 0, fats: 0, side: 0 });
  const [foodExclusions, setFoodExclusions] = useState<FoodExclusion[]>([]);
  const [dietProfile, setDietProfile] = useState<DietProfile>("balanced");
  const [foodAllergens, setFoodAllergens] = useState<FoodAllergen[]>([]);
  const [allergensOpen, setAllergensOpen] = useState(false);
  const [foodMessage, setFoodMessage] = useState("");
  const [customDishOpen, setCustomDishOpen] = useState(false);
  const [customDish, setCustomDish] = useState<CustomDishDraft>({ name: "", grams: "250", caloriesPer100: "", proteinPer100: "" });
  const [customProductAllergens, setCustomProductAllergens] = useState<FoodAllergen[]>([]);
  const [rememberCustomDish, setRememberCustomDish] = useState(true);
  const [favoriteDishes, setFavoriteDishes] = useState<FavoriteDish[]>([]);
  const [savedProducts, setSavedProducts] = useState<SavedProduct[]>([]);
  const [savedRecipes, setSavedRecipes] = useState<SavedRecipe[]>([]);
  const [recipeOpen, setRecipeOpen] = useState(false);
  const [recipeName, setRecipeName] = useState("");
  const [recipeServings, setRecipeServings] = useState("2");
  const [recipeProductId, setRecipeProductId] = useState("");
  const [recipeIngredientGrams, setRecipeIngredientGrams] = useState("100");
  const [recipeIngredients, setRecipeIngredients] = useState<RecipeIngredientDraft[]>([]);
  const [workoutOpen, setWorkoutOpen] = useState(false);
  const [workoutPlace, setWorkoutPlace] = useState<WorkoutPlace>("home");
  const [workoutLimits, setWorkoutLimits] = useState<WorkoutLimit[]>([]);
  const [exerciseIndex, setExerciseIndex] = useState(0);
  const [exerciseNames, setExerciseNames] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(workoutExercises[0].seconds);
  const [timerRunning, setTimerRunning] = useState(false);
  const [workoutDone, setWorkoutDone] = useState(false);
  const [quickWorkoutOpen, setQuickWorkoutOpen] = useState<QuickWorkout | null>(null);
  const [quickWorkoutFilter, setQuickWorkoutFilter] = useState<QuickCategory>("all");
  const [coachHistory, setCoachHistory] = useState<CoachRecord[]>([]);
  const [coachMessage, setCoachMessage] = useState("");
  const [showReport, setShowReport] = useState(false);
  const [showDataTools, setShowDataTools] = useState(false);
  const [dataMessage, setDataMessage] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState<PilotFeedback["rating"] | null>(null);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [pilotFeedback, setPilotFeedback] = useState<PilotFeedback[]>([]);
  const [eveningReminder, setEveningReminder] = useState(true);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [accountUser, setAccountUser] = useState<AccountUser | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("checking");
  const [syncUpdatedAt, setSyncUpdatedAt] = useState<string | null>(null);
  const [syncReady, setSyncReady] = useState(false);
  const initialSyncStartedRef = useRef(false);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const syncSnapshot = useMemo<SyncedState>(() => ({
    version: 1,
    profile,
    journal,
    checkIns,
    coachHistory,
    foodExclusions,
    dietProfile,
    foodAllergens,
    pilotFeedback,
    favoriteDishes,
    savedProducts,
    savedRecipes,
    workoutPlace,
    workoutLimits,
    onboardingComplete,
    eveningReminder,
  }), [profile, journal, checkIns, coachHistory, foodExclusions, dietProfile, foodAllergens, pilotFeedback, favoriteDishes, savedProducts, savedRecipes, workoutPlace, workoutLimits, onboardingComplete, eveningReminder]);

  useEffect(() => {
    try {
      const storedProfile = localStorage.getItem("forma80-profile");
      const storedJournal = localStorage.getItem("forma80-journal");
      const legacyDaily = localStorage.getItem("forma80-daily");
      const storedCheckIns = localStorage.getItem("forma80-checkins");
      const storedCoachHistory = localStorage.getItem("forma80-coach-history");
      const storedReminder = localStorage.getItem("forma80-evening-reminder");
      const storedFoodExclusions = localStorage.getItem("forma80-food-exclusions");
      const storedDietProfile = localStorage.getItem("forma80-diet-profile");
      const storedFoodAllergens = localStorage.getItem("forma80-food-allergens");
      const storedFeedback = localStorage.getItem("forma80-feedback");
      const storedFavoriteDishes = localStorage.getItem("forma80-favorite-dishes");
      const storedSavedProducts = localStorage.getItem("forma80-saved-products");
      const storedSavedRecipes = localStorage.getItem("forma80-saved-recipes");
      const storedWorkoutPlace = localStorage.getItem("forma80-workout-place");
      const storedWorkoutLimits = localStorage.getItem("forma80-workout-limits");
      const completedOnboarding = localStorage.getItem("forma80-onboarding-complete") === "true";
      // Hydrating device-local pilot state after mount is intentional.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOnboardingComplete(completedOnboarding);
      setShowSetup(!completedOnboarding);
      if (!completedOnboarding && !storedProfile) setProfile({ ...initialProfile, name: "" });
      if (storedProfile) {
        const parsedProfile = { ...initialProfile, ...JSON.parse(storedProfile) };
        setProfile(parsedProfile);
        setWeightDraft(String(parsedProfile.weight));
      }
      if (storedJournal) {
        const parsedJournal: Journal = JSON.parse(storedJournal);
        setJournal(parsedJournal);
        const latestStoredWeight = weightEntries(parsedJournal).at(-1)?.weight;
        if (latestStoredWeight) setWeightDraft(String(latestStoredWeight));
      } else {
        const migratedTasks = legacyDaily ? { ...emptyTasks(), ...JSON.parse(legacyDaily) } : emptyTasks();
        setJournal({
          [todayKey]: {
            date: todayKey,
            tasks: migratedTasks,
            weight: initialProfile.weight,
            updatedAt: new Date().toISOString(),
          },
        });
      }
      if (storedCheckIns) {
        const parsedCheckIns: CheckIn[] = JSON.parse(storedCheckIns);
        setCheckIns(parsedCheckIns);
        const todayCheckIn = parsedCheckIns.find((item) => item.date === todayKey);
        if (todayCheckIn) setCheckInDraft({ hunger: todayCheckIn.hunger, energy: todayCheckIn.energy, difficulty: todayCheckIn.difficulty, stress: todayCheckIn.stress ?? 2, sleepQuality: todayCheckIn.sleepQuality ?? 4, cycle: todayCheckIn.cycle ?? "not_applicable", bloating: todayCheckIn.bloating ?? false, note: todayCheckIn.note });
      }
      if (storedCoachHistory) setCoachHistory(JSON.parse(storedCoachHistory));
      if (storedReminder !== null) setEveningReminder(storedReminder === "true");
      if (storedFoodExclusions) setFoodExclusions(JSON.parse(storedFoodExclusions));
      if (storedDietProfile && Object.hasOwn(dietProfileLabels, storedDietProfile)) setDietProfile(storedDietProfile as DietProfile);
      if (storedFoodAllergens) {
        const parsedAllergens = JSON.parse(storedFoodAllergens) as FoodAllergen[];
        setFoodAllergens(parsedAllergens);
        if (parsedAllergens.length) setAllergensOpen(true);
      }
      if (storedFeedback) setPilotFeedback(JSON.parse(storedFeedback));
      if (storedFavoriteDishes) setFavoriteDishes(JSON.parse(storedFavoriteDishes));
      if (storedSavedProducts) setSavedProducts(JSON.parse(storedSavedProducts));
      if (storedSavedRecipes) setSavedRecipes(JSON.parse(storedSavedRecipes));
      if (storedWorkoutPlace === "home" || storedWorkoutPlace === "gym") setWorkoutPlace(storedWorkoutPlace);
      if (storedWorkoutLimits) setWorkoutLimits(JSON.parse(storedWorkoutLimits));
    } catch {
      setJournal({ [todayKey]: { date: todayKey, tasks: emptyTasks(), weight: initialProfile.weight, updatedAt: new Date().toISOString() } });
    } finally {
      setHydrated(true);
    }
  }, [todayKey]);

  useEffect(() => {
    localStorage.setItem("forma80-evening-reminder", String(eveningReminder));
  }, [eveningReminder]);

  useEffect(() => {
    localStorage.setItem("forma80-food-exclusions", JSON.stringify(foodExclusions));
    localStorage.setItem("forma80-diet-profile", dietProfile);
    localStorage.setItem("forma80-food-allergens", JSON.stringify(foodAllergens));
    const effectiveExclusions = [...new Set([...dietProfileExclusions[dietProfile], ...foodExclusions])];
    // Keep the selected plate valid when a user excludes its current product.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFoodPicks((current) => {
      const next = { ...current };
      (Object.keys(foods) as FoodGroup[]).forEach((group) => {
        const selected = foods[group][next[group]];
        if (selected && !(foodTags[selected.name] ?? []).some((tag) => effectiveExclusions.includes(tag as FoodExclusion) || foodAllergens.includes(tag as FoodAllergen))) return;
        const firstAllowed = foods[group].findIndex((food) => !(foodTags[food.name] ?? []).some((tag) => effectiveExclusions.includes(tag as FoodExclusion) || foodAllergens.includes(tag as FoodAllergen)));
        next[group] = Math.max(0, firstAllowed);
      });
      return next;
    });
  }, [dietProfile, foodExclusions, foodAllergens]);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    const captureInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", captureInstall);
    return () => window.removeEventListener("beforeinstallprompt", captureInstall);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem("forma80-profile", JSON.stringify(profile));
    localStorage.setItem("forma80-journal", JSON.stringify(journal));
    localStorage.setItem("forma80-checkins", JSON.stringify(checkIns));
    localStorage.setItem("forma80-coach-history", JSON.stringify(coachHistory));
    localStorage.setItem("forma80-feedback", JSON.stringify(pilotFeedback));
    localStorage.setItem("forma80-favorite-dishes", JSON.stringify(favoriteDishes));
    localStorage.setItem("forma80-saved-products", JSON.stringify(savedProducts));
    localStorage.setItem("forma80-saved-recipes", JSON.stringify(savedRecipes));
    localStorage.setItem("forma80-workout-place", workoutPlace);
    localStorage.setItem("forma80-workout-limits", JSON.stringify(workoutLimits));
  }, [profile, journal, checkIns, coachHistory, pilotFeedback, favoriteDishes, savedProducts, savedRecipes, workoutPlace, workoutLimits, hydrated]);

  useEffect(() => {
    if (!hydrated || initialSyncStartedRef.current) return;
    initialSyncStartedRef.current = true;
    let cancelled = false;

    const startSync = async () => {
      setSyncStatus("checking");
      try {
        const accountResponse = await fetch("/api/account", { cache: "no-store" });
        if (accountResponse.status === 401) {
          if (!cancelled) setSyncStatus("local");
          return;
        }
        if (!accountResponse.ok) throw new Error("account unavailable");
        const accountPayload = await accountResponse.json() as { user: AccountUser };
        if (cancelled) return;
        setAccountUser(accountPayload.user);

        const syncResponse = await fetch("/api/sync", { cache: "no-store" });
        if (!syncResponse.ok) throw new Error("sync unavailable");
        const syncPayload = await syncResponse.json() as { state: SyncedState | null; updatedAt: string | null };
        if (cancelled) return;

        if (syncPayload.state?.version === 1) {
          const remote = syncPayload.state;
          setProfile({ ...initialProfile, ...remote.profile });
          setJournal(remote.journal ?? {});
          setCheckIns(remote.checkIns ?? []);
          setCoachHistory(remote.coachHistory ?? []);
          setFoodExclusions(remote.foodExclusions ?? []);
          setDietProfile(remote.dietProfile ?? "balanced");
          setFoodAllergens(remote.foodAllergens ?? []);
          setPilotFeedback(remote.pilotFeedback ?? []);
          setFavoriteDishes(remote.favoriteDishes ?? []);
          setSavedProducts(remote.savedProducts ?? []);
          setSavedRecipes(remote.savedRecipes ?? []);
          setWorkoutPlace(remote.workoutPlace ?? "home");
          setWorkoutLimits(remote.workoutLimits ?? []);
          setOnboardingComplete(remote.onboardingComplete ?? true);
          setShowSetup(!(remote.onboardingComplete ?? true));
          setEveningReminder(remote.eveningReminder ?? true);
          setWeightDraft(String(weightEntries(remote.journal ?? {}).at(-1)?.weight ?? remote.profile?.weight ?? initialProfile.weight));
          setSyncUpdatedAt(syncPayload.updatedAt);
        } else {
          const uploadResponse = await fetch("/api/sync", {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ state: syncSnapshot }),
          });
          if (!uploadResponse.ok) throw new Error("initial upload failed");
          const uploaded = await uploadResponse.json() as { updatedAt: string | null };
          setSyncUpdatedAt(uploaded.updatedAt);
        }
        if (!cancelled) {
          setSyncReady(true);
          setSyncStatus("saved");
        }
      } catch {
        if (!cancelled) setSyncStatus("error");
      }
    };

    void startSync();
    return () => { cancelled = true; };
  }, [hydrated, syncSnapshot]);

  useEffect(() => {
    if (!hydrated || !syncReady || !accountUser) return;
    const timer = window.setTimeout(async () => {
      setSyncStatus("saving");
      try {
        const response = await fetch("/api/sync", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ state: syncSnapshot }),
        });
        if (!response.ok) throw new Error("save failed");
        const payload = await response.json() as { updatedAt: string | null };
        setSyncUpdatedAt(payload.updatedAt);
        setSyncStatus("saved");
      } catch {
        setSyncStatus("error");
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [accountUser, hydrated, syncReady, syncSnapshot]);

  useEffect(() => {
    if (!timerRunning || !workoutOpen) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((seconds) => {
        if (seconds <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return seconds - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [timerRunning, workoutOpen]);

  const daily = journal[selectedDate]?.tasks ?? emptyTasks();

  const metrics = useMemo(() => {
    const bmr = Math.round(10 * profile.weight + 6.25 * profile.height - 5 * profile.age - 161);
    const factor = profile.activity === "low" ? 1.3 : profile.activity === "medium" ? 1.48 : 1.65;
    const support = Math.round(bmr * factor);
    const deficit = Math.round((profile.pace * 7700) / 7);
    const calories = Math.max(1300, support - deficit + (profile.calorieAdjustment ?? 0));
    const protein = Math.round(profile.weight * 1.55);
    const weeks = Math.max(1, Math.ceil((profile.weight - profile.target) / profile.pace));
    const bmi = profile.weight / Math.pow(profile.height / 100, 2);
    return { bmr, support, calories, protein, weeks, bmi: bmi.toFixed(1) };
  }, [profile]);

  const done = Object.values(daily).filter(Boolean).length;
  const progress = completion(daily);
  const targetDate = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() + metrics.weeks * 7);
    return date.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
  }, [metrics.weeks]);

  const toggle = (id: string) => {
    if (!(id in daily)) return;
    setJournal((old) => ({
      ...old,
      [selectedDate]: {
        ...old[selectedDate],
        date: selectedDate,
        tasks: { ...(old[selectedDate]?.tasks ?? emptyTasks()), [id]: !daily[id as keyof DailyState] },
        updatedAt: new Date().toISOString(),
      },
    }));
  };

  const weights = useMemo(() => weightEntries(journal), [journal]);
  const recentWeights = weights.slice(-14);
  const latestWeight = weights.at(-1)?.weight ?? profile.weight;
  const firstRecentWeight = recentWeights.at(0)?.weight ?? latestWeight;
  const weightChange = latestWeight - firstRecentWeight;
  const sevenDayWeights = weights.filter((entry) => {
    const days = (new Date(todayKey).getTime() - new Date(entry.date).getTime()) / 86400000;
    return days >= 0 && days < 7;
  });
  const sevenDayAverage = averageWeight(sevenDayWeights);
  const calendarDays = lastDays(28);
  const recoveryActive = Boolean(profile.recoveryUntil && profile.recoveryUntil >= todayKey);
  const baseWorkoutExercises = workoutPlace === "gym" ? gymWorkoutExercises : workoutExercises;
  const adaptedWorkoutExercises = adaptWorkoutExercises(baseWorkoutExercises, workoutLimits);
  const activeWorkoutExercises = recoveryActive ? adaptedWorkoutExercises.slice(0, 3).map((exercise) => ({ ...exercise, seconds: Math.max(30, exercise.seconds - 10), reps: exercise.reps.replace(/\d+–\d+|\d+/, "8") })) : adaptedWorkoutExercises;
  const effectiveFoodExclusions = [...new Set([...dietProfileExclusions[dietProfile], ...foodExclusions])];
  const allergensAllowed = (allergens: FoodAllergen[] = []) => !allergens.some((allergen) => foodAllergens.includes(allergen));
  const foodAllowed = (name: string) => !(foodTags[name] ?? []).some((tag) => effectiveFoodExclusions.includes(tag as FoodExclusion) || foodAllergens.includes(tag as FoodAllergen));
  const availableSavedProducts = savedProducts.filter((product) => allergensAllowed(product.allergens));
  const selectedFoods = (Object.keys(foods) as FoodGroup[]).map((group) => foods[group][foodPicks[group]]);
  const availableTemplates = mealTemplates.filter((template) => (Object.keys(template.picks) as FoodGroup[]).every((group) => foodAllowed(foods[group][template.picks[group]].name)));
  const visibleQuickWorkouts = quickWorkoutFilter === "all" ? quickWorkouts : quickWorkouts.filter((item) => item.category === quickWorkoutFilter);
  const mealCalories = selectedFoods.reduce((sum, food) => sum + food.calories, 0);
  const mealProtein = selectedFoods.reduce((sum, food) => sum + food.protein, 0);
  const customDishGrams = Number(customDish.grams.replace(",", "."));
  const customDishCaloriesPer100 = Number(customDish.caloriesPer100.replace(",", "."));
  const customDishProteinPer100 = customDish.proteinPer100 ? Number(customDish.proteinPer100.replace(",", ".")) : 0;
  const { calories: customDishCalories, protein: customDishProtein } = calculatePortionNutrition(customDishGrams, customDishCaloriesPer100, customDishProteinPer100);
  const selectedRecipeProduct = availableSavedProducts.find((product) => product.id === recipeProductId) ?? availableSavedProducts[0];
  const recipeServingsNumber = Number(recipeServings.replace(",", "."));
  const recipeTotals = recipeIngredients.reduce((total, ingredient) => {
    const nutrition = calculatePortionNutrition(Number(ingredient.grams.replace(",", ".")), ingredient.caloriesPer100, ingredient.proteinPer100);
    return { calories: total.calories + nutrition.calories, protein: total.protein + nutrition.protein };
  }, { calories: 0, protein: 0 });
  const recipePerServing = {
    calories: Number.isFinite(recipeServingsNumber) && recipeServingsNumber > 0 ? Math.round(recipeTotals.calories / recipeServingsNumber) : 0,
    protein: Number.isFinite(recipeServingsNumber) && recipeServingsNumber > 0 ? Math.round(recipeTotals.protein / recipeServingsNumber) : 0,
  };
  const selectedDayMeals = journal[selectedDate]?.meals ?? [];
  const dayNutrition = sumMealNutrition(selectedDayMeals);
  const calorieDifference = metrics.calories - dayNutrition.calories;
  const currentExercise = activeWorkoutExercises[exerciseIndex] ?? activeWorkoutExercises[0];
  const workoutCompleted = journal[todayKey]?.workout?.completed ?? [];
  const coachDecision = useMemo(() => analyzeCoach(journal, checkIns, profile, todayKey), [journal, checkIns, profile, todayKey]);
  const lastAppliedCoach = coachHistory.find((item) => item.applied);
  const coachCooldownDays = lastAppliedCoach ? Math.floor((dateFromKey(todayKey).getTime() - dateFromKey(lastAppliedCoach.date).getTime()) / 86400000) : 99;
  const coachAdjustmentLocked = coachCooldownDays < 7;
  const latestReportCheckIn = [...checkIns].sort((a, b) => b.date.localeCompare(a.date))[0];

  const saveWeight = () => {
    const value = Number(weightDraft.replace(",", "."));
    const waist = waistDraft ? Number(waistDraft.replace(",", ".")) : undefined;
    if (!Number.isFinite(value) || value < 35 || value > 300) {
      setEntryMessage("Проверьте вес: допустимый диапазон 35–300 кг.");
      return;
    }
    setJournal((old) => ({
      ...old,
      [weightDate]: {
        ...old[weightDate],
        date: weightDate,
        tasks: old[weightDate]?.tasks ?? emptyTasks(),
        weight: Math.round(value * 10) / 10,
        waist: waist && waist >= 40 && waist <= 250 ? Math.round(waist * 10) / 10 : old[weightDate]?.waist,
        note: weightNote.trim() || old[weightDate]?.note,
        updatedAt: new Date().toISOString(),
      },
    }));
    if (!weights.length || weightDate >= weights.at(-1)!.date) setProfile((old) => ({ ...old, weight: Math.round(value * 10) / 10 }));
    setEntryMessage("Измерение сохранено");
    setTimeout(() => setEntryMessage(""), 1800);
  };

  const editWeight = (date: string) => {
    const entry = journal[date];
    setWeightDate(date);
    setWeightDraft(entry?.weight ? String(entry.weight) : "");
    setWaistDraft(entry?.waist ? String(entry.waist) : "");
    setWeightNote(entry?.note ?? "");
    document.getElementById("weight-entry")?.scrollIntoView({ behavior: "smooth" });
  };

  const saveCheckIn = () => {
    const next: CheckIn = { date: todayKey, ...checkInDraft };
    setCheckIns((old) => [...old.filter((item) => item.date !== todayKey), next].sort((a, b) => a.date.localeCompare(b.date)));
    setEntryMessage("Недельная сверка сохранена");
    setTimeout(() => setEntryMessage(""), 1800);
  };

  const addMealToToday = () => {
    const typeLabels = { breakfast: "Завтрак", lunch: "Обед", dinner: "Ужин" };
    const meal: PlannedMeal = {
      id: `${todayKey}-${mealType}`,
      type: mealType,
      title: `${typeLabels[mealType]} собран`,
      components: selectedFoods.map((food) => `${food.name} — ${food.portion}`),
      calories: mealCalories,
      protein: mealProtein,
    };
    setJournal((old) => {
      const entry = old[todayKey];
      return {
        ...old,
        [todayKey]: {
          ...entry,
          date: todayKey,
          tasks: { ...(entry?.tasks ?? emptyTasks()), [mealType]: true },
          meals: [...(entry?.meals ?? []).filter((item) => item.type !== mealType), meal],
          updatedAt: new Date().toISOString(),
        },
      };
    });
    setFoodMessage(`${typeLabels[mealType]} добавлен в маршрут на сегодня`);
    setTimeout(() => setFoodMessage(""), 2200);
  };

  const addCustomDishToToday = () => {
    const name = customDish.name.trim();
    if (!name) {
      setFoodMessage("Напишите название блюда");
      return;
    }
    if (!Number.isFinite(customDishGrams) || customDishGrams < 1 || customDishGrams > 2000) {
      setFoodMessage("Проверьте вес блюда: от 1 до 2 000 г");
      return;
    }
    if (!Number.isFinite(customDishCaloriesPer100) || customDishCaloriesPer100 < 0 || customDishCaloriesPer100 > 900) {
      setFoodMessage("Проверьте калорийность: от 0 до 900 ккал на 100 г");
      return;
    }
    if (!Number.isFinite(customDishProteinPer100) || customDishProteinPer100 < 0 || customDishProteinPer100 > 100) {
      setFoodMessage("Проверьте белок: от 0 до 100 г на 100 г продукта");
      return;
    }
    if (!allergensAllowed(customProductAllergens)) {
      setFoodMessage("Это блюдо содержит выбранный аллерген — проверьте состав");
      return;
    }
    const typeLabels = { breakfast: "Завтрак", lunch: "Обед", dinner: "Ужин" };
    const meal: PlannedMeal = {
      id: `${todayKey}-${mealType}`,
      type: mealType,
      title: `${typeLabels[mealType]}: ${name}`,
      components: [`${Math.round(customDishGrams)} г · ${customDishCaloriesPer100} ккал на 100 г`],
      calories: customDishCalories,
      protein: customDishProtein,
      customDish: { name, grams: customDishGrams, caloriesPer100: customDishCaloriesPer100, proteinPer100: customDishProteinPer100, allergens: customProductAllergens },
    };
    setJournal((old) => {
      const entry = old[todayKey];
      return {
        ...old,
        [todayKey]: {
          ...entry,
          date: todayKey,
          tasks: { ...(entry?.tasks ?? emptyTasks()), [mealType]: true },
          meals: [...(entry?.meals ?? []).filter((item) => item.type !== mealType), meal],
          updatedAt: new Date().toISOString(),
        },
      };
    });
    if (rememberCustomDish) {
      const favorite: FavoriteDish = { id: name.toLocaleLowerCase("ru-RU"), name, grams: customDishGrams, caloriesPer100: customDishCaloriesPer100, proteinPer100: customDishProteinPer100, allergens: customProductAllergens };
      setFavoriteDishes((current) => [favorite, ...current.filter((item) => item.id !== favorite.id)].slice(0, 12));
    }
    setFoodMessage(`${name}: ${customDishCalories} ккал добавлено в маршрут`);
    setCustomDish({ name: "", grams: "250", caloriesPer100: "", proteinPer100: "" });
    setCustomProductAllergens([]);
    setCustomDishOpen(false);
    setTimeout(() => setFoodMessage(""), 2600);
  };

  const chooseFavoriteDish = (dish: FavoriteDish) => {
    if (!allergensAllowed(dish.allergens)) {
      setFoodMessage("Блюдо скрыто из-за выбранного аллергена");
      return;
    }
    setCustomDish({ name: dish.name, grams: String(dish.grams), caloriesPer100: String(dish.caloriesPer100), proteinPer100: dish.proteinPer100 ? String(dish.proteinPer100) : "" });
    setCustomProductAllergens(dish.allergens ?? []);
    setCustomDishOpen(true);
    setRememberCustomDish(false);
  };

  const saveProductToLibrary = () => {
    const name = customDish.name.trim();
    if (!name) {
      setFoodMessage("Напишите название продукта");
      return;
    }
    if (!Number.isFinite(customDishCaloriesPer100) || customDishCaloriesPer100 < 0 || customDishCaloriesPer100 > 900) {
      setFoodMessage("Проверьте калорийность: от 0 до 900 ккал на 100 г");
      return;
    }
    if (!Number.isFinite(customDishProteinPer100) || customDishProteinPer100 < 0 || customDishProteinPer100 > 100) {
      setFoodMessage("Проверьте белок: от 0 до 100 г на 100 г продукта");
      return;
    }
    const product: SavedProduct = {
      id: name.toLocaleLowerCase("ru-RU"),
      name,
      caloriesPer100: customDishCaloriesPer100,
      proteinPer100: customDishProteinPer100,
      allergens: customProductAllergens,
    };
    setSavedProducts((current) => [product, ...current.filter((item) => item.id !== product.id)].slice(0, 24));
    setFoodMessage(`${name} сохранён в «Мои продукты»`);
    setTimeout(() => setFoodMessage(""), 2400);
  };

  const chooseSavedProduct = (product: SavedProduct) => {
    if (!allergensAllowed(product.allergens)) {
      setFoodMessage("Продукт скрыт из-за выбранного аллергена");
      return;
    }
    setCustomDish((dish) => ({
      ...dish,
      name: product.name,
      caloriesPer100: String(product.caloriesPer100),
      proteinPer100: product.proteinPer100 ? String(product.proteinPer100) : "",
    }));
    setCustomProductAllergens(product.allergens ?? []);
    setCustomDishOpen(true);
  };

  const addRecipeIngredient = () => {
    const grams = Number(recipeIngredientGrams.replace(",", "."));
    if (!selectedRecipeProduct) {
      setFoodMessage("Сначала сохраните хотя бы один продукт");
      return;
    }
    if (!Number.isFinite(grams) || grams < 1 || grams > 5000) {
      setFoodMessage("Проверьте вес ингредиента: от 1 до 5 000 г");
      return;
    }
    const ingredient: RecipeIngredientDraft = { ...selectedRecipeProduct, productId: selectedRecipeProduct.id, grams: String(grams) };
    setRecipeIngredients((current) => {
      const existing = current.find((item) => item.productId === ingredient.productId);
      if (!existing) return [...current, ingredient];
      const combinedGrams = Number(existing.grams.replace(",", ".")) + grams;
      return current.map((item) => item.productId === ingredient.productId ? { ...item, grams: String(combinedGrams) } : item);
    });
    setRecipeIngredientGrams("100");
  };

  const chooseSavedRecipe = (recipe: SavedRecipe) => {
    if (recipe.ingredients.some((ingredient) => !allergensAllowed(ingredient.allergens))) {
      setFoodMessage("Рецепт содержит выбранный аллерген");
      return;
    }
    setRecipeName(recipe.name);
    setRecipeServings(String(recipe.servings));
    setRecipeIngredients(recipe.ingredients.map((ingredient) => ({ ...ingredient, id: ingredient.productId, grams: String(ingredient.grams) })));
    setRecipeOpen(true);
  };

  const saveRecipeToToday = () => {
    const name = recipeName.trim();
    if (!name) {
      setFoodMessage("Напишите название рецепта");
      return;
    }
    if (!Number.isInteger(recipeServingsNumber) || recipeServingsNumber < 1 || recipeServingsNumber > 20) {
      setFoodMessage("Количество порций — от 1 до 20");
      return;
    }
    if (!recipeIngredients.length) {
      setFoodMessage("Добавьте хотя бы один ингредиент");
      return;
    }
    if (recipeIngredients.some((ingredient) => !allergensAllowed(ingredient.allergens))) {
      setFoodMessage("Уберите ингредиент с выбранным аллергеном");
      return;
    }
    const ingredients = recipeIngredients.map((ingredient) => ({
      productId: ingredient.productId,
      name: ingredient.name,
      grams: Number(ingredient.grams.replace(",", ".")),
      caloriesPer100: ingredient.caloriesPer100,
      proteinPer100: ingredient.proteinPer100,
      allergens: ingredient.allergens,
    }));
    const recipe: SavedRecipe = { id: name.toLocaleLowerCase("ru-RU"), name, servings: recipeServingsNumber, ingredients };
    setSavedRecipes((current) => [recipe, ...current.filter((item) => item.id !== recipe.id)].slice(0, 20));
    const typeLabels = { breakfast: "Завтрак", lunch: "Обед", dinner: "Ужин" };
    const meal: PlannedMeal = {
      id: `${todayKey}-${mealType}`,
      type: mealType,
      title: `${typeLabels[mealType]}: ${name}`,
      components: ingredients.map((ingredient) => `${ingredient.name} ${Math.round(ingredient.grams / recipeServingsNumber)} г`),
      calories: recipePerServing.calories,
      protein: recipePerServing.protein,
      recipe,
    };
    setJournal((old) => {
      const entry = old[todayKey];
      return {
        ...old,
        [todayKey]: {
          ...entry,
          date: todayKey,
          tasks: { ...(entry?.tasks ?? emptyTasks()), [mealType]: true },
          meals: [...(entry?.meals ?? []).filter((item) => item.type !== mealType), meal],
          updatedAt: new Date().toISOString(),
        },
      };
    });
    setFoodMessage(`${name}: ${recipePerServing.calories} ккал на порцию добавлено в маршрут`);
    setRecipeName("");
    setRecipeServings("2");
    setRecipeIngredients([]);
    setRecipeOpen(false);
    setTimeout(() => setFoodMessage(""), 2600);
  };

  const editPlannedMeal = (meal: PlannedMeal) => {
    setMealType(meal.type);
    setPlanMode("food");
    setActive("plan");
    if (meal.customDish) {
      setCustomDish({ name: meal.customDish.name, grams: String(meal.customDish.grams), caloriesPer100: String(meal.customDish.caloriesPer100), proteinPer100: meal.customDish.proteinPer100 ? String(meal.customDish.proteinPer100) : "" });
      setCustomDishOpen(true);
      setRememberCustomDish(false);
      setCustomProductAllergens((meal.customDish.allergens ?? []) as FoodAllergen[]);
    }
    if (meal.recipe) chooseSavedRecipe(meal.recipe);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deletePlannedMeal = (date: string, type: PlannedMeal["type"]) => {
    setJournal((current) => ({
      ...current,
      [date]: {
        ...current[date],
        date,
        tasks: current[date]?.tasks ?? emptyTasks(),
        meals: (current[date]?.meals ?? []).filter((meal) => meal.type !== type),
        updatedAt: new Date().toISOString(),
      },
    }));
  };

  const chooseWorkoutPlace = (place: WorkoutPlace) => {
    setWorkoutPlace(place);
    setExerciseIndex(0);
    setExerciseNames({});
    setTimerRunning(false);
  };

  const toggleWorkoutLimit = (limit: WorkoutLimit) => {
    setWorkoutLimits((current) => {
      const next = current.includes(limit) ? current.filter((item) => item !== limit) : [...current, limit];
      if (limit === "no_jumps" && next.includes("no_jumps")) setQuickWorkoutFilter("low");
      return next;
    });
    setExerciseIndex(0);
    setExerciseNames({});
    setTimerRunning(false);
  };

  const startWorkout = () => {
    const firstIncomplete = activeWorkoutExercises.findIndex((exercise) => !workoutCompleted.includes(exercise.id));
    const nextIndex = firstIncomplete === -1 ? 0 : firstIncomplete;
    setExerciseIndex(nextIndex);
    setSecondsLeft(activeWorkoutExercises[nextIndex].seconds);
    setTimerRunning(false);
    setWorkoutDone(false);
    setWorkoutOpen(true);
  };

  const completeExercise = () => {
    const completed = [...new Set([...workoutCompleted, currentExercise.id])];
    const isLast = exerciseIndex >= activeWorkoutExercises.length - 1;
    setJournal((old) => {
      const entry = old[todayKey];
      return {
        ...old,
        [todayKey]: {
          ...entry,
          date: todayKey,
          tasks: { ...(entry?.tasks ?? emptyTasks()), workout: isLast },
          workout: { completed, finished: isLast, updatedAt: new Date().toISOString() },
          updatedAt: new Date().toISOString(),
        },
      };
    });
    setTimerRunning(false);
    if (isLast) {
      setWorkoutDone(true);
    } else {
      const next = exerciseIndex + 1;
      setExerciseIndex(next);
      setSecondsLeft(activeWorkoutExercises[next].seconds);
    }
  };

  const replaceExercise = () => {
    const choices = [currentExercise.name, ...currentExercise.alternatives];
    const currentName = exerciseNames[currentExercise.id] ?? currentExercise.name;
    const nextName = choices[(choices.indexOf(currentName) + 1) % choices.length];
    setExerciseNames((old) => ({ ...old, [currentExercise.id]: nextName }));
  };

  const completeQuickWorkout = () => {
    if (!quickWorkoutOpen) return;
    setJournal((old) => {
      const entry = old[todayKey];
      return {
        ...old,
        [todayKey]: {
          ...entry,
          date: todayKey,
          tasks: { ...(entry?.tasks ?? emptyTasks()), workout: true },
          quickWorkouts: [...new Set([...(entry?.quickWorkouts ?? []), quickWorkoutOpen.id])],
          updatedAt: new Date().toISOString(),
        },
      };
    });
    setQuickWorkoutOpen(null);
    setFoodMessage("Движение отмечено в сегодняшнем маршруте");
    setTimeout(() => setFoodMessage(""), 2200);
  };

  const applyCoachAdjustment = () => {
    const suggestion = coachDecision.suggestedAdjustment;
    if (!suggestion || coachAdjustmentLocked) return;
    const recoveryEnd = new Date();
    recoveryEnd.setDate(recoveryEnd.getDate() + 7);
    setProfile((old) => suggestion.type === "calories"
      ? { ...old, calorieAdjustment: (old.calorieAdjustment ?? 0) + suggestion.value }
      : suggestion.type === "steps"
        ? { ...old, stepTarget: Math.max(3000, (old.stepTarget ?? 7000) + suggestion.value) }
        : { ...old, recoveryUntil: dateKey(recoveryEnd) });
    setCoachHistory((old) => [{ date: todayKey, status: coachDecision.status, title: coachDecision.title, action: coachDecision.action, applied: suggestion.label }, ...old.filter((item) => item.date !== todayKey)]);
    setCoachMessage(`Принято: ${suggestion.label}. Следующая оценка — не раньше чем через 7 дней.`);
  };

  const downloadBackup = () => {
    const backup = { version: 1, exportedAt: new Date().toISOString(), profile, journal, checkIns, coachHistory, foodExclusions, dietProfile, foodAllergens, pilotFeedback, favoriteDishes, savedProducts, savedRecipes, workoutPlace, workoutLimits };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `forma-backup-${todayKey}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setDataMessage("Копия сохранена в загрузки");
  };

  const restoreBackup = async (file?: File) => {
    if (!file) return;
    try {
      const restored = JSON.parse(await file.text()) as {
        version?: number;
        profile?: Profile;
        journal?: Journal;
        checkIns?: CheckIn[];
        coachHistory?: CoachRecord[];
        foodExclusions?: FoodExclusion[];
        dietProfile?: DietProfile;
        foodAllergens?: FoodAllergen[];
        pilotFeedback?: PilotFeedback[];
        favoriteDishes?: FavoriteDish[];
        savedProducts?: SavedProduct[];
        savedRecipes?: SavedRecipe[];
        workoutPlace?: WorkoutPlace;
        workoutLimits?: WorkoutLimit[];
      };
      if (restored.version !== 1 || !restored.profile || !restored.journal || !Array.isArray(restored.checkIns) || !Array.isArray(restored.coachHistory)) throw new Error("invalid backup");
      setProfile({ ...initialProfile, ...restored.profile });
      setJournal(restored.journal);
      setCheckIns(restored.checkIns);
      setCoachHistory(restored.coachHistory);
      if (restored.foodExclusions) setFoodExclusions(restored.foodExclusions);
      if (restored.dietProfile && Object.hasOwn(dietProfileLabels, restored.dietProfile)) setDietProfile(restored.dietProfile);
      if (restored.foodAllergens) {
        setFoodAllergens(restored.foodAllergens);
        if (restored.foodAllergens.length) setAllergensOpen(true);
      }
      if (restored.pilotFeedback) setPilotFeedback(restored.pilotFeedback);
      if (restored.favoriteDishes) setFavoriteDishes(restored.favoriteDishes);
      if (restored.savedProducts) setSavedProducts(restored.savedProducts);
      if (restored.savedRecipes) setSavedRecipes(restored.savedRecipes);
      if (restored.workoutPlace) setWorkoutPlace(restored.workoutPlace);
      if (restored.workoutLimits) setWorkoutLimits(restored.workoutLimits);
      const restoredWeights = weightEntries(restored.journal);
      setWeightDraft(String(restoredWeights.at(-1)?.weight ?? restored.profile.weight));
      setDataMessage("Готово — данные восстановлены");
    } catch {
      setDataMessage("Не удалось прочитать файл. Выберите копию Forma в формате JSON.");
    } finally {
      if (backupInputRef.current) backupInputRef.current.value = "";
    }
  };

  const installApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setDataMessage("Forma установлена");
    setInstallPrompt(null);
  };

  const saveSetup = () => {
    if (!profile.name.trim()) {
      setSetupStep(1);
      setSetupMessage("Напишите имя, чтобы Forma могла обращаться к вам.");
      return;
    }
    if (!pilotConsent) {
      setSetupStep(4);
      setSetupMessage("Подтвердите условия пилота, чтобы начать маршрут.");
      return;
    }
    localStorage.setItem("forma80-onboarding-complete", "true");
    localStorage.setItem("forma80-consent-at", new Date().toISOString());
    setOnboardingComplete(true);
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      setShowSetup(false);
      setSetupStep(1);
    }, 700);
  };

  const continueSetup = () => {
    setSetupMessage("");
    if (setupStep === 1 && !profile.name.trim()) {
      setSetupMessage("Напишите имя, чтобы продолжить.");
      return;
    }
    if (setupStep === 4 && !pilotConsent) {
      setSetupMessage("Нужно подтвердить оба понятных условия ниже.");
      return;
    }
    setSetupStep((step) => Math.min(5, step + 1));
  };

  const savePilotFeedback = () => {
    if (!feedbackRating) {
      setDataMessage("Выберите, насколько удобно было пользоваться Forma.");
      return;
    }
    setPilotFeedback((current) => [{ date: new Date().toISOString(), rating: feedbackRating, note: feedbackNote.trim(), page: active }, ...current]);
    setFeedbackRating(null);
    setFeedbackNote("");
    setFeedbackOpen(false);
    setDataMessage(accountUser ? "Спасибо — отзыв сохранён и синхронизирован с вашим аккаунтом." : "Спасибо — отзыв сохранён на этом устройстве и попадёт в резервную копию.");
  };

  const deleteAllData = async () => {
    if (accountUser) {
      try {
        const response = await fetch("/api/sync", { method: "DELETE" });
        if (!response.ok) throw new Error("delete failed");
      } catch {
        setDataMessage("Не удалось удалить серверную копию. Проверьте соединение и повторите.");
        return;
      }
    }
    Object.keys(localStorage).filter((key) => key.startsWith("forma80-")).forEach((key) => localStorage.removeItem(key));
    window.location.reload();
  };

  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Forma — на главную">
          <span className="brand-mark"><img src="/favicon.svg" alt="" /></span>
          <span>forma</span>
        </a>
        <nav aria-label="Основная навигация">
          <button className={active === "today" ? "active" : ""} onClick={() => setActive("today")}>Сегодня</button>
          <button className={active === "plan" ? "active" : ""} onClick={() => setActive("plan")}>План</button>
          <button className={active === "coach" ? "active" : ""} onClick={() => setActive("coach")}>Коуч</button>
          <button className={active === "progress" ? "active" : ""} onClick={() => setActive("progress")}>Прогресс</button>
        </nav>
        <div className="account-area">
          {accountUser ? <div className="sync-account"><span title={syncUpdatedAt ? `Последнее сохранение: ${syncUpdatedAt}` : undefined}>{syncStatus === "saving" ? "Сохраняю…" : syncStatus === "error" ? "Ошибка синхронизации" : "Синхронизировано"}</span><small>{accountUser.email}</small><a href="/signout-with-chatgpt?return_to=%2F">Выйти</a></div> : <a className="sign-in-link" href="/signin-with-chatgpt?return_to=%2F" onClick={(event) => { if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") { event.preventDefault(); setDataMessage("Вход доступен в опубликованной версии Forma. Локально данные продолжают храниться в этом браузере."); setShowDataTools(true); } }}>Войти и синхронизировать</a>}
          <button className="profile-button" onClick={() => setShowSetup(true)} aria-label="Настроить профиль">
            <span>{profile.name.trim().charAt(0).toUpperCase() || accountUser?.displayName.trim().charAt(0).toUpperCase() || "F"}</span><i>Настроить</i>
          </button>
        </div>
      </header>

      <section className="shell" id="top">
        <aside className="coach-card">
          <div className="coach-topline"><span>Ваш маршрут</span><b>Неделя 1 из {metrics.weeks}</b></div>
          <div className="route-line"><span style={{ width: `${Math.max(4, 100 / metrics.weeks)}%` }} /></div>
          <div className="coach-message">
            <div className="coach-avatar"><img src="/app-icon.svg" alt="" /></div>
            <div>
              <p className="eyebrow">Ваш проводник</p>
              <h2>{done < 3 ? `Доброе утро, ${profile.name}` : `Отличный ритм, ${profile.name}`}</h2>
              <p>{done < 3 ? "Сегодня не нужно быть идеальной. Просто пройдите три понятных шага — я покажу каждый." : `Уже выполнено ${done} из 7 действий. Осталось совсем немного.`}</p>
            </div>
          </div>
          <button className="coach-next" onClick={() => document.getElementById("next-step")?.scrollIntoView({ behavior: "smooth" })}>
            <span><small>Следующий шаг</small><strong>{done === 0 ? "Позавтракайте без спешки" : "Продолжить план дня"}</strong></span>
            <span className="arrow">→</span>
          </button>
        </aside>

        {active === "today" && eveningReminder && new Date().getHours() >= 19 && (
          <button className="evening-nudge" onClick={() => document.getElementById("next-step")?.scrollIntoView({ behavior: "smooth" })}>
            <span>☾</span><span><strong>Мягкое завершение дня</strong><small>Отметьте сделанное — даже один шаг считается.</small></span><b>Посмотреть →</b>
          </button>
        )}

        {active === "today" && (
          <>
            <section className="hero-grid">
              <div className="hero-copy">
              <div className="date-line">
                <p className="eyebrow">{fullDate(selectedDate)}</p>
                {selectedDate !== todayKey && <button onClick={() => setSelectedDate(todayKey)}>Вернуться к сегодня</button>}
              </div>
                <h1>Ваш день,<br /><em>по шагам.</em></h1>
                <p className="lead">Не думайте обо всём пути сразу. Сегодня достаточно выполнить базу и сохранить энергию.</p>
                <div className="day-score">
                  <div className="ring" style={{ "--score": `${progress * 3.6}deg` } as React.CSSProperties}><span>{progress}<small>%</small></span></div>
                  <div><strong>{done === 0 ? "Спокойный старт" : done < 5 ? "Вы на верном пути" : "День почти собран"}</strong><p>{done} из 7 опор дня отмечено</p></div>
                </div>
              </div>
              <div className="numbers-card">
                <p className="eyebrow">Ориентиры, не экзамен</p>
                <div className="big-number"><strong>{metrics.calories}</strong><span>ккал<br />на день</span></div>
                <div className="number-row">
                  <div><strong>{metrics.protein} г</strong><span>белок</span></div>
                  <div><strong>1,8 л</strong><span>вода</span></div>
                  <div><strong>{(profile.stepTarget ?? 7000).toLocaleString("ru-RU")}</strong><span>шаги</span></div>
                </div>
                <p className="note">Коридор ±100 ккал — это нормально. Важнее средняя неделя.</p>
              </div>
            </section>

            <section className="daily-nutrition" aria-label="Питание за день">
              <div className="daily-nutrition-head"><div><p className="eyebrow">Питание за день</p><h2>{selectedDayMeals.length ? "Считаем без лишней строгости" : "Добавьте первый приём пищи"}</h2></div><button onClick={() => { setMealType("breakfast"); setPlanMode("food"); setActive("plan"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>{selectedDayMeals.length ? "Добавить или изменить" : "Добавить блюдо"} →</button></div>
              <div className="nutrition-progress"><span style={{ width: `${Math.min(100, (dayNutrition.calories / metrics.calories) * 100)}%` }} /></div>
              <div className="nutrition-totals"><div><span>Добавлено</span><strong>{dayNutrition.calories}</strong><small>ккал</small></div><div><span>{calorieDifference >= 0 ? "Осталось до ориентира" : "Выше ориентира"}</span><strong>{Math.abs(calorieDifference)}</strong><small>ккал</small></div><div><span>Белок</span><strong>{dayNutrition.protein}</strong><small>из ≈ {metrics.protein} г</small></div></div>
              {selectedDayMeals.length > 0 && <div className="nutrition-meals">{selectedDayMeals.map((meal) => <span key={meal.id}><b>{meal.type === "breakfast" ? "Завтрак" : meal.type === "lunch" ? "Обед" : "Ужин"}</b>{meal.calories} ккал</span>)}</div>}
              <p>{calorieDifference < 0 ? "Это не провал: ориентир допускает обычные колебания. Смотрите на среднюю неделю." : "Учитываются только блюда, которые вы добавили в Forma."}</p>
            </section>

            <section className="section" id="next-step">
              <div className="section-heading"><div><p className="eyebrow">{selectedDate === todayKey ? "Маршрут на сегодня" : `Дневник за ${shortDate(selectedDate)}`}</p><h2>Шесть простых действий</h2></div><span className="soft-badge">≈ {metrics.calories} ккал · без запретов</span></div>
              <div className="timeline">
                {dayPlan.map((item) => {
                  const checked = daily[item.id as keyof DailyState];
                  const plannedMeal = journal[selectedDate]?.meals?.find((meal) => meal.type === item.id);
                  return (
                    <article className={`timeline-item ${checked ? "done" : ""}`} key={item.id}>
                      <time>{item.time}</time>
                      <span className="timeline-icon">{item.icon}</span>
                      <div className="timeline-copy"><h3>{plannedMeal?.title ?? item.title}</h3><p>{plannedMeal ? plannedMeal.components.join(" · ") : item.text}</p><small>{plannedMeal ? `≈ ${plannedMeal.calories} ккал · ${plannedMeal.protein} г белка` : item.meta}</small>{plannedMeal && <div className="meal-actions"><button className="meal-edit" onClick={() => editPlannedMeal(plannedMeal)}>{plannedMeal.customDish ? "Изменить блюдо" : "Заменить продукты"} ↻</button><button className="meal-delete" onClick={() => deletePlannedMeal(selectedDate, plannedMeal.type)} aria-label={`Удалить ${plannedMeal.title}`}>Удалить</button></div>}</div>
                      <button onClick={() => toggle(item.id)} aria-label={checked ? `Отменить: ${item.title}` : `Отметить: ${item.title}`}>{checked ? "✓" : "○"}<span>{checked ? "Готово" : "Отметить"}</span></button>
                    </article>
                  );
                })}
              </div>
            </section>

            <section className="support-grid">
              <article className="water-card">
                <div><p className="eyebrow">Маленькая опора</p><h2>Вода без гонки</h2><p>Стакан сейчас и бутылка рядом — этого достаточно, чтобы начать.</p></div>
                <button className={daily.water ? "checked" : ""} onClick={() => toggle("water")}><span>{daily.water ? "✓" : "+"}</span>{daily.water ? "Отмечено" : "Добавить стакан"}</button>
              </article>
              <article className="why-card">
                <p className="eyebrow">Почему этот план реалистичен</p>
                <h2>Минус {profile.pace.toFixed(2).replace(".", ",")} кг в неделю</h2>
                <p>Мягкий дефицит помогает сохранить мышцы, настроение и возможность жить обычной жизнью.</p>
                <div><span>Старт <b>{profile.weight} кг</b></span><span>Ориентир <b>{profile.target} кг</b></span><span>Примерно <b>{targetDate}</b></span></div>
              </article>
            </section>
          </>
        )}

        {active === "plan" && (
          <section className="section tab-page">
            <div className="plan-hero">
              <div><p className="eyebrow">Ваш рабочий план</p><h1>Соберите день<br /><em>под себя.</em></h1></div>
              <p className="lead">План — не жёсткое меню. Выбирайте доступные продукты и комфортное движение, а Forma сохранит их в сегодняшнем маршруте.</p>
            </div>
            <div className="plan-switch" role="tablist" aria-label="Разделы плана">
              <button className={planMode === "week" ? "active" : ""} onClick={() => setPlanMode("week")}>Неделя</button>
              <button className={planMode === "food" ? "active" : ""} onClick={() => setPlanMode("food")}>Конструктор питания</button>
              <button className={planMode === "workout" ? "active" : ""} onClick={() => setPlanMode("workout")}>Тренировка</button>
            </div>

            {planMode === "week" && <>
              <div className="week-intro"><div><p className="eyebrow">Неделя 1 · адаптация</p><h2>Ритм, который можно повторить</h2></div><p>Две короткие силовые, ежедневные шаги и один день без целей. Нагрузка растёт только вместе с вашей готовностью.</p></div>
              <div className="week-grid">
                {week.map((item, index) => <article key={item.day} className={index === (new Date().getDay() + 6) % 7 ? "current" : ""}><span>{item.day}</span><div className="day-symbol">{index === 1 || index === 4 ? "◇" : index === 6 ? "☾" : "↗"}</div><h3>{item.kind}</h3><p>{item.detail}</p></article>)}
              </div>
              <div className="plan-details">
                <button onClick={() => setPlanMode("food")}><span className="detail-num">01</span><div><h2>Питание</h2><p>Собрать тарелку из доступных продуктов и добавить её в сегодняшний маршрут.</p><b>Открыть конструктор →</b></div></button>
                <button onClick={() => setPlanMode("workout")}><span className="detail-num">02</span><div><h2>Движение</h2><p>Пройти короткую домашнюю тренировку с таймером и понятной техникой.</p><b>Начать тренировку →</b></div></button>
                <article><span className="detail-num">03</span><div><h2>Восстановление</h2><p>Сон и спокойный день входят в программу наравне с тренировками.</p></div></article>
              </div>
            </>}

            {planMode === "food" && <section className="food-builder">
              <div className="tool-heading"><div><p className="eyebrow">Без весов и сложных рецептов</p><h2>Соберите свою тарелку</h2><p>Выберите по одному варианту из каждой группы. Порции уже рассчитаны как спокойный ориентир.</p></div><div className="meal-type" aria-label="Приём пищи"><button className={mealType === "breakfast" ? "active" : ""} onClick={() => setMealType("breakfast")}>Завтрак</button><button className={mealType === "lunch" ? "active" : ""} onClick={() => setMealType("lunch")}>Обед</button><button className={mealType === "dinner" ? "active" : ""} onClick={() => setMealType("dinner")}>Ужин</button></div></div>
              <div className="nutrition-settings">
                <div className="food-preferences"><div><strong>Как вы питаетесь?</strong><span>Выберите один понятный профиль.</span></div><div>{(Object.keys(dietProfileLabels) as DietProfile[]).map((item) => <button key={item} className={dietProfile === item ? "selected" : ""} aria-pressed={dietProfile === item} onClick={() => setDietProfile(item)}>{dietProfileLabels[item].title}</button>)}</div></div>
                <div className="food-preferences"><div><strong>Дополнительно не ем</strong><span>Forma запомнит выбор и скроет эти продукты.</span></div><div><button className={foodExclusions.length === 0 ? "selected" : ""} onClick={() => setFoodExclusions([])}>Ничего</button>{(Object.keys(foodExclusionLabels) as FoodExclusion[]).map((item) => <button key={item} className={foodExclusions.includes(item) ? "selected" : ""} aria-pressed={foodExclusions.includes(item)} onClick={() => setFoodExclusions((current) => current.includes(item) ? current.filter((value) => value !== item) : [...current, item])}>{foodExclusionLabels[item]}</button>)}</div></div>
                <div className={`allergen-settings ${foodAllergens.length ? "active" : ""}`}><button className="allergen-toggle" onClick={() => setAllergensOpen((open) => !open)} aria-expanded={allergensOpen}><span>!</span><div><strong>Пищевая аллергия</strong><small>{foodAllergens.length ? `Выбрано: ${foodAllergens.length}` : "Указать только подтверждённые аллергены"}</small></div><b>{allergensOpen ? "Скрыть" : "Указать"}</b></button>{allergensOpen && <div className="allergen-panel"><div>{(Object.keys(foodAllergenLabels) as FoodAllergen[]).map((allergen) => <button key={allergen} className={foodAllergens.includes(allergen) ? "selected" : ""} aria-pressed={foodAllergens.includes(allergen)} onClick={() => setFoodAllergens((current) => current.includes(allergen) ? current.filter((item) => item !== allergen) : [...current, allergen])}>{foodAllergenLabels[allergen]}</button>)}</div><p><strong>Важно:</strong> Forma скрывает только известные ингредиенты. Всегда проверяйте упаковку и предупреждения о возможных следах аллергена.</p><a href="https://www.fda.gov/food/buy-store-serve-safe-food/food-allergies-what-you-need-know" target="_blank" rel="noreferrer">FDA · безопасность при пищевой аллергии ↗</a></div>}</div>
              </div>
              <div className="template-row">
                <span>Быстрый выбор</span>
                {availableTemplates.map((template) => <button key={template.title} onClick={() => setFoodPicks(template.picks)}><strong>{template.title}</strong><small>{template.subtitle}</small></button>)}
              </div>
              {favoriteDishes.length > 0 && <div className="favorite-dishes"><span>Любимые блюда</span><div>{favoriteDishes.map((dish) => { const allowed = allergensAllowed(dish.allergens); return <div key={dish.id} className={allowed ? "" : "blocked-food"}><button disabled={!allowed} onClick={() => chooseFavoriteDish(dish)}><strong>{dish.name}</strong><small>{allowed ? `${calculatePortionNutrition(dish.grams, dish.caloriesPer100, dish.proteinPer100).calories} ккал · ${dish.grams} г` : "Скрыто: аллерген"}</small></button><button className="favorite-remove" onClick={() => setFavoriteDishes((current) => current.filter((item) => item.id !== dish.id))} aria-label={`Удалить ${dish.name} из любимых`}>×</button></div>; })}</div></div>}
              {savedProducts.length > 0 && <div className="favorite-dishes saved-products"><span>Мои продукты</span><div>{savedProducts.map((product) => { const allowed = allergensAllowed(product.allergens); return <div key={product.id} className={allowed ? "" : "blocked-food"}><button disabled={!allowed} onClick={() => chooseSavedProduct(product)}><strong>{product.name}</strong><small>{allowed ? `${product.caloriesPer100} ккал · ${product.proteinPer100} г белка / 100 г` : "Скрыто: аллерген"}</small></button><button className="favorite-remove" onClick={() => setSavedProducts((current) => current.filter((item) => item.id !== product.id))} aria-label={`Удалить ${product.name} из моих продуктов`}>×</button></div>; })}</div></div>}
              {savedRecipes.length > 0 && <div className="favorite-dishes saved-recipes"><span>Мои рецепты</span><div>{savedRecipes.map((recipe) => { const total = recipe.ingredients.reduce((sum, ingredient) => sum + calculatePortionNutrition(ingredient.grams, ingredient.caloriesPer100, ingredient.proteinPer100).calories, 0); const allowed = recipe.ingredients.every((ingredient) => allergensAllowed(ingredient.allergens)); return <div key={recipe.id} className={allowed ? "" : "blocked-food"}><button disabled={!allowed} onClick={() => chooseSavedRecipe(recipe)}><strong>{recipe.name}</strong><small>{allowed ? `${Math.round(total / recipe.servings)} ккал · 1 порция` : "Скрыто: аллерген"}</small></button><button className="favorite-remove" onClick={() => setSavedRecipes((current) => current.filter((item) => item.id !== recipe.id))} aria-label={`Удалить рецепт ${recipe.name}`}>×</button></div>; })}</div></div>}
              <div className={`custom-dish ${customDishOpen ? "open" : ""}`}>
                <button className="custom-dish-toggle" onClick={() => setCustomDishOpen((open) => !open)} aria-expanded={customDishOpen}><span>＋</span><div><strong>Добавить своё блюдо</strong><small>Вес × ккал на 100 г — Forma посчитает итог</small></div><b>{customDishOpen ? "Скрыть" : "Добавить"}</b></button>
                {customDishOpen && <div className="custom-dish-form">
                  <label className="custom-dish-name">Название блюда<input value={customDish.name} onChange={(event) => setCustomDish((dish) => ({ ...dish, name: event.target.value }))} placeholder="Например, плов домашний" /></label>
                  <label>Вес порции, г<input type="number" min="1" max="2000" inputMode="decimal" value={customDish.grams} onChange={(event) => setCustomDish((dish) => ({ ...dish, grams: event.target.value }))} /></label>
                  <label>Ккал на 100 г<input type="number" min="0" max="900" inputMode="decimal" value={customDish.caloriesPer100} onChange={(event) => setCustomDish((dish) => ({ ...dish, caloriesPer100: event.target.value }))} placeholder="Например, 180" /></label>
                  <label>Белок на 100 г <span>необязательно</span><input type="number" min="0" max="100" inputMode="decimal" value={customDish.proteinPer100} onChange={(event) => setCustomDish((dish) => ({ ...dish, proteinPer100: event.target.value }))} placeholder="Например, 8" /></label>
                  <div className="custom-dish-total"><span>В этой порции</span><strong>{customDishCalories} ккал</strong><small>{customDishProtein > 0 ? `${customDishProtein} г белка` : "белок можно не указывать"}</small></div>
                  <div className="product-allergens"><span>Аллергены в продукте <small>если есть</small></span><div>{(Object.keys(foodAllergenLabels) as FoodAllergen[]).map((allergen) => <button type="button" key={allergen} className={customProductAllergens.includes(allergen) ? "selected" : ""} aria-pressed={customProductAllergens.includes(allergen)} onClick={() => setCustomProductAllergens((current) => current.includes(allergen) ? current.filter((item) => item !== allergen) : [...current, allergen])}>{foodAllergenLabels[allergen]}</button>)}</div></div>
                  <div className="custom-dish-actions"><label><input type="checkbox" checked={rememberCustomDish} onChange={(event) => setRememberCustomDish(event.target.checked)} />Запомнить блюдо</label><div className="custom-dish-buttons"><button className="custom-product-save" onClick={saveProductToLibrary} disabled={!customDish.name.trim() || !customDish.caloriesPer100}>Сохранить продукт</button><button className="custom-dish-add" onClick={addCustomDishToToday} disabled={!customDish.name.trim() || !customDish.caloriesPer100}>Добавить в {mealType === "breakfast" ? "завтрак" : mealType === "lunch" ? "обед" : "ужин"}</button></div></div>
                </div>}
              </div>
              <div className={`recipe-builder ${recipeOpen ? "open" : ""}`}>
                <button className="custom-dish-toggle" onClick={() => setRecipeOpen((open) => !open)} aria-expanded={recipeOpen}><span>≡</span><div><strong>Составить рецепт</strong><small>Несколько продуктов → калории одной порции</small></div><b>{recipeOpen ? "Скрыть" : "Составить"}</b></button>
                {recipeOpen && <div className="recipe-form">
                  {availableSavedProducts.length === 0 ? <p className="recipe-empty">Сначала сохраните подходящие продукты выше — затем соберите из них рецепт.</p> : <>
                    <div className="recipe-basics"><label>Название рецепта<input value={recipeName} onChange={(event) => setRecipeName(event.target.value)} placeholder="Например, сырники" /></label><label>Получится порций<input type="number" min="1" max="20" inputMode="numeric" value={recipeServings} onChange={(event) => setRecipeServings(event.target.value)} /></label></div>
                    <div className="recipe-add-row"><label>Продукт<select value={selectedRecipeProduct?.id ?? ""} onChange={(event) => setRecipeProductId(event.target.value)}>{availableSavedProducts.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label><label>Вес в рецепте, г<input type="number" min="1" max="5000" inputMode="decimal" value={recipeIngredientGrams} onChange={(event) => setRecipeIngredientGrams(event.target.value)} /></label><button onClick={addRecipeIngredient}>Добавить ингредиент</button></div>
                    <div className="recipe-ingredients">{recipeIngredients.length === 0 ? <p>Добавьте продукты по одному.</p> : recipeIngredients.map((ingredient) => { const nutrition = calculatePortionNutrition(Number(ingredient.grams), ingredient.caloriesPer100, ingredient.proteinPer100); return <article key={ingredient.productId}><div><strong>{ingredient.name}</strong><small>{ingredient.grams} г · {nutrition.calories} ккал</small></div><button onClick={() => setRecipeIngredients((current) => current.filter((item) => item.productId !== ingredient.productId))} aria-label={`Убрать ${ingredient.name} из рецепта`}>×</button></article>; })}</div>
                    <div className="recipe-result"><div><span>Весь рецепт</span><strong>{recipeTotals.calories} ккал</strong><small>{recipeTotals.protein} г белка</small></div><div><span>Одна порция</span><strong>{recipePerServing.calories} ккал</strong><small>{recipePerServing.protein} г белка</small></div><button onClick={saveRecipeToToday} disabled={!recipeName.trim() || recipeIngredients.length === 0}>Сохранить и добавить в {mealType === "breakfast" ? "завтрак" : mealType === "lunch" ? "обед" : "ужин"}</button></div>
                  </>}
                </div>}
              </div>
              <div className="builder-layout">
                <div className="food-groups">
                  {(Object.keys(foods) as FoodGroup[]).map((group) => <article key={group} className="food-group"><div className="food-group-title"><span>{foodGroupLabels[group].number}</span><div><h3>{foodGroupLabels[group].title}</h3><p>{foodGroupLabels[group].hint}</p></div></div><div className="food-options">{foods[group].map((food, index) => foodAllowed(food.name) && <button key={food.name} className={foodPicks[group] === index ? "selected" : ""} onClick={() => setFoodPicks((old) => ({ ...old, [group]: index }))}><span>{food.name}</span><small>{food.portion}</small><i>{foodPicks[group] === index ? "✓" : "+"}</i></button>)}</div></article>)}
                </div>
                <aside className="plate-result">
                  <p className="eyebrow">Ваша тарелка</p><div className="plate-visual"><span className="plate-protein">белок</span><span className="plate-veg">овощи</span><span className="plate-carb">гарнир</span><i>+</i></div>
                  <div className="plate-list">{(Object.keys(foods) as FoodGroup[]).map((group) => { const food = foods[group][foodPicks[group]]; return <div key={group}><span>{foodGroupLabels[group].title}</span><strong>{food.name}</strong><small>{food.portion}</small></div>; })}</div>
                  <div className="plate-total"><div><strong>{mealCalories}</strong><span>ккал</span></div><div><strong>{mealProtein} г</strong><span>белка</span></div></div>
                  <button className="add-meal" onClick={addMealToToday}>Добавить в сегодняшний маршрут</button>
                  {foodMessage && <p className="food-message" role="status">{foodMessage}</p>}
                </aside>
              </div>
              <div className="swap-guide"><div><p className="eyebrow">Если продукта нет</p><h2>Меняйте внутри одной группы</h2></div><div>{(Object.keys(foods) as FoodGroup[]).slice(0,3).map((group) => { const selected = foods[group][foodPicks[group]]; const alternatives = foods[group].filter((item, index) => index !== foodPicks[group] && foodAllowed(item.name)).slice(0,2); return <article key={group}><span>{selected.name}</span><b>можно заменить на</b><p>{alternatives.map((item) => item.name).join(" или ")}</p></article>; })}</div></div>
              <div className="food-principle"><span>Принцип выбора</span><p>Разнообразие важнее поиска одного «идеального» продукта. Овощи можно брать свежие, замороженные или приготовленные; белок — из птицы, рыбы, яиц, бобовых, сои или молочных продуктов. Порции здесь являются бытовым ориентиром.</p><a href="https://www.myplate.gov/web/web/eat-healthy/protein-foods" target="_blank" rel="noreferrer">USDA MyPlate · варианты белка ↗</a></div>
            </section>}

            {planMode === "workout" && <section className="workout-builder">
              <div className="tool-heading"><div><p className="eyebrow">{recoveryActive ? "Восстановительная силовая · 12 минут" : `${workoutPlace === "home" ? "Домашняя" : "В зале"} силовая · 22 минуты`}</p><h2>{recoveryActive ? "Три движения без погони" : "Пять движений, один шаг за раз"}</h2><p>{recoveryActive ? `Облегчённый режим действует до ${shortDate(profile.recoveryUntil!)}: меньше объёма, больше запаса сил.` : "Forma покажет технику, запустит таймер и даст спокойную замену для каждого упражнения."}</p></div><div className="workout-status"><strong>{workoutCompleted.filter((id) => activeWorkoutExercises.some((exercise) => exercise.id === id)).length}/{activeWorkoutExercises.length}</strong><span>упражнений сегодня</span></div></div>
              <div className="workout-preferences">
                <div className="workout-place"><span>Где тренируемся?</span><div><button className={workoutPlace === "home" ? "selected" : ""} onClick={() => chooseWorkoutPlace("home")}>⌂ Дома</button><button className={workoutPlace === "gym" ? "selected" : ""} onClick={() => chooseWorkoutPlace("gym")}>◇ В зале</button></div></div>
                <div className="workout-limits"><span>Что бережём?</span><div><button className={workoutLimits.length === 0 ? "selected" : ""} onClick={() => { setWorkoutLimits([]); setExerciseNames({}); }}>Без ограничений</button>{(Object.keys(workoutLimitLabels) as WorkoutLimit[]).map((limit) => <button key={limit} className={workoutLimits.includes(limit) ? "selected" : ""} aria-pressed={workoutLimits.includes(limit)} onClick={() => toggleWorkoutLimit(limit)}>{workoutLimitLabels[limit]}</button>)}</div></div>
                <p><strong>Это настройка комфорта, не лечение.</strong> При хроническом состоянии или устойчивой боли подходящий объём нагрузки лучше согласовать со специалистом.</p>
              </div>
              <div className="quick-workout-heading"><div><p className="eyebrow">Если есть только три минуты</p><h3>Выберите настроение и повторяйте</h3></div><span>Без оборудования · видео откроется здесь</span></div>
              <div className="quick-workout-filters" aria-label="Фильтр быстрых тренировок">{(Object.keys(quickCategoryLabels) as QuickCategory[]).map((category) => <button key={category} className={quickWorkoutFilter === category ? "active" : ""} onClick={() => setQuickWorkoutFilter(category)}>{quickCategoryLabels[category]} <span>{category === "all" ? quickWorkouts.length : quickWorkouts.filter((item) => item.category === category).length}</span></button>)}</div>
              <div className="quick-workout-feed">
                {visibleQuickWorkouts.map((item) => { const completed = journal[todayKey]?.quickWorkouts?.includes(item.id); const cover = item.platform === "youtube" ? `linear-gradient(180deg,transparent 15%,#172620dc 100%),url(https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg)` : "radial-gradient(circle at 70% 22%,#e7755b 0 10%,transparent 11%),linear-gradient(145deg,#253b33 0%,#46695b 52%,#172620 100%)"; return <button key={item.id} className={`quick-workout-card ${item.color}`} onClick={() => setQuickWorkoutOpen(item)}><span className="quick-thumb" style={{ backgroundImage: cover }}>{item.platform === "tiktok" && <small className="tiktok-source">TikTok · оригинал</small>}<i>▶</i><b>{item.duration}</b>{completed && <em>✓ выполнено</em>}</span><span className="quick-copy"><small>{item.style} · {item.level}</small><strong>{item.title}</strong><i>Тренер: {item.source}</i></span></button>; })}
              </div>
              {foodMessage && <p className="quick-workout-message" role="status">{foodMessage}</p>}
              <div className="workout-divider"><span>или полная силовая тренировка</span></div>
              <div className="workout-layout">
                <div className="exercise-list">{activeWorkoutExercises.map((exercise, index) => <article key={exercise.id} className={workoutCompleted.includes(exercise.id) ? "completed" : ""}><span>{String(index + 1).padStart(2,"0")}</span><div><h3>{exerciseNames[exercise.id] ?? exercise.name}</h3><p>{exercise.reps} · {exercise.seconds} секунд</p></div><i>{workoutCompleted.includes(exercise.id) ? "✓" : "○"}</i></article>)}</div>
                <aside className="workout-start"><div className="workout-orbit"><span>{recoveryActive ? "12" : "22"}</span><small>минуты</small></div><h3>{journal[todayKey]?.workout?.finished ? "Тренировка выполнена" : workoutCompleted.length ? "Продолжить с места остановки" : "Готовы начать?"}</h3><p>{workoutPlace === "home" ? "Понадобятся устойчивый стул, полотенце и немного свободного места." : "Используйте лёгкий вес и настройте тренажёр под себя. Оставляйте 2–3 повтора в запасе."}</p><button onClick={startWorkout}>{journal[todayKey]?.workout?.finished ? "Повторить тренировку" : workoutCompleted.length ? "Продолжить →" : "Начать пошагово →"}</button></aside>
              </div>
              <div className="movement-safety"><span>!</span><div><strong>Правило комфорта</strong><p>Мышечное усилие нормально, острая боль — нет. При боли, головокружении или необычной одышке остановитесь. Упражнение всегда можно заменить.</p></div></div>
            </section>}
          </section>
        )}

        {active === "coach" && (
          <section className="section tab-page coach-page">
            <div className="coach-page-hero">
              <div><p className="eyebrow">Адаптивный маршрут</p><h1>Меняем план только<br /><em>когда есть основания.</em></h1><p className="lead">Forma анализирует вес, выполнение и самочувствие. Решение всегда можно проверить: ниже показано, какие данные его сформировали.</p><div className="report-actions"><button onClick={() => setShowReport(true)}>Отчёт специалисту</button><button onClick={() => setShowDataTools(true)}>Ваши данные</button></div></div>
              <div className={`coach-status-orb ${coachDecision.status}`}><span>{coachDecision.status === "collecting" ? `${Math.min(100, Math.round((coachDecision.daysObserved / 14) * 100))}%` : coachDecision.status === "hold" ? "=" : coachDecision.status === "adjust" ? "+" : coachDecision.status === "recover" ? "↘" : coachDecision.status === "cycle" ? "≈" : "!"}</span><small>{coachDecision.status === "collecting" ? "готовность" : "решение"}</small></div>
            </div>

            <div className="coach-readiness">
              <article><span>Период</span><strong>{coachDecision.daysObserved}<small>/14 дней</small></strong><i><b style={{ width: `${Math.min(100, (coachDecision.daysObserved / 14) * 100)}%` }} /></i></article>
              <article><span>Измерения</span><strong>{coachDecision.weightCount}<small>/3 минимум</small></strong><i><b style={{ width: `${Math.min(100, (coachDecision.weightCount / 3) * 100)}%` }} /></i></article>
              <article><span>Выполнение</span><strong>{coachDecision.adherence ?? "—"}<small>{coachDecision.adherence !== null ? "%" : "нет данных"}</small></strong><i><b style={{ width: `${coachDecision.adherence ?? 0}%` }} /></i></article>
              <article><span>Сверка</span><strong>{coachDecision.hunger !== null ? "есть" : "—"}<small>{coachDecision.hunger !== null ? `энергия ${coachDecision.energy}/5` : "нужна 1 запись"}</small></strong><i><b style={{ width: coachDecision.hunger !== null ? "100%" : "0%" }} /></i></article>
            </div>

            <article className={`coach-decision ${coachDecision.status}`}>
              <div className="decision-label"><span>{coachDecision.status === "collecting" ? "Наблюдение" : coachDecision.status === "hold" ? "Сохраняем план" : coachDecision.status === "adjust" ? "Малая корректировка" : coachDecision.status === "recover" ? "Восстановление" : coachDecision.status === "consistency" ? "Упрощение" : coachDecision.status === "cycle" ? "Учитываем цикл" : "Стоп-сигнал"}</span><b>уверенность: {coachDecision.confidence === "high" ? "высокая" : coachDecision.confidence === "medium" ? "средняя" : "пока низкая"}</b></div>
              <div className="decision-body"><div className="decision-mark">{coachDecision.status === "collecting" ? "…" : coachDecision.status === "hold" ? "✓" : coachDecision.status === "adjust" ? "↗" : coachDecision.status === "recover" || coachDecision.status === "cycle" ? "≈" : "!"}</div><div><p className="eyebrow">Решение Forma на сегодня</p><h2>{coachDecision.title}</h2><p>{coachDecision.summary}</p></div></div>
              <div className="decision-action"><div><span>Что делать</span><p>{coachDecision.action}</p></div>{coachDecision.suggestedAdjustment && !coachAdjustmentLocked && <button onClick={applyCoachAdjustment}>Принять: {coachDecision.suggestedAdjustment.label}</button>}{coachAdjustmentLocked && <span className="applied-badge">Повторная оценка через {7 - coachCooldownDays} дн.</span>}</div>
              {coachMessage && <p className="coach-toast" role="status">{coachMessage}</p>}
            </article>

            <div className="coach-explain-grid">
              <section className="coach-reasons"><p className="eyebrow">Почему такое решение</p><h2>Данные, а не догадки</h2><div>{coachDecision.reason.map((reason, index) => <article key={reason}><span>{String(index + 1).padStart(2,"0")}</span><p>{reason}</p></article>)}</div></section>
              <section className="coach-metrics"><p className="eyebrow">Окно анализа</p><div><span>Темп веса<strong>{coachDecision.weeklyRate !== null ? `${coachDecision.weeklyRate.toFixed(2).replace(".", ",")} кг/нед` : "недостаточно данных"}</strong></span><span>Доля массы<strong>{coachDecision.weeklyRatePercent !== null ? `${coachDecision.weeklyRatePercent.toFixed(2).replace(".", ",")}%/нед` : "—"}</strong></span><span>Голод<strong>{coachDecision.hunger !== null ? `${coachDecision.hunger}/5` : "нет сверки"}</strong></span><span>Энергия<strong>{coachDecision.energy !== null ? `${coachDecision.energy}/5` : "нет сверки"}</strong></span></div></section>
            </div>

            {coachDecision.status === "collecting" && <div className="coach-next-data"><div><p className="eyebrow">Следующие шаги</p><h2>Помогите Forma увидеть тренд</h2></div><div><button onClick={() => setActive("progress")}><span>01</span><p><strong>Добавьте вес</strong>2–3 измерения в неделю в похожих условиях.</p></button><button onClick={() => setActive("today")}><span>02</span><p><strong>Отмечайте минимум</strong>Даже неполный день — полезные данные.</p></button><button onClick={() => setActive("progress")}><span>03</span><p><strong>Заполните сверку</strong>Голод и энергия важнее одной цифры на весах.</p></button></div></div>}

            {coachHistory.length > 0 && <section className="coach-history"><div className="section-heading"><div><p className="eyebrow">Журнал решений</p><h2>Что менялось и почему</h2></div></div>{coachHistory.map((record) => <article key={`${record.date}-${record.title}`}><time>{shortDate(record.date)}</time><div><strong>{record.title}</strong><p>{record.action}</p></div><span>{record.applied ?? "Без изменения параметров"}</span></article>)}</section>}

            <section className="coach-method">
              <div><p className="eyebrow">Границы автоматизации</p><h2>Коуч не ставит диагнозы</h2><p>Forma использует консервативные продуктовые правила и никогда не меняет программу по одному дню. При выраженной слабости, боли, признаках РПП, беременности или хронических заболеваниях автоматическое решение не заменяет консультацию специалиста.</p></div>
              <div className="method-rules"><article><span>14+</span><p>дней перед первой корректировкой</p></article><article><span>1</span><p>параметр меняется за один раз</p></article><article><span>7</span><p>дней до повторной оценки</p></article></div>
              <div className="coach-sources"><span>Основа подхода:</span><a href="https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html" target="_blank" rel="noreferrer">CDC · постепенное снижение</a><a href="https://www.niddk.nih.gov/health-information/weight-management/choosing-a-safe-successful-weight-loss-program" target="_blank" rel="noreferrer">NIDDK · безопасные программы</a><a href="https://odphp.health.gov/our-work/nutrition-physical-activity/physical-activity-guidelines/current-guidelines/top-10-things-know" target="_blank" rel="noreferrer">HHS · физическая активность</a></div>
            </section>
          </section>
        )}

        {active === "progress" && (
          <section className="section tab-page">
            <p className="eyebrow">Ваш прогресс</p>
            <h1>Смотрим на тренд,<br /><em>не на один день.</em></h1>
            <p className="lead">Теперь здесь только ваши записи. Вес может меняться из-за воды, соли и цикла — решения принимаем по средней за 2–3 недели.</p>

            <div className="progress-summary">
              <article><span>Последний вес</span><strong>{latestWeight.toFixed(1).replace(".", ",")} <small>кг</small></strong><p>{weights.length} {weights.length === 1 ? "измерение" : "измерений"}</p></article>
              <article><span>Средняя за 7 дней</span><strong>{sevenDayAverage ? sevenDayAverage.toFixed(1).replace(".", ",") : "—"} <small>{sevenDayAverage ? "кг" : ""}</small></strong><p>{sevenDayWeights.length < 3 ? "Добавьте ещё записи" : "Надёжнее одной цифры"}</p></article>
              <article><span>Изменение</span><strong className={weightChange <= 0 ? "positive" : ""}>{recentWeights.length > 1 ? `${weightChange > 0 ? "+" : ""}${weightChange.toFixed(1).replace(".", ",")}` : "—"} <small>{recentWeights.length > 1 ? "кг" : ""}</small></strong><p>По последним {recentWeights.length} записям</p></article>
            </div>

            <div className="progress-grid journal-grid">
              <article className="weight-chart">
                <div className="chart-head"><div><span>История измерений</span><strong>{recentWeights.length ? "Тренд" : "Пока пусто"}</strong></div><span className="trend">последние 14 записей</span></div>
                {recentWeights.length > 1 ? (
                  <div className="real-chart" aria-label="График фактического веса">
                    {recentWeights.map((entry) => {
                      const values = recentWeights.map((item) => item.weight);
                      const min = Math.min(...values) - 0.2;
                      const max = Math.max(...values) + 0.2;
                      const height = 18 + ((entry.weight - min) / Math.max(0.4, max - min)) * 72;
                      return <button key={entry.date} style={{ height: `${height}%` }} title={`${shortDate(entry.date)}: ${entry.weight} кг`} onClick={() => editWeight(entry.date)}><span>{entry.weight.toFixed(1).replace(".", ",")}</span></button>;
                    })}
                  </div>
                ) : <div className="empty-chart"><span>↗</span><p>Добавьте хотя бы два измерения — здесь появится ваш реальный тренд.</p></div>}
                <div className="chart-labels"><span>{recentWeights.length ? shortDate(recentWeights[0].date) : "Первая запись"}</span><span>{recentWeights.length ? shortDate(recentWeights.at(-1)!.date) : "Сегодня"}</span></div>
              </article>

              <article className="weight-entry" id="weight-entry">
                <p className="eyebrow">Новое измерение</p><h2>Записать результат</h2>
                <div className="entry-fields">
                  <label>Дата<input type="date" max={todayKey} value={weightDate} onChange={(e) => { setWeightDate(e.target.value); const entry = journal[e.target.value]; setWeightDraft(entry?.weight ? String(entry.weight) : ""); setWaistDraft(entry?.waist ? String(entry.waist) : ""); setWeightNote(entry?.note ?? ""); }} /></label>
                  <label>Вес, кг<input inputMode="decimal" value={weightDraft} onChange={(e) => setWeightDraft(e.target.value)} placeholder="70,0" /></label>
                  <label>Талия, см <small>необязательно</small><input inputMode="decimal" value={waistDraft} onChange={(e) => setWaistDraft(e.target.value)} placeholder="76" /></label>
                  <label>Заметка <small>необязательно</small><input value={weightNote} onChange={(e) => setWeightNote(e.target.value)} placeholder="Сон, цикл, самочувствие" /></label>
                </div>
                <button className="save-entry" onClick={saveWeight}>Сохранить измерение</button>
                {entryMessage && <p className="entry-message" role="status">{entryMessage}</p>}
              </article>
            </div>

            <section className="calendar-section">
              <div className="section-heading"><div><p className="eyebrow">Последние 28 дней</p><h2>Календарь маршрута</h2></div><span className="calendar-hint">Нажмите на день, чтобы открыть его дневник</span></div>
              <div className="calendar-grid">
                {calendarDays.map((key) => {
                  const entry = journal[key];
                  const score = entry ? completion(entry.tasks) : 0;
                  const date = new Date(`${key}T12:00:00`);
                  return <button key={key} className={`${key === todayKey ? "today" : ""} ${score >= 70 ? "strong" : score > 0 ? "started" : ""}`} onClick={() => { setSelectedDate(key); setActive("today"); window.scrollTo({ top: 0, behavior: "smooth" }); }} aria-label={`Открыть дневник за ${fullDate(key)}`}><span>{date.toLocaleDateString("ru-RU", { weekday: "short" })}</span><strong>{date.getDate()}</strong><i style={{ "--fill": `${score}%` } as React.CSSProperties} /><small>{entry?.weight ? `${entry.weight} кг` : score ? `${score}%` : "—"}</small></button>;
                })}
              </div>
            </section>

            {weights.length > 0 && <section className="history-section">
              <div className="section-heading"><div><p className="eyebrow">Все данные</p><h2>История измерений</h2></div><span className="calendar-hint">Любую запись можно исправить</span></div>
              <div className="history-table">
                {[...weights].reverse().slice(0, 10).map((entry) => <button key={entry.date} onClick={() => editWeight(entry.date)}><span>{fullDate(entry.date)}</span><strong>{entry.weight.toFixed(1).replace(".", ",")} кг</strong><i>{entry.waist ? `талия ${entry.waist} см` : entry.note || "Изменить →"}</i></button>)}
              </div>
            </section>}

            <div className="checkin-card real-checkin">
              <div><p className="eyebrow">Еженедельная сверка</p><h2>Как прошла неделя?</h2><p>Сохраняем самочувствие отдельно от веса. Автокоррекция включится после 14 дней данных.</p></div>
              <div className="checkin-fields">
                <label>Средний голод <b>{checkInDraft.hunger}/5</b><input type="range" min="1" max="5" value={checkInDraft.hunger} onChange={(e) => setCheckInDraft({ ...checkInDraft, hunger: Number(e.target.value) })} /></label>
                <label>Энергия <b>{checkInDraft.energy}/5</b><input type="range" min="1" max="5" value={checkInDraft.energy} onChange={(e) => setCheckInDraft({ ...checkInDraft, energy: Number(e.target.value) })} /></label>
                <label>Сложность плана <b>{checkInDraft.difficulty}/5</b><input type="range" min="1" max="5" value={checkInDraft.difficulty} onChange={(e) => setCheckInDraft({ ...checkInDraft, difficulty: Number(e.target.value) })} /></label>
                <label>Стресс <b>{checkInDraft.stress}/5</b><input type="range" min="1" max="5" value={checkInDraft.stress} onChange={(e) => setCheckInDraft({ ...checkInDraft, stress: Number(e.target.value) })} /></label>
                <label>Качество сна <b>{checkInDraft.sleepQuality}/5</b><input type="range" min="1" max="5" value={checkInDraft.sleepQuality} onChange={(e) => setCheckInDraft({ ...checkInDraft, sleepQuality: Number(e.target.value) })} /></label>
                <label className="cycle-field">Цикл <select value={checkInDraft.cycle} onChange={(e) => setCheckInDraft({ ...checkInDraft, cycle: e.target.value as NonNullable<CheckIn["cycle"]> })}><option value="not_applicable">Не учитывать</option><option value="before">Перед менструацией</option><option value="period">Менструация</option><option value="after">После менструации</option><option value="other">Другая фаза / не уверена</option></select></label>
                <label className="bloating-field"><input type="checkbox" checked={checkInDraft.bloating} onChange={(e) => setCheckInDraft({ ...checkInDraft, bloating: e.target.checked })} />Есть ощущение отёчности или вздутия</label>
                <label>Что повлияло на неделю?<textarea value={checkInDraft.note} onChange={(e) => setCheckInDraft({ ...checkInDraft, note: e.target.value })} placeholder="Сон, стресс, поездка, цикл…" /></label>
                <button onClick={saveCheckIn}>Сохранить сверку →</button>
              </div>
            </div>

            <div className="metric-strip"><div><span>ИМТ</span><strong>{metrics.bmi}</strong><small>ориентир, не диагноз</small></div><div><span>Базовый обмен</span><strong>{metrics.bmr}</strong><small>ккал/сутки, расчётно</small></div><div><span>До цели</span><strong>{Math.max(0, latestWeight - profile.target).toFixed(1).replace(".", ",")} кг</strong><small>≈ {metrics.weeks} недель</small></div></div>
          </section>
        )}

        <section className="safety">
          <span>✚</span><div><strong>Безопасность важнее темпа</strong><p>Проект не заменяет врача. При беременности, РПП, диабете, заболеваниях сердца, почек или щитовидной железы согласуйте снижение веса со специалистом. При слабости, головокружении или боли остановитесь.</p></div>
        </section>
      </section>

      <footer><span>forma · спокойный путь к здоровой форме</span><button onClick={() => setShowDataTools(true)}>Ваши данные и напоминание</button></footer>

      {showSetup && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onboardingComplete && setShowSetup(false)}>
          <section className="setup-modal" role="dialog" aria-modal="true" aria-labelledby="setup-title">
            {onboardingComplete && <button className="close" onClick={() => setShowSetup(false)} aria-label="Закрыть">×</button>}
            <div className="setup-progress"><span style={{ width: `${setupStep * 20}%` }} /></div>
            <p className="eyebrow">Шаг {setupStep} из 5</p>
            {setupStep === 1 && <div className="setup-step"><h2 id="setup-title">Начнём с вашей точки</h2><p>Введите актуальные данные. Без входа они останутся на этом устройстве; после входа Forma сохранит защищённую копию в вашем аккаунте.</p><div className="form-grid"><label>Как обращаться<input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} placeholder="Например, Анна" /></label><label>Возраст<input type="number" min="18" max="90" value={profile.age} onChange={(e) => setProfile({ ...profile, age: Number(e.target.value) })} /></label><label>Рост, см<input type="number" min="130" max="210" value={profile.height} onChange={(e) => setProfile({ ...profile, height: Number(e.target.value) })} /></label><label>Вес сейчас, кг<input type="number" min="40" max="250" step="0.1" value={profile.weight} onChange={(e) => setProfile({ ...profile, weight: Number(e.target.value) })} /></label></div><div className="source-note">Показатели домашних весов приблизительны. Для маршрута важнее динамика и самочувствие, а не одно измерение.</div></div>}
            {setupStep === 2 && <div className="setup-step"><h2 id="setup-title">Выберите направление</h2><p>Цель должна поддерживать жизнь, а не превращать её в марафон ограничений.</p><label className="wide-label">Комфортный вес, кг<input type="number" min="45" max={profile.weight} step="0.5" value={profile.target} onChange={(e) => setProfile({ ...profile, target: Number(e.target.value) })} /></label><div className="choice-grid"><button className={profile.pace === 0.25 ? "selected" : ""} onClick={() => setProfile({ ...profile, pace: 0.25 })}><strong>Бережно</strong><span>≈ 0,25 кг/нед</span></button><button className={profile.pace === 0.35 ? "selected" : ""} onClick={() => setProfile({ ...profile, pace: 0.35 })}><strong>Умеренно</strong><span>≈ 0,35 кг/нед</span></button><button className={profile.pace === 0.5 ? "selected" : ""} onClick={() => setProfile({ ...profile, pace: 0.5 })}><strong>Активно</strong><span>≈ 0,5 кг/нед</span></button></div></div>}
            {setupStep === 3 && <div className="setup-step"><h2 id="setup-title">Как двигаетесь сейчас?</h2><p>Не выбирайте «идеальную себя». План оттолкнётся от реальной недели.</p><div className="choice-list"><button className={profile.activity === "low" ? "selected" : ""} onClick={() => setProfile({ ...profile, activity: "low" })}><span>Спокойно</span><small>Сидячая работа, до 5 000 шагов</small></button><button className={profile.activity === "medium" ? "selected" : ""} onClick={() => setProfile({ ...profile, activity: "medium" })}><span>Умеренно</span><small>5–8 тысяч шагов, 1–2 тренировки</small></button><button className={profile.activity === "high" ? "selected" : ""} onClick={() => setProfile({ ...profile, activity: "high" })}><span>Активно</span><small>Много движения, 3+ тренировки</small></button></div></div>}
            {setupStep === 4 && <div className="setup-step consent-step"><h2 id="setup-title">Перед началом — две вещи</h2><p>Пилот помогает проверить удобство Forma. Это не медицинская программа и не диагностика.</p><label className="consent-check"><input type="checkbox" checked={pilotConsent} onChange={(event) => setPilotConsent(event.target.checked)} /><span><strong>Я понимаю границы пилота</strong>При боли, слабости или ухудшении самочувствия я остановлюсь и обращусь к специалисту.</span></label><div className="privacy-note"><strong>Ваши данные остаются у вас</strong><span>{accountUser ? "Forma хранит записи в браузере и синхронизирует защищённую копию с вашим аккаунтом." : "Без входа Forma хранит записи только в этом браузере. Войти и включить синхронизацию можно в шапке."} Данные можно скачать или полностью удалить в разделе «Ваши данные».</span></div></div>}
            {setupStep === 5 && <div className="setup-step summary-step"><h2 id="setup-title">Маршрут готов</h2><p>Это стартовые ориентиры. Через 14 дней Forma посмотрит на тренд и предложит корректировку.</p><div className="summary-numbers"><div><strong>{metrics.calories}</strong><span>ккал/день</span></div><div><strong>{metrics.protein} г</strong><span>белка</span></div><div><strong>{metrics.weeks}</strong><span>недель</span></div></div><ul><li>3 основных приёма пищи без запретов</li><li>2 короткие силовые в неделю</li><li>Начальная цель — 7 000 шагов</li><li>Еженедельная сверка самочувствия</li></ul></div>}
            {setupMessage && <p className="setup-message" role="alert">{setupMessage}</p>}
            <div className="modal-actions"><button className="back" disabled={setupStep === 1} onClick={() => { setSetupMessage(""); setSetupStep((s) => s - 1); }}>Назад</button><button className="primary" onClick={() => setupStep < 5 ? continueSetup() : saveSetup()}>{saved ? "Сохранено ✓" : setupStep === 5 ? "Начать маршрут" : "Продолжить"}</button></div>
          </section>
        </div>
      )}

      {workoutOpen && (
        <div className="modal-backdrop workout-backdrop" role="presentation">
          <section className="workout-modal" role="dialog" aria-modal="true" aria-labelledby="workout-title">
            <button className="close" onClick={() => { setWorkoutOpen(false); setTimerRunning(false); }} aria-label="Закрыть тренировку">×</button>
            {!workoutDone ? <>
              <div className="workout-modal-top"><span>Упражнение {exerciseIndex + 1} из {activeWorkoutExercises.length}</span><b>{Math.round(((exerciseIndex + 1) / activeWorkoutExercises.length) * 100)}%</b></div>
              <div className="workout-progress"><span style={{ width: `${((exerciseIndex + 1) / activeWorkoutExercises.length) * 100}%` }} /></div>
              <div className="workout-stage">
                <div className="timer-ring" style={{ "--timer": `${(secondsLeft / currentExercise.seconds) * 360}deg` } as React.CSSProperties}><div><strong>{secondsLeft}</strong><span>секунд</span></div></div>
                <div className="exercise-copy"><p className="eyebrow">{currentExercise.reps}</p><h2 id="workout-title">{exerciseNames[currentExercise.id] ?? currentExercise.name}</h2><p>{currentExercise.cue}</p><button className="replace-exercise" onClick={replaceExercise}>Не подходит? Заменить упражнение ↻</button></div>
              </div>
              <div className="technique-steps"><div><span>01</span><p><strong>Подготовьтесь</strong>Примите устойчивое положение и сделайте спокойный вдох.</p></div><div><span>02</span><p><strong>Работайте без рывка</strong>Оставляйте 2–3 повтора в запасе, не идите через боль.</p></div><div><span>03</span><p><strong>Выдох на усилие</strong>Не задерживайте дыхание и сохраняйте свой темп.</p></div></div>
              <div className="workout-controls"><button className="pause" onClick={() => { setSecondsLeft(currentExercise.seconds); setTimerRunning(false); }}>Сбросить</button><button className="timer-toggle" onClick={() => { if (secondsLeft === 0) { setSecondsLeft(currentExercise.seconds); setTimerRunning(true); } else { setTimerRunning((running) => !running); } }}>{timerRunning ? "Пауза" : secondsLeft === 0 ? "Ещё раз" : "Запустить таймер"}</button><button className="exercise-done" onClick={completeExercise}>{exerciseIndex === activeWorkoutExercises.length - 1 ? "Завершить" : "Готово, дальше"} →</button></div>
            </> : <div className="workout-finish"><div className="finish-mark">✓</div><p className="eyebrow">Тренировка завершена</p><h2 id="workout-title">Вы сделали достаточно.</h2><p>{activeWorkoutExercises.length} упражнений отмечены в сегодняшнем маршруте. Сейчас лучше спокойно пройтись, выпить воды и вернуться к обычному дню.</p><div><span><strong>{activeWorkoutExercises.length}</strong> упражнений</span><span><strong>{recoveryActive ? 12 : 22}</strong> минуты</span><span><strong>1</strong> опора дня</span></div><button onClick={() => setWorkoutOpen(false)}>Вернуться к плану</button></div>}
          </section>
        </div>
      )}

      {quickWorkoutOpen && (
        <div className="modal-backdrop quick-video-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setQuickWorkoutOpen(null)}>
          <section className="quick-video-modal" role="dialog" aria-modal="true" aria-labelledby="quick-video-title">
            <button className="close" onClick={() => setQuickWorkoutOpen(null)} aria-label="Закрыть видео">×</button>
            <div className="quick-video-player"><iframe src={quickWorkoutOpen.platform === "tiktok" ? `https://www.tiktok.com/player/v1/${quickWorkoutOpen.videoId}?autoplay=1&loop=0` : `https://www.youtube-nocookie.com/embed/${quickWorkoutOpen.videoId}?start=${quickWorkoutOpen.start}&end=${quickWorkoutOpen.end}&autoplay=1&rel=0`} title={`${quickWorkoutOpen.title} — видео тренировка`} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /></div>
            <div className="quick-video-copy"><p className="eyebrow">{quickWorkoutOpen.style} · {quickWorkoutOpen.duration} · {quickWorkoutOpen.platform === "tiktok" ? "TikTok" : "YouTube"}</p><h2 id="quick-video-title">{quickWorkoutOpen.title}</h2><p>Повторяйте в комфортном темпе. Можно замедлиться, пропустить прыжок или остановиться раньше — движение всё равно считается.</p><div><a href={quickWorkoutOpen.platform === "tiktok" ? `https://www.tiktok.com/@solo_fit/video/${quickWorkoutOpen.videoId}` : `https://www.youtube.com/watch?v=${quickWorkoutOpen.videoId}`} target="_blank" rel="noreferrer">Оригинал автора ↗</a><button onClick={completeQuickWorkout}>Готово, отметить движение ✓</button></div></div>
          </section>
        </div>
      )}

      {showReport && (
        <div className="modal-backdrop report-backdrop" role="presentation">
          <section className="health-report" role="dialog" aria-modal="true" aria-labelledby="report-title">
            <div className="report-toolbar no-print"><button onClick={() => setShowReport(false)}>Закрыть</button><button onClick={() => window.print()}>Печать / сохранить PDF</button></div>
            <header><div><span className="report-brand">forma</span><p>Сводка для совместного обсуждения со специалистом</p></div><div><span>Сформировано</span><strong>{fullDate(todayKey)}</strong></div></header>
            <div className="report-warning">Документ основан на данных пользователя, не является диагнозом и не заменяет медицинскую консультацию.</div>
            <section className="report-title"><p>Персональный отчёт</p><h1 id="report-title">{profile.name}</h1><span>Период наблюдения: {coachDecision.daysObserved} дней · записей веса: {weights.length}</span></section>
            <section className="report-stats"><article><span>Текущий вес</span><strong>{latestWeight.toFixed(1).replace(".", ",")} кг</strong></article><article><span>Цель пользователя</span><strong>{profile.target.toFixed(1).replace(".", ",")} кг</strong></article><article><span>Расчётный ИМТ</span><strong>{metrics.bmi}</strong></article><article><span>Средняя за 7 дней</span><strong>{sevenDayAverage ? `${sevenDayAverage.toFixed(1).replace(".", ",")} кг` : "—"}</strong></article></section>
            <section className="report-block"><div className="report-block-title"><span>01</span><h2>Тренд и выполнение</h2></div><div className="report-two-cols"><p><span>Расчётный темп</span><strong>{coachDecision.weeklyRate !== null ? `${coachDecision.weeklyRate.toFixed(2).replace(".", ",")} кг/нед` : "Недостаточно данных"}</strong></p><p><span>Среднее выполнение</span><strong>{coachDecision.adherence !== null ? `${coachDecision.adherence}%` : "Недостаточно данных"}</strong></p></div>{weights.length > 0 && <table><thead><tr><th>Дата</th><th>Вес</th><th>Талия</th><th>Заметка</th></tr></thead><tbody>{[...weights].reverse().slice(0, 8).map((entry) => <tr key={entry.date}><td>{shortDate(entry.date)}</td><td>{entry.weight.toFixed(1).replace(".", ",")} кг</td><td>{entry.waist ? `${entry.waist} см` : "—"}</td><td>{entry.note ?? "—"}</td></tr>)}</tbody></table>}</section>
            <section className="report-block"><div className="report-block-title"><span>02</span><h2>Последняя сверка</h2></div>{latestReportCheckIn ? <div className="report-checkin"><p>Голод<strong>{latestReportCheckIn.hunger}/5</strong></p><p>Энергия<strong>{latestReportCheckIn.energy}/5</strong></p><p>Сложность<strong>{latestReportCheckIn.difficulty}/5</strong></p><p>Стресс<strong>{latestReportCheckIn.stress ?? "—"}/5</strong></p><p>Сон<strong>{latestReportCheckIn.sleepQuality ?? "—"}/5</strong></p><p>Цикл<strong>{latestReportCheckIn.cycle === "period" ? "менструация" : latestReportCheckIn.cycle === "before" ? "перед менструацией" : latestReportCheckIn.cycle === "after" ? "после менструации" : "не учитывается"}</strong></p></div> : <p className="report-empty">Сверка пока не заполнена.</p>}</section>
            <section className="report-block report-coach-result"><div className="report-block-title"><span>03</span><h2>Текущее решение Forma</h2></div><h3>{coachDecision.title}</h3><p>{coachDecision.summary}</p><strong>{coachDecision.action}</strong></section>
            <footer><span>{accountUser ? "Данные синхронизированы с аккаунтом пользователя." : "Данные хранятся локально на устройстве пользователя."}</span><span>Forma · {todayKey}</span></footer>
          </section>
        </div>
      )}

      {showDataTools && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setShowDataTools(false)}>
          <section className="data-tools-modal" role="dialog" aria-modal="true" aria-labelledby="data-tools-title">
            <button className="close" onClick={() => setShowDataTools(false)} aria-label="Закрыть">×</button>
            <p className="eyebrow">Просто и безопасно</p>
            <h2 id="data-tools-title">Ваши данные</h2>
            <p className="data-tools-lead">{accountUser ? "Прогресс хранится на устройстве и синхронизируется с вашим аккаунтом. Резервную копию также можно скачать вручную." : "Без входа всё хранится только на этом устройстве. Сохраните копию, чтобы не потерять прогресс."}</p>
            <div className="data-tool-list">
              <article><span>↓</span><div><strong>Сохранить копию</strong><p>Один файл со всем прогрессом.</p></div><button onClick={downloadBackup}>Сохранить</button></article>
              <article><span>↑</span><div><strong>Восстановить копию</strong><p>Вернуть данные из файла Forma.</p></div><button onClick={() => backupInputRef.current?.click()}>Выбрать файл</button><input ref={backupInputRef} type="file" accept="application/json,.json" onChange={(event) => restoreBackup(event.target.files?.[0])} hidden /></article>
              <article><span>☾</span><div><strong>Вечерняя подсказка</strong><p>Появится внутри Forma после 19:00.</p></div><button className={eveningReminder ? "toggle-on" : ""} onClick={() => setEveningReminder((enabled) => !enabled)}>{eveningReminder ? "Включена" : "Выключена"}</button></article>
              {installPrompt && <article><span>＋</span><div><strong>Установить Forma</strong><p>Открывать как обычное приложение.</p></div><button onClick={installApp}>Установить</button></article>}
              <article><span>○</span><div><strong>Отзыв о пилоте</strong><p>Что было удобно или непонятно.</p></div><button onClick={() => { setFeedbackOpen((open) => !open); setDeleteConfirm(false); }}>{feedbackOpen ? "Скрыть" : "Оставить"}</button></article>
              <article className="danger-tool"><span>×</span><div><strong>Удалить все данные</strong><p>Полностью очистить профиль и прогресс.</p></div><button onClick={() => { setDeleteConfirm(true); setFeedbackOpen(false); }}>Удалить</button></article>
            </div>
            {feedbackOpen && <div className="pilot-feedback"><strong>Насколько удобно было сегодня?</strong><div>{([['hard', 'Было сложно'], ['okay', 'Нормально'], ['easy', 'Удобно']] as const).map(([value, label]) => <button key={value} className={feedbackRating === value ? "selected" : ""} onClick={() => setFeedbackRating(value)}>{label}</button>)}</div><label>Что стоит улучшить?<textarea value={feedbackNote} onChange={(event) => setFeedbackNote(event.target.value)} placeholder="Можно коротко — одно предложение" /></label><button className="save-feedback" onClick={savePilotFeedback}>Сохранить отзыв</button></div>}
            {deleteConfirm && <div className="delete-confirm" role="alert"><strong>Удалить профиль и весь прогресс?</strong><p>Это действие нельзя отменить. Если данные нужны, сначала сохраните копию.</p><div><button onClick={() => setDeleteConfirm(false)}>Отмена</button><button onClick={deleteAllData}>Да, удалить всё</button></div></div>}
            {dataMessage && <p className="data-message" role="status">{dataMessage}</p>}
            <button className="data-tools-done" onClick={() => setShowDataTools(false)}>Готово</button>
          </section>
        </div>
      )}
    </main>
  );
}
