import { notFound } from "next/navigation";
import { CaptureAccess } from "@/features/capture/capture-access";
import { CaptureSession } from "@/features/capture/capture-session";

export default async function CapturePage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (kind !== "drawer" && kind !== "shelf") notFound();
  return <CaptureAccess><CaptureSession id={id} key={`${kind}:${id}`} kind={kind} /></CaptureAccess>;
}
