import { completion, dateFromKey, type CheckIn, type Journal } from "./journal";

export type CoachProfile = {
  height: number;
  weight: number;
  target: number;
  calorieAdjustment?: number;
  stepTarget?: number;
};

export type CoachDecision = {
  status: "collecting" | "hold" | "recover" | "consistency" | "adjust" | "cycle" | "safety";
  title: string;
  summary: string;
  action: string;
  reason: string[];
  confidence: "low" | "medium" | "high";
  daysObserved: number;
  weightCount: number;
  adherence: number | null;
  weeklyRate: number | null;
  weeklyRatePercent: number | null;
  hunger: number | null;
  energy: number | null;
  suggestedAdjustment?: { type: "calories" | "steps" | "recovery"; value: number; label: string };
};

const DAY = 86_400_000;

export function analyzeCoach(journal: Journal, checkIns: CheckIn[], profile: CoachProfile, todayKey: string): CoachDecision {
  const today = dateFromKey(todayKey).getTime();
  const windowStart = today - 20 * DAY;
  const entries = Object.values(journal)
    .filter((entry) => dateFromKey(entry.date).getTime() >= windowStart && dateFromKey(entry.date).getTime() <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const weights = entries.filter((entry): entry is typeof entry & { weight: number } => typeof entry.weight === "number");
  const firstDate = entries[0]?.date;
  const daysObserved = firstDate ? Math.floor((today - dateFromKey(firstDate).getTime()) / DAY) + 1 : 0;
  const activeDays = entries.filter((entry) => completion(entry.tasks) > 0);
  const adherence = activeDays.length ? Math.round(activeDays.reduce((sum, entry) => sum + completion(entry.tasks), 0) / activeDays.length) : null;
  const latestCheckIn = [...checkIns].filter((item) => dateFromKey(item.date).getTime() >= windowStart).sort((a, b) => b.date.localeCompare(a.date))[0];
  const hunger = latestCheckIn?.hunger ?? null;
  const energy = latestCheckIn?.energy ?? null;
  let weeklyRate: number | null = null;
  let weeklyRatePercent: number | null = null;

  if (weights.length >= 2) {
    const first = weights[0];
    const last = weights.at(-1)!;
    const span = Math.max(1, Math.round((dateFromKey(last.date).getTime() - dateFromKey(first.date).getTime()) / DAY));
    weeklyRate = ((first.weight - last.weight) / span) * 7;
    weeklyRatePercent = (weeklyRate / last.weight) * 100;
  }

  const base = { daysObserved, weightCount: weights.length, adherence, weeklyRate, weeklyRatePercent, hunger, energy };
  const targetBmi = profile.target / Math.pow(profile.height / 100, 2);

  if (targetBmi < 18.5 || profile.target >= profile.weight) {
    return {
      ...base,
      status: "safety",
      title: "Цель нужно проверить",
      summary: targetBmi < 18.5 ? "Текущая цель выводит расчётный ИМТ ниже 18,5." : "Целевой вес должен быть ниже текущего, если задача — снижение.",
      action: "Не меняем калории и нагрузку. Обновите цель вместе со специалистом.",
      reason: ["Автоматическая корректировка остановлена", "Безопасность цели важнее скорости"],
      confidence: "high",
    };
  }

  if (energy === 1 || hunger === 5 || latestCheckIn?.difficulty === 5) {
    return {
      ...base,
      status: "safety",
      title: "Сначала самочувствие",
      summary: "Сверка показывает выраженную усталость, голод или слишком высокую сложность плана.",
      action: "Не усиливайте дефицит. Сделайте восстановительный день и обсудите симптомы со специалистом, если они сохраняются.",
      reason: [energy === 1 ? "Энергия 1 из 5" : "Энергия снижена", hunger === 5 ? "Голод 5 из 5" : "План ощущается слишком сложным"],
      confidence: "high",
    };
  }

  if (daysObserved < 14 || weights.length < 3 || !latestCheckIn) {
    const missing = [];
    if (daysObserved < 14) missing.push(`ещё ${14 - daysObserved} дн. наблюдений`);
    if (weights.length < 3) missing.push(`ещё ${3 - weights.length} измер.`);
    if (!latestCheckIn) missing.push("недельная сверка");
    return {
      ...base,
      status: "collecting",
      title: "Собираем честную картину",
      summary: "Forma пока не меняет программу: короткий отрезок легко спутать с колебаниями воды и режима.",
      action: "Продолжайте обычный план. Взвешивайтесь в похожих условиях и заполните недельную сверку.",
      reason: missing,
      confidence: "low",
    };
  }

  if ((latestCheckIn.cycle === "before" || latestCheckIn.cycle === "period" || latestCheckIn.bloating) && (weeklyRate ?? 0) < 0.15) {
    return {
      ...base,
      status: "cycle",
      title: "Не принимаем воду за плато",
      summary: "Сверка отмечает фазу цикла или отёчность, которые могут временно скрыть тренд веса.",
      action: "Не меняйте питание из-за этой недели. Сравним средние после следующей сверки.",
      reason: [latestCheckIn.cycle === "period" ? "Отмечены дни менструации" : latestCheckIn.cycle === "before" ? "Отмечен период перед менструацией" : "Отмечена отёчность", "Одна неделя не подтверждает остановку прогресса"],
      confidence: "medium",
    };
  }

  if ((weeklyRatePercent ?? 0) > 0.75 || hunger === 4 || energy === 2) {
    return {
      ...base,
      status: "recover",
      title: "Темп стоит смягчить",
      summary: "Снижение идёт быстро или план заметно влияет на голод и энергию.",
      action: "Добавьте небольшой приём пищи и не повышайте нагрузку ближайшие 7 дней.",
      reason: [(weeklyRatePercent ?? 0) > 0.75 ? `Темп ${weeklyRatePercent!.toFixed(2)}% массы в неделю` : "Темп требует наблюдения", hunger === 4 ? "Голод 4 из 5" : `Энергия ${energy ?? "—"} из 5`],
      confidence: "high",
      suggestedAdjustment: energy === 2
        ? { type: "recovery", value: 7, label: "7 дней облегчённой нагрузки" }
        : { type: "calories", value: 100, label: "+100 ккал к дневному ориентиру" },
    };
  }

  if ((adherence ?? 0) < 70) {
    return {
      ...base,
      status: "consistency",
      title: "Не урезаем — упрощаем",
      summary: "Пока программа выполняется нерегулярно, снижение калорий не даст честного ответа.",
      action: "Выберите три опоры: белковый завтрак, прогулка после обеда и сон. Остальное — бонус.",
      reason: [`Среднее выполнение ${adherence ?? 0}%`, "Сначала нужен повторяемый ритм"],
      confidence: "medium",
    };
  }

  if ((weeklyRate ?? 0) >= 0.2 && (weeklyRate ?? 0) <= 0.6) {
    return {
      ...base,
      status: "hold",
      title: "Ничего менять не нужно",
      summary: "Тренд движется в мягком диапазоне, а план достаточно устойчив.",
      action: "Повторите текущую неделю без ужесточений. Следующая сверка — через 7 дней.",
      reason: [`Темп ${weeklyRate!.toFixed(2)} кг в неделю`, `Выполнение ${adherence}%`, `Энергия ${energy}/5`],
      confidence: "high",
    };
  }

  if ((weeklyRate ?? 0) < 0.15 && (adherence ?? 0) >= 80) {
    return {
      ...base,
      status: "adjust",
      title: "Можно сделать один маленький шаг",
      summary: "Вес почти не меняется при хорошем выполнении программы не меньше двух недель.",
      action: "Не меняйте питание и движение одновременно. Начните с небольшой добавки к прогулкам.",
      reason: [`Темп ${weeklyRate!.toFixed(2)} кг в неделю`, `Выполнение ${adherence}%`, "Данных достаточно для осторожной проверки"],
      confidence: "medium",
      suggestedAdjustment: { type: "steps", value: 750, label: "+750 шагов к дневному ориентиру" },
    };
  }

  return {
    ...base,
    status: "hold",
    title: "Продолжаем наблюдение",
    summary: "Тренд пока не требует автоматического изменения программы.",
    action: "Сохраните текущий план ещё на неделю и не оценивайте результат по одному взвешиванию.",
    reason: [`Темп ${weeklyRate?.toFixed(2) ?? "—"} кг в неделю`, `Выполнение ${adherence}%`, "Следующее решение после новой сверки"],
    confidence: "medium",
  };
}
