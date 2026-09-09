import { useId, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { AuthUser } from "../../types";
import { TrailersPage } from "../trailers/TrailersPage";
import { FleetUnitsPage } from "./FleetUnitsPage";

interface FleetUnitsManagementPageProps {
  currentUser: AuthUser | null;
}

type FleetUnitsManagementTab = "units" | "trailers";

// Composition/navigation only - search, filters, CRUD and pagination all
// stay owned by FleetUnitsPage/TrailersPage (and their own hooks) exactly as
// before. No badge counts on the tabs: FleetUnitsPage/TrailersPage keep
// their fleet_units/trailers fetch fully encapsulated in their own
// useFleetUnits()/useTrailers() hook calls, so reading a count here would
// mean calling those hooks a second time - a real duplicate fetch, not just
// a duplicate render - which is explicitly not worth it for a secondary,
// cosmetic label. Each catalog's own total is still shown inside its panel.
export function FleetUnitsManagementPage({ currentUser }: FleetUnitsManagementPageProps) {
  const [activeTab, setActiveTab] = useState<FleetUnitsManagementTab>("units");
  const baseId = useId();

  const tabs: { id: FleetUnitsManagementTab; label: string; tabId: string; panelId: string }[] = [
    { id: "units", label: "Unidades motrices", tabId: `${baseId}-tab-units`, panelId: `${baseId}-panel-units` },
    {
      id: "trailers",
      label: "Carretas y remolcados",
      tabId: `${baseId}-tab-trailers`,
      panelId: `${baseId}-panel-trailers`,
    },
  ];

  const handleTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const nextIndex = event.key === "ArrowRight" ? (index + 1) % tabs.length : (index - 1 + tabs.length) % tabs.length;
    const nextTab = tabs[nextIndex];
    setActiveTab(nextTab.id);
    document.getElementById(nextTab.tabId)?.focus();
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">Gestión de Unidades</h1>
        <p className="mt-1 text-sm text-slate-400">Administra unidades motrices y activos remolcados.</p>
      </div>

      <div
        role="tablist"
        aria-label="Catálogos de flota"
        className="flex gap-2 overflow-x-auto"
      >
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={tab.tabId}
            aria-selected={activeTab === tab.id}
            aria-controls={tab.panelId}
            tabIndex={activeTab === tab.id ? 0 : -1}
            onClick={() => setActiveTab(tab.id)}
            onKeyDown={(event) => handleTabKeyDown(event, index)}
            className={`min-h-11 shrink-0 whitespace-nowrap rounded-xl px-4 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] ${
              activeTab === tab.id
                ? "bg-[#971d75] text-white"
                : "border border-slate-700 text-slate-300 hover:border-[#971d75]/60 hover:text-[#e772bb]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Both panels stay mounted at all times - only visibility toggles via
          `hidden`. This is what preserves each catalog's own search/filter/
          pagination state (all owned internally by FleetUnitsPage/
          TrailersPage) across tab switches, with no lifted state and no
          extra fetching versus what was already happening before this
          change (both were already rendered simultaneously, stacked). */}
      <div role="tabpanel" id={tabs[0].panelId} aria-labelledby={tabs[0].tabId} hidden={activeTab !== "units"}>
        <FleetUnitsPage currentUser={currentUser} />
      </div>
      <div role="tabpanel" id={tabs[1].panelId} aria-labelledby={tabs[1].tabId} hidden={activeTab !== "trailers"}>
        <TrailersPage currentUser={currentUser} />
      </div>
    </div>
  );
}
