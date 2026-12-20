import { Suspense } from "react";
import { PackEditor } from "@/components/packs/PackEditor";

export default function StudioPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#0f1116] text-xs text-white/50">
          Loading Pack Studio...
        </div>
      }
    >
      <PackEditor />
    </Suspense>
  );
}
