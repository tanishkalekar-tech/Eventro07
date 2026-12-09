import type { ResultTabId } from "./ResultsDashboard";

interface HeaderProps {
  hasPlan: boolean;
  onSelectResultTab: (tab: ResultTabId) => void;
  onPrimaryAction: () => void;
}

export function Header({
  hasPlan,
  onSelectResultTab,
  onPrimaryAction,
}: HeaderProps) {
  const handleResultNav = (
    e: React.MouseEvent<HTMLAnchorElement>,
    tab: ResultTabId
  ) => {
    if (hasPlan) {
      e.preventDefault();
      onSelectResultTab(tab);
      document.getElementById("results")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#3A506B]/60 bg-[#0B132B]/85 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark */}
        <a
          href="#brief"
          className="text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 font-display inline-flex items-center gap-1.5"
        >
          <span aria-hidden="true">🎉</span>
          <span>
            Even<span className="text-[#5BC0DE]">tro</span>
          </span>
        </a>

        {/* Zone 2: 5 clean single-line navigation links */}
        <nav
          aria-label="Primary sections"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#E2E8F0]"
        >
          <a
            href="#brief"
            className="hover:text-[#F4D6B0] hover:underline underline-offset-4 decoration-[#F4D6B0]/80 transition-colors whitespace-nowrap shrink-0"
          >
            ⚙️ Configure
          </a>
          <a
            href="#huddle"
            className="hover:text-[#5BC0DE] hover:underline underline-offset-4 decoration-[#5BC0DE]/80 transition-colors whitespace-nowrap shrink-0"
          >
            🤖 Agent Arena
          </a>
          <a
            href="#results"
            onClick={(e) => handleResultNav(e, "schedule")}
            className="hover:text-[#F4D6B0] hover:underline underline-offset-4 decoration-[#F4D6B0]/80 transition-colors whitespace-nowrap shrink-0"
          >
            📅 Schedule
          </a>
          <a
            href="#results"
            onClick={(e) => handleResultNav(e, "budget")}
            className="hover:text-[#5BC0DE] hover:underline underline-offset-4 decoration-[#5BC0DE]/80 transition-colors whitespace-nowrap shrink-0"
          >
            💰 Budget
          </a>
          <a
            href="#results"
            onClick={(e) => handleResultNav(e, "checklist")}
            className="hover:text-[#F4D6B0] hover:underline underline-offset-4 decoration-[#D97706]/85 transition-colors whitespace-nowrap shrink-0"
          >
            ✅ Checklist
          </a>
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="px-4 py-2 text-sm font-bold text-[#0B132B] bg-gradient-to-r from-[#F4D6B0] to-[#D97706] hover:brightness-110 rounded-xl shadow-md shadow-[#D97706]/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5BC0DE] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            {hasPlan ? "📤 Export Plan" : "✨ New Plan"}
          </button>
        </div>
      </div>
    </header>
  );
}
