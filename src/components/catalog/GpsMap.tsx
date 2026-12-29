export function GpsMap({
  lat,
  lon,
}: {
  lat: number
  lon: number
}) {
  const d = 0.008 // delta d'affichage ~±0.4 km autour du point
  const bbox = `${lon - d}%2C${lat - d}%2C${lon + d}%2C${lat + d}`
  /* Hauteur du cadre visible de la carte. Le conteneur EST ce cadre :
   l'iframe s'étend au-dessus via une marge négative et déborde en dessous
   (la fenêtre est coupée par overflow-hidden, pas par la hauteur de l'iframe). */
  const MAP_H = "200px"
  return (
    <div
      className="mt-4 overflow-hidden rounded-lg border border-[#e5e5e5]"
      style={{ height: MAP_H, position: "relative", flexShrink: 0 }}
    >
      <iframe
        title="Position de la photo"
        src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat}%2C${lon}`}
        style={{
          height: "calc(100% + 36px)", /* la barre est superposée en bas, l'iframe passe dessous */
          width: "100%",
          display: "block",
          border: "none",
        }}
        loading="lazy"
      />
      <a
        href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=15/${lat}/${lon}`}
        target="_blank"
        rel="noreferrer"
        className="block bg-white px-3 py-2 text-[11px] text-[#71717a] underline-offset-2 hover:underline"
        style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}
      >
        📍 {lat.toFixed(4)}, {lon.toFixed(4)} — agrandir la carte
      </a>
    </div>
  )
}

