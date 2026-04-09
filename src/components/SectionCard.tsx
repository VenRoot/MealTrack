import { PropsWithChildren } from "react";
import { StyleSheet, Text, View } from "react-native";

import { colors, radii } from "../constants/theme";

type Props = PropsWithChildren<{
  eyebrow?: string;
  title: string;
  rightLabel?: string;
}>;

export function SectionCard({ children, eyebrow, title, rightLabel }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
          <Text style={styles.title}>{title}</Text>
        </View>
        {rightLabel ? <Text style={styles.rightLabel}>{rightLabel}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.paper,
    borderRadius: radii.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 14,
    shadowColor: colors.shadow,
    shadowOpacity: 1,
    shadowRadius: 16,
    shadowOffset: {
      width: 0,
      height: 8,
    },
    elevation: 2,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  headerText: {
    flex: 1,
    gap: 4,
  },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    color: colors.accent,
    fontWeight: "700",
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    color: colors.ink,
    fontWeight: "700",
    fontFamily: "Georgia",
  },
  rightLabel: {
    color: colors.primary,
    fontWeight: "700",
  },
});
