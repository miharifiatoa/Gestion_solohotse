import { useEffect, useState } from "react"
import { useApp } from "../context/AppContext"
import { useToast } from "../components/Toast"
import { mediaApi, type Media } from "../services/referenceService"
import { resolveMediaSrc } from "../services/mediaService"

export default function MagazinePage() {
  const { addMagazineToCart, magazineCart, setPage } = useApp()
  const { toast } = useToast()
  const [issues, setIssues] = useState<Media[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<Media | null>(null)
  const [coverUrls, setCoverUrls] = useState<Record<number, string>>({})
  const [plan, setPlan] = useState("6 mois")

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    mediaApi
      .search({ typeMedia: "MAGAZINE", statut: "PRET", page: 0, size: 50 })
      .then(async (res) => {
        if (cancelled) return
        setIssues(res.content)
        // Résoudre les couvertures en parallèle
        const entries = await Promise.all(
          res.content.map(async (m) => {
            const cover =
              m.fichiers.find((f) => f.variante === "COUVERTURE") ??
              m.fichiers.find((f) => f.variante === "WEB")
            if (!cover) return [m.idMedia, ""] as const
            const url = await resolveMediaSrc(
              m.idMedia,
              cover.variante as any,
            ).catch(() => "")
            return [m.idMedia, url] as const
          }),
        )
        if (!cancelled) setCoverUrls(Object.fromEntries(entries))
      })
      .catch((e) => {
        if (!cancelled) setError(e?.message ?? "Erreur de chargement")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const addIssue = (issue: Media) => {
    addMagazineToCart({
      id: String(issue.idMedia),
      issue: issue.liens[0]?.legende ?? `N° ${issue.idMedia}`,
      title: issue.titre ?? "Sans titre",
      date: new Date(issue.creeLe).toLocaleDateString("fr-FR", {
        month: "long",
        year: "numeric",
      }),
      summary: issue.description ?? "",
      contents: [],
      price: 6,
      image: "",
    })
    toast(`« ${issue.titre ?? "Numéro"} » ajouté au panier.`)
  }

  return (
    <div>
      <section className="relative min-h-[430px] flex items-end overflow-hidden">
        <img
          src="https://images.unsplash.com/photo-1570742544137-3a469196c32b?w=1600&h=700&fit=crop&auto=format"
          alt="Baobabs de Madagascar"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(12,12,14,.98) 0%, rgba(12,12,14,.72) 50%, rgba(12,12,14,.18) 100%)",
          }}
        />
        <div className="relative max-w-7xl w-full mx-auto px-6 md:px-10 pb-14">
          <p
            className="text-xs uppercase tracking-[0.3em] mb-4"
            style={{ color: "var(--primary)", fontFamily: "var(--font-mono)" }}
          >
            Le magazine de SOLOHOTSE
          </p>
          <h1
            className="text-5xl md:text-6xl max-w-2xl leading-[1.02]"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            Récits, visages et territoires <em>du Grand Sud.</em>
          </h1>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 md:px-10 py-14">
        <div className="flex items-end justify-between mb-8">
          <div>
            <p
              className="text-xs uppercase tracking-widest mb-2"
              style={{ color: "var(--primary)" }}
            >
              Dernières parutions
            </p>
            <h2
              className="text-3xl"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              Tous les numéros
            </h2>
          </div>
          <span
            className="text-xs"
            style={{
              color: "var(--muted-foreground)",
              fontFamily: "var(--font-mono)",
            }}
          >
            {issues.length} éditions
          </span>
        </div>

        {loading && (
          <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
            Chargement des numéros…
          </p>
        )}
        {error && (
          <p className="text-sm" style={{ color: "#f87171" }}>
            {error}
          </p>
        )}

        <div className="grid md:grid-cols-3 gap-6">
          {issues.map((issue) => (
            <article
              key={issue.idMedia}
              className="rounded-lg overflow-hidden group"
              style={{
                background: "var(--card)",
                border: "1px solid var(--border)",
              }}
            >
              <div className="aspect-[4/3] overflow-hidden relative">
                {coverUrls[issue.idMedia] ? (
                  <img
                    src={coverUrls[issue.idMedia]}
                    alt={issue.titre ?? ""}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center"
                    style={{
                      background: "var(--secondary)",
                      color: "var(--muted-foreground)",
                    }}
                  >
                    Couverture indisponible
                  </div>
                )}
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(to top, rgba(12,12,14,.8), transparent 60%)",
                  }}
                />
                <span
                  className="absolute left-4 bottom-4 text-xs"
                  style={{
                    fontFamily: "var(--font-mono)",
                    color: "var(--primary)",
                  }}
                >
                  {new Date(issue.creeLe).toLocaleDateString("fr-FR", {
                    month: "long",
                    year: "numeric",
                  })}
                </span>
              </div>
              <div className="p-5">
                <h3
                  className="text-2xl mb-2"
                  style={{ fontFamily: "var(--font-serif)" }}
                >
                  {issue.titre ?? "Sans titre"}
                </h3>
                <p
                  className="text-sm leading-relaxed mb-5"
                  style={{ color: "var(--muted-foreground)" }}
                >
                  {issue.description ?? ""}
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPreview(issue)}
                    className="flex-1 py-2 rounded text-xs"
                    style={{ border: "1px solid var(--border)" }}
                  >
                    Lire l'extrait
                  </button>
                  <button
                    onClick={() => addIssue(issue)}
                    className="flex-1 py-2 rounded text-xs font-medium"
                    style={{
                      background: magazineCart.some(
                        (i) => i.id === String(issue.idMedia),
                      )
                        ? "var(--secondary)"
                        : "var(--primary)",
                      color: magazineCart.some(
                        (i) => i.id === String(issue.idMedia),
                      )
                        ? "var(--muted-foreground)"
                        : "var(--primary-foreground)",
                    }}
                  >
                    {magazineCart.some((i) => i.id === String(issue.idMedia))
                      ? "Au panier"
                      : "6€ · Acheter"}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        <section
          className="mt-16 p-7 md:p-10 rounded-lg grid md:grid-cols-[1fr_auto] gap-8 items-center"
          style={{
            background: "var(--card)",
            border: "1px solid var(--border)",
          }}
        >
          <div>
            <p
              className="text-xs uppercase tracking-widest mb-3"
              style={{ color: "var(--primary)" }}
            >
              Abonnement
            </p>
            <h2
              className="text-3xl mb-2"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              Recevez chaque nouveau numéro.
            </h2>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={plan}
              onChange={(e) => setPlan(e.target.value)}
              className="px-4 py-3 rounded text-sm"
              style={{
                background: "var(--secondary)",
                border: "1px solid var(--border)",
              }}
            >
              <option>3 mois</option>
              <option>6 mois</option>
              <option>12 mois</option>
            </select>
            <button
              onClick={() => {
                toast(`Abonnement ${plan} ajouté au panier.`)
                setPage("cart")
              }}
              className="px-6 py-3 rounded text-sm font-medium"
              style={{
                background: "var(--primary)",
                color: "var(--primary-foreground)",
              }}
            >
              S'abonner ·{" "}
              {plan === "3 mois" ? "15€" : plan === "6 mois" ? "27€" : "48€"}
            </button>
          </div>
        </section>
      </div>

      {preview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-5"
          style={{ background: "rgba(0,0,0,.86)" }}
          onClick={() => setPreview(null)}
        >
          <div
            className="max-w-2xl w-full p-7 md:p-10 rounded-lg"
            style={{
              background: "var(--card)",
              border: "1px solid var(--border)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between mb-6">
              <span
                style={{
                  color: "var(--primary)",
                  fontFamily: "var(--font-mono)",
                }}
              >
                Extrait gratuit
              </span>
              <button
                onClick={() => setPreview(null)}
                style={{ color: "var(--muted-foreground)" }}
              >
                Fermer
              </button>
            </div>
            <h2
              className="text-4xl mb-3"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {preview.titre ?? "Sans titre"}
            </h2>
            <p
              className="leading-relaxed mb-6"
              style={{ color: "var(--muted-foreground)" }}
            >
              {preview.description ?? ""}
            </p>
            <button
              onClick={() => {
                addIssue(preview)
                setPreview(null)
              }}
              className="mt-6 w-full py-3 rounded text-sm font-medium"
              style={{
                background: "var(--primary)",
                color: "var(--primary-foreground)",
              }}
            >
              Acheter ce numéro · 6€
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
