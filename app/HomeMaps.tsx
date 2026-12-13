"use client";

import Link from "next/link";
import { useState } from "react";
import CourseView from "@/components/CourseView";
import { getActiveCourse, setActiveCourse, useCourses } from "@/lib/courses";

// Ana sayfa: kullanıcının dersleri. Hiç yoksa yükleme çağrısı.
export default function HomeMaps() {
  const courses = useCourses();
  const [selected, setSelected] = useState<string | null>(null);

  if (courses === null) return <div className="h-14" />; // cihaz verisi okunuyor
  const preferred = selected ?? getActiveCourse();
  const active = courses.find((c) => c.id === preferred) ?? courses[0];

  if (!active) {
    return (
      <Link href="/yukle" className="px-btn block bg-hl py-4 text-center text-lg font-bold text-on">
        ilk notunu yükle ▸
      </Link>
    );
  }

  return (
    <>
      {courses.length > 1 && (
        <div className="-mx-5 mb-6 flex gap-2 overflow-x-auto px-5 pb-1">
          {courses.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setSelected(c.id);
                setActiveCourse(c.id);
              }}
              className={`shrink-0 border-[3px] px-3 py-1.5 font-mono text-xs ${
                c.id === active.id ? "border-hlt text-hlt" : "border-line text-dim"
              }`}
            >
              {c.ders}
            </button>
          ))}
        </div>
      )}
      <CourseView key={active.id} course={active} />
    </>
  );
}
