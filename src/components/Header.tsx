import type { AdminSubTab } from "./AdminPortalSection";
import type { ResultTabId } from "./ResultsDashboard";

export type PortalSection = "user" | "admin";

interface HeaderProps {
  activePortal: PortalSection;
  hasPlan: boolean;
  onSelectPortal: (portal: PortalSection) => void;
  onSelectResultTab: (tab: ResultTabId) => void;
  onSelectAdminSubTab: (tab: AdminSubTab) => void;
  onPrimaryAction: () => void;
}

export function Header({
  activePortal,
  hasPlan,
  onSelectPortal,
  onSelectResultTab,
  onSelectAdminSubTab,
  onPrimaryAction,
}: HeaderProps) {
  const handleUserAnchor = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetId: string,
    tab?: ResultTabId
  ) => {
    e.preventDefault();
    if (activePortal !== "user") {
      onSelectPortal("user");
    }
    if (tab && hasPlan) {
      onSelectResultTab(tab);
    }
    window.setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth" });
    }, 60);
  };

  const handleAdminLink = (
    e: React.MouseEvent<HTMLAnchorElement>,
    subTab: AdminSubTab
  ) => {
    e.preventDefault();
    onSelectPortal("admin");
    onSelectAdminSubTab(subTab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#3A506B]/60 bg-[#0B132B]/88 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark */}
        <a
          href="#brief"
          onClick={(e) => handleUserAnchor(e, "brief")}
          className="text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 font-display inline-flex items-center gap-1.5"
        >
          <span aria-hidden="true">🎉</span>
          <span>
            Even<span className="text-[#5BC0DE]">tro</span>
          </span>
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        {activePortal === "user" ? (
          <nav
            aria-label="User workspace sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#E2E8F0]"
          >
            <a
              href="#brief"
              onClick={(e) => handleUserAnchor(e, "brief")}
              className="hover:text-[#F4D6B0] hover:underline underline-offset-4 decoration-[#F4D6B0]/80 transition-colors whitespace-nowrap shrink-0"
            >
              ⚙️ Configure
            </a>
            <a
              href="#huddle"
              onClick={(e) => handleUserAnchor(e, "huddle")}
              className="hover:text-[#5BC0DE] hover:underline underline-offset-4 decoration-[#5BC0DE]/80 transition-colors whitespace-nowrap shrink-0"
            >
              🤖 Agent Arena
            </a>
            <a
              href="#results"
              onClick={(e) => handleUserAnchor(e, "results", "schedule")}
              className="hover:text-[#F4D6B0] hover:underline underline-offset-4 decoration-[#F4D6B0]/80 transition-colors whitespace-nowrap shrink-0"
            >
              📅 Schedule
            </a>
            <a
              href="#results"
              onClick={(e) => handleUserAnchor(e, "results", "budget")}
              className="hover:text-[#5BC0DE] hover:underline underline-offset-4 decoration-[#5BC0DE]/80 transition-colors whitespace-nowrap shrink-0"
            >
              💰 Budget
            </a>
            <a
              href="#admin-portal"
              onClick={(e) => handleAdminLink(e, "cloud")}
              className="text-[#F4D6B0] hover:text-white hover:underline underline-offset-4 decoration-[#D97706] transition-colors whitespace-nowrap shrink-0"
            >
              🛡️ Admin Portal
            </a>
          </nav>
        ) : (
          <nav
            aria-label="Admin portal sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#E2E8F0]"
          >
            <a
              href="#brief"
              onClick={(e) => handleUserAnchor(e, "brief")}
              className="text-[#5BC0DE] hover:text-white hover:underline underline-offset-4 decoration-[#5BC0DE]/80 transition-colors whitespace-nowrap shrink-0"
            >
              👤 User Planner
            </a>
            <a
              href="#admin-cloud"
              onClick={(e) => handleAdminLink(e, "cloud")}
              className="hover:text-[#F4D6B0] hover:underline underline-offset-4 decoration-[#F4D6B0]/80 transition-colors whitespace-nowrap shrink-0"
            >
              ☁️ Cloud Registry
            </a>
            <a
              href="#admin-activity"
              onClick={(e) => handleAdminLink(e, "activity")}
              className="hover:text-[#5BC0DE] hover:underline underline-offset-4 decoration-[#5BC0DE]/80 transition-colors whitespace-nowrap shrink-0"
            >
              📊 Live Activity
            </a>
            <a
              href="#admin-security"
              onClick={(e) => handleAdminLink(e, "security")}
              className="hover:text-[#F4D6B0] hover:underline underline-offset-4 decoration-[#D97706] transition-colors whitespace-nowrap shrink-0"
            >
              🔒 Security Shield
            </a>
          </nav>
        )}

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="px-4 py-2 text-sm font-bold text-[#0B132B] bg-gradient-to-r from-[#F4D6B0] to-[#D97706] hover:brightness-110 rounded-xl shadow-md shadow-[#D97706]/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5BC0DE] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            {activePortal === "admin"
              ? "👤 User Workspace"
              : hasPlan
              ? "📤 Export Plan"
              : "✨ New Plan"}
          </button>
        </div>
      </div>
    </header>
  );
}
