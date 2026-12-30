import { rowId } from "../../config/resources"
import { ID_KEY, type EntityKey } from "../../config/entities"
import { endpoints, type Row } from "../../services/referenceService"
import { searchRows } from "../../services/searchService"
import { pick } from "../../utils/data"
import {
  groupIdsOf,
  idOf,
  locParentField,
  parentLocId,
} from "../../utils/relations"
import {
  autoCode,
  cleanCode,
  cleanEmail,
  cleanLabel,
  cleanName,
  cleanPhone,
  cleanValue,
  extractCin,
  normZ,
  splitIdentity,
} from "../../utils/cleaning"
import {
  ALL,
  NAME_KEY,
  cellVal,
  clean,
  extract,
  miss,
  msg,
  norm,
  pool,
  resolveInline,
  rowsOf,
  stripCode,
  type SRow,
} from "../../utils/excelImport"
import { REMOTE, type CreatableKey } from "./config"
import type { BenefConfig, ImportPlan, Log, Store } from "./types"

// ==================== MOTEUR D'IMPORT BATCH ====================

export async function runImportBatch(
  plan: ImportPlan,
  store: Store,
  tick: () => void,
): Promise<Log[]> {
  const logs: Log[] = []

  const look: Record<string, Map<string, number>> = {}
  const alias: Record<string, Map<string, number>> = {}
  const scoped: Record<string, Map<string, number>> = {}

  const parentOfRow = (k: EntityKey, r: Row): string => {
    if (k === "localisations") return String(idOf(r.niveau, "idNiveau"))
    if (k === "groupements")
      return String(idOf(r.localisation, "idLocalisation"))
    if (k === "activites") {
      const p = store.rel.programmeOfActivite(r)
      return p ? String(rowId(p, "idProgramme")) : ""
    }
    return ""
  }
  ;(Object.keys(NAME_KEY) as EntityKey[]).forEach((k) => {
    const m = new Map<string, number>()
    const sc = new Map<string, number>()
    ;(store.data[k] as Row[]).forEach((r) => {
      const n = pick(r, NAME_KEY[k]!)
      if (n == null || n === "") return
      const id = rowId(r, ID_KEY[k])
      m.set(norm(n), id)
      sc.set(`${norm(n)}@${parentOfRow(k, r)}`, id)
    })
    look[k] = m
    scoped[k] = sc
    alias[k] = new Map()
  })
  const register = (
    k: EntityKey,
    id: number,
    name: string,
    full: string,
    scope: string,
  ) => {
    if (!look[k].has(norm(name))) look[k].set(norm(name), id)
    scoped[k].set(`${norm(name)}@${scope}`, id)
    if (full) alias[k].set(norm(full), id)
  }

  const benIdx = new Map<string, number>()
  const benGroup = new Map<number, number>()
  const benByCin = new Map<string, number>()
  const indexBenef = (
    id: number,
    gid: number,
    code: string,
    nom: string,
    cin = "",
  ) => {
    benGroup.set(id, gid)
    if (code) {
      benIdx.set(`c:${norm(code)}`, id)
      benIdx.set(`${gid}|c:${norm(code)}`, id)
    }
    if (nom) {
      benIdx.set(`n:${norm(nom)}`, id)
      benIdx.set(`${gid}|n:${norm(nom)}`, id)
    }
    if (cin) benByCin.set(cin, id)
  }
  ;(store.data.beneficiaires as Row[]).forEach((b) =>
    indexBenef(
      rowId(b, "idBeneficiaire"),
      idOf(b.groupement, "idGroupement"),
      String(b.codeIdentificationBeneficiaire ?? ""),
      String(b.personne?.nomComplet ?? ""),
      extractCin(String(b.personne?.cin ?? "")),
    ),
  )

  // personnes existantes par CIN : réutilisées au lieu de provoquer « CIN déjà existant »
  const personByCin = new Map<string, number>()
  ;(store.data.personnes as Row[]).forEach((p) => {
    const c = extractCin(String(p.cin ?? ""))
    if (c) personByCin.set(c, rowId(p, "idPersonne"))
  })

  const actGroups = new Map<number, Set<number>>()
  ;(store.data.activites as Row[]).forEach((a) =>
    actGroups.set(rowId(a, "idActivite"), new Set(groupIdsOf(a))),
  )

  const attrIdx = new Map<string, number>()
  const attrAct = new Map<number, number>()
  ;(store.data.attributs as Row[]).forEach((a) => {
    const aid = rowId(a, "idAttribut")
    const act = idOf(a.activite, "idActivite")
    attrIdx.set(`${act}|${norm(a.nomAttribut)}`, aid)
    attrAct.set(aid, act)
  })

  const cellSet = new Set<string>() // attribut|bénéficiaire
  const valSet = new Set<string>() // attribut|bénéficiaire|valeur
  ;(store.data.valeurs as Row[]).forEach((v) => {
    const k = `${idOf(v.attribut, "idAttribut")}|${idOf(v.beneficiaire, "idBeneficiaire")}`
    cellSet.add(k)
    valSet.add(`${k}|${norm(v.valeur)}`)
  })

  const inflight = new Map<string, Promise<number | undefined>>()
  const variants = (name: string, full: string) =>
    Array.from(
      new Set(
        [name, full, stripCode(name)].map((x) => x.trim()).filter(Boolean),
      ),
    )

  const findRemote = async (
    k: EntityKey,
    name: string,
    full: string,
    scope?: string,
  ): Promise<number | undefined> => {
    for (const v of variants(name, full)) {
      let rows: Row[]
      try {
        rows = await searchRows(k as any, { nom: v })
      } catch {
        return undefined
      }
      const want = norm(v)
      const hit = rows.find(
        (r) =>
          norm(pick(r, NAME_KEY[k]!)) === want &&
          (!scope || parentOfRow(k, r) === scope),
      )
      if (hit) {
        const id = rowId(hit, ID_KEY[k])
        register(
          k,
          id,
          String(pick(hit, NAME_KEY[k]!) ?? v),
          full,
          scope ?? parentOfRow(k, hit),
        )
        return id
      }
    }
    return undefined
  }

  const createEntity = async (
    k: CreatableKey,
    name: string,
    full: string,
    parentId?: number,
  ) => {
    const body: Row =
      k === "programmes"
        ? { nomProgramme: name }
        : k === "localisations"
          ? { nomLocalisation: name }
          : { nomGroupement: name }
    const created = await endpoints[k].create(parentId ?? null, body)
    const id = rowId(created, ID_KEY[k])
    register(k, id, name, full, parentId != null ? String(parentId) : "")
    return id
  }

  const resolveRef = (
    k: EntityKey,
    name: string,
    full: string,
    scope: string | undefined,
    create?: () => Promise<number>,
  ) => {
    const key = `${k}|${norm(full)}|${norm(name)}|${scope ?? ""}`
    let p = inflight.get(key)
    if (!p) {
      p = (async () => {
        const mem =
          alias[k].get(norm(full)) ??
          (scope
            ? scoped[k].get(`${norm(name)}@${scope}`)
            : look[k].get(norm(name)))
        if (mem != null) return mem
        if (REMOTE.has(k)) {
          const id = await findRemote(k, name, full, scope)
          if (id != null) return id
        }
        return create ? await create() : undefined
      })()
      inflight.set(key, p)
      p.catch(() => inflight.delete(key))
    }
    return p
  }

  // résolution des zones par niveau, sensible au parent
  const zoneKey = (name: string, niveau: number, parent: number) =>
    `${normZ(name)}@${niveau}@${parent}`
  const zoneIdx = new Map<string, number>()
  ;(store.data.localisations as Row[]).forEach((l) => {
    const p = parentLocId(l)
    zoneIdx.set(
      zoneKey(
        String(l.nomLocalisation),
        idOf(l.niveau, "idNiveau"),
        Number.isNaN(p) ? 0 : p,
      ),
      rowId(l, "idLocalisation"),
    )
  })
  const zoneBusy = new Map<string, Promise<number>>()

  const zone = (
    name: string,
    niveau: number,
    parent: number | undefined,
    mayCreate: boolean,
  ): Promise<number> => {
    const key = zoneKey(name, niveau, parent ?? 0)
    const hit = zoneIdx.get(key) ?? zoneIdx.get(zoneKey(name, niveau, 0)) // zone existante sans parent renseigné
    if (hit != null) return Promise.resolve(hit)
    let p = zoneBusy.get(key)
    if (!p) {
      p = (async () => {
        if (!mayCreate)
          throw miss(
            `Zone introuvable : « ${name} » (cochez « Créer les zones manquantes »)`,
          )
        const body: Row = { nomLocalisation: name }
        if (parent != null)
          body[locParentField(store.data.localisations as Row[])] = {
            idLocalisation: parent,
          }
        const created = await endpoints.localisations.create(niveau, body)
        const id = rowId(created, "idLocalisation")
        zoneIdx.set(key, id)
        return id
      })()
      zoneBusy.set(key, p)
      p.catch(() => zoneBusy.delete(key))
    }
    return p
  }

  function identityOf(r: SRow, b: BenefConfig) {
    const col = (k: string) => {
      const s = b.cols[k]
      return s?.col ? extract(cellVal(r, s.col), s) : ""
    }
    const mixed = b.identCol?.col
      ? splitIdentity(extract(cellVal(r, b.identCol.col), b.identCol))
      : null
    return {
      nom: cleanName(col("personne.nomComplet")) || mixed?.nom || "",
      cin: extractCin(col("personne.cin")) || mixed?.cin || "",
      code:
        cleanCode(col("codeIdentificationBeneficiaire")) || mixed?.code || "",
      tel: cleanPhone(col("personne.telephone")),
      email: cleanEmail(col("personne.email")),
    }
  }

  for (const sc of plan.sheets) {
    if (!sc.enabled) continue
    const rows = rowsOf(plan.wb, sc.sheetIndex)
    if (!rows.length) continue
    const multi = sc.sheetIndex === ALL
    const log: Log = {
      label: `« ${sc.sheetName} »`,
      created: 0,
      existing: 0,
      skipped: 0,
      errors: [],
    }
    logs.push(log)
    const b = sc.benef
    const levels = (store.data.niveaux as Row[])
      .map((n) => ({ id: rowId(n, "idNiveau"), ordre: Number(n.ordre ?? 99) }))
      .sort((x, y) => x.ordre - y.ordre)

    // erreurs regroupées par motif : « 2 800 lignes : introuvable » au lieu de 2 800 lignes d'erreur
    const fails = new Map<string, string[]>()
    const fail = (r: SRow, m: string, detail = "") => {
      const w = `${multi ? `${r.sheetName}:` : ""}${r.rowIndex + 2}${
        detail ? ` (${detail})` : ""
      }`
      fails.set(m, [...(fails.get(m) ?? []), w])
    }

    /** Zone de rattachement : chaîne Région → District → Commune → Fokontany, jusqu'au niveau choisi. */
    const resolveZone = async (r: SRow): Promise<number | undefined> => {
      let parent: number | undefined
      for (const lv of levels) {
        const src = b.zoneCols[String(lv.id)]
        if (src?.col) {
          const name = cleanLabel(extract(cellVal(r, src.col), src))
          if (name) parent = await zone(name, lv.id, parent, b.createZones)
        }
        if (b.niveau && String(lv.id) === b.niveau) break
      }
      return parent ?? (b.localisation ? Number(b.localisation) : undefined)
    }

    /* ---------- BÉNÉFICIAIRES ---------- */
    if (b.enabled) {
      const seen = new Set<string>()
      const todo: SRow[] = []
      rows.forEach((r) => {
        const id = identityOf(r, b)
        const zk = Object.values(b.zoneCols)
          .map((s) => (s.col ? cellVal(r, s.col) : ""))
          .join("|")
        const k =
          id.cin ||
          id.code ||
          (id.nom && `${norm(id.nom)}|${b.groupement}|${norm(zk)}`)
        if (!k) {
          log.skipped!++
          return tick()
        }
        if (seen.has(k)) return tick() // même ménage sur plusieurs lignes
        seen.add(k)
        todo.push(r)
      })

      await pool(todo, 4, async (r) => {
        try {
          const id = identityOf(r, b)

          // 1. déjà connu ? CIN → code (mémoire puis base)
          if (id.cin && benByCin.has(id.cin)) {
            log.existing++
            return
          }
          if (id.code && benIdx.has(`c:${norm(id.code)}`)) {
            log.existing++
            return
          }
          if (id.code) {
            const found = await searchRows("beneficiaires", {
              code: id.code,
            }).catch(() => [] as Row[])
            const hit = found.find(
              (x) => norm(x.codeIdentificationBeneficiaire) === norm(id.code),
            )
            if (hit) {
              indexBenef(
                rowId(hit, "idBeneficiaire"),
                idOf(hit.groupement, "idGroupement"),
                id.code,
                String(hit.personne?.nomComplet ?? ""),
                extractCin(String(hit.personne?.cin ?? "")),
              )
              log.existing++
              return
            }
          }

          // 2. rattachement : zone → groupement
          const locId = await resolveZone(r)
          let grpId: number | undefined = b.groupement
            ? Number(b.groupement)
            : undefined
          if (b.groupementCol?.col) {
            const gname = cleanLabel(
              extract(cellVal(r, b.groupementCol.col), b.groupementCol),
            )
            if (gname) {
              grpId =
                (await resolveRef(
                  "groupements",
                  gname,
                  gname,
                  locId != null ? String(locId) : undefined,
                  async () => {
                    if (locId == null)
                      throw new Error("Zone requise pour créer le groupement")
                    const created = await endpoints.groupements.create(locId, {
                      nomGroupement: gname,
                    })
                    return rowId(created, "idGroupement")
                  },
                )) ?? grpId
            }
          }
          if (grpId == null)
            throw miss(
              "Groupement cible manquant (choisir un groupement ou mapper une colonne)",
            )

          // 3. création : nom, code et personne existante
          if (!id.nom && !id.cin && !id.code) {
            log.skipped!++
            return
          }
          const nom = id.nom || `Ménage ${id.code || id.cin}`
          if (!id.code && !id.cin && benIdx.has(`${grpId}|n:${norm(nom)}`)) {
            log.existing++
            return
          }
          const code =
            id.code ||
            id.cin ||
            (b.autoCode ? autoCode(nom, String(grpId)) : "")
          if (!code)
            throw new Error(
              "Code d'identification absent (cochez « Générer un code si absent »)",
            )
          if (benIdx.has(`c:${norm(code)}`)) {
            log.existing++
            return
          }

          const pid = id.cin ? personByCin.get(id.cin) : undefined
          const created = await endpoints.beneficiaires.create(
            grpId,
            clean({
              codeIdentificationBeneficiaire: code,
              personne: pid
                ? { idPersonne: pid }
                : clean({
                    nomComplet: nom,
                    cin: id.cin,
                    telephone: id.tel,
                    email: id.email,
                  }),
            }),
          )
          indexBenef(rowId(created, "idBeneficiaire"), grpId, code, nom, id.cin)
          log.created++
        } catch (e) {
          fail(r, msg(e))
        } finally {
          tick()
        }
      })
    }

    /* ---------- VALEURS ---------- */
    if (sc.values.enabled) {
      const v = sc.values
      let actId: number | undefined = v.activite
        ? Number(v.activite)
        : undefined

      if (v.activiteCreate) {
        const programmeId = Number(v.activiteCreate.programmeId)
        const name = resolveInline(v.activiteCreate.name, rows[0] ?? null)
        if (!programmeId)
          log.errors.push("Activité : programme parent obligatoire")
        else if (!name)
          log.errors.push(
            "Activité : nom introuvable (feuille, colonne ou manuel)",
          )
        else {
          try {
            actId =
              (await resolveRef(
                "activites",
                name,
                name,
                String(programmeId),
                async () => {
                  const created = await endpoints.activites.create(
                    programmeId,
                    { nomActivite: name },
                  )
                  return rowId(created, "idActivite")
                },
              )) ?? undefined
          } catch (e) {
            log.errors.push(`Activité « ${name} » : ${msg(e)}`)
          }
        }
      }

      if (actId == null) {
        log.errors.push(
          "Valeurs : activité manquante (choisissez-en une ou créez-la)",
        )
      } else {
        const typeOf = (aid: number) =>
          String(
            (store.data.attributs as Row[]).find(
              (x) => rowId(x, "idAttribut") === aid,
            )?.typeDonnee ?? "String",
          )

        const cols: {
          aid: number
          col: string
          partiel: boolean
          type: string
        }[] = Object.entries(v.existingAttrs)
          .filter(([, m]) => m.col)
          .map(([aid, m]) => ({
            aid: Number(aid),
            col: m.col,
            partiel: m.partiel,
            type: typeOf(Number(aid)),
          }))

        for (const spec of v.newAttrs) {
          const name = resolveInline(spec.name, rows[0] ?? null)
          const col =
            spec.col || (spec.name.source === "column" ? spec.name.ref : "")
          if (!name) {
            log.errors.push("Attribut : nom introuvable")
            continue
          }
          if (!col) {
            log.errors.push(
              `Attribut « ${name} » : colonne des valeurs non choisie`,
            )
            continue
          }
          const key = `${actId}|${norm(name)}`
          let aid = attrIdx.get(key)
          if (aid == null) {
            try {
              const created = await endpoints.attributs.create(actId, {
                nomAttribut: name,
                typeDonnee: spec.typeDonnee,
              })
              aid = rowId(created, "idAttribut")
              attrIdx.set(key, aid)
              attrAct.set(aid, actId)
              log.created++
            } catch (e) {
              log.errors.push(`Attribut « ${name} » : ${msg(e)}`)
              continue
            }
          } else log.existing++
          cols.push({ aid, col, partiel: spec.partiel, type: spec.typeDonnee })
        }

        /** Bénéficiaire : CIN → code → nom (dans le groupement choisi s'il y en a un). */
        const findBenef = async (r: SRow): Promise<number | undefined> => {
          const id = identityOf(r, b)
          if (id.cin && benByCin.has(id.cin)) return benByCin.get(id.cin)
          if (id.code) {
            const k = benIdx.get(`c:${norm(id.code)}`)
            if (k != null) return k
            const found = await searchRows("beneficiaires", {
              code: id.code,
            }).catch(() => [] as Row[])
            const hit = found.find(
              (x) => norm(x.codeIdentificationBeneficiaire) === norm(id.code),
            )
            if (hit) {
              const bid = rowId(hit, "idBeneficiaire")
              indexBenef(
                bid,
                idOf(hit.groupement, "idGroupement"),
                id.code,
                String(hit.personne?.nomComplet ?? ""),
                extractCin(String(hit.personne?.cin ?? "")),
              )
              return bid
            }
          }
          if (id.nom)
            return benIdx.get(
              `${b.groupement ? `${b.groupement}|` : ""}n:${norm(id.nom)}`,
            )
          return undefined
        }

        await pool(rows, 4, async (r) => {
          try {
            const id = identityOf(r, b)
            const label = id.cin || id.code || id.nom
            if (!label) {
              log.skipped!++
              return
            }
            const bid = await findBenef(r)
            if (bid == null) {
              fail(
                r,
                "Bénéficiaire introuvable (ni CIN, ni code, ni nom connus)",
                label,
              )
              return
            }

            for (const x of cols) {
              const val = cleanValue(r.data[x.col]?.formatted ?? "", x.type)
              if (!val) continue
              const gs = actGroups.get(attrAct.get(x.aid) ?? -1)
              const bg = benGroup.get(bid)
              if (gs && gs.size && bg != null && !gs.has(bg)) {
                if (v.autoLinkGroupement) {
                  try {
                    await endpoints.activites.linkGroupement(actId, bg)
                    gs.add(bg)
                  } catch {
                    fail(
                      r,
                      "Le groupement du bénéficiaire ne participe pas à l'activité (échec rattachement auto)",
                      label,
                    )
                    break
                  }
                } else {
                  fail(
                    r,
                    "Le groupement du bénéficiaire ne participe pas à l'activité",
                    label,
                  )
                  break
                }
              }
              const cell = `${x.aid}|${bid}`
              const full = `${cell}|${norm(val)}`
              if (v.multi ? valSet.has(full) : cellSet.has(cell)) {
                log.existing++
                continue
              }
              await endpoints.valeurs.create(x.aid, {
                valeur: val,
                description: x.partiel ? "partiel" : "complet",
                beneficiaire: { idBeneficiaire: bid },
              })
              cellSet.add(cell)
              valSet.add(full)
              log.created++
            }
          } catch (e) {
            fail(r, msg(e))
          } finally {
            tick()
          }
        })
      }
    }

    fails.forEach((where, m) =>
      log.errors.push(
        `${m} — ${where.length} ligne(s) : ${where.slice(0, 8).join(", ")}${
          where.length > 8 ? " …" : ""
        }`,
      ),
    )
    log.errors.sort()
  }

  await store.reload()
  return logs
}

