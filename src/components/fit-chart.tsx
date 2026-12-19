import { useEffect, useRef, useState, type ReactNode } from "react";
import { SkeletonRows } from "@/components/ui/skeleton";

export function FitBox({ children, className = "w-full" }: { children: (width: number) => ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => setWidth(node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className={className}>
      {width > 0 ? children(width) : <SkeletonRows rows={3} className="min-h-[180px]" />}
    </div>
  );
}
