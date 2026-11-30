import { notFound } from "next/navigation";
import { DEMO_COURSE, findUnit } from "@/lib/demo";
import DemoBattle from "./DemoBattle";

export function generateStaticParams() {
  return DEMO_COURSE.units.map((u) => ({ unit: u.id }));
}

export default async function GamePage({ params }: PageProps<"/oyun/[unit]">) {
  const { unit: id } = await params;
  const unit = findUnit(id);
  if (!unit) notFound();
  return <DemoBattle unit={unit} />;
}
