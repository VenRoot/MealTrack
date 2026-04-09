import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { ChecklistRow } from "./src/components/ChecklistRow";
import { SectionCard } from "./src/components/SectionCard";
import { TopTabs } from "./src/components/TopTabs";
import { WeekSwitcher } from "./src/components/WeekSwitcher";
import { demoPlanCsv, templatePlanCsv } from "./src/constants/demoPlanCsv";
import { colors, gradients, radii } from "./src/constants/theme";
import { formatMacroLine, formatQuantity, formatShortDate, formatTodayName } from "./src/lib/format";
import { usePlannerStore } from "./src/hooks/usePlannerStore";

type TabValue = "today" | "week" | "import" | "history";

async function resolveCsvPayload(rawValue: string) {
  const trimmed = rawValue.trim();

  if (!trimmed) {
    throw new Error("Keine Daten gefunden.");
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    const response = await fetch(trimmed);

    if (!response.ok) {
      throw new Error(`CSV-Link konnte nicht geladen werden (${response.status}).`);
    }

    return {
      text: await response.text(),
      label: "Import via Link/QR",
    };
  }

  if (trimmed.startsWith("data:text/csv")) {
    const [, payload = ""] = trimmed.split(",", 2);
    return {
      text: decodeURIComponent(payload),
      label: "Import via Data-URL",
    };
  }

  if (trimmed.startsWith("mealtrack://import")) {
    const url = new URL(trimmed);
    const embeddedCsv = url.searchParams.get("data");
    const linkedCsv = url.searchParams.get("url");

    if (embeddedCsv) {
      return {
        text: decodeURIComponent(embeddedCsv),
        label: "MealTrack QR-Import",
      };
    }

    if (linkedCsv) {
      const response = await fetch(linkedCsv);

      if (!response.ok) {
        throw new Error(`MealTrack-Link konnte nicht geladen werden (${response.status}).`);
      }

      return {
        text: await response.text(),
        label: "MealTrack QR-Link",
      };
    }
  }

  if (trimmed.includes("record_type,") || trimmed.includes("\nrecord_type,")) {
    return {
      text: trimmed,
      label: "Direkt eingefügte CSV",
    };
  }

  throw new Error(
    "Unterstützt werden CSV-Inhalt direkt, Data-URLs oder Links auf CSV-Dateien. Für QR am besten einen Link oder ein mealtrack://import-Schema nutzen.",
  );
}

export default function App() {
  const planner = usePlannerStore();
  const [activeTab, setActiveTab] = useState<TabValue>("today");
  const [manualImportText, setManualImportText] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [scannerVisible, setScannerVisible] = useState(false);
  const [scanLocked, setScanLocked] = useState(false);
  const [showOpenShoppingOnly, setShowOpenShoppingOnly] = useState(true);
  const [showOpenPrepOnly, setShowOpenPrepOnly] = useState(true);
  const [selectedDayName, setSelectedDayName] = useState<string | null>(null);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const activePlan = planner.plans.find((plan) => plan.id === planner.activePlanId) ?? planner.plans[0];
  const activeWeek =
    activePlan?.weeks.find((week) => week.weekNumber === planner.activeWeek) ?? activePlan?.weeks[0];
  const weekNumbers = activePlan?.weeks.map((week) => week.weekNumber) ?? [];
  const todayName = formatTodayName();
  const todayPlan =
    activeWeek?.days.find((day) => day.day === todayName) ??
    activeWeek?.days.find((day) => day.day === selectedDayName) ??
    activeWeek?.days[0];
  const focusedDay =
    activeWeek?.days.find((day) => day.day === selectedDayName) ??
    activeWeek?.days.find((day) => day.day === todayName) ??
    activeWeek?.days[0];

  const shoppingGroups = activeWeek?.shoppingGroups ?? [];
  const shoppingItems = shoppingGroups.flatMap((group) => group.items);
  const shoppingDone = shoppingItems.filter((item) => planner.checkedShopping[item.key]).length;
  const openShoppingCount = shoppingItems.length - shoppingDone;

  const prepSessions = activeWeek?.prepSessions ?? [];
  const prepSteps = prepSessions.flatMap((session) => session.steps);
  const prepDone = prepSteps.filter((step) => planner.checkedPrepSteps[step.key]).length;
  const openPrepCount = prepSteps.length - prepDone;

  const todayMeals = todayPlan?.meals ?? [];
  const mealsDone = todayMeals.filter((meal) => planner.completedMeals[meal.key]).length;
  const nextMeal = todayMeals.find((meal) => !planner.completedMeals[meal.key]);
  const nextPrepSession = prepSessions.find((session) =>
    session.steps.some((step) => !planner.checkedPrepSteps[step.key]),
  );
  const macroFocus =
    activePlan?.macroTargets.find((target) =>
      todayPlan?.dayType ? target.label.toLowerCase().includes(todayPlan.dayType.toLowerCase()) : false,
    ) ?? activePlan?.macroTargets[0];

  const visibleShoppingGroups = shoppingGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        showOpenShoppingOnly ? !planner.checkedShopping[item.key] : true,
      ),
    }))
    .filter((group) => group.items.length > 0);

  const visiblePrepSessions = prepSessions
    .map((session) => ({
      ...session,
      steps: session.steps.filter((step) =>
        showOpenPrepOnly ? !planner.checkedPrepSteps[step.key] : true,
      ),
    }))
    .filter((session) => session.steps.length > 0);

  async function importResolvedPayload(rawValue: string) {
    setIsImporting(true);

    try {
      const payload = await resolveCsvPayload(rawValue);
      const importedPlan = planner.importPlan(payload.text, payload.label);
      setManualImportText("");
      setSelectedDayName(null);
      setActiveTab("today");
      Alert.alert("Plan importiert", `${importedPlan.planName} wurde erfolgreich übernommen.`);
    } catch (importError) {
      Alert.alert(
        "Import fehlgeschlagen",
        importError instanceof Error ? importError.message : "Die Daten konnten nicht verarbeitet werden.",
      );
    } finally {
      setIsImporting(false);
    }
  }

  async function handleFileImport() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        type: [
          "text/csv",
          "text/comma-separated-values",
          "application/csv",
          "application/vnd.ms-excel",
        ],
      });

      if (result.canceled) {
        return;
      }

      const asset = result.assets[0];
      const text = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.UTF8,
      });

      const importedPlan = planner.importPlan(text, `Datei: ${asset.name}`);
      setSelectedDayName(null);
      setActiveTab("today");
      Alert.alert("CSV importiert", `${importedPlan.planName} wurde aus ${asset.name} geladen.`);
    } catch (importError) {
      Alert.alert(
        "Datei konnte nicht importiert werden",
        importError instanceof Error ? importError.message : "Unbekannter Fehler beim Lesen der Datei.",
      );
    }
  }

  function handleLoadDemo() {
    const importedPlan = planner.importPlan(demoPlanCsv, "Integrierter Demo-Plan");
    setSelectedDayName(null);
    setActiveTab("today");
    Alert.alert("Demo geladen", `${importedPlan.planName} ist jetzt aktiv.`);
  }

  function handleInjectTemplate() {
    setManualImportText(templatePlanCsv);
    setActiveTab("import");
  }

  async function handleOpenScanner() {
    if (!cameraPermission?.granted) {
      const granted = await requestCameraPermission();
      if (!granted.granted) {
        Alert.alert("Kamera fehlt", "Ohne Kamerazugriff kann kein QR-Code gescannt werden.");
        return;
      }
    }

    setScannerVisible(true);
  }

  function renderHero() {
    return (
      <LinearGradient colors={gradients.hero} style={styles.hero}>
        <View style={styles.heroHeader}>
          <View style={styles.heroCopy}>
            <Text style={styles.heroEyebrow}>MealTrack</Text>
            <Text style={styles.heroTitle}>
              {activePlan ? activePlan.planName : "Meal Prep und Einkauf an einem Ort"}
            </Text>
            <Text style={styles.heroDescription}>
              {activePlan?.notes ||
                "Ein Planer für Einkauf, Meal Prep und Wochenroutine auf Basis eines einfachen CSV-v2-Formats."}
            </Text>
          </View>
          <View style={styles.badgeColumn}>
            <View style={styles.heroBadge}>
              <Text style={styles.heroBadgeLabel}>Schema</Text>
              <Text style={styles.heroBadgeValue}>{activePlan?.schemaVersion?.replace("mealtrack.", "") ?? "v2"}</Text>
            </View>
            <View style={styles.heroBadge}>
              <Text style={styles.heroBadgeLabel}>Wochen</Text>
              <Text style={styles.heroBadgeValue}>{activePlan?.weeks.length ?? 0}</Text>
            </View>
          </View>
        </View>

        <TopTabs activeTab={activeTab} onChange={setActiveTab} />
      </LinearGradient>
    );
  }

  function renderOverviewChips() {
    return (
      <View style={styles.statsRow}>
        <View style={[styles.statCard, { backgroundColor: colors.paper }]}>
          <Text style={styles.statLabel}>Offener Einkauf</Text>
          <Text style={styles.statValue}>{openShoppingCount}</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: colors.paper }]}>
          <Text style={styles.statLabel}>Offenes Prep</Text>
          <Text style={styles.statValue}>{openPrepCount}</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: colors.paper }]}>
          <Text style={styles.statLabel}>Heute</Text>
          <Text style={styles.statValue}>{`${mealsDone}/${todayMeals.length}`}</Text>
        </View>
      </View>
    );
  }

  function renderTodayTab() {
    if (!activePlan || !activeWeek || !todayPlan) {
      return (
        <SectionCard title="Noch kein Plan">
          <Text style={styles.bodyText}>
            Lade den Demo-Plan, importiere eine CSV-Datei oder füge dein CSV-v2 direkt ein.
          </Text>
          <View style={styles.actionsRow}>
            <ActionButton icon="sparkles" label="Demo laden" onPress={handleLoadDemo} />
            <ActionButton icon="document-text" label="CSV wählen" onPress={handleFileImport} />
          </View>
        </SectionCard>
      );
    }

    return (
      <View style={styles.sectionStack}>
        <WeekSwitcher
          activeWeek={activeWeek.weekNumber}
          weeks={weekNumbers}
          onChange={(week) => {
            planner.setActiveWeek(week);
            setSelectedDayName(null);
          }}
        />

        <SectionCard eyebrow="Fokus" title={`${todayPlan.day} · ${todayPlan.dayType || "Plan"}`}>
          <View style={styles.focusGrid}>
            <FocusCard
              label="Nächste Mahlzeit"
              value={nextMeal ? `${nextMeal.time} · ${nextMeal.mealName}` : "Alles erledigt"}
              tone="soft"
            />
            <FocusCard
              label="Nächstes Prep"
              value={nextPrepSession ? `${nextPrepSession.day} · ${nextPrepSession.title}` : "Kein offenes Prep"}
              tone="accent"
            />
          </View>
          {macroFocus ? (
            <View style={styles.targetBanner}>
              <Text style={styles.targetLabel}>{macroFocus.label}</Text>
              <Text style={styles.targetValue}>{formatMacroLine(macroFocus.summary)}</Text>
            </View>
          ) : null}
        </SectionCard>

        <SectionCard
          eyebrow="Tagesablauf"
          title="Was heute wann ansteht"
          rightLabel={formatMacroLine(todayPlan.totals.mandatory)}
        >
          {todayPlan.schedule.map((entry) => (
            <View key={entry.key} style={styles.timelineRow}>
              <View style={styles.timelineTime}>
                <Text style={styles.timelineTimeText}>{entry.time || "--:--"}</Text>
              </View>
              <View style={styles.timelineContent}>
                <Text style={styles.timelineTitle}>{entry.label}</Text>
                <Text style={styles.timelineMeta}>
                  {entry.kind === "training" && entry.durationMin
                    ? `${entry.trainingType} · ${entry.durationMin} min`
                    : entry.notes || (entry.targetSteps ? `${entry.targetSteps} Schritte` : entry.kind)}
                </Text>
              </View>
            </View>
          ))}
        </SectionCard>

        <SectionCard
          eyebrow="Mahlzeiten"
          title="Heute kochen, essen, abhaken"
          rightLabel={`${mealsDone}/${todayMeals.length} erledigt`}
        >
          {todayPlan.meals.map((meal) => (
            <ChecklistRow
              checked={Boolean(planner.completedMeals[meal.key])}
              key={meal.key}
              onPress={() => planner.toggleMeal(meal.key)}
              title={`${meal.time} · ${meal.mealName}`}
              subtitle={`${formatMacroLine(meal.total)}${meal.steps.length ? `\n${meal.steps[0]}` : ""}`}
            />
          ))}
        </SectionCard>
      </View>
    );
  }

  function renderWeekTab() {
    if (!activePlan || !activeWeek || !focusedDay) {
      return null;
    }

    return (
      <View style={styles.sectionStack}>
        <WeekSwitcher
          activeWeek={activeWeek.weekNumber}
          weeks={weekNumbers}
          onChange={(week) => {
            planner.setActiveWeek(week);
            setSelectedDayName(null);
          }}
        />

        <SectionCard eyebrow="Woche" title={`Woche ${activeWeek.weekNumber}`} rightLabel={activePlan.schemaVersion}>
          <ProgressMeter
            label="Einkauf"
            progress={shoppingItems.length === 0 ? 0 : shoppingDone / shoppingItems.length}
            subtitle={`${shoppingDone}/${shoppingItems.length} Positionen`}
          />
          <ProgressMeter
            label="Meal Prep"
            progress={prepSteps.length === 0 ? 0 : prepDone / prepSteps.length}
            subtitle={`${prepDone}/${prepSteps.length} Schritte`}
          />
        </SectionCard>

        <SectionCard eyebrow="Tagesfokus" title="Welche Tage Aufmerksamkeit brauchen">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayPills}>
            {activeWeek.days.map((day) => {
              const active = day.day === focusedDay.day;
              return (
                <Pressable
                  key={day.key}
                  onPress={() => setSelectedDayName(day.day)}
                  style={[styles.dayPill, active && styles.dayPillActive]}
                >
                  <Text style={[styles.dayPillLabel, active && styles.dayPillLabelActive]}>{day.day}</Text>
                  <Text style={[styles.dayPillMeta, active && styles.dayPillLabelActive]}>
                    {day.meals.length} Meals
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </SectionCard>

        <SectionCard eyebrow="Tag im Detail" title={`${focusedDay.day} · ${focusedDay.dayType || "Plan"}`}>
          <Text style={styles.bodyText}>{formatMacroLine(focusedDay.totals.withOptionalSnack)}</Text>
          {focusedDay.meals.map((meal) => (
            <View key={meal.key} style={styles.mealDetailCard}>
              <View style={styles.mealDetailHeader}>
                <View style={styles.historyCopy}>
                  <Text style={styles.mealLineTitle}>{`${meal.time} · ${meal.mealName}`}</Text>
                  <Text style={styles.mealLineSubtitle}>{formatMacroLine(meal.total)}</Text>
                </View>
                <View style={styles.optionalBadge}>
                  <Text style={styles.optionalBadgeText}>{meal.isOptional ? "Optional" : "Fix"}</Text>
                </View>
              </View>
              {meal.ingredients.map((ingredient) => (
                <Text key={ingredient.key} style={styles.ingredientLine}>
                  {ingredient.itemName} · {formatQuantity(ingredient.quantity, ingredient.unit)}
                </Text>
              ))}
              {meal.steps.length ? <Text style={styles.prepHint}>{meal.steps[0]}</Text> : null}
            </View>
          ))}
        </SectionCard>

        <SectionCard
          eyebrow="Einkauf"
          title="Wocheneinkauf"
          rightLabel={showOpenShoppingOnly ? "nur offen" : "alles"}
        >
          <View style={styles.toggleRow}>
            <TogglePill
              active={showOpenShoppingOnly}
              label="Nur offene zeigen"
              onPress={() => setShowOpenShoppingOnly((current) => !current)}
            />
          </View>
          {visibleShoppingGroups.length === 0 ? (
            <Text style={styles.bodyText}>Für diese Ansicht ist nichts mehr offen.</Text>
          ) : (
            visibleShoppingGroups.map((group) => (
              <View key={group.key} style={styles.groupBlock}>
                <Text style={styles.groupTitle}>{group.groupName}</Text>
                {group.items.map((item) => (
                  <ChecklistRow
                    checked={Boolean(planner.checkedShopping[item.key])}
                    key={item.key}
                    onPress={() => planner.toggleShopping(item.key)}
                    title={item.itemName}
                    subtitle={`${formatQuantity(item.quantity, item.unit)}${item.note ? ` · ${item.note}` : ""}`}
                  />
                ))}
              </View>
            ))
          )}
        </SectionCard>

        <SectionCard
          eyebrow="Meal Prep"
          title="Vorbereitung der Woche"
          rightLabel={showOpenPrepOnly ? "nur offen" : "alles"}
        >
          <View style={styles.toggleRow}>
            <TogglePill
              active={showOpenPrepOnly}
              label="Nur offene Schritte zeigen"
              onPress={() => setShowOpenPrepOnly((current) => !current)}
            />
          </View>
          {visiblePrepSessions.length === 0 ? (
            <Text style={styles.bodyText}>Aktuell sind alle Prep-Schritte abgehakt.</Text>
          ) : (
            visiblePrepSessions.map((session) => (
              <View key={session.key} style={styles.groupBlock}>
                <Text style={styles.groupTitle}>{`${session.day} · ${session.title}`}</Text>
                {session.steps.map((step) => (
                  <ChecklistRow
                    checked={Boolean(planner.checkedPrepSteps[step.key])}
                    key={step.key}
                    onPress={() => planner.togglePrepStep(step.key)}
                    title={step.instruction}
                    subtitle={`Schritt ${step.stepNo}`}
                  />
                ))}
              </View>
            ))
          )}
        </SectionCard>
      </View>
    );
  }

  function renderImportTab() {
    return (
      <View style={styles.sectionStack}>
        <SectionCard eyebrow="CSV v2" title="Neuer Planfluss">
          <Text style={styles.bodyText}>
            Das neue Format ist absichtlich schlank: `plan`, `target`, `schedule`, `meal`, `meal_step`,
            `prep`, `shopping`. Fehlende Summen und Einkaufslisten leitet die App selbst aus deinen
            Mahlzeiten ab.
          </Text>
          <View style={styles.actionsWrap}>
            <ActionButton icon="sparkles" label="Demo laden" onPress={handleLoadDemo} />
            <ActionButton icon="duplicate" label="Vorlage einsetzen" onPress={handleInjectTemplate} />
            <ActionButton icon="document-text" label="CSV wählen" onPress={handleFileImport} />
            <ActionButton icon="qr-code" label="QR scannen" onPress={handleOpenScanner} />
          </View>
        </SectionCard>

        <SectionCard eyebrow="Direktimport" title="CSV oder Link einfügen">
          <TextInput
            multiline
            onChangeText={setManualImportText}
            placeholder="CSV-v2, https://.../mein-plan.csv oder mealtrack://import?... einfügen"
            placeholderTextColor="#9b8c80"
            style={styles.textInput}
            value={manualImportText}
          />
          <Pressable
            disabled={isImporting}
            onPress={() => importResolvedPayload(manualImportText)}
            style={[styles.primaryButton, isImporting && styles.buttonDisabled]}
          >
            <Text style={styles.primaryButtonText}>{isImporting ? "Importiere..." : "Jetzt importieren"}</Text>
          </Pressable>
        </SectionCard>

        <SectionCard eyebrow="Vorlage" title="Header für eigene Dateien">
          <Text style={styles.codeBlock} numberOfLines={6}>
            {templatePlanCsv.split("\n")[0]}
          </Text>
          <Text style={styles.bodyText}>
            Die vollständige Vorlage liegt zusätzlich als Datei in `examples/mealtrack_template_v2.csv`.
          </Text>
        </SectionCard>
      </View>
    );
  }

  function renderHistoryTab() {
    return (
      <View style={styles.sectionStack}>
        <SectionCard eyebrow="Importverlauf" title="Bisher geladene Pläne" rightLabel={`${planner.plans.length} total`}>
          {planner.plans.map((plan) => {
            const isActive = plan.id === planner.activePlanId;

            return (
              <View key={plan.id} style={styles.historyCard}>
                <View style={styles.historyHeader}>
                  <View style={styles.historyCopy}>
                    <Text style={styles.historyTitle}>{plan.planName}</Text>
                    <Text style={styles.historyMeta}>{formatShortDate(plan.importedAt)}</Text>
                    <Text style={styles.historyMeta}>{plan.sourceLabel}</Text>
                    <Text style={styles.historyMeta}>{`${plan.schemaVersion} · ${plan.weeks.length} Wochen`}</Text>
                  </View>
                  {isActive ? (
                    <View style={styles.activePill}>
                      <Text style={styles.activePillText}>Aktiv</Text>
                    </View>
                  ) : null}
                </View>

                <Text style={styles.bodyText}>{plan.notes || "Ohne zusätzliche Notiz importiert."}</Text>

                <View style={styles.historyActions}>
                  {!isActive ? (
                    <Pressable
                      onPress={() => {
                        planner.setActivePlan(plan.id);
                        setSelectedDayName(null);
                      }}
                      style={styles.secondaryButton}
                    >
                      <Text style={styles.secondaryButtonText}>Aktivieren</Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() =>
                      Alert.alert(
                        "Plan löschen?",
                        "Der Plan wird aus dem Verlauf entfernt. Abgehakte Punkte bleiben nur für die übrigen Pläne erhalten.",
                        [
                          { text: "Abbrechen", style: "cancel" },
                          {
                            text: "Löschen",
                            style: "destructive",
                            onPress: () => planner.deletePlan(plan.id),
                          },
                        ],
                      )
                    }
                    style={styles.ghostButton}
                  >
                    <Text style={styles.ghostButtonText}>Löschen</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </SectionCard>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {renderHero()}
        {renderOverviewChips()}
        {planner.error ? <Text style={styles.errorText}>{planner.error}</Text> : null}
        {!planner.isReady ? (
          <SectionCard title="Lade Daten">
            <Text style={styles.bodyText}>Die App bereitet gerade deine gespeicherten Pläne vor.</Text>
          </SectionCard>
        ) : null}
        {planner.isReady && activeTab === "today" ? renderTodayTab() : null}
        {planner.isReady && activeTab === "week" ? renderWeekTab() : null}
        {planner.isReady && activeTab === "import" ? renderImportTab() : null}
        {planner.isReady && activeTab === "history" ? renderHistoryTab() : null}
      </ScrollView>

      <Modal animationType="slide" transparent visible={scannerVisible}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>QR-Code scannen</Text>
              <Pressable onPress={() => setScannerVisible(false)}>
                <Ionicons color={colors.paper} name="close" size={24} />
              </Pressable>
            </View>
            <Text style={styles.modalText}>
              Scanne einen QR-Code mit CSV-Link oder einem `mealtrack://import`-Payload.
            </Text>
            <View style={styles.cameraWrap}>
              <CameraView
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={
                  scanLocked
                    ? undefined
                    : async ({ data }) => {
                        setScanLocked(true);
                        try {
                          await importResolvedPayload(data);
                          setScannerVisible(false);
                        } finally {
                          setTimeout(() => setScanLocked(false), 1200);
                        }
                      }
                }
                style={styles.camera}
              />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.actionButton}>
      <Ionicons color={colors.ink} name={icon} size={20} />
      <Text style={styles.actionButtonText}>{label}</Text>
    </Pressable>
  );
}

function TogglePill({
  active,
  label,
  onPress,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.togglePill, active && styles.togglePillActive]}>
      <Text style={[styles.togglePillText, active && styles.togglePillTextActive]}>{label}</Text>
    </Pressable>
  );
}

function FocusCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "soft" | "accent";
}) {
  return (
    <View style={[styles.focusCard, tone === "accent" && styles.focusCardAccent]}>
      <Text style={styles.focusLabel}>{label}</Text>
      <Text style={styles.focusValue}>{value}</Text>
    </View>
  );
}

function ProgressMeter({
  label,
  progress,
  subtitle,
}: {
  label: string;
  progress: number;
  subtitle: string;
}) {
  return (
    <View style={styles.progressBlock}>
      <View style={styles.progressHeader}>
        <Text style={styles.progressLabel}>{label}</Text>
        <Text style={styles.progressValue}>{Math.round(progress * 100)}%</Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${Math.max(0, Math.min(100, progress * 100))}%` }]} />
      </View>
      <Text style={styles.progressSubtitle}>{subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 42,
    gap: 18,
  },
  hero: {
    borderRadius: radii.xl,
    padding: 20,
    gap: 18,
  },
  heroHeader: {
    flexDirection: "row",
    gap: 14,
  },
  heroCopy: {
    flex: 1,
    gap: 8,
  },
  heroEyebrow: {
    color: "#f7ead9",
    textTransform: "uppercase",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.3,
  },
  heroTitle: {
    color: colors.paper,
    fontSize: 31,
    lineHeight: 36,
    fontWeight: "700",
    fontFamily: "Georgia",
  },
  heroDescription: {
    color: "#f5eadc",
    fontSize: 14,
    lineHeight: 20,
  },
  badgeColumn: {
    gap: 10,
  },
  heroBadge: {
    minWidth: 84,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radii.md,
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    gap: 4,
  },
  heroBadgeLabel: {
    color: "#f0dec9",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  heroBadgeValue: {
    color: colors.paper,
    fontSize: 18,
    fontWeight: "700",
  },
  statsRow: {
    flexDirection: "row",
    gap: 12,
  },
  statCard: {
    flex: 1,
    padding: 14,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  statLabel: {
    color: colors.mutedInk,
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  statValue: {
    color: colors.ink,
    fontWeight: "700",
    fontSize: 22,
  },
  sectionStack: {
    gap: 18,
  },
  bodyText: {
    color: colors.mutedInk,
    fontSize: 14,
    lineHeight: 21,
  },
  actionsRow: {
    flexDirection: "row",
    gap: 12,
  },
  actionsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  actionButton: {
    minHeight: 52,
    minWidth: 132,
    flexGrow: 1,
    borderRadius: radii.md,
    backgroundColor: colors.paperStrong,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
  },
  actionButtonText: {
    color: colors.ink,
    fontWeight: "700",
  },
  focusGrid: {
    flexDirection: "row",
    gap: 12,
  },
  focusCard: {
    flex: 1,
    borderRadius: radii.md,
    padding: 14,
    backgroundColor: colors.paperStrong,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 6,
  },
  focusCardAccent: {
    backgroundColor: colors.accentSoft,
    borderColor: "#efc3b0",
  },
  focusLabel: {
    color: colors.mutedInk,
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  focusValue: {
    color: colors.ink,
    fontWeight: "700",
    fontSize: 15,
    lineHeight: 20,
  },
  targetBanner: {
    marginTop: 4,
    borderRadius: radii.md,
    padding: 14,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: "#cbe4d8",
    gap: 4,
  },
  targetLabel: {
    color: colors.primary,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    fontSize: 12,
  },
  targetValue: {
    color: colors.ink,
    fontWeight: "700",
  },
  timelineRow: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
  },
  timelineTime: {
    width: 82,
    paddingTop: 1,
  },
  timelineTimeText: {
    color: colors.accent,
    fontWeight: "700",
  },
  timelineContent: {
    flex: 1,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 2,
  },
  timelineTitle: {
    color: colors.ink,
    fontWeight: "700",
    fontSize: 15,
  },
  timelineMeta: {
    color: colors.mutedInk,
    fontSize: 13,
    lineHeight: 18,
  },
  progressBlock: {
    gap: 8,
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  progressLabel: {
    color: colors.ink,
    fontWeight: "700",
  },
  progressValue: {
    color: colors.primary,
    fontWeight: "700",
  },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: colors.paperStrong,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  progressSubtitle: {
    color: colors.mutedInk,
    fontSize: 13,
  },
  dayPills: {
    gap: 10,
  },
  dayPill: {
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.paperStrong,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 2,
  },
  dayPillActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  dayPillLabel: {
    color: colors.ink,
    fontWeight: "700",
  },
  dayPillMeta: {
    color: colors.mutedInk,
    fontSize: 12,
  },
  dayPillLabelActive: {
    color: colors.paper,
  },
  mealDetailCard: {
    borderRadius: radii.md,
    padding: 14,
    backgroundColor: colors.paperStrong,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 6,
  },
  mealDetailHeader: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
  },
  mealLineTitle: {
    color: colors.ink,
    fontWeight: "700",
  },
  mealLineSubtitle: {
    color: colors.mutedInk,
    fontSize: 13,
  },
  ingredientLine: {
    color: colors.ink,
    fontSize: 14,
    lineHeight: 19,
  },
  prepHint: {
    color: colors.mutedInk,
    fontSize: 13,
    lineHeight: 18,
    paddingTop: 4,
  },
  optionalBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionalBadgeText: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "700",
  },
  toggleRow: {
    flexDirection: "row",
  },
  togglePill: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.paperStrong,
    borderWidth: 1,
    borderColor: colors.border,
  },
  togglePillActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  togglePillText: {
    color: colors.ink,
    fontWeight: "700",
  },
  togglePillTextActive: {
    color: colors.paper,
  },
  groupBlock: {
    gap: 10,
  },
  groupTitle: {
    color: colors.ink,
    fontWeight: "700",
    fontSize: 16,
    marginTop: 4,
  },
  textInput: {
    minHeight: 220,
    textAlignVertical: "top",
    padding: 16,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.paperStrong,
    color: colors.ink,
    fontSize: 14,
    lineHeight: 20,
  },
  codeBlock: {
    padding: 14,
    borderRadius: radii.md,
    backgroundColor: colors.paperStrong,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.ink,
    fontFamily: "Courier",
    fontSize: 12,
    lineHeight: 18,
  },
  primaryButton: {
    minHeight: 52,
    borderRadius: radii.md,
    backgroundColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  primaryButtonText: {
    color: colors.paper,
    fontWeight: "700",
    fontSize: 15,
  },
  historyCard: {
    borderRadius: radii.md,
    backgroundColor: colors.paperStrong,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 12,
  },
  historyHeader: {
    flexDirection: "row",
    gap: 12,
  },
  historyCopy: {
    flex: 1,
    gap: 2,
  },
  historyTitle: {
    color: colors.ink,
    fontWeight: "700",
    fontSize: 17,
  },
  historyMeta: {
    color: colors.mutedInk,
    fontSize: 13,
  },
  historyActions: {
    flexDirection: "row",
    gap: 10,
  },
  secondaryButton: {
    minHeight: 42,
    paddingHorizontal: 16,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.paper,
  },
  secondaryButtonText: {
    color: colors.ink,
    fontWeight: "700",
  },
  ghostButton: {
    minHeight: 42,
    paddingHorizontal: 16,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
  },
  ghostButtonText: {
    color: colors.danger,
    fontWeight: "700",
  },
  activePill: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  activePillText: {
    color: colors.paper,
    fontWeight: "700",
    fontSize: 12,
  },
  errorText: {
    color: colors.danger,
    fontWeight: "600",
    lineHeight: 20,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(20, 16, 14, 0.78)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: colors.ink,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: 20,
    gap: 14,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  modalTitle: {
    color: colors.paper,
    fontSize: 22,
    fontWeight: "700",
    fontFamily: "Georgia",
  },
  modalText: {
    color: "#e8ddce",
    lineHeight: 20,
  },
  cameraWrap: {
    overflow: "hidden",
    borderRadius: radii.lg,
  },
  camera: {
    width: "100%",
    aspectRatio: 1,
  },
});
