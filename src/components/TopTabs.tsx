import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, radii } from "../constants/theme";

type TabValue = "today" | "week" | "import" | "history";

type Props = {
  activeTab: TabValue;
  onChange: (value: TabValue) => void;
};

const tabs: { key: TabValue; label: string }[] = [
  { key: "today", label: "Heute" },
  { key: "week", label: "Woche" },
  { key: "import", label: "Import" },
  { key: "history", label: "Verlauf" },
];

export function TopTabs({ activeTab, onChange }: Props) {
  return (
    <View style={styles.container}>
      {tabs.map((tab) => {
        const active = tab.key === activeTab;

        return (
          <Pressable
            key={tab.key}
            onPress={() => onChange(tab.key)}
            style={[styles.tab, active && styles.tabActive]}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    backgroundColor: "rgba(255, 250, 244, 0.75)",
    borderRadius: radii.xl,
    padding: 6,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  tab: {
    flex: 1,
    minHeight: 42,
    borderRadius: radii.lg,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  tabActive: {
    backgroundColor: colors.paper,
  },
  label: {
    color: "#f6ede1",
    fontWeight: "700",
    fontSize: 13,
  },
  labelActive: {
    color: colors.ink,
  },
});
