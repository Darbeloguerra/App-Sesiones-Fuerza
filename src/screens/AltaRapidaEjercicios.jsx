import React, { useEffect, useRef, useState } from "react";
import { ds, dsF, dsR } from "../core/designSystem.jsx";
import { api } from "../core/backend.js";
import { extractYouTubeId, esVideoDirecto } from "../core/hooks.js";
import { TAGS_DESCRIPTIVOS_BIBLIOTECA, TAGS_MOVILIDAD, tagsDeZonaRegion } from "../core/components.jsx";
import { optimizarVideo, portadaDeVideo, soportaOptimizarVideo } from "../core/optimizarVideo.js";
import { LIMITE_VIDEO_BYTES, mensajeErrorSubida } from "./SubidaVideos.jsx";

// Añadir varios ejercicios de una vez, con o sin vídeo.
//  · Los valores de la tanda (bloque, zona, lateralidad) se aplican a todas las
//    filas que no se hayan cambiado a mano.
//  · Cada vídeo se optimiza en el iPad (de uno en uno) y se sube solo mientras
//    se escriben los nombres; el ejercicio se crea al pulsar «Guardar».
//  · Si el nombre coincide con un ejercicio que ya existe sin vídeo, no se crea
//    otro: se le añade el vídeo.

const BLOQUES = ["Fuerza", "Específicas", "Core", "Movilidad", "Preventivo", "Resistencia"];
const LATERALIDADES = ["Bilateral", "Unilateral"];
const mb = (b) => `${(b / 1048576).toFixed(1).replace(".", ",")} MB`;
const extDe = (file) => (file.name.includes(".") ? file.name.split(".").pop().toLowerCase() : "mp4");
const norm = (s) => (s || "").trim().toLowerCase();
const sinVideoDe = (e) => !(e.gif_url || Object.values(e.videos_variantes || {}).some(Boolean));
const CLAVE_BORRADOR = "altaRapidaBorrador";
const leerBorrador = () => {
  try {
    const t = JSON.parse(localStorage.getItem(CLAVE_BORRADOR) || "null");
    return t && Array.isArray(t.filas) ? t : null;
  } catch {
    return null;
  }
};
const escribirBorrador = (def, filas) => {
  try {
    const guardables = filas
      .filter((f) => f.estado !== "ok" && (f.nombre.trim() || f.url.trim() || (f.vid && f.vid.urlSubida)))
      .map((f) => ({ nombre: f.nombre, b: f.b, z: f.z, l: f.l, region: f.region, catId: f.catId, base: f.base, url: f.url, c: f.c, vid: f.vid && f.vid.urlSubida ? { nombreArchivo: f.vid.nombreArchivo || (f.vid.file && f.vid.file.name) || "vídeo", urlSubida: f.vid.urlSubida } : null }));
    if (guardables.length) localStorage.setItem(CLAVE_BORRADOR, JSON.stringify({ def, filas: guardables }));
    else localStorage.removeItem(CLAVE_BORRADOR);
  } catch {
    /* sin almacenamiento: la tanda sigue funcionando, solo que no se recupera */
  }
};
// En el bloque Movilidad la zona corporal es siempre «Movilidad»: no se pregunta,
// solo la región (cadera, rodilla…), que es opcional.
const zonaEfectiva = (f) => (f.b === "Movilidad" ? "Movilidad" : f.z);
const enlaceValido = (u) => !!extractYouTubeId(u) || esVideoDirecto(u);

const etiquetaMono = { fontFamily: dsF.mono, fontSize: 10.5, letterSpacing: "0.06em", textTransform: "uppercase", color: ds.inkMuted, fontWeight: 600 };
const campo = { boxSizing: "border-box", height: 42, width: "100%", minWidth: 0, background: ds.surfaceRaised, border: `1px solid ${ds.border}`, borderRadius: dsR.md, color: ds.ink, fontSize: 13, padding: "0 10px", fontFamily: dsF.sans };
const botonBase = { height: 42, padding: "0 16px", borderRadius: dsR.lg, fontSize: 13, fontWeight: 600, fontFamily: dsF.sans, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", whiteSpace: "nowrap" };
const botonContorno = { ...botonBase, border: `1px solid ${ds.accent}`, background: "transparent", color: ds.accent };
const botonSolido = { ...botonBase, border: `1px solid ${ds.accent}`, background: ds.accent, color: ds.accentInk, fontWeight: 700 };
const botonNeutro = { ...botonBase, border: `1px solid ${ds.border}`, background: "transparent", color: ds.ink };
const chip = (color, borde) => ({ fontFamily: dsF.sans, fontSize: 11, fontWeight: 600, color: color || ds.inkSecondary, border: `1px solid ${borde || ds.border}`, borderRadius: 999, padding: "3px 9px", whiteSpace: "nowrap" });
const tarjeta = { background: ds.surface, border: `1px solid ${ds.border}`, borderRadius: dsR.xl, padding: 12, marginBottom: 14 };

function Selector({ etiqueta, valor, onCambio, opciones, vacio }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
      <span style={etiquetaMono}>{etiqueta}</span>
      <select value={valor} onChange={(e) => onCambio(e.target.value)} style={campo}>
        {vacio !== undefined && <option value="">{vacio}</option>}
        {opciones.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
}

export function AltaRapidaEjerciciosReal({ ejercicios, categorias, onGuardar, onVolver }) {
  // Tanda recuperada: si la pantalla se recargó (o se cerró) sin guardar, vuelven
  // las filas y los vídeos que ya estaban subidos. Los que estaban a medias hay
  // que elegirlos otra vez.
  const [borrador] = useState(() => leerBorrador());
  const contInicial = useRef(0);
  const filasIniciales = useRef(
    (borrador ? borrador.filas : []).map((f) => ({
      id: ++contInicial.current,
      ...f,
      c: f.c || {},
      abierta: false,
      estado: "",
      vid: f.vid ? { file: null, nombreArchivo: f.vid.nombreArchivo, posterUrl: "", fase: "listo", p: 100, out: null, ext: "", poster: null, urlSubida: f.vid.urlSubida, error: "" } : null,
    }))
  );
  const [def, setDef] = useState(borrador && borrador.def ? borrador.def : { b: "Fuerza", z: "", l: "", region: "" });
  const [filas, setFilas] = useState(filasIniciales.current);
  const [nRecuperadas, setNRecuperadas] = useState(filasIniciales.current.length);
  const [lista, setLista] = useState("");
  // Reproductor: tocar la miniatura de una fila con vídeo lo abre, para saber qué
  // ejercicio es antes de ponerle nombre. Solo hay un reproductor a la vez.
  const [reproduciendo, setReproduciendo] = useState(null);
  const abrirReproductor = (v) => {
    if (!v) return;
    setReproduciendo({ src: v.file ? URL.createObjectURL(v.file) : v.urlSubida, local: !!v.file, titulo: v.nombreArchivo });
  };
  const cerrarReproductor = () => {
    setReproduciendo((r) => {
      if (r && r.local) URL.revokeObjectURL(r.src);
      return null;
    });
  };
  const [modoVideo, setModoVideo] = useState("auto");
  const modoRef = useRef("auto");
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState("");
  const [confirmarSalir, setConfirmarSalir] = useState(false);
  const filasRef = useRef(filasIniciales.current);
  const colaRef = useRef([]);
  const corriendoRef = useRef(false);
  const contRef = useRef(contInicial.current);
  const catDefecto = categorias[0]?.id || "";

  const fijar = (nuevas) => {
    filasRef.current = nuevas;
    setFilas(nuevas);
  };
  const cambiarFila = (id, cambios) => fijar(filasRef.current.map((f) => (f.id === id ? { ...f, ...cambios } : f)));
  const cambiarVid = (id, cambios) => fijar(filasRef.current.map((f) => (f.id === id && f.vid ? { ...f, vid: { ...f.vid, ...cambios } } : f)));

  useEffect(
    () => () => {
      filasRef.current.forEach((f) => f.vid && f.vid.posterUrl && URL.revokeObjectURL(f.vid.posterUrl));
    },
    []
  );

  useEffect(() => {
    escribirBorrador(def, filas);
  }, [def, filas]);

  const filaNueva = (extra) => ({ id: ++contRef.current, nombre: "", b: def.b, z: def.z, l: def.l, region: def.region || "", catId: catDefecto, base: "", url: "", c: {}, abierta: false, estado: "", vid: null, ...extra });

  // ---------- Vídeos: optimizar de uno en uno y subir ----------
  const subirFila = async (id) => {
    const f = filasRef.current.find((x) => x.id === id);
    if (!f || !f.vid) return;
    const v = f.vid;
    const ext = v.out ? v.ext : extDe(v.file);
    const origen = v.out || (v.file.type ? v.file : new Blob([v.file], { type: ext === "mp4" ? "video/mp4" : "video/quicktime" }));
    if (origen.size > LIMITE_VIDEO_BYTES) {
      cambiarVid(id, { fase: "error", error: `Pesa ${mb(origen.size)}; el límite es 50 MB.` });
      return;
    }
    cambiarVid(id, { fase: "sub", error: "" });
    try {
      const r = await api.subirVideoEjercicio(origen, ext, v.poster);
      cambiarVid(id, { fase: "listo", urlSubida: r.url });
    } catch (e) {
      cambiarVid(id, { fase: "error", error: mensajeErrorSubida(e) });
    }
  };
  const procesar = async () => {
    if (corriendoRef.current) return;
    corriendoRef.current = true;
    while (colaRef.current.length) {
      const id = colaRef.current.shift();
      const f = filasRef.current.find((x) => x.id === id);
      if (!f || !f.vid) continue;
      // Modo automático: el original se sube tal cual si cabe en el límite (sin la
      // espera de la optimización); solo se optimiza si pesa demasiado.
      const alSubirOriginal = async () => {
        let poster = null;
        try {
          poster = await portadaDeVideo(f.vid.file);
        } catch {
          poster = null;
        }
        cambiarVid(id, { out: null, poster, posterUrl: poster ? URL.createObjectURL(poster) : "", p: 100 });
        subirFila(id);
      };
      if (modoRef.current === "auto" && f.vid.file.size <= LIMITE_VIDEO_BYTES) {
        cambiarVid(id, { fase: "sub", p: 100 });
        await alSubirOriginal();
        continue;
      }
      cambiarVid(id, { fase: "opt", p: 0 });
      let ultimo = 0;
      try {
        const r = await optimizarVideo(f.vid.file, (p) => {
          const ahora = Date.now();
          if (ahora - ultimo > 250) {
            ultimo = ahora;
            cambiarVid(id, { p: Math.round(p) });
          }
        });
        cambiarVid(id, { out: r.blob, ext: r.ext, poster: r.poster, posterUrl: r.poster ? URL.createObjectURL(r.poster) : "", p: 100 });
      } catch (e) {
        if (f.vid.file.size > LIMITE_VIDEO_BYTES) {
          cambiarVid(id, { fase: "error", error: `${e.message} Pesa ${mb(f.vid.file.size)} y el límite es 50 MB.` });
          continue;
        }
        await alSubirOriginal();
        continue;
      }
      subirFila(id);
    }
    corriendoRef.current = false;
  };
  const anadirVideos = (files) => {
    const nuevas = [...files].map((file) => filaNueva({ vid: { file, nombreArchivo: file.name, posterUrl: "", fase: "cola", p: 0, out: null, ext: "", poster: null, urlSubida: "", error: "" } }));
    fijar([...filasRef.current, ...nuevas]);
    nuevas.forEach((n) => colaRef.current.push(n.id));
    procesar();
  };
  const anadirLista = () => {
    const nombres = lista.split("\n").map((x) => x.trim()).filter(Boolean);
    if (!nombres.length) return;
    fijar([...filasRef.current, ...nombres.map((nombre) => filaNueva({ nombre }))]);
    setLista("");
  };
  const quitar = (id) => {
    const f = filasRef.current.find((x) => x.id === id);
    if (f && f.vid && f.vid.posterUrl) URL.revokeObjectURL(f.vid.posterUrl);
    colaRef.current = colaRef.current.filter((x) => x !== id);
    fijar(filasRef.current.filter((x) => x.id !== id));
  };
  const vaciar = () => {
    filasRef.current.forEach((f) => f.vid && f.vid.posterUrl && URL.revokeObjectURL(f.vid.posterUrl));
    colaRef.current = [];
    setNRecuperadas(0);
    fijar([]);
    setErrorGuardar("");
  };

  // ---------- Valores de la tanda ----------
  const cambiarDef = (k, v) => {
    setDef((d) => ({ ...d, [k]: v }));
    fijar(filasRef.current.map((f) => (f.estado === "ok" || f.c[k] ? f : { ...f, [k]: v })));
  };

  // ---------- Validación de cada fila ----------
  const existente = (nombre) => ejercicios.find((e) => norm(e.nombre) === norm(nombre));
  const estadoNombre = (f) => {
    const n = norm(f.nombre);
    if (!n) return { t: "", k: "falta" };
    if (filas.some((x) => x.id !== f.id && x.estado !== "ok" && norm(x.nombre) === n)) return { t: "Nombre repetido en la tanda.", k: "mal" };
    const e = existente(f.nombre);
    if (e && !sinVideoDe(e)) return { t: "Ya existe con vídeo. Cambia el nombre.", k: "mal" };
    if (e) {
      if (f.vid || enlaceValido(f.url)) return { t: "Ya existe sin vídeo: se le añade este vídeo, no se crea otro.", k: "ex" };
      return { t: "Ya existe sin vídeo: no se crea otro. Añade el vídeo o quítalo de la tanda.", k: "mal" };
    }
    return { t: "", k: "nuevo" };
  };
  const enlaceMal = (f) => !f.vid && f.url.trim().length > 0 && !enlaceValido(f.url.trim());
  const filaOk = (f) => {
    const e = estadoNombre(f);
    if (e.k === "falta" || e.k === "mal") return false;
    if (!zonaEfectiva(f)) return false;
    if (f.vid && f.vid.fase !== "listo") return false;
    if (enlaceMal(f)) return false;
    return true;
  };

  const pendientes = filas.filter((f) => f.estado !== "ok");
  const listas = pendientes.filter(filaOk);
  const procesando = pendientes.filter((f) => f.vid && f.vid.fase !== "listo" && f.vid.fase !== "error").length;
  const porCompletar = pendientes.length - listas.length - procesando;

  const guardar = async () => {
    if (!listas.length || guardando) return;
    setGuardando(true);
    setErrorGuardar("");
    const urlPorId = new Map();
    const nuevos = [];
    listas.forEach((f) => {
      const url = f.vid ? f.vid.urlSubida : f.url.trim();
      const ex = existente(f.nombre);
      if (ex) urlPorId.set(ex.id, url);
      else
        nuevos.push({
          nombre: f.nombre.trim(),
          bloque: f.b,
          categoria_preventiva_id: f.b === "Preventivo" ? f.catId : "",
          ejercicio_base_id: f.base || "",
          tags_descriptivos: tagsDeZonaRegion(zonaEfectiva(f), f.region),
          sin_lateralidad: "",
          naturaleza: null,
          lateralidad: f.l || null,
          gif_url: url,
          videos_variantes: {},
          orden_rotacion: "",
        });
    });
    const siguiente = [...ejercicios.map((e) => (urlPorId.has(e.id) ? { ...e, gif_url: urlPorId.get(e.id) } : e)), ...nuevos];
    const ok = await onGuardar(siguiente);
    setGuardando(false);
    if (ok) {
      const ids = new Set(listas.map((f) => f.id));
      fijar(filasRef.current.map((f) => (ids.has(f.id) ? { ...f, estado: "ok" } : f)));
    } else setErrorGuardar("No se pudo guardar la tanda. Comprueba la conexión e inténtalo de nuevo. Si vuelve a fallar, recarga la página: la tanda se recupera.");
  };

  const salir = () => {
    if (pendientes.length) setConfirmarSalir(true);
    else onVolver();
  };

  const principales = ejercicios.filter((e) => !e.ejercicio_base_id).slice().sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));
  const opcionesBloque = BLOQUES.map((b) => [b, b]);
  const opcionesZona = TAGS_DESCRIPTIVOS_BIBLIOTECA.map((z) => [z, z]);
  const opcionesLat = LATERALIDADES.map((l) => [l, l]);

  const estado = !filas.length
    ? ""
    : pendientes.length
      ? `${pendientes.length} en la tanda · ${listas.length} listas${procesando ? ` · ${procesando} procesando el vídeo` : ""}${porCompletar > 0 ? ` · ${porCompletar} por completar (nombre o zona)` : ""}`
      : "Tanda guardada.";

  return (
    <div style={{ display: "flex", flexDirection: "column", maxWidth: 820 }}>
      <button type="button" onClick={salir} style={{ alignSelf: "flex-start", background: "none", border: 0, padding: 0, marginBottom: 12, color: ds.inkSecondary, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: dsF.sans }}>
        ← Volver a Ejercicios
      </button>
      {confirmarSalir && (
        <div role="alert" style={{ ...tarjeta, borderColor: ds.warning, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", fontSize: 13 }}>
          <span>Hay {pendientes.length} {pendientes.length === 1 ? "fila" : "filas"} sin guardar. Si sales, se pierden.</span>
          <span style={{ display: "flex", gap: 8 }}>
            <button type="button" style={botonNeutro} onClick={() => setConfirmarSalir(false)}>
              Seguir aquí
            </button>
            <button type="button" style={{ ...botonNeutro, color: ds.danger }} onClick={onVolver}>
              Salir y descartar
            </button>
          </span>
        </div>
      )}
      <div style={etiquetaMono}>Ejercicios</div>
      <h1 style={{ fontFamily: dsF.display, fontSize: 24, fontWeight: 700, margin: "2px 0 4px" }}>Añadir varios ejercicios</h1>
      <div style={{ fontSize: 13, color: ds.inkSecondary, marginBottom: 14 }}>Elige los vídeos o pega una lista de nombres, escribe el nombre de cada uno y guarda todos de una vez.</div>

      <div style={tarjeta}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          <h2 style={{ margin: 0, fontFamily: dsF.display, fontSize: 14, fontWeight: 700 }}>Valores de esta tanda</h2>
          <span style={{ fontSize: 12, color: ds.inkMuted }}>se aplican a todas las filas; cada fila se puede cambiar</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
          <Selector etiqueta="Bloque" valor={def.b} onCambio={(v) => cambiarDef("b", v)} opciones={opcionesBloque} />
          {def.b === "Movilidad" ? (
            <Selector etiqueta="Región" valor={def.region || ""} onCambio={(v) => cambiarDef("region", v)} opciones={TAGS_MOVILIDAD.map((t) => [t, t])} vacio="Sin especificar" />
          ) : (
            <Selector etiqueta="Zona corporal" valor={def.z} onCambio={(v) => cambiarDef("z", v)} opciones={opcionesZona} vacio="Elige la zona" />
          )}
          <Selector etiqueta="Lateralidad" valor={def.l} onCambio={(v) => cambiarDef("l", v)} opciones={opcionesLat} vacio="Sin especificar" />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 14, marginBottom: 14 }}>
        <div style={{ ...tarjeta, marginBottom: 0, display: "flex", flexDirection: "column", gap: 10 }}>
          <h2 style={{ margin: 0, fontFamily: dsF.display, fontSize: 14, fontWeight: 700 }}>Desde vídeos</h2>
          <p style={{ margin: 0, fontSize: 12, color: ds.inkSecondary }}>Elige varios vídeos del carrete. Se suben solos mientras escribes los nombres; no cierres la pantalla.</p>
          <Selector
            etiqueta="Vídeos"
            valor={modoVideo}
            onCambio={(x) => {
              modoRef.current = x;
              setModoVideo(x);
            }}
            opciones={[
              ["auto", "Automático: sube el original si pesa menos de 50 MB"],
              ["siempre", "Optimizar siempre (más lento)"],
            ]}
          />
          {modoVideo === "auto" && <div style={{ fontSize: 11.5, color: ds.inkMuted }}>Los originales del iPad se ven en iPhone y iPad; en Android u ordenador pueden no verse. Los que pesen más de 50 MB se optimizan.</div>}
          {!soportaOptimizarVideo() && <div style={{ fontSize: 11.5, color: ds.warning }}>Este navegador no puede optimizar vídeos: solo se subirán tal cual los que pesen menos de 50 MB.</div>}
          <label style={{ ...botonSolido, cursor: "pointer" }}>
            Elegir vídeos…
            <input
              type="file"
              accept="video/*"
              multiple
              hidden
              onChange={(ev) => {
                anadirVideos(ev.target.files);
                ev.target.value = "";
              }}
            />
          </label>
        </div>
        <div style={{ ...tarjeta, marginBottom: 0, display: "flex", flexDirection: "column", gap: 10 }}>
          <h2 style={{ margin: 0, fontFamily: dsF.display, fontSize: 14, fontWeight: 700 }}>Desde una lista de nombres</h2>
          <p style={{ margin: 0, fontSize: 12, color: ds.inkSecondary }}>Un nombre por línea. El vídeo o el enlace se puede añadir después, en cada fila.</p>
          <textarea value={lista} onChange={(e) => setLista(e.target.value)} placeholder="Un ejercicio por línea" style={{ ...campo, height: 92, padding: "8px 10px", resize: "vertical" }} />
          <button type="button" style={botonContorno} onClick={anadirLista}>
            Añadir a la tanda
          </button>
        </div>
      </div>

      {nRecuperadas > 0 && pendientes.length > 0 && (
        <div style={{ ...tarjeta, borderColor: ds.accent, fontSize: 13, color: ds.inkSecondary }}>
          Se ha recuperado la tanda anterior ({nRecuperadas} {nRecuperadas === 1 ? "fila" : "filas"}). Los vídeos que ya estaban subidos no hay que subirlos otra vez; los que estaban a medias hay que elegirlos de nuevo.
        </div>
      )}
      {filas.length === 0 && (
        <div style={{ border: `1px dashed ${ds.border}`, borderRadius: dsR.xl, padding: 22, textAlign: "center", color: ds.inkSecondary, fontSize: 13, marginBottom: 14 }}>
          Todavía no hay nada en la tanda. Elige vídeos o pega una lista de nombres.
        </div>
      )}
      {filas.map((f) => {
        const ok = f.estado === "ok";
        const e = ok ? { t: "", k: "nuevo" } : estadoNombre(f);
        const v = f.vid;
        const resumen = [f.b, f.b === "Movilidad" ? f.region || "Sin región" : f.z || "Falta la zona", f.l || "Sin lateralidad"].join(" · ");
        const errorVid = v && v.fase === "error";
        const puedeReintentar = errorVid && (v.urlSubida || (v.out || v.file).size <= LIMITE_VIDEO_BYTES);
        return (
          <div key={f.id} style={{ background: ds.surface, border: `1px solid ${ok ? `${ds.success}88` : e.k === "mal" ? `${ds.danger}88` : ds.border}`, borderRadius: dsR.xl, padding: 10, marginBottom: 8, display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <button
                type="button"
                aria-label={v ? "Reproducir el vídeo" : undefined}
                disabled={!v}
                onClick={() => abrirReproductor(v)}
                style={{ position: "relative", padding: 0, border: 0, cursor: v ? "pointer" : "default", width: 64, height: 36, borderRadius: dsR.md, background: `linear-gradient(135deg, ${ds.chart2}, ${ds.surfaceRaised})`, flexShrink: 0, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}
              >
                {v && v.posterUrl ? (
                  <img src={v.posterUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : !v ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" opacity=".7">
                    <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />
                  </svg>
                ) : null}
                {v && (
                  <span style={{ position: "absolute", width: 20, height: 20, borderRadius: "50%", background: "rgba(10,18,32,0.65)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <svg width="9" height="9" viewBox="0 0 10 10">
                      <path d="M2 1l7 4-7 4z" fill="#fff" />
                    </svg>
                  </span>
                )}
              </button>
              <input value={f.nombre} disabled={ok} onChange={(ev) => cambiarFila(f.id, { nombre: ev.target.value })} placeholder="Nombre del ejercicio" style={{ ...campo, flex: "1 1 200px", width: "auto" }} />
              {!ok && e.k === "ex" && <span style={chip(ds.accent, `${ds.accent}66`)}>Ya existe</span>}
              {!ok && e.k === "nuevo" && <span style={chip()}>Nuevo</span>}
              {ok ? (
                <span style={chip(ds.success, `${ds.success}66`)}>Guardado</span>
              ) : v ? (
                v.fase === "cola" ? (
                  <span style={chip()}>En cola</span>
                ) : v.fase === "opt" ? (
                  <>
                    <div style={{ height: 6, borderRadius: 4, background: ds.border, overflow: "hidden", width: 90 }}>
                      <div style={{ height: "100%", width: `${v.p}%`, background: ds.accent, transition: "width .15s" }} />
                    </div>
                    <span style={chip()}>Optimizando {v.p} %</span>
                  </>
                ) : v.fase === "sub" ? (
                  <span style={chip(ds.accent, `${ds.accent}66`)}>Subiendo…</span>
                ) : v.fase === "listo" ? (
                  <span style={chip(ds.success, `${ds.success}66`)}>Vídeo listo</span>
                ) : (
                  <span style={{ ...chip(ds.danger, `${ds.danger}66`), whiteSpace: "normal" }}>{v.error}</span>
                )
              ) : f.url.trim() && enlaceValido(f.url.trim()) ? (
                <span style={chip(ds.success, `${ds.success}66`)}>Con enlace</span>
              ) : (
                <span style={chip()}>Sin vídeo</span>
              )}
              {puedeReintentar && (
                <button type="button" style={{ ...botonNeutro, height: 38 }} onClick={() => subirFila(f.id)}>
                  Reintentar
                </button>
              )}
              {!ok && !(v && (v.fase === "sub")) && (
                <button type="button" aria-label="Quitar" onClick={() => quitar(f.id)} style={{ width: 38, height: 38, borderRadius: dsR.lg, border: `1px solid ${ds.border}`, background: "transparent", color: ds.inkSecondary, cursor: "pointer" }}>
                  ✕
                </button>
              )}
            </div>
            {e.t && <div style={{ fontSize: 12, color: e.k === "mal" ? ds.danger : ds.warning }}>{e.t}</div>}
            {!ok && enlaceMal(f) && <div style={{ fontSize: 12, color: ds.danger }}>No reconozco este enlace: debe ser de YouTube, de Google Drive o terminar en .mp4/.webm/.mov.</div>}
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 12, color: ds.inkSecondary }}>
              {v ? (
                <span>
                  {v.file ? `${v.file.name} · ${mb(v.file.size)}` : `${v.nombreArchivo} · recuperado`}
                  {!v.out && (v.fase === "sub" || v.fase === "listo") && v.file && " · sin optimizar"}
                  {v.out && (
                    <>
                      {" "}→ <b style={{ color: ds.success }}>{mb(v.out.size)}</b>
                    </>
                  )}
                </span>
              ) : (
                <input
                  aria-label={`Enlace de vídeo de ${f.nombre || "este ejercicio"}`}
                  value={f.url}
                  disabled={ok}
                  onChange={(ev) => cambiarFila(f.id, { url: ev.target.value })}
                  placeholder="Enlace de vídeo (opcional)"
                  style={{ ...campo, height: 36, maxWidth: 300, borderColor: enlaceMal(f) ? ds.danger : ds.border }}
                />
              )}
              {!ok && (
                <button type="button" aria-expanded={f.abierta} onClick={() => cambiarFila(f.id, { abierta: !f.abierta })} style={{ background: "none", border: 0, padding: 0, color: ds.accent, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: dsF.sans }}>
                  {resumen} {f.abierta ? "▴" : "▾"}
                </button>
              )}
            </div>
            {!ok && f.abierta && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, borderTop: `1px solid ${ds.border}`, paddingTop: 10 }}>
                <Selector etiqueta="Bloque" valor={f.b} onCambio={(x) => cambiarFila(f.id, { b: x, c: { ...f.c, b: 1 } })} opciones={opcionesBloque} />
                {f.b !== "Movilidad" && <Selector etiqueta="Zona corporal" valor={f.z} onCambio={(x) => cambiarFila(f.id, { z: x, region: x === "Movilidad" ? f.region : "", c: { ...f.c, z: 1 } })} opciones={opcionesZona} vacio="Elige la zona" />}
                {zonaEfectiva(f) === "Movilidad" && <Selector etiqueta="Región" valor={f.region} onCambio={(x) => cambiarFila(f.id, { region: x, c: { ...f.c, region: 1 } })} opciones={TAGS_MOVILIDAD.map((t) => [t, t])} vacio="Sin especificar" />}
                <Selector etiqueta="Lateralidad" valor={f.l} onCambio={(x) => cambiarFila(f.id, { l: x, c: { ...f.c, l: 1 } })} opciones={opcionesLat} vacio="Sin especificar" />
                {f.b === "Preventivo" && (
                  <label style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                    <span style={etiquetaMono}>Categoría preventiva</span>
                    <select value={f.catId} onChange={(ev) => cambiarFila(f.id, { catId: ev.target.value })} style={campo}>
                      {["Muscular", "Tendinosa", "Articular"].map((tipo) => (
                        <optgroup key={tipo} label={tipo}>
                          {categorias.filter((c) => c.tipo_tejido === tipo).map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nombre}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                )}
                <Selector etiqueta="Variante de (opcional)" valor={f.base} onCambio={(x) => cambiarFila(f.id, { base: x })} opciones={principales.map((p) => [p.id, p.nombre])} vacio="Ninguno: es principal" />
              </div>
            )}
          </div>
        );
      })}

      <div style={{ position: "sticky", bottom: 0, zIndex: 5, background: ds.bgElevated, borderTop: `1px solid ${ds.border}`, padding: "10px 0", marginTop: 6, display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
        <div style={{ fontSize: 13, color: errorGuardar ? ds.danger : ds.inkSecondary, flex: "1 1 220px" }} role={errorGuardar ? "alert" : undefined}>
          {errorGuardar || estado}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" style={{ ...botonNeutro, opacity: filas.length ? 1 : 0.4 }} disabled={!filas.length || guardando} onClick={vaciar}>
            Vaciar tanda
          </button>
          <button type="button" style={{ ...botonSolido, opacity: listas.length && !guardando ? 1 : 0.4 }} disabled={!listas.length || guardando} onClick={guardar}>
            {guardando ? "Guardando…" : pendientes.length ? `Guardar ${listas.length} ejercicio${listas.length === 1 ? "" : "s"}` : "Guardar"}
          </button>
        </div>
      </div>
      {reproduciendo && (
        <div role="dialog" aria-label="Vídeo" onClick={cerrarReproductor} style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,0.85)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 16 }}>
          <video src={reproduciendo.src} controls autoPlay muted playsInline onVolumeChange={(e) => { if (!e.currentTarget.muted) e.currentTarget.muted = true; }} onClick={(e) => e.stopPropagation()} style={{ maxWidth: "100%", maxHeight: "75vh", borderRadius: dsR.lg, background: "#000" }} />
          <button type="button" onClick={cerrarReproductor} style={botonNeutro}>
            Cerrar
          </button>
        </div>
      )}
    </div>
  );
}
