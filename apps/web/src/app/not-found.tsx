import { NotFoundPanel } from "@/components/ui/not-found-panel";

export default function GlobalNotFoundPage() {
  return (
    <div className="space-y-6">
      <NotFoundPanel kind="route" />
    </div>
  );
}
