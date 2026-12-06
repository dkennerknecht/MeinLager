import { notFound } from "next/navigation";
import { CaptureAccess } from "@/features/capture/capture-access";
import { CaptureSession } from "@/features/capture/capture-session";

export default async function CapturePage({ params, searchParams }: {
  params: Promise<{ kind: string; id: string }>;
  searchParams: Promise<{ bin?: string | string[] }>;
}) {
  const { kind, id } = await params;
  if (kind !== "drawer" && kind !== "shelf") notFound();
  const { bin } = await searchParams;
  const initialBinId = typeof bin === "string" ? bin : undefined;
  return (
    <CaptureAccess>
      <CaptureSession id={id} initialBinId={initialBinId} key={JSON.stringify([kind, id, initialBinId])} kind={kind} />
    </CaptureAccess>
  );
}
