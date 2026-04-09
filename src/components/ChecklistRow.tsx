import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, radii } from "../constants/theme";

type Props = {
  checked: boolean;
  title: string;
  subtitle?: string;
  onPress: () => void;
};

export function ChecklistRow({ checked, title, subtitle, onPress }: Props) {
  return (
    <Pressable onPress={onPress} style={[styles.row, checked && styles.rowChecked]}>
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        <Ionicons
          color={checked ? colors.paper : colors.border}
          name={checked ? "checkmark" : "ellipse-outline"}
          size={18}
        />
      </View>
      <View style={styles.copy}>
        <Text style={[styles.title, checked && styles.titleChecked]}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.paper,
  },
  rowChecked: {
    backgroundColor: colors.primarySoft,
    borderColor: "#bfddcf",
  },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.paperStrong,
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colors.ink,
    fontWeight: "700",
    fontSize: 15,
  },
  titleChecked: {
    textDecorationLine: "line-through",
    color: colors.primary,
  },
  subtitle: {
    color: colors.mutedInk,
    fontSize: 13,
    lineHeight: 18,
  },
});
