import { useMemo, useState, type ReactNode } from "react"
import { rowId, listOf, display, fmtDate } from "../config/resources"
import { pick } from "../utils/data"
import { endpoints, type Row } from "../services/referenceService"
import { getErrorMessage } from "../services/api"
import { useEntityStore } from "../context/EntityStore"
import type { EntityKey } from "../config/entities"
import { computeAvancement, porteeOf } from "../utils/avancement"
import { Icon, ghostBtn, muted, primaryBtn } from "./mediatheque/ui"
import { ErrorBanner, card, field, SearchInput, Pill } from "./adminUi"
import { exportCsv } from "../utils/data"

type Props = {
  activite: Row
  onOpen?: (type: EntityKey, id: number) => void
}

const porteeLabels: Record<string, string> = {
  ACTIVITE: "Activité",
  LOCALISATION: "Localisation",
  GROUPEMENT: "Groupement",
  BENEFICIAIRE: "Bénéficiaire",
}

const porteeColors: Record<string, string> = {
  ACTIVITE: "#6366f1",
  LOCALISATION: "#06b6d4",
  GROUPEMENT: "#f59e0b",
  BENEFICIAIRE: "#10b981",
}

export default function ActiviteAvancement({ activite, onOpen }: Props) {
  const store = useEntityStore()
  const { data, rel, find } = store

  const adv = computeAvancement(data, find, activite, rel)

  const [benefSearch, setBenefSearch] = useState("")
  const [benefStatus, setBenefStatus] =
    useState<"all" | "complete" | "partial" | "empty">("all")

  const filteredBenefs = adv.benefDetails.filter((b) => {
    if (benefStatus !== "all" && b.status !== benefStatus) return false
    const q = benefSearch.toLowerCase()
    return (
      !q ||
      b.name.toLowerCase().includes(q) ||
      b.group.toLowerCase().includes(q) ||
      b.missing.some((m) => m.toLowerCase().includes(q))
    )
  })

  const exportBenefs = () => {
    exportCsv(
      [
        [
          "Bénéficiaire",
          "Groupement",
          "Statut",
          "Champs manquants",
          "Complet le",
        ],
        ...filteredBenefs.map((b) => [
          b.name,
          b.group,
          b.status === "complete"
            ? "Complet"
            : b.status === "partial"
              ? "Partiel"
              : "Vide",
          b.missing.join(", "),
          b.completeAt ?? "—",
        ]),
      ],
      `avancement-beneficiaires-${pick(activite, "nomActivite") ?? rowId(activite, "idActivite")}.csv`,
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span
          className="text-[10px] uppercase tracking-[0.15em]"
          style={{ color: "var(--primary)", fontFamily: "var(--font-mono)" }}
        >
          Avancement · {pick(activite, "nomActivite") ?? "—"}
        </span>
        <Pill tone="primary">{adv.taux}%</Pill>
      </div>

      {/* Indicateurs principaux */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3 rounded-xl" style={card}>
          <p
            className="text-2xl"
            style={{
              fontFamily: "var(--font-mono)",
              color:
                adv.taux >= 80
                  ? "#34d399"
                  : adv.taux >= 40
                    ? "#fbbf24"
                    : "#f87171",
            }}
          >
            {adv.taux}%
          </p>
          <p className="text-[10px]" style={muted}>
            Taux global
          </p>
          <div
            className="h-1.5 rounded-full overflow-hidden mt-1"
            style={{ background: "var(--secondary)" }}
          >
            <div
              className="h-full"
              style={{
                width: `${adv.taux}%`,
                background:
                  adv.taux >= 80
                    ? "#34d399"
                    : adv.taux >= 40
                      ? "#fbbf24"
                      : "#f87171",
              }}
            />
          </div>
          <p className="text-xs mt-1" style={muted}>
            {adv.filled} / {adv.expected} cellules
          </p>
        </div>
        <div className="p-3 rounded-xl" style={card}>
          <p
            className="text-xl"
            style={{ fontFamily: "var(--font-mono)", color: "#34d399" }}
          >
            {adv.benefsComplete}
          </p>
          <p className="text-[10px]" style={muted}>
            Bénéficiaires complets
          </p>
        </div>
        <div className="p-3 rounded-xl" style={card}>
          <p
            className="text-xl"
            style={{ fontFamily: "var(--font-mono)", color: "#fbbf24" }}
          >
            {adv.benefsPartial}
          </p>
          <p className="text-[10px]" style={muted}>
            Bénéficiaires partiels
          </p>
        </div>
        <div className="p-3 rounded-xl" style={card}>
          <p
            className="text-xl"
            style={{ fontFamily: "var(--font-mono)", color: "#f87171" }}
          >
            {adv.benefsEmpty}
          </p>
          <p className="text-[10px]" style={muted}>
            Bénéficiaires vides
          </p>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {adv.firstSaisie && (
          <div className="p-3 rounded-xl" style={card}>
            <p className="text-sm font-medium" style={muted}>
              Première saisie
            </p>
            <p className="text-lg" style={{ fontFamily: "var(--font-mono)" }}>
              {adv.firstSaisie}
            </p>
          </div>
        )}
        {adv.lastSaisie && (
          <div className="p-3 rounded-xl" style={card}>
            <p className="text-sm font-medium" style={muted}>
              Dernière saisie
            </p>
            <p className="text-lg" style={{ fontFamily: "var(--font-mono)" }}>
              {adv.lastSaisie}
            </p>
          </div>
        )}
        {adv.rythme > 0 && (
          <div className="p-3 rounded-xl" style={card}>
            <p className="text-sm font-medium" style={muted}>
              Rythme (7 j)
            </p>
            <p className="text-lg" style={{ fontFamily: "var(--font-mono)" }}>
              {adv.rythme} cellules/jour
            </p>
          </div>
        )}
        {adv.estimatedEnd && (
          <div className="p-3 rounded-xl" style={card}>
            <p className="text-sm font-medium" style={muted}>
              Fin estimée
            </p>
            <p
              className="text-lg"
              style={{ fontFamily: "var(--font-mono)", color: "#f59e0b" }}
            >
              {adv.estimatedEnd}
            </p>
            <p className="text-[10px]" style={muted}>
              basée sur le rythme actuel
            </p>
          </div>
        )}
      </div>

      {/* Par attribut */}
      <div className="p-3 rounded-xl" style={card}>
        <div className="flex items-center justify-between mb-2">
          <p
            className="text-xs font-semibold uppercase tracking-wider"
            style={muted}
          >
            Par attribut (portée bénéficiaire)
          </p>
          {adv.byAttr.some((a) => a.requis) && (
            <span className="text-red-400 text-xs">* = requis</span>
          )}
        </div>
        <div className="rounded overflow-x-auto">
          <table className="w-full text-[11px] border-separate border-spacing-0">
            <thead>
              <tr>
                <th
                  className="p-1.5 text-left font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Attribut
                </th>
                <th
                  className="p-1.5 text-left font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Portée
                </th>
                <th
                  className="p-1.5 text-center font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Requis
                </th>
                <th
                  className="p-1.5 text-center font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Remplis / Attendus
                </th>
                <th
                  className="p-1.5 text-center font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Restants
                </th>
                <th
                  className="p-1.5 text-left font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Dernière saisie
                </th>
              </tr>
            </thead>
            <tbody>
              {adv.byAttr.map((a) => (
                <tr
                  key={a.aid}
                  className="border-b"
                  style={{ borderColor: "var(--border)" }}
                >
                  <td className="p-1.5">
                    <button
                      onClick={() => onOpen?.("attributs", a.aid)}
                      className="hover:underline font-medium"
                    >
                      {a.name}
                    </button>
                    <span className="text-xs block" style={muted}>
                      ({a.portee})
                    </span>
                  </td>
                  <td className="p-1.5">
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px]"
                      style={{
                        background: porteeColors[a.portee],
                        color: "white",
                      }}
                    >
                      {porteeLabels[a.portee]}
                    </span>
                  </td>
                  <td className="p-1.5 text-center">
                    {a.requis ? (
                      <span className="text-red-400" title="Requis">
                        *
                      </span>
                    ) : (
                      <span style={muted}>—</span>
                    )}
                  </td>
                  <td
                    className="p-1.5 text-center"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {a.filled} / {a.expected}
                  </td>
                  <td className="p-1.5 text-center">
                    <span
                      className={
                        a.remaining > 0 ? "text-red-400" : "text-green-500"
                      }
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      {a.remaining}
                    </span>
                  </td>
                  <td className="p-1.5" style={muted}>
                    {a.lastSaisie ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Déroulement par date */}
      {adv.byDate.length > 0 && (
        <div className="p-3 rounded-xl" style={card}>
          <p
            className="text-xs font-semibold uppercase tracking-wider mb-2"
            style={muted}
          >
            Déroulement par date (premières saisies)
          </p>
          <div className="flex flex-wrap gap-1">
            {adv.byDate.slice(-30).map((d) => (
              <div
                key={d.date}
                className="px-2 py-1 rounded text-[10px]"
                style={{ background: "var(--secondary)", ...muted }}
              >
                {d.date}:{" "}
                <span
                  className="font-medium"
                  style={{ color: "var(--primary)" }}
                >
                  {d.cells}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Par groupement */}
      <div className="p-3 rounded-xl" style={card}>
        <p
          className="text-xs font-semibold uppercase tracking-wider mb-2"
          style={muted}
        >
          Détail par groupement
        </p>
        <div className="rounded overflow-x-auto">
          <table className="w-full text-[11px] border-separate border-spacing-0">
            <thead>
              <tr>
                <th
                  className="p-1.5 text-left font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Groupement
                </th>
                <th
                  className="p-1.5 text-center font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Bénéf.
                </th>
                <th
                  className="p-1.5 text-center font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Remplis / Attendus
                </th>
                <th
                  className="p-1.5 text-center font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Restants
                </th>
                <th
                  className="p-1.5 text-left font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Attributs manquants
                </th>
              </tr>
            </thead>
            <tbody>
              {adv.byGroupement.map((g) => (
                <tr
                  key={g.gid}
                  className="border-b"
                  style={{ borderColor: "var(--border)" }}
                >
                  <td className="p-1.5">
                    <button
                      onClick={() => onOpen?.("groupements", g.gid)}
                      className="hover:underline font-medium"
                    >
                      {g.name}
                    </button>
                  </td>
                  <td className="p-1.5 text-center">{g.benefs}</td>
                  <td
                    className="p-1.5 text-center"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {g.filled} / {g.expected}
                  </td>
                  <td className="p-1.5 text-center">
                    <span
                      className={
                        g.expected - g.filled > 0
                          ? "text-red-400"
                          : "text-green-500"
                      }
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      {g.expected - g.filled}
                    </span>
                  </td>
                  <td className="p-1.5" style={muted}>
                    {g.missingAttrs.length ? g.missingAttrs.join(", ") : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bénéficiaires détaillés */}
      <div className="p-3 rounded-xl" style={card}>
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <p
            className="text-xs font-semibold uppercase tracking-wider"
            style={muted}
          >
            Bénéficiaires
          </p>
          <SearchInput
            value={benefSearch}
            onChange={setBenefSearch}
            placeholder="Filtrer nom, groupement, champs manquants…"
            className="w-64"
          />
          <select
            value={benefStatus}
            onChange={(e) =>
              setBenefStatus(e.target.value as typeof benefStatus)
            }
            className="px-2 py-1 rounded text-xs outline-none"
            style={field}
          >
            <option value="all">Tous</option>
            <option value="complete">Complets</option>
            <option value="partial">Partiels</option>
            <option value="empty">Vides</option>
          </select>
          <button
            onClick={exportBenefs}
            disabled={filteredBenefs.length === 0}
            className="px-3 py-1.5 rounded text-xs disabled:opacity-50"
            style={primaryBtn}
          >
            <Icon name="chart" size={12} /> Exporter CSV
          </button>
        </div>
        <div className="rounded overflow-x-auto">
          <table className="w-full text-[11px] border-separate border-spacing-0">
            <thead>
              <tr>
                <th
                  className="p-1.5 text-left font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Bénéficiaire
                </th>
                <th
                  className="p-1.5 text-left font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Groupement
                </th>
                <th
                  className="p-1.5 text-center font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Statut
                </th>
                <th
                  className="p-1.5 text-left font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Champs manquants
                </th>
                <th
                  className="p-1.5 text-center font-medium"
                  style={{
                    background: "var(--secondary)",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  Complet le
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredBenefs.map((b) => (
                <tr
                  key={b.bid}
                  className="border-b"
                  style={{ borderColor: "var(--border)" }}
                >
                  <td className="p-1.5">
                    <button
                      onClick={() => onOpen?.("beneficiaires", b.bid)}
                      className="hover:underline font-medium"
                    >
                      {b.name}
                    </button>
                  </td>
                  <td className="p-1.5" style={muted}>
                    {b.group}
                  </td>
                  <td className="p-1.5 text-center">
                    {b.status === "complete" && (
                      <Pill tone="success" size="sm">
                        Complet
                      </Pill>
                    )}
                    {b.status === "partial" && (
                      <Pill tone="warning" size="sm">
                        Partiel
                      </Pill>
                    )}
                    {b.status === "empty" && (
                      <Pill tone="danger" size="sm">
                        Vide
                      </Pill>
                    )}
                  </td>
                  <td className="p-1.5" style={muted}>
                    {b.missing.length ? b.missing.join(", ") : "—"}
                  </td>
                  <td
                    className="p-1.5 text-center"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {b.completeAt ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filteredBenefs.length === 0 && (
          <p className="text-center py-4" style={muted}>
            Aucun bénéficiaire.
          </p>
        )}
      </div>
    </div>
  )
}
