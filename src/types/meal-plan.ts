export type MacroSummary = {
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  fiberG: number | null;
};

export type Ingredient = {
  key: string;
  itemCode: string;
  itemName: string;
  itemCategory: string;
  quantity: number | null;
  unit: string;
  macros: MacroSummary;
};

export type MealSlot = {
  key: string;
  mealCode: string;
  mealName: string;
  time: string;
  isOptional: boolean;
  ingredients: Ingredient[];
  steps: string[];
  total: MacroSummary | null;
};

export type ScheduleEntry = {
  key: string;
  time: string;
  kind: "work" | "meal" | "training" | "note";
  label: string;
  notes: string;
  trainingType: string;
  durationMin: number | null;
  targetSteps: number | null;
  isOptional: boolean;
  mealCode: string;
};

export type DayPlan = {
  key: string;
  day: string;
  dayType: string;
  meals: MealSlot[];
  schedule: ScheduleEntry[];
  totals: {
    mandatory: MacroSummary | null;
    withOptionalSnack: MacroSummary | null;
  };
};

export type PrepStep = {
  key: string;
  stepNo: number;
  instruction: string;
};

export type PrepSession = {
  key: string;
  day: string;
  title: string;
  steps: PrepStep[];
};

export type ShoppingItem = {
  key: string;
  itemCode: string;
  itemName: string;
  itemCategory: string;
  quantity: number | null;
  unit: string;
  note: string;
};

export type ShoppingGroup = {
  key: string;
  groupName: string;
  items: ShoppingItem[];
};

export type Recipe = {
  recipeCode: string;
  recipeName: string;
  ingredients: Ingredient[];
  steps: string[];
  total: MacroSummary | null;
};

export type MacroTarget = {
  label: string;
  summary: MacroSummary;
};

export type WeekPlan = {
  weekNumber: number;
  days: DayPlan[];
  shoppingGroups: ShoppingGroup[];
  prepSessions: PrepSession[];
};

export type ImportedPlan = {
  id: string;
  importedAt: string;
  sourceLabel: string;
  planName: string;
  notes: string;
  schemaVersion: string;
  weeks: WeekPlan[];
  recipes: Recipe[];
  macroTargets: MacroTarget[];
};

export type PlannerState = {
  plans: ImportedPlan[];
  activePlanId: string | null;
  activeWeek: number;
  checkedShopping: Record<string, boolean>;
  checkedPrepSteps: Record<string, boolean>;
  completedMeals: Record<string, boolean>;
};
