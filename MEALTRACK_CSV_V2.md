# MealTrack CSV v2

Die App erwartet jetzt ein schlankes Format mit `schema_version=mealtrack.v2`.

Wichtige `record_type` Werte:

- `plan`: allgemeine Planbeschreibung
- `target`: Makroziele
- `schedule`: Tagesblöcke wie Arbeit oder Training
- `meal`: eine Zutat innerhalb einer konkreten Mahlzeit
- `meal_step`: Zubereitungsschritt einer Mahlzeit
- `prep`: Meal-Prep-Aufgabe für einen Tag
- `shopping`: optionale manuelle Einkaufsposition

Die App leitet automatisch ab:

- Mahlzeiten-Makros aus den `meal`-Zeilen
- Tagesmakros aus allen Mahlzeiten
- Einkaufslisten aus allen Zutaten, falls keine `shopping`-Zeilen vorhanden sind
- einfache Meal-Zeitblöcke, falls keine `schedule`-Zeilen vorhanden sind

Referenzvorlage: [examples/mealtrack_template_v2.csv](/home/ven/Projekte/Privat/MealTrack/examples/mealtrack_template_v2.csv)
