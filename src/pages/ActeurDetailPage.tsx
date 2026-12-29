import { useEffect, useState } from "react"
import { useApp } from "../context/AppContext"
import { profileService, type ActeurApi } from "../services/profileService"
import { acteurAccesService } from "../services/acteurAccesService"
import type { Perimetre } from "../context/AppContext"
import { getErrorMessage } from "../services/api"
import { ActeurPerimetreSection } from "../components/acteurs/ActeurPerimetreSection"
import { ActeurPermissionsSection } from "../components/acteurs/ActeurPermissionsSection"
import { PerimetreResume } from "../components/acteurs/PerimetreResume"
import { EmptyState, ErrorBanner, Pill, card } from "../components/adminUi"
import { muted } from "../components/mediatheque/ui"

type Tab = "identite" | "perimetre" | "permissions"

export default function ActeurDetailPage({ idActeur }: { idActeur: number }) {
  const { hasPermission } = useApp()
  const [acteur, setActeur] = useState<ActeurApi | null>(null)
  const [perimetre, setPerimetre] = useState<Perimetre | null>(null)
  const [tab, setTab] = useState<Tab>("identite")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    Promise.all([
      profileService.getActeur(idActeur),
      acteurAccesService.effectif(idActeur),
    ])
      .then(([a, p]) => {
        setActeur(a)
        setPerimetre(p)
      })
      .catch((e) => setError(getErrorMessage(e)))
      .finally(() => setLoading(false))
  }, [idActeur])

  if (loading) return <EmptyState icon="users">Chargement…</EmptyState>
  if (error) return <ErrorBanner>{error}</ErrorBanner>
  if (!acteur) return null

  const r = acteur.role ?? acteur.roleActeur
  const perms = (r?.permissions ?? []) as string[]

  function setPage(arg0: string): void {
    throw new Error("Function not implemented.")
  }

  return (
    <div className="max-w-5xl mx-auto px-5 md:px-8 py-6">
      {/* ⬇️ Bouton retour */}
      <button
        onClick={() => setPage("acteurs")}
        className="inline-flex items-center gap-1.5 mb-3 px-2 py-1 rounded text-xs"
        style={{
          border: "1px solid var(--border)",
          color: "var(--muted-foreground)",
        }}
      >
        ← Retour aux acteurs
      </button>
      <h1 className="text-2xl mb-1" style={{ fontFamily: "var(--font-serif)" }}>
        {acteur.personne?.nomComplet ?? acteur.nomUtilisateur}
      </h1>
      <p
        className="text-xs mb-4"
        style={{ ...muted, fontFamily: "var(--font-mono)" }}
      >
        @{acteur.nomUtilisateur} · #{acteur.idActeur} · {r?.code}
      </p>

      <div className="mb-4">
        <PerimetreResume perimetre={perimetre} />
      </div>

      <div className="flex gap-1 mb-4">
        {(["identite", "perimetre", "permissions"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className="px-3 py-1.5 rounded text-xs"
            style={
              tab === t
                ? {
                    background: "var(--primary)",
                    color: "var(--primary-foreground)",
                  }
                : {
                    border: "1px solid var(--border)",
                    color: "var(--muted-foreground)",
                  }
            }
          >
            {t === "identite"
              ? "Identité"
              : t === "perimetre"
                ? "Périmètre"
                : "Permissions"}
          </button>
        ))}
      </div>

      {tab === "identite" && (
        <div className="grid md:grid-cols-2 gap-3">
          {[
            ["Nom d'utilisateur", acteur.nomUtilisateur],
            ["E-mail", acteur.personne?.email ?? "—"],
            ["Téléphone", acteur.personne?.telephone ?? "—"],
            ["CIN", acteur.personne?.cin ?? "—"],
            ["Rôle", r ? `${r.designationRole} (${r.code})` : "—"],
            ["Statut", acteur.actif ? "actif" : "inactif"],
          ].map(([k, v]) => (
            <div key={k} className="p-3 rounded-lg" style={card}>
              <p className="text-[10px] uppercase tracking-wider" style={muted}>
                {k}
              </p>
              <p className="text-sm mt-1 break-words">{v}</p>
            </div>
          ))}
        </div>
      )}

      {tab === "perimetre" && (
        <ActeurPerimetreSection
          idActeur={idActeur}
          editable={hasPermission("ACTEUR_WRITE")}
        />
      )}

      {tab === "permissions" && (
        <ActeurPermissionsSection permissions={perms} roleCode={r?.code} />
      )}
    </div>
  )
}
