import {useUserDisplayName} from '../../lib/useUserDisplayName';
import { LogOut } from "lucide-react";

type SidebarUserFooterProps = {
  email?: string | null;
  onSignOut: () => void;
  statusLabel?: string;
};

export function SidebarUserFooter({
  email,
  onSignOut,
  statusLabel = "Sesión activa",
}: SidebarUserFooterProps) {
  const normalizedEmail = (email ?? "").trim();
  const displayName = useUserDisplayName(normalizedEmail) || "Usuario sin nombre";
  const initials = buildInitials(displayName);

  return (
    <div className="reports-sidebar-user admin-sidebar-user-footer">
      <div className="reports-sidebar-user-avatar">{initials}</div>
      <div>
        <strong>{displayName}</strong>
        <small>{statusLabel}</small>
      </div>
      <button
        className="sidebar-logout reports-sidebar-logout admin-sidebar-user-logout"
        type="button"
        onClick={onSignOut}
        aria-label="Salir"
      >
        <LogOut size={16} />
      </button>
    </div>
  );
}

function buildInitials(name: string) {
 return name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()||'US';
}
