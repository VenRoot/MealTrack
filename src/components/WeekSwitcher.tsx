import { Pressable, ScrollView, StyleSheet, Text } from "react-native";

import { colors, radii } from "../constants/theme";

type Props = {
  activeWeek: number;
  weeks: number[];
  onChange: (week: number) => void;
};

export function WeekSwitcher({ activeWeek, weeks, onChange }: Props) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {weeks.map((week) => {
        const active = week === activeWeek;

        return (
          <Pressable
            key={week}
            onPress={() => onChange(week)}
            style={[styles.pill, active && styles.pillActive]}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{`Woche ${week}`}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: 10,
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.paper,
  },
  pillActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  label: {
    fontWeight: "700",
    color: colors.ink,
  },
  labelActive: {
    color: colors.paper,
  },
});
