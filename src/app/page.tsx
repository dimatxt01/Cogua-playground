import { Intake } from "@/components/intake/Intake";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string | string[] }>;
}) {
  const { demo } = await searchParams;
  return <Intake showPlantedDemo={demo === "checker"} />;
}
