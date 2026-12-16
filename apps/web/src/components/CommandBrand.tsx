import { TerminalSquare } from "lucide-react";

export function CommandBrand({ compact = false, label = "Command" }: { compact?: boolean; label?: string }) {
  return <><span className="brand-mark"><TerminalSquare aria-hidden="true" /></span>{compact ? null : <span>{label}</span>}</>;
}
