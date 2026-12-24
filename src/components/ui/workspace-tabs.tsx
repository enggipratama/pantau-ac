import type { ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type View = { id: string; label: ReactNode; content: ReactNode };

export function WorkspaceTabs({
  label,
  views,
  initial,
}: {
  label: string;
  initial?: string;
  views: [View, ...View[]];
}) {
  return (
    <Tabs defaultValue={initial ?? views[0].id} className="view-switch">
      <TabsList aria-label={label} className="view-choices">
        {views.map((view) => (
          <TabsTrigger key={view.id} value={view.id}>
            {view.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {views.map((view) => (
        <TabsContent key={view.id} value={view.id} className="min-w-0 space-y-3">
          {view.content}
        </TabsContent>
      ))}
    </Tabs>
  );
}
