;<div className="flex items-center gap-2">
  <button
    onClick={async () => {
      if (
        !window.confirm(
          "Recalculer les prix de tous les médias ? Utile après une modification des tarifs de base.",
        )
      )
        return
      try {
        const n = await mediaAdmin.resolvePrixAll()
        toast(`Prix recalculés pour ${n} média(s).`, "success")
        await reload()
      } catch (e) {
        toast(`Échec : ${getErrorMessage(e)}`, "error")
      }
    }}
    className="px-3 py-2 rounded text-xs inline-flex items-center gap-1.5"
    style={ghostBtn}
  >
    <Icon name="refresh" size={13} /> Recalculer tous les prix
  </button>
  <button
    onClick={() => onGoTab?.("tarifs")}
    className="px-3 py-2 rounded text-xs inline-flex items-center gap-1.5"
    style={ghostBtn}
  >
    <Icon name="tag" size={13} /> Voir la grille & les licences
  </button>
</div>
