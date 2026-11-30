"use client";

import BossBattle from "@/components/BossBattle";
import type { Unit } from "@/lib/demo";
import { markCleared } from "@/lib/progress";

// Örnek ders (bulut bilişim): sorular hazır, yapay zeka çağrısı yok.
export default function DemoBattle({ unit }: { unit: Unit }) {
  return (
    <BossBattle
      title={unit.title}
      boss={unit.boss}
      color={unit.color}
      questions={unit.questions}
      final={unit.final}
      label={unit.final ? "final" : "bölüm"}
      winText={unit.final ? "vizeye hazırsın." : undefined}
      onWin={() => markCleared(unit.id)}
    />
  );
}
