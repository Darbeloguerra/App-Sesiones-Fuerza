import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { ds, dsF, dsR, dsSh, DsButton, DsCard, DsBadge, DsInput, DsSelect, DsTabSwitcher, DsToggle } from "../core/designSystem.jsx";
import { LoadingBlock } from "../core/components.jsx";
import { CmjEstilos } from "./cmjEstilos.jsx";
import { CmjProgresionReal } from "./CmjProgresion.jsx";
import { PantallaEntrenadorAncha } from "../core/layoutEntrenador.jsx";
import { CMJ_STATUS_META, CMJ_TAG_META, CMJ_METRIC_CHART_COLOR } from "../core/cmjDisplay.jsx";
import { api, supabase, genId } from "../core/backend.js";
import { sharedDataCache, usePlayers, useMicrociclosTipo, usePartidos } from "../core/hooks.js";
import { todayStr, fmtDateShort, sumarDiasFecha, inicioSemanaCalendario } from "../calc/fechas.js";
import {
  CMJ_FIELDS,
  CMJ_METRICS,
  CMJ_METRIC_LIST,
  CMJ_POSICIONES,
  CMJ_UMBRAL_DEFECTO,
  cmjBuildPlayers,
  cmjComparacionManual,
  cmjTestId,
  cmjTestsDelJugador,
  cmjDateKeyFromDate,
  cmjFindCurrentMicroId,
  cmjFmt,
  cmjHoyDe,
  cmjMicroRefDate,
  cmjNormalizarNombre,
  cmjOrderedMicroList,
  cmjParseCSV,
  cmjPosicionLabel,
  cmjSigned,
  cmjSuggestNextNumero,
} from "../calc/cmj.js";

// cmjNormalizarNombre ahora en src/calc/cmj.js — importada arriba.

// Alias guardados (nombre del CSV -> jugador ya vinculado a mano antes) —
// la red de seguridad de la que se habló: una vez vinculado un nombre que
// no coincidía, no hay que repetirlo en el próximo CSV.
function useCmjAlias() {
  const [alias, setAlias] = useState(new Map());
  const [loaded, setLoaded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    let cancelado = false;
    setLoaded(false);
    supabase
      .from("cmj_alias_nombre")
      .select("*")
      .then(({ data, error }) => {
        if (cancelado) return;
        if (!error && data) {
          setAlias(new Map(data.map((r) => [r.nombre_normalizado, { jugadorId: r.jugador_id, nombreOriginal: r.nombre_original }])));
        }
        setLoaded(true);
      });
    return () => { cancelado = true; };
  }, [reloadKey]);
  const recargar = useCallback(() => setReloadKey((k) => k + 1), []);
  return [alias, loaded, recargar];
}

// Fecha corta "7 dic" (con el año a dos cifras si no es el actual). Acepta
// "2026-12-07" o una fecha-hora completa.
function fechaCortaCmj(f) {
  if (!f) return "—";
  const d = String(f).length > 10 ? new Date(f) : new Date(`${f}T00:00:00`);
  const base = d.toLocaleDateString("es-ES", { day: "numeric", month: "short" }).replace(".", "").replace("sept", "sep");
  return d.getFullYear() === new Date().getFullYear() ? base : `${base} ${String(d.getFullYear()).slice(2)}`;
}

// Colores de los tres momentos del microciclo en estas pantallas (los del boceto).
const CMJ_COLOR_MOMENTO = { inicio: "#3FBF6F", md2: "#F0B429", md1: "#B07CF0", sin: "#5A7291" };
const CMJ_COLOR_VARIABLE = { altura: "#3FBF6F", potenciaRel: "#F0B429", fuerzaRel: "#5B9DF0", velocidad: "#B07CF0" };

// Desplegable de selección múltiple (Momento, Posición del Ranking).
function CmjMultiSelect({ opciones, valor, onToggle, onTodos, colores }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!abierto) return undefined;
    const cerrar = (e) => { if (ref.current && !ref.current.contains(e.target)) setAbierto(false); };
    document.addEventListener("pointerdown", cerrar);
    return () => document.removeEventListener("pointerdown", cerrar);
  }, [abierto]);
  const todos = valor.size === opciones.length;
  const resumen = todos ? "Todos" : valor.size === 0 ? "Ninguno" : valor.size === 1 ? opciones.find((o) => valor.has(o.key))?.label : `${valor.size} de ${opciones.length}`;
  return (
    <div ref={ref} className={`cx-ms${abierto ? " cx-open" : ""}`}>
      <button type="button" onClick={() => setAbierto((v) => !v)}>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{resumen}</span>
      </button>
      {abierto && (
        <div className="cx-pn">
          <div className={`cx-op${todos ? " cx-on" : ""}`} onClick={onTodos}><i />Todos</div>
          <div className="cx-sep" />
          {opciones.map((o) => (
            <div key={o.key} className={`cx-op${valor.has(o.key) ? " cx-on" : ""}`} style={{ "--c": (colores && colores[o.key]) || "var(--accent)" }} onClick={() => onToggle(o.key)}><i />{o.label}</div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ControlFatigaModuloReal({ onBack, onAbrirModulo, onCerrarSesion }) {
  const [vista, setVista] = useState("subir");
  const TABS = [
    { id: "subir", label: "Subir CSV" },
    { id: "estado", label: "Estado actual" },
    { id: "microciclos", label: "Microciclos" },
    { id: "progresion", label: "Progresión" },
    { id: "ranking", label: "Ranking" },
  ];
  return (
    <PantallaEntrenadorAncha activo="fatiga" onAbrirModulo={onAbrirModulo} onCerrarSesion={onCerrarSesion} anchoMaximo={vista === "estado" ? 1240 : 872}>
      <CmjEstilos />
      <div>
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontFamily: dsF.mono, fontSize: 11, letterSpacing: "0.08em", color: ds.inkSecondary, marginBottom: 4 }}>CONTROL DE FATIGA</div>
          <h1 style={{ fontFamily: dsF.display, fontSize: 24, fontWeight: 700, margin: "0 0 4px" }}>Salto CMJ</h1>
        </div>
        <div className="cx" style={{ margin: "14px 0" }}>
          <label className="cx-cap" style={{ display: "block", maxWidth: 360 }}>
            Sección
            <div style={{ marginTop: 5, fontWeight: 600 }}>
              <DsSelect value={vista} onChange={(e) => setVista(e.target.value)}>
                {TABS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </DsSelect>
            </div>
          </label>
        </div>
        <div className={vista === "estado" ? undefined : "cx"}>
          {vista === "subir" && <CmjSubirCsvReal />}
          {vista === "estado" && <CmjEstadoActualReal />}
          {vista === "microciclos" && <CmjMicrociclosReal />}
          {vista === "progresion" && <CmjProgresionReal />}
          {vista === "ranking" && <CmjRankingReal />}
        </div>
      </div>
    </PantallaEntrenadorAncha>
  );
}

export function CmjProximamente({ titulo, texto }) {
  return (
    <DsCard style={{ padding: 20, textAlign: "center", color: ds.inkMuted }}>
      <div style={{ fontSize: 13.5, fontWeight: 600, color: ds.inkSecondary, marginBottom: 6 }}>{titulo}</div>
      <div style={{ fontSize: 12.5, lineHeight: 1.5, maxWidth: 420, margin: "0 auto" }}>{texto}</div>
    </DsCard>
  );
}

const CMJ_MICROCICLO_FORM_VACIO = { id: null, numero: "", inicio: "", md2: "", md1: "" };

function CmjMicrociclosReal() {
  const [microciclos, setMicrociclos] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState(CMJ_MICROCICLO_FORM_VACIO);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  // Fecha del partido para rellenar MD-2 / MD+1 sin teclear (por defecto, el
  // próximo día de partido definido en el microciclo tipo del Calendario).
  const { todos: microTipoCmj, loaded: microTipoCmjLoaded } = useMicrociclosTipo();
  const { todos: partidosCmj, loaded: partidosCmjLoaded } = usePartidos();
  const [partidoRef, setPartidoRef] = useState("");
  useEffect(() => {
    if (!microTipoCmjLoaded || !partidosCmjLoaded || partidoRef) return;
    // Primero el próximo partido real del calendario; si no hay, el día de partido semanal.
    const proximo = partidosCmj.map((x) => x.fecha).filter((f) => f >= todayStr()).sort()[0];
    if (proximo) return setPartidoRef(proximo);
    const m = Object.values(microTipoCmj).find((x) => x && x.diaPartido != null);
    if (!m) return;
    const hoyP = todayStr();
    const f = sumarDiasFecha(inicioSemanaCalendario(hoyP), m.diaPartido);
    setPartidoRef(f >= hoyP ? f : sumarDiasFecha(f, 7));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [microTipoCmjLoaded, partidosCmjLoaded]);

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.from("cmj_microciclos").select("*");
    if (!error) setMicrociclos(data || []);
    setLoaded(true);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const ordenados = useMemo(() => cmjOrderedMicroList(microciclos), [microciclos]);
  const actual = useMemo(() => cmjFindCurrentMicroId(ordenados), [ordenados]);
  const isEditing = form.id != null;

  const empezarNuevo = useCallback(() => {
    setForm({ ...CMJ_MICROCICLO_FORM_VACIO, numero: cmjSuggestNextNumero(microciclos) });
  }, [microciclos]);

  // En cuanto se cargan los microciclos por primera vez, se rellena el
  // formulario con el siguiente número sugerido — así el campo nunca
  // aparece vacío sin motivo.
  useEffect(() => {
    if (loaded && form.id == null && form.numero === "") empezarNuevo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  function empezarEdicion(m) {
    setForm({
      id: m.id,
      numero: m.numero || "",
      inicio: m.inicio ? m.inicio.slice(0, 10) : "",
      md2: m.md2 ? m.md2.slice(0, 10) : "",
      md1: m.md1 ? m.md1.slice(0, 10) : "",
    });
  }

  async function guardar() {
    if (!form.numero.trim()) return;
    setGuardando(true);
    setError("");
    const row = {
      id: form.id || genId("cmjmicro"),
      numero: form.numero.trim(),
      inicio: form.inicio || null,
      md2: form.md2 || null,
      md1: form.md1 || null,
    };
    const { error } = await supabase.from("cmj_microciclos").upsert(row, { onConflict: "id" });
    if (error) {
      setError(error.message);
    } else {
      sharedDataCache.delete("cmj_microciclos");
      await cargar();
      empezarNuevo();
    }
    setGuardando(false);
  }

  async function eliminar(id) {
    const { error } = await supabase.from("cmj_microciclos").delete().eq("id", id);
    if (!error) {
      sharedDataCache.delete("cmj_microciclos");
      await cargar();
      if (form.id === id) empezarNuevo();
    }
  }

  if (!loaded) return <LoadingBlock />;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const campoFecha = (clave, etiqueta, color, borrable) => (
    <label className="cx-cl" style={{ color }}>
      <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        {etiqueta}
        {borrable && form[clave] && (
          <span role="button" tabIndex={0} title="Borrar fecha" onClick={() => setForm({ ...form, [clave]: "" })} style={{ cursor: "pointer", color: "var(--muted)", fontSize: 12, lineHeight: 1 }}>✕</span>
        )}
      </span>
      <input type="date" className="cx-inp" value={form[clave]} onChange={(e) => setForm({ ...form, [clave]: e.target.value })} />
    </label>
  );

  return (
    <div>
      <div className="cx-card">
        <h2>{isEditing ? `Editando microciclo Nº ${form.numero || "—"}` : "Nuevo microciclo"}</h2>
        <p>Número y fechas de Inicio / MD-2 / MD+1. Puedes dejar alguna en blanco si esa semana no toca ese test, y programar fechas futuras.</p>
        <div className="cx-rowb" style={{ margin: "12px 0", padding: "12px 0", borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)" }}>
          <label className="cx-cl" style={{ color: "var(--muted)", flex: "0 0 220px", minWidth: 0 }}>
            Día de partido
            <input type="date" className="cx-inp" value={partidoRef} onChange={(e) => setPartidoRef(e.target.value)} />
          </label>
          <button type="button" className="cx-btn" style={{ alignSelf: "flex-end", opacity: partidoRef ? 1 : 0.5 }} disabled={!partidoRef} onClick={() => setForm((f) => ({ ...f, md2: sumarDiasFecha(partidoRef, -2), md1: sumarDiasFecha(partidoRef, 1), inicio: f.inicio || inicioSemanaCalendario(partidoRef) }))}>
            Calcular MD-2 y MD+1
          </button>
        </div>
        <div className="cx-fgrid">
          <label className="cx-cl" style={{ color: "var(--muted)" }}>
            Número
            <input className="cx-inp" placeholder="ej. 12" value={form.numero} onChange={(e) => setForm({ ...form, numero: e.target.value })} />
          </label>
          {campoFecha("inicio", "Inicio", CMJ_COLOR_MOMENTO.inicio, false)}
          {campoFecha("md2", "MD-2", CMJ_COLOR_MOMENTO.md2, true)}
          {campoFecha("md1", "MD+1", CMJ_COLOR_MOMENTO.md1, true)}
        </div>
        <div className="cx-pie2">El día de partido sale de tu microciclo tipo del Calendario. «Inicio» solo se rellena si está vacío (lunes de esa semana).</div>
        {error && <div style={{ marginTop: 10, fontSize: 12, color: "var(--red)" }}>{error}</div>}
        <div className="cx-rowb" style={{ marginTop: 12 }}>
          <button type="button" className="cx-btn cx-pri" style={{ opacity: guardando || !form.numero.trim() ? 0.5 : 1 }} onClick={guardar} disabled={guardando || !form.numero.trim()}>
            {guardando ? "Guardando…" : isEditing ? "Guardar cambios" : "Guardar microciclo"}
          </button>
          {isEditing && (
            <button type="button" className="cx-btn" onClick={empezarNuevo} disabled={guardando}>Cancelar edición</button>
          )}
        </div>
      </div>

      <div className="cx-sec">Microciclos registrados</div>
      {ordenados.length === 0 ? (
        <div className="cx-pie2">Aún no hay ninguno guardado.</div>
      ) : (
        ordenados.map((m) => {
          const ref = cmjMicroRefDate(m);
          const refDate = ref ? new Date(ref + "T00:00:00") : null;
          const esActual = m.id === actual.id;
          const cuando = esActual ? "En curso" : refDate && refDate > today ? "Futuro" : "Pasado";
          const cuandoColor = esActual ? "var(--accent)" : cuando === "Futuro" ? ds.chart2 : "var(--muted)";
          const cuandoBorde = esActual ? "#F0B42988" : cuando === "Futuro" ? `${ds.chart2}88` : "var(--border)";
          return (
            <div key={m.id} className={`cx-mc${esActual ? " cx-cur" : ""}`}>
              <div className="cx-n">Nº{m.numero}</div>
              <div className="cx-fch">
                {[["inicio", "INI"], ["md2", "MD-2"], ["md1", "MD+1"]].map(([k, l]) => (
                  <span key={k}><i style={{ "--c": CMJ_COLOR_MOMENTO[k] }} /><em>{l}</em>{m[k] ? fechaCortaCmj(m[k].slice(0, 10)) : "—"}</span>
                ))}
              </div>
              <div className="cx-cu"><span className="cx-pill" style={{ color: cuandoColor, borderColor: cuandoBorde }}>{cuando}</span></div>
              <div className="cx-ac">
                <a role="button" tabIndex={0} onClick={() => empezarEdicion(m)}>Editar</a>
                <a role="button" tabIndex={0} className="cx-d" onClick={() => eliminar(m.id)}>Eliminar</a>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

// CMJ_UMBRAL_DEFECTO y cmjHoyDe ahora en src/calc/cmj.js — importadas
// arriba.

function CmjAjustesUmbralReal({ umbral, onGuardado }) {
  const [form, setForm] = useState(umbral);
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    setGuardando(true);
    await api.setConfig("cmj_umbral", form);
    setGuardando(false);
    onGuardado(form);
  }

  return (
    <DsCard style={{ padding: 14, marginBottom: 16 }}>
      <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 10 }}>Ajustes del umbral</div>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div>
          <div style={{ fontSize: 11, color: ds.inkMuted, marginBottom: 4 }}>Ámbar general (%)</div>
          <DsInput type="number" min="1" max="40" value={form.ambarPct} onChange={(e) => setForm({ ...form, ambarPct: Number(e.target.value) })} style={{ width: 70 }} />
        </div>
        <div>
          <div style={{ fontSize: 11, color: ds.inkMuted, marginBottom: 4 }}>Rojo general (%)</div>
          <DsInput type="number" min="1" max="60" value={form.rojoPct} onChange={(e) => setForm({ ...form, rojoPct: Number(e.target.value) })} style={{ width: 70 }} />
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" }}>
          <DsToggle on={form.individualizar} onClick={() => setForm({ ...form, individualizar: !form.individualizar })} />
          Individualizar por jugador (con 4+ Inicios de historial)
        </label>
        <div>
          <div style={{ fontSize: 11, color: ds.inkMuted, marginBottom: 4 }}>Usar Inicios desde (cambio de protocolo)</div>
          <DsInput type="date" value={form.protocoloDesde || ""} onChange={(e) => setForm({ ...form, protocoloDesde: e.target.value })} />
        </div>
        <DsButton size="sm" onClick={guardar} disabled={guardando}>{guardando ? "Guardando…" : "Guardar ajustes"}</DsButton>
      </div>
    </DsCard>
  );
}

function CmjEstadoActualReal() {
  const [players, , playersLoaded] = usePlayers();
  const [saltos, setSaltos] = useState([]);
  const [microciclos, setMicrociclos] = useState([]);
  const [umbral, setUmbral] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [filtroEstado, setFiltroEstado] = useState(new Set(["red", "amber", "green", "gray"]));
  const [expandedCards, setExpandedCards] = useState(new Set());
  const [expandedMetrics, setExpandedMetrics] = useState(new Set());
  // Referencia elegida a mano por jugador (jugadorId -> id del test). Solo vale
  // mientras la pantalla está abierta; no se guarda ni cambia las alertas.
  const [refManual, setRefManual] = useState(new Map());
  const [menuRefId, setMenuRefId] = useState(null);
  const [mostrarAjustes, setMostrarAjustes] = useState(false);

  const cargar = useCallback(async () => {
    const [saltosRes, microRes, umbralGuardado] = await Promise.all([
      supabase.from("cmj_saltos").select("*").not("jugador_id", "is", null),
      supabase.from("cmj_microciclos").select("*"),
      api.config("cmj_umbral"),
    ]);
    if (!saltosRes.error) setSaltos((saltosRes.data || []).filter((s) => !s.excluido));
    if (!microRes.error) setMicrociclos(microRes.data || []);
    setUmbral(umbralGuardado || CMJ_UMBRAL_DEFECTO);
    setLoaded(true);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const filasParaMotor = useMemo(
    () =>
      saltos
        .filter((s) => playersById.has(s.jugador_id))
        .map((s) => ({
          jugadorId: s.jugador_id,
          nombre: playersById.get(s.jugador_id).name,
          dateKey: s.fecha,
          date: s.fecha_hora,
          peso: s.peso,
          hp0: s.hp0,
          altura: s.altura,
          fuerza: s.fuerza,
          potencia: s.potencia,
          velocidad: s.velocidad,
          kineticsValid: s.kinetics_valid,
          pesoValid: s.peso_valid,
          hp0Valid: s.hp0_valid,
        })),
    [saltos, playersById]
  );

  function toggleFiltro(s) {
    setFiltroEstado((prev) => {
      const next = new Set(prev);
      next.has(s) ? next.delete(s) : next.add(s);
      return next;
    });
  }
  function toggleCard(id) {
    setExpandedCards((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }
  function toggleMetrica(id) {
    setExpandedMetrics((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  if (!playersLoaded || !loaded || !umbral) return <LoadingBlock />;

  const { players: builtPlayers, microList } = cmjBuildPlayers(filasParaMotor, microciclos, umbral.ambarPct, umbral.rojoPct, umbral.individualizar, umbral.protocoloDesde);
  const current = cmjFindCurrentMicroId(microList);

  const cabecera = (
    <div style={{ marginBottom: 16 }}>
      <button onClick={() => setMostrarAjustes((v) => !v)} style={{ background: "transparent", border: "none", color: ds.inkSecondary, fontSize: 12, cursor: "pointer", padding: 0, marginBottom: mostrarAjustes ? 10 : 0 }}>
        {mostrarAjustes ? "▾ ocultar ajustes del umbral" : "▸ ajustes del umbral"}
      </button>
      {mostrarAjustes && <CmjAjustesUmbralReal umbral={umbral} onGuardado={setUmbral} />}
    </div>
  );

  if (microList.length === 0) {
    return (
      <div>
        {cabecera}
        <CmjProximamente titulo="Sin microciclos definidos" texto="Ve a la pestaña Microciclos y crea al menos uno (Inicio, MD-2, MD+1) para poder ver el estado semanal." />
      </div>
    );
  }
  if (current.id == null) {
    const next = microList[0];
    return (
      <div>
        {cabecera}
        <CmjProximamente
          titulo="El primer microciclo programado aún no ha empezado"
          texto={`Microciclo Nº ${next.numero} · inicio previsto ${next.inicio ? fmtDateShort(next.inicio) : "sin fecha"}. En cuanto se registren tests para esa fecha, aparecerán aquí.`}
        />
      </div>
    );
  }

  const meta = microList.find((m) => m.id === current.id);
  const todayKey = cmjDateKeyFromDate(new Date());
  const todayTag = CMJ_FIELDS.find((f) => meta[f] === todayKey) || null;

  const conHoy = builtPlayers.map((p) => ({ p, hoy: cmjHoyDe(p, todayTag) }));

  const porPosicion = new Map(CMJ_POSICIONES.map((pos) => [pos.key, []]));
  porPosicion.set(null, []);
  conHoy.forEach(({ p, hoy }) => {
    if (!filtroEstado.has(hoy.status)) return;
    const jugador = playersById.get(p.jugadorId);
    const pos = jugador?.posicion || null;
    (porPosicion.has(pos) ? porPosicion.get(pos) : porPosicion.get(null)).push({ p, hoy, jugador });
  });
  const totalFiltrados = [...porPosicion.values()].reduce((s, l) => s + l.length, 0);

  return (
    <div>
      {cabecera}
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontSize: 13, color: ds.inkSecondary, marginBottom: 8 }}>
          Microciclo Nº {meta.numero} · inicio {meta.inicio ? fmtDateShort(meta.inicio) : "—"} · {todayTag ? `hoy: ${CMJ_TAG_META[todayTag]?.label || "Inicio microciclo"}` : "hoy no hay test programado"}
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", background: ds.surface, border: `1px solid ${ds.border}`, borderRadius: 14, padding: "10px 12px", marginBottom: 10 }}>
          <span style={{ width: 8, alignSelf: "stretch", borderRadius: 4, background: ds.accent, flexShrink: 0 }} />
          <div style={{ flex: 1, fontSize: 13, color: ds.ink }}>
            <b>Comparación automática.</b> MD-2 y MD+1 se comparan con el Inicio de su mismo microciclo. El Inicio, con el Inicio anterior.
            <div style={{ fontSize: 12, color: ds.inkSecondary, marginTop: 2 }}>Puedes cambiar la referencia de cada tarjeta. Los avisos de otras pantallas siguen usando la regla automática.</div>
          </div>
          {refManual.size > 0 && (
            <button type="button" onClick={() => { setRefManual(new Map()); setMenuRefId(null); }} style={{ background: "none", border: `1px solid ${ds.border}`, borderRadius: dsR.md, color: ds.inkSecondary, fontSize: 12, fontWeight: 600, height: 30, padding: "0 10px", whiteSpace: "nowrap", cursor: "pointer" }}>
              Volver a automático ({refManual.size})
            </button>
          )}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {["red", "amber", "green", "gray"].map((s) => {
            const activo = filtroEstado.has(s);
            const meta2 = CMJ_STATUS_META[s];
            return (
              <button
                key={s}
                onClick={() => toggleFiltro(s)}
                style={{
                  fontSize: 12,
                  padding: "6px 11px",
                  borderRadius: dsR.md,
                  border: `1px solid ${activo ? meta2.color : ds.border}`,
                  background: activo ? meta2.bg : "transparent",
                  color: activo ? meta2.color : ds.inkMuted,
                  cursor: "pointer",
                  fontWeight: 600,
                }}
              >
                {meta2.label}
              </button>
            );
          })}
        </div>
      </div>

      {totalFiltrados === 0 && <div style={{ fontSize: 12.5, color: ds.inkMuted }}>Ningún jugador coincide con el filtro seleccionado.</div>}

      {[...CMJ_POSICIONES.map((p) => p.key), null].map((posKey) => {
        const lista = porPosicion.get(posKey) || [];
        if (lista.length === 0) return null;
        const label = posKey ? cmjPosicionLabel(posKey) : "Sin posición";
        return (
          <div key={posKey ?? "sin"} style={{ marginBottom: 20 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 10, paddingBottom: 6, borderBottom: `1px solid ${ds.borderSoft}` }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: ds.inkSecondary, textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</span>
              <span style={{ fontSize: 11, color: ds.inkMuted, fontFamily: dsF.mono }}>{lista.length}</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
              {lista
                .sort((a, b) => a.jugador.name.localeCompare(b.jugador.name))
                .map(({ p, hoy: hoyAuto }) => {
                  const cardId = p.jugadorId;
                  const cardOpen = expandedCards.has(cardId);
                  const refAutoId = hoyAuto.ref && hoyAuto.ref.base.fecha ? `${hoyAuto.ref.base.fecha}|${hoyAuto.ref.base.tag}` : null;
                  const testsJugador = menuRefId === cardId || refManual.has(cardId) ? cmjTestsDelJugador(p) : [];
                  const manualId = refManual.get(cardId);
                  const manualTest = manualId && manualId !== refAutoId ? testsJugador.find((x) => x.id === manualId) : null;
                  const res = manualTest && hoyAuto.testActual ? cmjComparacionManual(p, hoyAuto.testActual, manualTest.row) : null;
                  const hoy = res
                    ? { ...hoyAuto, status: res.status, rows: res.rows, nivel: null, motivo: null, ref: { ...hoyAuto.ref, base: { tag: manualTest.tag, numero: manualTest.numero, fecha: manualTest.fecha } } }
                    : hoyAuto;
                  const esManual = !!res;
                  const statusMeta = CMJ_STATUS_META[hoy.status];
                  const nombreTag = { inicio: "Inicio", md2: "MD-2", md1: "MD+1" };
                  const etiquetaTest = (x) => `${nombreTag[x.tag] || ""}${x.numero != null ? ` Nº${x.numero}` : ""}`;
                  const idActual = hoyAuto.testActual ? cmjTestId(hoyAuto.testActual) : null;
                  const otros = testsJugador.filter((x) => x.id !== refAutoId && x.id !== idActual);
                  const columnas = "minmax(0,1fr) 72px 72px 56px";
                  const fechaCorta = (f) => { if (!f) return "—"; const d = new Date(`${f}T00:00:00`); const base = d.toLocaleDateString("es-ES", { day: "numeric", month: "short" }).replace(".", ""); return d.getFullYear() === new Date().getFullYear() ? base : `${base} ${String(d.getFullYear()).slice(2)}`; };
                  const abreviar = (l) => l.replace("Potencia relativa", "Potencia rel.").replace("Fuerza relativa", "Fuerza rel.");
                  const elegir = (id) => {
                    setRefManual((prev) => { const n = new Map(prev); if (id) n.set(cardId, id); else n.delete(cardId); return n; });
                    setMenuRefId(null);
                  };
                  const botonMenu = (key, etiqueta, fecha, activo, onClick) => (
                    <button key={key} type="button" role="menuitem" onClick={onClick} style={{ display: "flex", justifyContent: "space-between", gap: 10, width: "100%", textAlign: "left", background: "none", border: 0, borderRadius: 8, padding: "8px 10px", color: activo ? ds.accent : ds.ink, fontSize: 12.5, fontWeight: 500, cursor: "pointer" }}>
                      <span>{etiqueta}</span>
                      <span style={{ color: ds.inkMuted, fontFamily: dsF.mono, fontSize: 11 }}>{fecha}</span>
                    </button>
                  );
                  const rotuloMenu = (txt) => <div style={{ fontFamily: dsF.mono, fontSize: 9.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: ds.inkMuted, padding: "8px 10px 2px" }}>{txt}</div>;
                  const casilla = { display: "block", borderRadius: 9, padding: "3px 4px", textAlign: "center", lineHeight: 1.2, background: "rgba(0,0,0,0.17)" };
                  const cabCol = (tag, fecha) => (
                    <>
                      <span style={{ display: "block", fontFamily: dsF.mono, fontSize: 9.5, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: CMJ_TAG_META[tag]?.color, whiteSpace: "nowrap" }}>{nombreTag[tag]}</span>
                      <span style={{ display: "block", fontFamily: dsF.mono, fontSize: 10, color: ds.inkMuted, whiteSpace: "nowrap" }}>{fechaCorta(fecha)}</span>
                    </>
                  );
                  return (
                    <DsCard
                      key={cardId}
                      style={{
                        padding: "11px 13px",
                        gap: 6,
                        background: hoy.status !== "gray" ? `linear-gradient(180deg, ${statusMeta.color}18 0%, ${ds.surface} 65%)` : undefined,
                        borderColor: hoy.status !== "gray" ? statusMeta.color + "55" : ds.borderSoft,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: ds.ink }}>{p.nombre}</span>
                        {esManual && <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase", color: ds.accent, border: `1px solid ${ds.accent}`, borderRadius: 5, padding: "0 4px" }}>Manual</span>}
                        {hoy.nivel && <span style={{ fontSize: 10.5, color: ds.inkMuted }}>|</span>}
                        {hoy.nivel && <span style={{ fontSize: 10.5, fontWeight: 700, color: statusMeta.color, textTransform: "uppercase" }}>{hoy.nivel}</span>}
                        {hoy.m?.divergente && !esManual && <span title="Divergencia: la altura no muestra fatiga, pero potencia y/o fuerza sí caen." style={{ color: ds.warning, fontSize: 12 }}>⚠</span>}
                        <span style={{ marginLeft: "auto", fontSize: 10, fontWeight: 700, color: statusMeta.color, textTransform: "uppercase", letterSpacing: "0.03em" }}>{statusMeta.label}</span>
                      </div>

                      {hoy.rows.length > 0 ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 2, position: "relative" }}>
                          {hoy.ref && (
                            <div style={{ display: "grid", gridTemplateColumns: columnas, gap: 6, alignItems: "stretch", paddingBottom: 6 }}>
                              <span />
                              <button type="button" onClick={() => setMenuRefId(menuRefId === cardId ? null : cardId)} aria-label="Cambiar el test de referencia" aria-expanded={menuRefId === cardId} style={{ ...casilla, position: "relative", border: `1px dashed ${ds.border}`, cursor: "pointer", color: "inherit" }}>
                                {cabCol(hoy.ref.base.tag, hoy.ref.base.fecha)}
                                <span aria-hidden="true" style={{ position: "absolute", right: 4, top: 2, fontSize: 8, color: ds.inkMuted }}>▾</span>
                              </button>
                              <span style={{ ...casilla, border: `1px solid ${ds.border}` }}>{cabCol(hoy.ref.actual.tag, hoy.ref.actual.fecha)}</span>
                              <span style={{ alignSelf: "center", textAlign: "center", fontFamily: dsF.mono, fontSize: 9.5, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: ds.inkMuted }}>Dif.</span>
                            </div>
                          )}
                          {menuRefId === cardId && hoy.ref && (
                            <>
                              <div onClick={() => setMenuRefId(null)} style={{ position: "fixed", inset: 0, zIndex: 19 }} />
                              <div role="menu" style={{ position: "absolute", right: 0, top: 42, zIndex: 20, background: ds.surfaceRaised, border: `1px solid ${ds.border}`, borderRadius: 10, padding: 4, minWidth: 230, maxHeight: 280, overflowY: "auto", boxShadow: dsSh.elevation3 }}>
                                {refAutoId && (
                                  <>
                                    {rotuloMenu("Automático")}
                                    {botonMenu("auto", etiquetaTest(hoyAuto.ref.base), `${fechaCorta(hoyAuto.ref.base.fecha)} · por defecto`, !esManual, () => elegir(null))}
                                  </>
                                )}
                                {otros.length > 0 && rotuloMenu("Otro test de este jugador")}
                                {otros.map((x) => botonMenu(x.id, etiquetaTest(x), fechaCorta(x.fecha), esManual && manualId === x.id, () => elegir(x.id)))}
                              </div>
                            </>
                          )}
                          {hoy.rows.map((row) => {
                            const mkey = `${cardId}::${row.key}`;
                            const mOpen = expandedMetrics.has(mkey);
                            const rowMeta = CMJ_STATUS_META[row.status];
                            return (
                              <div key={row.key}>
                                <div onClick={() => toggleMetrica(mkey)} style={{ display: "grid", gridTemplateColumns: columnas, gap: 6, alignItems: "baseline", fontSize: 11.5, cursor: "pointer", padding: "1px 0" }}>
                                  <span title={row.label} style={{ color: ds.inkSecondary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>› {abreviar(row.label)}</span>
                                  <span style={{ color: ds.inkMuted, fontFamily: dsF.mono, fontSize: 11, textAlign: "center" }}>{cmjFmt(row.base, row.decimales ?? 1)}</span>
                                  <span style={{ color: ds.ink, fontFamily: dsF.mono, fontSize: 11, textAlign: "center" }}>{cmjFmt(row.actual, row.decimales ?? 1)}</span>
                                  <span style={{ color: rowMeta.color, fontWeight: 700, fontFamily: dsF.mono, textAlign: "center" }}>{cmjSigned(row.delta)}</span>
                                </div>
                                {mOpen && <div style={{ fontSize: 11, color: ds.inkMuted, lineHeight: 1.5, padding: "2px 0 4px 12px" }}>{row.explicacion}</div>}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div style={{ fontSize: 11.5, color: ds.inkMuted }}>Sin valores todavía</div>
                      )}

                      {hoy.motivo && (
                        <>
                          <div onClick={() => toggleCard(cardId)} style={{ fontSize: 11, color: ds.inkMuted, cursor: "pointer" }}>
                            {cardOpen ? "▾ ocultar recomendación" : "› ver recomendación"}
                          </div>
                          {cardOpen && <div style={{ fontSize: 11.5, lineHeight: 1.5, color: ds.inkSecondary }}>{hoy.motivo}</div>}
                        </>
                      )}
                    </DsCard>
                  );
                })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Ranking histórico: la mejor marca de cada jugador en la variable y el
// periodo elegidos (histórico completo, un microciclo concreto o un rango
// de fechas), filtrable por momento del test (Inicio/MD-2/MD+1/sin
// etiqueta) y por posición — igual que en el panel independiente. Los
// umbrales de alerta no influyen aquí (el ranking no evalúa fatiga, solo
// compara marcas), así que se usa cmjBuildPlayers con el umbral por
// defecto solo para reutilizar el mismo agrupado por jugador y microciclo.
function CmjRankingReal() {
  const [players, , playersLoaded] = usePlayers();
  const [saltos, setSaltos] = useState([]);
  const [microciclos, setMicrociclos] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [metricKey, setMetricKey] = useState("altura");
  const [periodo, setPeriodo] = useState("historico"); // 'historico' | 'microciclo' | 'rango'
  const [microSel, setMicroSel] = useState(null);
  const [rango, setRango] = useState({ start: "", end: "" });
  const [filtroTags, setFiltroTags] = useState(() => new Set(["inicio", "md2", "md1", "sin"]));
  const [filtroPosicion, setFiltroPosicion] = useState(() => new Set([...CMJ_POSICIONES.map((p) => p.key), "sin"]));

  const cargar = useCallback(async () => {
    const [saltosRes, microRes] = await Promise.all([
      supabase.from("cmj_saltos").select("*").not("jugador_id", "is", null),
      supabase.from("cmj_microciclos").select("*"),
    ]);
    if (!saltosRes.error) setSaltos((saltosRes.data || []).filter((s) => !s.excluido));
    if (!microRes.error) setMicrociclos(microRes.data || []);
    setLoaded(true);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const filasParaMotor = useMemo(
    () =>
      saltos
        .filter((s) => playersById.has(s.jugador_id))
        .map((s) => ({
          jugadorId: s.jugador_id,
          nombre: playersById.get(s.jugador_id).name,
          dateKey: s.fecha,
          date: s.fecha_hora,
          peso: s.peso,
          hp0: s.hp0,
          altura: s.altura,
          fuerza: s.fuerza,
          potencia: s.potencia,
          velocidad: s.velocidad,
          kineticsValid: s.kinetics_valid,
          pesoValid: s.peso_valid,
          hp0Valid: s.hp0_valid,
        })),
    [saltos, playersById]
  );

  function toggleTag(k) {
    setFiltroTags((prev) => {
      const next = new Set(prev);
      next.has(k) ? next.delete(k) : next.add(k);
      return next;
    });
  }
  function toggleFiltroPosicion(k) {
    setFiltroPosicion((prev) => {
      const next = new Set(prev);
      next.has(k) ? next.delete(k) : next.add(k);
      return next;
    });
  }

  if (!playersLoaded || !loaded) return <LoadingBlock />;

  const { players: builtPlayers, microList } = cmjBuildPlayers(
    filasParaMotor,
    microciclos,
    CMJ_UMBRAL_DEFECTO.ambarPct,
    CMJ_UMBRAL_DEFECTO.rojoPct,
    CMJ_UMBRAL_DEFECTO.individualizar,
    CMJ_UMBRAL_DEFECTO.protocoloDesde
  );

  const microSelActivo = microSel ?? (microList.length ? microList[microList.length - 1].id : null);
  const metric = CMJ_METRICS[metricKey];

  const candidatosDe = (p) => {
    if (periodo === "microciclo") {
      const m = p.microResults.get(microSelActivo);
      if (!m) return [];
      return CMJ_FIELDS.filter((k) => m[k] && filtroTags.has(k)).map((k) => m[k]);
    }
    const dentroDeRango = (r) => {
      if (periodo !== "rango" || !rango.start || !rango.end) return periodo !== "rango";
      const t = new Date(r.date).getTime();
      return t >= new Date(rango.start).getTime() && t <= new Date(rango.end + "T23:59:59").getTime();
    };
    return p.sorted.filter((r) => filtroTags.has(r.tag || "sin") && dentroDeRango(r));
  };

  const filaDe = (p) => {
    const candidatos = candidatosDe(p).map((r) => ({ r, v: metric.get(r) })).filter((c) => c.v != null);
    if (candidatos.length === 0) return null;
    const mejor = candidatos.reduce((a, b) => (b.v > a.v ? b : a));
    return { player: p, valor: mejor.v, fecha: mejor.r.date, tag: mejor.r.tag };
  };

  const posicionDe = (p) => playersById.get(p.jugadorId)?.posicion || "sin";

  const filas = builtPlayers
    .filter((p) => filtroPosicion.has(posicionDe(p)))
    .map(filaDe)
    .filter(Boolean)
    .sort((a, b) => b.valor - a.valor);

  const sinDatos = builtPlayers.filter((p) => filtroPosicion.has(posicionDe(p)) && !filaDe(p));

  const esReciente = (fecha) => (Date.now() - new Date(fecha).getTime()) / 86400000 <= 14;
  const abreviar = (l) => l.replace("Potencia relativa", "Potencia rel.").replace("Fuerza relativa", "Fuerza rel.");

  const opcionesMomento = [
    { key: "inicio", label: "Inicio" },
    { key: "md2", label: "MD-2" },
    { key: "md1", label: "MD+1" },
    { key: "sin", label: "Sin etiqueta" },
  ];
  const opcionesPosicion = [...CMJ_POSICIONES.map((p) => ({ key: p.key, label: p.label })), { key: "sin", label: "Sin posición" }];
  const alternar = (set, setSet, todas) => () => setSet(set.size === todas.length ? new Set() : new Set(todas.map((o) => o.key)));
  const colorVar = CMJ_COLOR_VARIABLE[metricKey];

  return (
    <div>
      <div className="cx-card" style={{ marginBottom: 12 }}>
        <div className="cx-g3" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))" }}>
          <div>
            <div className="cx-cap">Variable</div>
            <DsSelect value={metricKey} onChange={(e) => setMetricKey(e.target.value)}>
              {CMJ_METRIC_LIST.map((m) => <option key={m.key} value={m.key}>{abreviar(m.label)} ({m.unit})</option>)}
            </DsSelect>
          </div>
          <div>
            <div className="cx-cap">Periodo</div>
            <DsSelect value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
              <option value="historico">Histórico completo</option>
              <option value="microciclo">Microciclo concreto</option>
              <option value="rango">Rango de fechas</option>
            </DsSelect>
          </div>
          {periodo === "microciclo" && (
            <div>
              <div className="cx-cap">Microciclo</div>
              {microList.length > 0 ? (
                <DsSelect value={microSelActivo || ""} onChange={(e) => setMicroSel(e.target.value)}>
                  {microList.map((m) => <option key={m.id} value={m.id}>Nº {m.numero}</option>)}
                </DsSelect>
              ) : (
                <div style={{ fontSize: 12, color: "var(--muted)" }}>Todavía no hay ningún microciclo registrado.</div>
              )}
            </div>
          )}
          {periodo === "rango" && (
            <>
              <div><div className="cx-cap">Desde</div><input className="cx-inp" type="date" value={rango.start} onChange={(e) => setRango({ ...rango, start: e.target.value })} /></div>
              <div><div className="cx-cap">Hasta</div><input className="cx-inp" type="date" value={rango.end} onChange={(e) => setRango({ ...rango, end: e.target.value })} /></div>
            </>
          )}
          <div>
            <div className="cx-cap">Momento</div>
            <CmjMultiSelect opciones={opcionesMomento} valor={filtroTags} onToggle={toggleTag} onTodos={alternar(filtroTags, setFiltroTags, opcionesMomento)} colores={CMJ_COLOR_MOMENTO} />
          </div>
          <div>
            <div className="cx-cap">Posición</div>
            <CmjMultiSelect opciones={opcionesPosicion} valor={filtroPosicion} onToggle={toggleFiltroPosicion} onTodos={alternar(filtroPosicion, setFiltroPosicion, opcionesPosicion)} />
          </div>
        </div>
      </div>

      {filas.length === 0 ? (
        <div className="cx-card" style={{ textAlign: "center", color: "var(--muted)" }}>Sin datos para este filtro. Prueba a ampliar el momento, la posición o el periodo.</div>
      ) : (
        <>
          <div className="cx-rkh"><span>Nº</span><span>Jugador</span><span>{abreviar(metric.label)}</span><span className="cx-c4">Fecha</span><span className="cx-c5">Momento</span></div>
          {filas.map((f, i) => {
            const jugador = playersById.get(f.player.jugadorId);
            const posLabel = jugador?.posicion ? cmjPosicionLabel(jugador.posicion) : "—";
            const tagColor = CMJ_COLOR_MOMENTO[f.tag || "sin"];
            return (
              <div key={f.player.jugadorId} className={`cx-rk${i < 3 ? ` cx-p${i + 1}` : ""}`}>
                <div className="cx-pos">{i + 1}</div>
                <div style={{ minWidth: 0 }}><div className="cx-nom">{f.player.nombre}</div><div className="cx-n2">{posLabel}</div></div>
                <div className="cx-val" style={{ color: colorVar }}>{cmjFmt(f.valor, metric.decimals)} <small>{metric.unit}</small></div>
                <div className="cx-fe cx-c4">{fechaCortaCmj(f.fecha)}{esReciente(f.fecha) && <span className="cx-rec">▲ reciente</span>}</div>
                <div className="cx-c5">{f.tag ? <span className="cx-pill" style={{ color: tagColor, borderColor: `${tagColor}66` }}>{CMJ_TAG_META[f.tag].label === "Inicio microciclo" ? "Inicio" : CMJ_TAG_META[f.tag].label}</span> : "—"}</div>
              </div>
            );
          })}
        </>
      )}

      <div className="cx-pie2">
        Mejor valor de cada jugador en la variable y el periodo elegidos. Podio resaltado; "▲ reciente" = marca de los últimos 14 días.
        {sinDatos.length > 0 && <><br />Sin marca en este filtro: {sinDatos.map((p) => p.nombre).join(", ")}.</>}
      </div>
    </div>
  );
}

function CmjSubirCsvReal() {
  const [players, , playersLoaded] = usePlayers();
  const [alias, aliasLoaded, recargarAlias] = useCmjAlias();
  const [parsed, setParsed] = useState(null); // { rows, issues }
  const [vinculos, setVinculos] = useState(new Map()); // nombreCsv -> jugadorId | "ignorar" | null
  const [origenVinculo, setOrigenVinculo] = useState(new Map()); // nombreCsv -> "alias" | "nombre" | "manual" | null
  const [guardando, setGuardando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [errorGuardado, setErrorGuardado] = useState("");
  const [nombreArchivo, setNombreArchivo] = useState("");
  const fileInputRef = useRef(null);

  const jugadoresPorNombreNorm = useMemo(() => {
    const m = new Map();
    players.forEach((p) => m.set(cmjNormalizarNombre(p.name), p.id));
    return m;
  }, [players]);

  function resolverAutomatico(nombreCsv) {
    const norm = cmjNormalizarNombre(nombreCsv);
    const porAlias = alias.get(norm);
    if (porAlias) return { jugadorId: porAlias.jugadorId, origen: "alias" };
    const porNombre = jugadoresPorNombreNorm.get(norm);
    if (porNombre) return { jugadorId: porNombre, origen: "nombre" };
    return { jugadorId: null, origen: null };
  }

  function limpiarSeleccion() {
    setParsed(null);
    setNombreArchivo("");
    setVinculos(new Map());
    setOrigenVinculo(new Map());
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    setNombreArchivo(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const { rows, issues } = cmjParseCSV(ev.target.result);
      const nuevosVinculos = new Map();
      const nuevosOrigenes = new Map();
      [...new Set(rows.map((r) => r.nombreCsv))].forEach((n) => {
        const { jugadorId, origen } = resolverAutomatico(n);
        nuevosVinculos.set(n, jugadorId);
        nuevosOrigenes.set(n, origen);
      });
      setParsed({ rows, issues });
      setVinculos(nuevosVinculos);
      setOrigenVinculo(nuevosOrigenes);
      setResultado(null);
      setErrorGuardado("");
    };
    reader.readAsText(file, "utf-8");
  }

  const nombresUnicos = useMemo(() => (parsed ? [...new Set(parsed.rows.map((r) => r.nombreCsv))] : []), [parsed]);
  const pendientes = nombresUnicos.filter((n) => vinculos.get(n) == null).length;

  async function confirmarGuardado() {
    if (!parsed) return;
    setGuardando(true);
    setErrorGuardado("");
    try {
      // 1) Guardar como alias los vínculos que ha elegido David a mano ahora
      // mismo (no los que ya venían de un alias guardado antes) — así la
      // próxima vez que aparezca este mismo nombre en un CSV, se vincula solo.
      const aliasNuevos = nombresUnicos
        .filter((n) => {
          const v = vinculos.get(n);
          return v && v !== "ignorar" && origenVinculo.get(n) === "manual";
        })
        .map((n) => ({ nombre_normalizado: cmjNormalizarNombre(n), jugador_id: vinculos.get(n), nombre_original: n }));

      if (aliasNuevos.length) {
        const { error } = await supabase.from("cmj_alias_nombre").upsert(aliasNuevos, { onConflict: "nombre_normalizado" });
        if (error) throw new Error(error.message);
      }

      // 2) Guardar los saltos — solo de los nombres vinculados a un jugador
      // real. Los "ignorados" y los que siguen sin vincular no se guardan:
      // así nunca se crea un jugador fantasma por un nombre que no coincide.
      const filas = parsed.rows
        .filter((r) => {
          const v = vinculos.get(r.nombreCsv);
          return v && v !== "ignorar";
        })
        .map((r) => ({
          id: genId("cmjsalto"),
          jugador_id: vinculos.get(r.nombreCsv),
          nombre_csv: r.nombreCsv,
          equipo: r.equipo || null,
          fecha: r.dateKey,
          fecha_hora: r.date,
          peso: r.peso,
          hp0: r.hp0,
          altura: r.altura,
          fuerza: r.fuerza,
          potencia: r.potencia,
          velocidad: r.velocidad,
          kinetics_valid: r.kineticsValid,
          peso_valid: r.pesoValid,
          hp0_valid: r.hp0Valid,
          n_saltos: r.nSaltos,
        }));

      if (filas.length) {
        const { error } = await supabase.from("cmj_saltos").upsert(filas, { onConflict: "nombre_csv,fecha" });
        if (error) throw new Error(error.message);
      }

      const ignorados = nombresUnicos.filter((n) => vinculos.get(n) === "ignorar").length;
      const pendientesFinal = nombresUnicos.filter((n) => vinculos.get(n) == null).length;
      setResultado({
        guardados: filas.length,
        jugadoresGuardados: nombresUnicos.length - ignorados - pendientesFinal,
        ignorados,
        pendientes: pendientesFinal,
      });
      if (aliasNuevos.length) recargarAlias();
      limpiarSeleccion();
    } catch (err) {
      setErrorGuardado(err.message || "No se pudo guardar. Comprueba tu conexión e inténtalo de nuevo.");
    }
    setGuardando(false);
  }

  return (
    <div>
      <div className="cx-card">
        <h2>Subir CSV de My Jump Lab</h2>
        <p>Sube el archivo exportado. Después vincula cada nombre del CSV con un jugador de tu plantilla; la vinculación se recuerda para los siguientes archivos.</p>
        <input ref={fileInputRef} type="file" accept=".csv,text/csv" onChange={handleFile} style={{ display: "none" }} id="cmj-csv-input" />
        <div className="cx-rowb" style={{ marginTop: 12 }}>
          <label htmlFor="cmj-csv-input" className="cx-btn" style={{ display: "inline-flex", alignItems: "center", cursor: "pointer" }}>Elegir archivo CSV…</label>
          {nombreArchivo && <span style={{ fontSize: 12, color: "var(--ink2)" }}>{nombreArchivo}</span>}
        </div>
        <div className="cx-pie2">Cada exportación se trata como tu historial completo hasta la fecha: puedes subir el mismo archivo varias veces y no se duplica (se actualiza el test de ese jugador y ese día).</div>
      </div>

      {!playersLoaded || !aliasLoaded ? (
        parsed && <LoadingBlock />
      ) : parsed ? (
        <div>
          <div className="cx-sec">Jugadores del archivo · {nombresUnicos.length} nombre{nombresUnicos.length === 1 ? "" : "s"} · {parsed.rows.length} test{parsed.rows.length === 1 ? "" : "s"}</div>
          {(parsed.issues.dupCount > 0 || parsed.issues.hp0Suspect > 0) && (
            <div className="cx-pie2" style={{ marginTop: 0, marginBottom: 8 }}>
              {parsed.issues.dupCount > 0 && `${parsed.issues.dupCount} fila(s) duplicada(s) ignoradas. `}
              {parsed.issues.hp0Suspect > 0 && `${parsed.issues.hp0Suspect} test(s) sin calibración válida: fuerza y potencia no se calcularán para esos.`}
            </div>
          )}

          {nombresUnicos.map((nombreCsv) => {
            const v = vinculos.get(nombreCsv);
            const origen = origenVinculo.get(nombreCsv);
            const nTests = parsed.rows.filter((r) => r.nombreCsv === nombreCsv).length;
            const vinculado = v && v !== "ignorar";
            return (
              <div key={nombreCsv} className={`cx-csv${v == null ? " cx-nv" : ""}`}>
                <div>
                  <div className="cx-nom">{nombreCsv}</div>
                  <div className="cx-st">
                    {nTests} test{nTests === 1 ? "" : "s"} · {vinculado
                      ? <span className="cx-ok">{origen === "alias" ? "vinculado (alias)" : origen === "nombre" ? "vinculado por nombre" : "vinculado"}</span>
                      : v === "ignorar"
                        ? <span style={{ color: "var(--muted)" }}>se ignora</span>
                        : <span className="cx-bad">sin vincular</span>}
                  </div>
                </div>
                <DsSelect
                  value={vinculado ? v : v === "ignorar" ? "ignorar" : ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    setVinculos((prev) => new Map(prev).set(nombreCsv, val === "" ? null : val));
                    setOrigenVinculo((prev) => new Map(prev).set(nombreCsv, val === "" || val === "ignorar" ? null : "manual"));
                  }}
                >
                  <option value="">Elegir jugador…</option>
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                  <option value="ignorar">No es mi jugador (ignorar)</option>
                </DsSelect>
              </div>
            );
          })}

          {pendientes > 0 && (
            <div className="cx-aten" style={{ marginTop: 6 }}>
              <b>Atención</b>
              <span>{pendientes} nombre{pendientes === 1 ? "" : "s"} sin vincular: sus tests no se guardarán.</span>
            </div>
          )}

          {errorGuardado && <div style={{ marginTop: 12, fontSize: 12.5, color: "var(--red)" }}>{errorGuardado}</div>}

          <div className="cx-barra">
            <button type="button" className="cx-btn" onClick={limpiarSeleccion} disabled={guardando}>Cancelar</button>
            <button type="button" className="cx-btn cx-pri" style={{ opacity: guardando ? 0.5 : 1 }} onClick={confirmarGuardado} disabled={guardando}>{guardando ? "Guardando…" : "Guardar en Control de fatiga"}</button>
          </div>
        </div>
      ) : null}

      {resultado && (
        <div className="cx-aten cx-ok" style={{ marginTop: 6 }}>
          <b>Guardado</b>
          <span>
            {resultado.guardados} test{resultado.guardados === 1 ? "" : "s"} de {resultado.jugadoresGuardados} jugador{resultado.jugadoresGuardados === 1 ? "" : "es"}.
            {resultado.ignorados > 0 && ` ${resultado.ignorados} jugador(es) ignorados.`}
            {resultado.pendientes > 0 && ` ${resultado.pendientes} quedaron sin vincular (no se guardaron sus tests): vuelve a subir el mismo CSV cuando quieras resolverlo.`}
          </span>
        </div>
      )}
    </div>
  );
}
