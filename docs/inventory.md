# MeinLager Inventur

Workflow:

1. Session anlegen
2. Rows hinzufuegen
3. `expected_stock` snapshotten
4. `counted_stock` erfassen oder per AI vorschlagen
5. Review
6. Finalize

Finalize-Regeln:

- genau einmal
- readonly nach Finalize
- schreibt Audit Log
- erzeugt fuer jedes Delta != 0 ein `CORRECTION`-Movement
- physischer Bestand aendert sich nie direkt auf der Row
