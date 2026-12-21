import { ChevronDown, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type SettingsSectionProps = {
  icon: LucideIcon;
  title: string;
  description: string;
  children: ReactNode;
  id?: string;
  open?: boolean;
};

export function SettingsSection({ icon: Icon, title, description, children, id, open }: SettingsSectionProps) {
  return (
    <details id={id} className="settings-section" open={open}>
      <summary>
        <Icon className="settings-icon" aria-hidden="true" />
        <span><strong>{title}</strong><small>{description}</small></span>
        <ChevronDown aria-hidden="true" />
      </summary>
      <div className="settings-section-content">{children}</div>
    </details>
  );
}
