import { Intake } from "@/components/intake/Intake";

export default async function Page({ searchParams }: PageProps<"/">) {
  const { demo } = await searchParams;
  return <Intake showPlantedDemo={demo === "checker"} />;
}
