import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";

import { demoPlanCsv } from "../constants/demoPlanCsv";
import { parseMealPlanCsv } from "../lib/parser";
import { ImportedPlan, PlannerState } from "../types/meal-plan";

const STORAGE_KEY = "@mealtrack/store.v1";

const initialState: PlannerState = {
  plans: [],
  activePlanId: null,
  activeWeek: 1,
  checkedShopping: {},
  checkedPrepSteps: {},
  completedMeals: {},
};

function firstWeekOf(plan: ImportedPlan | undefined) {
  return plan?.weeks[0]?.weekNumber ?? 1;
}

export function usePlannerStore() {
  const [state, setState] = useState<PlannerState>(initialState);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);

        if (stored) {
          const parsed = JSON.parse(stored) as PlannerState;
          if (mounted) {
            setState(parsed);
            setIsReady(true);
          }
          return;
        }

        const demoPlan = parseMealPlanCsv(demoPlanCsv, "Integrierter Demo-Plan");

        if (mounted) {
          setState({
            ...initialState,
            plans: [demoPlan],
            activePlanId: demoPlan.id,
            activeWeek: firstWeekOf(demoPlan),
          });
          setIsReady(true);
        }
      } catch (bootstrapError) {
        if (mounted) {
          setError(
            bootstrapError instanceof Error
              ? bootstrapError.message
              : "Die App konnte den Startzustand nicht laden.",
          );
          setIsReady(true);
        }
      }
    }

    bootstrap();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isReady) {
      return;
    }

    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch((persistError) => {
      setError(
        persistError instanceof Error
          ? persistError.message
          : "Die Daten konnten nicht gespeichert werden.",
      );
    });
  }, [isReady, state]);

  function importPlan(text: string, sourceLabel: string) {
    const importedAt = new Date().toISOString();
    const plan = parseMealPlanCsv(text, sourceLabel, importedAt);

    setState((current) => ({
      ...current,
      plans: [plan, ...current.plans],
      activePlanId: plan.id,
      activeWeek: firstWeekOf(plan),
    }));

    return plan;
  }

  function setActivePlan(planId: string) {
    setState((current) => {
      const plan = current.plans.find((entry) => entry.id === planId);

      return {
        ...current,
        activePlanId: planId,
        activeWeek: firstWeekOf(plan),
      };
    });
  }

  function setActiveWeek(weekNumber: number) {
    setState((current) => ({
      ...current,
      activeWeek: weekNumber,
    }));
  }

  function toggleShopping(itemKey: string) {
    setState((current) => ({
      ...current,
      checkedShopping: {
        ...current.checkedShopping,
        [itemKey]: !current.checkedShopping[itemKey],
      },
    }));
  }

  function togglePrepStep(stepKey: string) {
    setState((current) => ({
      ...current,
      checkedPrepSteps: {
        ...current.checkedPrepSteps,
        [stepKey]: !current.checkedPrepSteps[stepKey],
      },
    }));
  }

  function toggleMeal(mealKey: string) {
    setState((current) => ({
      ...current,
      completedMeals: {
        ...current.completedMeals,
        [mealKey]: !current.completedMeals[mealKey],
      },
    }));
  }

  function deletePlan(planId: string) {
    setState((current) => {
      const nextPlans = current.plans.filter((plan) => plan.id !== planId);
      const nextActivePlanId =
        current.activePlanId === planId ? (nextPlans[0]?.id ?? null) : current.activePlanId;
      const nextActivePlan = nextPlans.find((plan) => plan.id === nextActivePlanId);

      return {
        ...current,
        plans: nextPlans,
        activePlanId: nextActivePlanId,
        activeWeek: firstWeekOf(nextActivePlan),
      };
    });
  }

  return {
    ...state,
    error,
    isReady,
    importPlan,
    setActivePlan,
    setActiveWeek,
    toggleShopping,
    togglePrepStep,
    toggleMeal,
    deletePlan,
  };
}
