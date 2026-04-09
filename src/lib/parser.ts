import { parseCsv } from "./csv";
import { dayIndex } from "./format";
import {
  DayPlan,
  ImportedPlan,
  Ingredient,
  MacroSummary,
  MacroTarget,
  MealSlot,
  PrepSession,
  Recipe,
  ScheduleEntry,
  ShoppingGroup,
  ShoppingItem,
  WeekPlan,
} from "../types/meal-plan";

type CsvRecord = Record<string, string>;

type WeekBuilder = {
  data: WeekPlan;
  dayMap: Map<string, DayPlan>;
  mealMap: Map<string, MealSlot>;
  prepMap: Map<string, PrepSession>;
  shoppingMap: Map<string, ShoppingGroup>;
};

const SUPPORTED_SCHEMA_VERSION = "mealtrack.v2";

function numberOrNull(value: string | undefined) {
  const trimmed = (value ?? "").trim();
  if (!trimmed) {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function booleanValue(value: string | undefined) {
  return (value ?? "").trim().toLowerCase() === "true";
}

function macroFrom(record: CsvRecord): MacroSummary {
  return {
    kcal: numberOrNull(record.kcal),
    proteinG: numberOrNull(record.protein_g),
    carbsG: numberOrNull(record.carbs_g),
    fatG: numberOrNull(record.fat_g),
    fiberG: numberOrNull(record.fiber_g),
  };
}

function hasMacroValues(summary: MacroSummary) {
  return Object.values(summary).some((value) => value !== null);
}

function addNullable(left: number | null, right: number | null) {
  if (left === null && right === null) {
    return null;
  }

  return (left ?? 0) + (right ?? 0);
}

function sumMacros(items: MacroSummary[]) {
  return items.reduce<MacroSummary>(
    (accumulator, current) => ({
      kcal: addNullable(accumulator.kcal, current.kcal),
      proteinG: addNullable(accumulator.proteinG, current.proteinG),
      carbsG: addNullable(accumulator.carbsG, current.carbsG),
      fatG: addNullable(accumulator.fatG, current.fatG),
      fiberG: addNullable(accumulator.fiberG, current.fiberG),
    }),
    {
      kcal: null,
      proteinG: null,
      carbsG: null,
      fatG: null,
      fiberG: null,
    },
  );
}

function ingredientFrom(record: CsvRecord, key: string): Ingredient {
  return {
    key,
    itemCode: record.item_code || record.item_name || key,
    itemName: record.item_name || record.item_code || "Zutat",
    itemCategory: record.item_category || "other",
    quantity: numberOrNull(record.quantity),
    unit: record.unit || "",
    macros: macroFrom(record),
  };
}

function createId() {
  return `plan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function shoppingGroupFromCategory(category: string) {
  switch (category) {
    case "protein":
      return "Proteinquellen";
    case "carb":
      return "Kohlenhydrate";
    case "vegetable":
      return "Gemüse";
    case "fruit":
      return "Obst";
    case "fat":
      return "Fette & Öle";
    default:
      return "Sonstiges";
  }
}

function buildMealKey(planId: string, weekNumber: number, day: string, mealCode: string, time: string) {
  return `${planId}:meal:${weekNumber}:${day}:${mealCode}:${time}`;
}

export function parseMealPlanCsv(
  text: string,
  sourceLabel: string,
  importedAt = new Date().toISOString(),
  forcedId?: string,
): ImportedPlan {
  const rows = parseCsv(text);

  if (rows.length === 0) {
    throw new Error("Die CSV ist leer.");
  }

  const headers = Object.keys(rows[0]);
  if (!headers.includes("record_type")) {
    throw new Error("Die CSV braucht mindestens die Spalte 'record_type'.");
  }

  const planId = forcedId ?? createId();
  const weeks = new Map<number, WeekBuilder>();
  const recipes = new Map<string, Recipe>();
  const macroTargets: MacroTarget[] = [];

  let planName = rows[0].plan_name || "MealTrack Plan";
  let notes = "";
  let schemaVersion = rows[0].schema_version || SUPPORTED_SCHEMA_VERSION;

  if (schemaVersion && schemaVersion !== SUPPORTED_SCHEMA_VERSION) {
    throw new Error(
      `Nicht unterstützte schema_version '${schemaVersion}'. Erwartet wird '${SUPPORTED_SCHEMA_VERSION}'.`,
    );
  }

  function ensureWeek(weekValue: string) {
    const weekNumber = numberOrNull(weekValue) ?? 1;

    if (!weeks.has(weekNumber)) {
      weeks.set(weekNumber, {
        data: {
          weekNumber,
          days: [],
          shoppingGroups: [],
          prepSessions: [],
        },
        dayMap: new Map(),
        mealMap: new Map(),
        prepMap: new Map(),
        shoppingMap: new Map(),
      });
    }

    return weeks.get(weekNumber)!;
  }

  function ensureDay(weekBuilder: WeekBuilder, day: string, dayType: string) {
    const safeDay = day || "Tag";

    if (!weekBuilder.dayMap.has(safeDay)) {
      const newDay: DayPlan = {
        key: `${planId}:day:${weekBuilder.data.weekNumber}:${safeDay}`,
        day: safeDay,
        dayType,
        meals: [],
        schedule: [],
        totals: {
          mandatory: null,
          withOptionalSnack: null,
        },
      };
      weekBuilder.dayMap.set(safeDay, newDay);
      weekBuilder.data.days.push(newDay);
    }

    const dayPlan = weekBuilder.dayMap.get(safeDay)!;
    if (!dayPlan.dayType && dayType) {
      dayPlan.dayType = dayType;
    }
    return dayPlan;
  }

  function ensureMeal(weekBuilder: WeekBuilder, dayPlan: DayPlan, record: CsvRecord) {
    const mealCode = record.meal_code || "meal";
    const mealKey = buildMealKey(
      planId,
      weekBuilder.data.weekNumber,
      dayPlan.day,
      mealCode,
      record.time || "",
    );

    if (!weekBuilder.mealMap.has(mealKey)) {
      const meal: MealSlot = {
        key: mealKey,
        mealCode,
        mealName: record.meal_name || mealCode,
        time: record.time || "",
        isOptional: booleanValue(record.is_optional),
        ingredients: [],
        steps: [],
        total: null,
      };

      weekBuilder.mealMap.set(mealKey, meal);
      dayPlan.meals.push(meal);
    }

    const meal = weekBuilder.mealMap.get(mealKey)!;
    if (!meal.mealName && record.meal_name) {
      meal.mealName = record.meal_name;
    }
    return meal;
  }

  function ensureShoppingGroup(weekBuilder: WeekBuilder, groupName: string) {
    if (!weekBuilder.shoppingMap.has(groupName)) {
      const group: ShoppingGroup = {
        key: `${planId}:shopping-group:${weekBuilder.data.weekNumber}:${groupName}`,
        groupName,
        items: [],
      };
      weekBuilder.shoppingMap.set(groupName, group);
      weekBuilder.data.shoppingGroups.push(group);
    }

    return weekBuilder.shoppingMap.get(groupName)!;
  }

  function ensurePrepSession(weekBuilder: WeekBuilder, day: string, title: string) {
    const safeDay = day || "Prep";
    const safeTitle = title || "Meal Prep";
    const key = `${planId}:prep:${weekBuilder.data.weekNumber}:${safeDay}:${safeTitle}`;

    if (!weekBuilder.prepMap.has(key)) {
      const session: PrepSession = {
        key,
        day: safeDay,
        title: safeTitle,
        steps: [],
      };
      weekBuilder.prepMap.set(key, session);
      weekBuilder.data.prepSessions.push(session);
    }

    return weekBuilder.prepMap.get(key)!;
  }

  rows.forEach((record, rowIndex) => {
    const recordType = (record.record_type || "").trim();

    if (record.schema_version) {
      schemaVersion = record.schema_version;
    }
    if (record.plan_name) {
      planName = record.plan_name;
    }

    switch (recordType) {
      case "plan":
        notes = record.notes || "";
        break;
      case "target":
        macroTargets.push({
          label: record.title || record.notes || "Ziel",
          summary: macroFrom(record),
        });
        break;
      case "meal": {
        const weekBuilder = ensureWeek(record.week);
        const dayPlan = ensureDay(weekBuilder, record.day, record.day_type || "");
        const meal = ensureMeal(weekBuilder, dayPlan, record);
        meal.ingredients.push(ingredientFrom(record, `${meal.key}:ingredient:${rowIndex}`));

        if (!recipes.has(meal.mealCode)) {
          recipes.set(meal.mealCode, {
            recipeCode: meal.mealCode,
            recipeName: meal.mealName,
            ingredients: [],
            steps: [],
            total: null,
          });
        }

        recipes.get(meal.mealCode)!.ingredients.push(
          ingredientFrom(record, `${planId}:recipe:${meal.mealCode}:${rowIndex}`),
        );
        break;
      }
      case "meal_step": {
        const weekBuilder = ensureWeek(record.week);
        const dayPlan = ensureDay(weekBuilder, record.day, record.day_type || "");
        const meal = ensureMeal(weekBuilder, dayPlan, record);
        if (record.instruction) {
          meal.steps.push(record.instruction);
        }

        if (!recipes.has(meal.mealCode)) {
          recipes.set(meal.mealCode, {
            recipeCode: meal.mealCode,
            recipeName: meal.mealName,
            ingredients: [],
            steps: [],
            total: null,
          });
        }

        if (record.instruction) {
          recipes.get(meal.mealCode)!.steps.push(record.instruction);
        }
        break;
      }
      case "schedule": {
        const weekBuilder = ensureWeek(record.week);
        const dayPlan = ensureDay(weekBuilder, record.day, record.day_type || "");
        const kind: ScheduleEntry["kind"] = record.meal_code
          ? "meal"
          : record.training_type
            ? "training"
            : (record.title || "").toLowerCase() === "arbeit"
              ? "work"
              : "note";

        dayPlan.schedule.push({
          key: `${planId}:schedule:${weekBuilder.data.weekNumber}:${dayPlan.day}:${rowIndex}`,
          time: record.time || "",
          kind,
          label: record.title || record.meal_name || record.training_type || "Zeitblock",
          notes: record.notes || "",
          trainingType: record.training_type || "",
          durationMin: numberOrNull(record.duration_min),
          targetSteps: numberOrNull(record.target_steps),
          isOptional: booleanValue(record.is_optional),
          mealCode: record.meal_code || "",
        });
        break;
      }
      case "shopping": {
        const weekBuilder = ensureWeek(record.week);
        const group = ensureShoppingGroup(
          weekBuilder,
          record.shopping_group || shoppingGroupFromCategory(record.item_category || ""),
        );

        group.items.push({
          key: `${planId}:shopping-item:${weekBuilder.data.weekNumber}:${record.item_code || rowIndex}`,
          itemCode: record.item_code || `item_${rowIndex}`,
          itemName: record.item_name || record.title || "Artikel",
          itemCategory: record.item_category || "other",
          quantity: numberOrNull(record.quantity),
          unit: record.unit || "",
          note: record.notes || "",
        });
        break;
      }
      case "prep": {
        const weekBuilder = ensureWeek(record.week);
        const session = ensurePrepSession(weekBuilder, record.day, record.title || "Meal Prep");
        session.steps.push({
          key: `${session.key}:step:${record.step_no || rowIndex}`,
          stepNo: numberOrNull(record.step_no) ?? rowIndex,
          instruction: record.instruction || record.notes || "Prep-Schritt",
        });
        break;
      }
      default:
        break;
    }
  });

  const resolvedWeeks = Array.from(weeks.values())
    .map((weekBuilder) => {
      weekBuilder.data.days.forEach((day) => {
        day.meals.forEach((meal) => {
          if (!meal.total) {
            const summary = sumMacros(meal.ingredients.map((ingredient) => ingredient.macros));
            meal.total = hasMacroValues(summary) ? summary : null;
          }

          if (meal.steps.length === 0) {
            meal.steps = recipes.get(meal.mealCode)?.steps ?? [];
          }
        });

        if (day.schedule.length === 0) {
          day.schedule = day.meals.map((meal) => ({
            key: `${meal.key}:generated-schedule`,
            time: meal.time,
            kind: "meal",
            label: meal.mealName,
            notes: "Automatisch aus den Mahlzeiten erzeugt",
            trainingType: "",
            durationMin: null,
            targetSteps: null,
            isOptional: meal.isOptional,
            mealCode: meal.mealCode,
          }));
        }

        day.schedule.sort((left, right) => left.time.localeCompare(right.time));
        day.meals.sort((left, right) => left.time.localeCompare(right.time));

        const mandatoryMeals = day.meals.filter((meal) => !meal.isOptional);
        const allMeals = day.meals;

        const mandatorySummary = sumMacros(
          mandatoryMeals.map((meal) => meal.total).filter(Boolean) as MacroSummary[],
        );
        const fullSummary = sumMacros(allMeals.map((meal) => meal.total).filter(Boolean) as MacroSummary[]);

        day.totals.mandatory = hasMacroValues(mandatorySummary) ? mandatorySummary : null;
        day.totals.withOptionalSnack = hasMacroValues(fullSummary) ? fullSummary : null;
      });

      if (weekBuilder.data.shoppingGroups.length === 0) {
        const aggregated = new Map<string, ShoppingItem>();

        weekBuilder.data.days.forEach((day) => {
          day.meals.forEach((meal) => {
            meal.ingredients.forEach((ingredient) => {
              const groupName = shoppingGroupFromCategory(ingredient.itemCategory);
              const aggregationKey = `${groupName}:${ingredient.itemCode}:${ingredient.unit}`;
              const existing = aggregated.get(aggregationKey);

              if (existing) {
                existing.quantity = addNullable(existing.quantity, ingredient.quantity);
              } else {
                aggregated.set(aggregationKey, {
                  key: `${planId}:shopping-derived:${weekBuilder.data.weekNumber}:${aggregationKey}`,
                  itemCode: ingredient.itemCode,
                  itemName: ingredient.itemName,
                  itemCategory: ingredient.itemCategory,
                  quantity: ingredient.quantity,
                  unit: ingredient.unit,
                  note: "Automatisch aus Mahlzeiten berechnet",
                });
              }
            });
          });
        });

        Array.from(aggregated.values()).forEach((item) => {
          const group = ensureShoppingGroup(
            weekBuilder,
            shoppingGroupFromCategory(item.itemCategory),
          );
          group.items.push(item);
        });
      }

      weekBuilder.data.days.sort((left, right) => dayIndex(left.day) - dayIndex(right.day));
      weekBuilder.data.prepSessions.forEach((session) => {
        session.steps.sort((left, right) => left.stepNo - right.stepNo);
      });
      weekBuilder.data.prepSessions.sort((left, right) => {
        const dayDifference = dayIndex(left.day) - dayIndex(right.day);
        return dayDifference !== 0 ? dayDifference : left.title.localeCompare(right.title);
      });
      weekBuilder.data.shoppingGroups.forEach((group) => {
        group.items.sort((left, right) => left.itemName.localeCompare(right.itemName));
      });
      weekBuilder.data.shoppingGroups.sort((left, right) => left.groupName.localeCompare(right.groupName));

      return weekBuilder.data;
    })
    .sort((left, right) => left.weekNumber - right.weekNumber);

  const resolvedRecipes = Array.from(recipes.values()).map((recipe) => {
    if (!recipe.total) {
      const summary = sumMacros(recipe.ingredients.map((ingredient) => ingredient.macros));
      recipe.total = hasMacroValues(summary) ? summary : null;
    }
    return recipe;
  });

  return {
    id: planId,
    importedAt,
    sourceLabel,
    planName,
    notes,
    schemaVersion,
    weeks: resolvedWeeks,
    recipes: resolvedRecipes,
    macroTargets,
  };
}
