import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { fieldClass } from "@/lib/button-style";
import { cn } from "@/lib/cn";

/** Shared input with an independent visibility toggle for password fields. */
export function Input({ className, type = "text", ...props }: React.ComponentProps<"input">) {
  const [visible, setVisible] = React.useState(false);
  if (type !== "password") return <input data-slot="input" type={type} className={cn(fieldClass, className)} {...props} />;
  return (
    <div className="relative min-w-0 w-full">
      <input data-slot="input" type={visible ? "text" : "password"} className={cn(fieldClass, className, "w-full pr-12")} {...props} />
      <button type="button" aria-label={visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"} aria-pressed={visible}
        disabled={props.disabled} onClick={() => setVisible(v => !v)}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-steel">
        {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  );
}
