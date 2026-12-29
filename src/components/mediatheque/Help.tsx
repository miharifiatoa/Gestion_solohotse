import { TYPE_CONFIGS } from "./config"
import { Icon, muted } from "./ui"

export default function Help() {
  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h2
          className="text-xl mb-1"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Aide et règles de dépôt
        </h2>
        <p className="text-sm" style={muted}>
          Tout contenu déposé est traité automatiquement, puis relu par un
          administrateur avant publication.
        </p>
      </div>

      <section>
        <h3 className="text-sm font-medium mb-3">Formats acceptés</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {TYPE_CONFIGS.map((c) => (
            <div
              key={c.type}
              className="flex items-start gap-3 p-3 rounded-lg"
              style={{
                background: "var(--card)",
                border: "1px solid var(--border)",
              }}
            >
              <span style={{ color: "var(--primary)" }}>
                <Icon name={c.icon} />
              </span>
              <div>
                <p className="text-sm">
                  {c.label}{" "}
                  <span className="text-xs" style={muted}>
                    · {c.profil}
                  </span>
                </p>
                <p className="text-xs" style={muted}>
                  {c.formats} — max {c.maxMB} Mo
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-2 text-sm" style={muted}>
        <h3
          className="text-sm font-medium"
          style={{ color: "var(--foreground)" }}
        >
          Droits et consentement
        </h3>
        <p>• Ne déposez que des contenus dont vous détenez les droits.</p>
        <p>
          • Si des personnes sont identifiables, leur consentement est
          obligatoire.
        </p>
        <p>
          • Pour les mineurs, le consentement du représentant légal est requis.
        </p>
        <p>
          • « Public après validation » rend le contenu visible une fois
          approuvé ; sinon il reste privé.
        </p>
      </section>

      <section className="space-y-2 text-sm" style={muted}>
        <h3
          className="text-sm font-medium"
          style={{ color: "var(--foreground)" }}
        >
          Méthodes d'ajout
        </h3>
        <p>• Glisser-déposer, sélection multiple ou dossier complet.</p>
        <p>
          • Capture directe depuis l'appareil photo, la caméra ou le micro
          (mobile).
        </p>
        <p>• Collage d'une image (Ctrl/Cmd + V).</p>
        <p>
          • Éditeur de texte intégré (écrivains) et enregistreur audio
          (podcasts, entretiens).
        </p>
      </section>
    </div>
  )
}
