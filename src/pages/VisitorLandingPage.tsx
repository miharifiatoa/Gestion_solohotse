import { useEffect, useMemo, useState, type ReactNode } from "react"
import { useApp } from "../context/AppContext"
import { mediaApi } from "../services/referenceService"
import {
  useAppBackground,
  bgLayerStyle as layerStyle,
} from "../context/BackgroundContext"

interface Props {
  onAuthOpen?: () => void
}

const PANEL =
  "rounded-lg border border-border bg-background/60 backdrop-blur-md"
const LABEL =
  "font-mono text-[11px] tracking-[0.2em] uppercase text-muted-foreground"
const FOCUS =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
const BTN_PRIMARY = `bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition ${FOCUS}`
/** Classe de paragraphe unique (évite 4 copies avec des tailles divergentes). */
const PAR =
  "font-sans text-justify hyphens-auto text-foreground/85 leading-[1.8] text-[14px]"
const DOMAINES = [
  "Activités concernant le monde rural",
  "Conception et exécution de projets ruraux",
  "Formation et encadrement des paysans",
  "Développement rural",
  "Recherche appliquée monde rural",
  "Conservation et gestion des ressources naturelles",
]
const TAGS = ["RURAL", "FORMATION", "ENVIRONNEMENT", "RECHERCHE", "DIGNITÉ"]

type Group = "arbre" | "ambition" | "constat" | "domaines" | "zone"

const GROUPS: { id: Group; label: string }[] = [
  { id: "arbre", label: "L'arbre" },
  { id: "ambition", label: "Ambition" },
  { id: "constat", label: "Constat" },
  { id: "domaines", label: "Domaines" },
  { id: "zone", label: "Zone" },
]
/** Durée d'affichage identique pour tous les groupes (ms). */
const GROUP_DURATION = 20000

export default function VisitorLandingPage({ onAuthOpen: _onAuthOpen }: Props) {
  const { setPage, photos: photosContext } = useApp()

  /* Fond en diaporama : source partagée avec toutes les modales (BackgroundProvider) */
  const bg = useAppBackground()
  const { current: bgCur, prev: bgPrev } = bg
  const [medias, setMedias] = useState<any[]>([])
  const [activeGroup, setActiveGroup] = useState<Group>("arbre")

  const gallery = bg.gallery
  const activeIdx = GROUPS.findIndex((g) => g.id === activeGroup)

  /* ───────────── Compteur de médias pour le bouton Explorer ───────────── */
  useEffect(() => {
    let cancelled = false
    mediaApi
      .search({ page: 0, size: 100, pretAVendre: true } as any)
      .then((res: any) => {
        if (!cancelled)
          setMedias(res?.content ?? res?.data ?? (Array.isArray(res) ? res : []))
      })
      .catch(() => {
        mediaApi
          .search({ page: 0, size: 100 } as any)
          .then((res: any) => {
            if (!cancelled)
              setMedias(
                res?.content ?? res?.data ?? (Array.isArray(res) ? res : []),
              )
          })
          .catch(() => {})
      })
    return () => {
      cancelled = true
    }
  }, [])

  /* ───────────── Rotation des contenus (pause si mouvement réduit) ───────────── */
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return
    const t = setTimeout(() => {
      setActiveGroup(GROUPS[(activeIdx + 1) % GROUPS.length].id)
    }, GROUP_DURATION)
    return () => clearTimeout(t)
  }, [activeIdx])

  const layer = layerStyle

  /* ───────────── Contenu de chaque groupe (textes d'origine) ───────────── */
  const content: Record<Group, ReactNode> = {
    arbre: (
      <div>
        <p className={`${LABEL} mb-5`}>L'arbre</p>
        <div className={PAR} lang="fr">
          <p>
            C'est un arbre endémique de la Région Androy, zone agroécologique
            semi-aride de Madagascar. C'est un arbre très dur qui peut vivre
            plus d'un siècle, avec une couleur noire à l'extérieur, signe de
            noblesse et d'humilité.
          </p>
          <p className="mt-4 text-foreground/70">
            C'est un arbre très respecté et apprécié par les Antandroy, ethnie
            qui vit dans l'extrême sud de Madagascar. On l'utilise pour œuvrer
            des constructions importantes.
          </p>
        </div>
      </div>
    ),

    ambition: (
      <div>
        <p className={`${LABEL} mb-3`}>Qui sommes-nous</p>
        <h3 className="font-serif text-2xl text-foreground mb-4">
          Association SOLOHOTSE
        </h3>
        <div className={PAR} lang="fr">
          <p>
            Étant tous des jeunes diplômés natifs de la zone sud de Madagascar,
            nous avons l'ambition de contribuer au développement de cette
            Région. Vue la situation réelle qui égorge la partie Grand Sud de
            notre île, il nous vient l'idée de faire quelque chose en essayant
            de contribuer à la grande lutte contre la misère.
          </p>
          <p className="mt-3 text-muted-foreground">
            Cette zone présente les situations les plus difficiles de toutes les
            Régions de Madagascar. Le climat, l'état du sol, l'analphabétisme
            des populations, l'érosion sous toutes ses formes sont des
            paramètres qui rendent très difficile le développement de la partie
            sud.
          </p>
        </div>
        <div className="mt-5 pt-4 border-t border-border flex items-center gap-5">
          <p className="font-serif text-4xl text-primary leading-none shrink-0">
            100%
          </p>
          <p className="font-sans text-[12.5px] text-secondary-foreground leading-[1.6]">
            Jeunes diplômés natifs du Sud. Une force convergente pour
            Madagascar.
            <span className="block text-foreground mt-1">
              Raison d’être : converger toutes les forces des jeunes diplômés et
              intellectuels pour une vraie contribution au développement.
            </span>
          </p>
        </div>
      </div>
    ),

    constat: (
      <div className="space-y-6">
        <div>
          <p className={`${LABEL} mb-3`}>Le constat</p>
          <p className={PAR} lang="fr">
            Malgré tous les efforts et interventions apportés pour l'Androy, la
            Région tout entière est plongée dans la pauvreté dans le cas le plus
            spectaculaire à Madagascar. Les populations n'ont plus d'idées pour
            résoudre le problème. Certains quittent la Région pour aller
            survivre ailleurs.
          </p>
        </div>
        <div className="pt-5 border-t border-border">
          <p className={`${LABEL} mb-3`}>L'enjeu migratoire</p>
          <p className={PAR} lang="fr">
            Ce phénomène de migration provoque des effets néfastes dans toutes
            les régions de Madagascar. Les gens du sud ne sont pas accueillis à
            destination. Souvent, ils participent par défaut à des activités
            illicites et informelles.
            <span className="text-primary font-medium">
              {" "}
              Notre association vise à réduire les migrations tout en conservant
              l'aspect environnemental.
            </span>
          </p>
        </div>
      </div>
    ),

    domaines: (
      <div>
        <p className={`${LABEL} mb-5`}>Domaines d'intervention</p>
        <ul className="space-y-3.5">
          {DOMAINES.map((d) => (
            <li key={d} className="flex gap-3 text-[14px] leading-[1.55]">
              <span className="mt-[8px] w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
              <span>{d}</span>
            </li>
          ))}
        </ul>
      </div>
    ),

    zone: (
      <div>
        <p className={`${LABEL} mb-3`}>Zone d'intervention</p>
        <p className="text-[14.5px] leading-[1.75] text-foreground/85">
          Partout à Madagascar, avec une spécialisation dans la{" "}
          <span className="font-semibold text-primary">zone semi-aride</span> —
          partie sud et sud-ouest de l'île (Androy, Anosy, Atsimo Andrefana).
        </p>
        <div className="flex flex-wrap gap-2 my-5">
          {TAGS.map((t) => (
            <span
              key={t}
              className="font-mono text-[10px] tracking-[0.18em] px-3 py-1 rounded-md border border-border bg-secondary/60 text-secondary-foreground"
            >
              {t}
            </span>
          ))}
        </div>
        <p className="font-serif text-[15px] leading-[1.8] text-secondary-foreground italic">
          "Tsy magnaligno ty lasa, mivazoho ty hevy" — Ne pas oublier le passé
          pour construire l'avenir. Il incarne notre résilience.
        </p>
      </div>
    ),
  }

  return (
    <div className="w-full relative min-h-screen bg-background text-foreground font-sans">
      <style>{`
        @keyframes slp-fade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes slp-up { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: translateY(0) } }
        @keyframes slp-bar { from { transform: scaleX(0) } to { transform: scaleX(1) } }
        .slp-fade { animation: slp-fade 1.6s ease-in-out both; }
        .slp-up { animation: slp-up 0.6s cubic-bezier(0.16,1,0.3,1) both; }
        .slp-bar { transform-origin: left; animation-name: slp-bar; animation-timing-function: linear; animation-fill-mode: both; }
        @media (prefers-reduced-motion: reduce) {
          .slp-fade, .slp-up, .slp-bar { animation: none; }
        }
      `}</style>

      {/* ───────────── FOND FIXE ───────────── */}
      <div
        aria-hidden
        className="fixed inset-0 z-0 overflow-hidden bg-background"
      >
        {bgPrev && <div style={layer(bgPrev)} />}
        {bgCur && (
          <div key={bgCur} className="slp-fade" style={layer(bgCur)} />
        )}

        {/* Fond de secours tant qu'aucune image n'est disponible (ex. accès refusé) */}
        {!bgCur && (
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse at center, var(--secondary) 0%, var(--background) 70%)",
            }}
          />
        )}

        {/* Voile + vignette dans la teinte du thème */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom, color-mix(in srgb, var(--background) 55%, transparent) 0%, color-mix(in srgb, var(--background) 40%, transparent) 40%, color-mix(in srgb, var(--background) 70%, transparent) 100%), radial-gradient(ellipse at center, transparent 45%, color-mix(in srgb, var(--background) 55%, transparent) 100%)",
          }}
        />
      </div>

      {/* ───────────── HERO PLEIN ÉCRAN ───────────── */}
      <main className="relative z-[1] min-h-screen flex items-center justify-center px-5 md:px-8 py-10">
        <div className="w-full max-w-6xl">
          <div
            className={`${PANEL} overflow-hidden grid grid-cols-1 md:grid-cols-[5fr_7fr] md:min-h-[540px]`}
          >
            {/* Logo */}
            <div className="flex flex-col items-center justify-center p-10 md:p-12 md:border-r border-b md:border-b-0 border-border bg-background/40">
              <img
                src="/data/pict/solohotse_no_bg_clean.png"
                alt="SOLOHOTSE logo"
                className="w-full h-auto max-w-[800px] object-contain drop-shadow-[0_6px_24px_rgba(0,0,0,0.35)]"
                onError={(e) => {
                  const img = e.currentTarget as HTMLImageElement
                  if (!img.dataset.retried) {
                    img.dataset.retried = "1"
                    img.src = "data/pict/solohotse_no_bg_clean.png"
                  }
                }}
              />
              <p className={`${LABEL} mt-8`}>Androy • Madagascar</p>
            </div>

            {/* Contenus rotatifs */}
            <div className="p-7 md:p-10 flex flex-col">
              {/* Les groupes occupent la même cellule : la hauteur reste stable */}
              <div className="flex-1 grid items-center" aria-live="off">
                {GROUPS.map((g) => (
                  <div
                    key={g.id}
                    className={`col-start-1 row-start-1 ${
                      g.id === activeGroup ? "slp-up" : "invisible"
                    }`}
                    aria-hidden={g.id !== activeGroup}
                  >
                    {content[g.id]}
                  </div>
                ))}
              </div>

              {/* Indicateurs de progression (cliquables) */}
              <nav aria-label="Sections" className="flex gap-2 mb-1">
                {GROUPS.map((g, i) => {
                  const isActive = i === activeIdx
                  const done = i < activeIdx
                  return (
                    <button
                      key={g.id}
                      onClick={() => setActiveGroup(g.id)}
                      aria-current={isActive}
                      className={`group flex-1 text-left rounded-sm ${FOCUS}`}
                    >
                      <span
                        className={`block font-mono text-[10px] tracking-[0.16em] uppercase mb-2 transition-colors ${
                          isActive
                            ? "text-primary"
                            : "text-muted-foreground group-hover:text-foreground"
                        }`}
                      >
                        {g.label}
                      </span>
                      <span className="block h-[3px] rounded-full bg-border overflow-hidden">
                        <span
                          className="block h-full w-full bg-primary"
                          style={
                            isActive
                              ? {
                                  animation: `slp-bar ${GROUP_DURATION}ms linear both`,
                                  transformOrigin: "left",
                                }
                              : {
                                  transform: `scaleX(${done ? 1 : 0})`,
                                  transformOrigin: "left",
                                }
                          }
                        />
                      </span>
                    </button>
                  )
                })}
              </nav>

              {/* Actions */}
              <div className="flex flex-wrap gap-3 mt-1 pt-6 border-t border-border">
                <button
                  onClick={() => setPage("catalog")}
                  className={`px-6 py-2.5 rounded-md text-[13px] ${BTN_PRIMARY}`}
                >
                  Explorer ({medias.length})
                </button>
              </div>
            </div>
          </div>

          <p className={`${LABEL} text-center mt-6`}>
            Terre, mémoire & images • Madagascar
          </p>
        </div>
      </main>
    </div>
  )
}
