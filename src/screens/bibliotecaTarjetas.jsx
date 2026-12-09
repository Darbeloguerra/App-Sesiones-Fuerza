import React, { useLayoutEffect, useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { ds, dsF, dsR } from "../core/designSystem.jsx";
import { useAnchoVentana } from "../core/layout.jsx";

// Piezas compartidas por la biblioteca de ejercicios y la de sesiones:
// rejilla de tarjetas con un panel a todo el ancho bajo la fila de la
// tarjeta abierta, tarjeta, estrella, pastillas e iconos de acción.

// Rejilla de tarjetas. Cuando hay una tarjeta abierta, su panel se coloca
// debajo de la fila a la que pertenece (ocupando todo el ancho). El número de
// columnas se lee de la rejilla ya maquetada, así el panel sigue a la fila
// correcta al cambiar el ancho de la ventana.
export function GridConPanel({ items, abiertoId, renderTarjeta, renderPanel }) {
  useAnchoVentana();
  const ref = useRef(null);
  const [cols, setCols] = useState(1);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const n = getComputedStyle(ref.current).gridTemplateColumns.split(" ").filter(Boolean).length || 1;
    if (n !== cols) setCols(n);
  });
  const hijos = [];
  items.forEach((it, i) => {
    hijos.push(<React.Fragment key={it.id}>{renderTarjeta(it)}</React.Fragment>);
    const finDeFila = (i + 1) % cols === 0 || i === items.length - 1;
    if (finDeFila && abiertoId != null) {
      const abierto = items.slice(i - (i % cols), i + 1).find((x) => x.id === abiertoId);
      if (abierto) hijos.push(<React.Fragment key={`panel-${abierto.id}`}>{renderPanel(abierto)}</React.Fragment>);
    }
  });
  return (
    <div ref={ref} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(270px, 1fr))", gap: 14 }}>
      {hijos}
    </div>
  );
}

export function TarjetaBiblioteca({ abierta, resaltada, children }) {
  return (
    <article
      style={{
        background: abierta ? ds.accentSubtle : ds.surface,
        border: abierta ? `2px solid ${ds.accent}` : `1px solid ${ds.border}`,
        borderRadius: dsR.xxl,
        padding: abierta ? 11 : 12,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        minWidth: 0,
        outline: resaltada ? `2px solid ${ds.success}` : "none",
      }}
    >
      {children}
    </article>
  );
}

export function PanelAncho({ children, columnas }) {
  return (
    <div
      style={{
        gridColumn: "1 / -1",
        border: `2px solid ${ds.accent}`,
        background: ds.surface,
        borderRadius: dsR.xxl,
        padding: 14,
        display: "grid",
        gridTemplateColumns: columnas || "minmax(0, 1fr)",
        gap: columnas ? 20 : 14,
        alignItems: "start",
      }}
    >
      {children}
    </div>
  );
}

export function TituloTarjeta({ children, favorita, onFav, etiquetaFav }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
      <h3 style={{ margin: 0, fontFamily: dsF.display, fontSize: 15.5, fontWeight: 700, lineHeight: 1.25, flex: 1, minWidth: 0, overflowWrap: "anywhere", color: ds.ink }}>{children}</h3>
      <button
        type="button"
        aria-label={etiquetaFav}
        aria-pressed={!!favorita}
        onClick={onFav}
        style={{ background: "none", border: 0, padding: 0, width: 26, height: 26, fontSize: 18, lineHeight: 1, cursor: "pointer", color: favorita ? ds.accent : ds.inkMuted }}
      >
        {favorita ? "★" : "☆"}
      </button>
    </div>
  );
}

export function PastillaTarjeta({ color, children }) {
  return (
    <span
      style={{
        fontFamily: dsF.sans,
        fontSize: 11,
        fontWeight: color ? 700 : 500,
        color: color || ds.inkSecondary,
        border: `1px solid ${color ? `${color}73` : ds.border}`,
        background: color ? `${color}1F` : "transparent",
        borderRadius: 999,
        padding: "3px 9px",
        display: "inline-flex",
        alignItems: "center",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}

export const metaTarjeta = { fontFamily: dsF.mono, fontSize: 11.5, fontWeight: 500, color: ds.inkSecondary };

export function AccionesTarjeta({ abierta, onAbrir, children }) {
  return (
    <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
      <button
        type="button"
        aria-expanded={!!abierta}
        onClick={onAbrir}
        style={{
          flex: 1,
          height: 38,
          borderRadius: dsR.lg,
          border: `1px solid ${abierta ? ds.accent : ds.border}`,
          background: abierta ? ds.accent : ds.surfaceRaised,
          color: abierta ? ds.accentInk : ds.ink,
          fontFamily: dsF.sans,
          fontSize: 13,
          fontWeight: 600,
          cursor: "pointer",
        }}
      >
        {abierta ? "Cerrar" : "Abrir"}
      </button>
      {children}
    </div>
  );
}

export function BotonIcono({ titulo, onClick, children }) {
  return (
    <button
      type="button"
      title={titulo}
      aria-label={titulo}
      onClick={onClick}
      style={{ width: 38, height: 38, borderRadius: dsR.lg, border: `1px solid ${ds.border}`, background: "transparent", color: ds.inkSecondary, display: "flex", alignItems: "center", justifyContent: "center", padding: 0, cursor: "pointer" }}
    >
      {children || <Pencil size={16} />}
    </button>
  );
}

// Portada de un vídeo subido por la app: misma ruta con extensión .jpg (la guarda
// la subida junto al vídeo). Solo para vídeos propios (Supabase Storage).
export const urlPortadaVideo = (u) => (u && /\/storage\/v1\/object\/public\/videos\//.test(u) ? u.replace(/\.(mp4|webm|mov|m4v)(\?.*)?$/i, ".jpg") : null);
