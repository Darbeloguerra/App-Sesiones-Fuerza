import { useState, useEffect, useCallback, useMemo } from "react";
import { DsSelect } from "../core/designSystem.jsx";
import { LoadingBlock } from "../core/components.jsx";
import { api, supabase } from "../core/backend.js";
import { usePlayers } from "../core/hooks.js";
import {
  CMJ_PROG_MIN_INICIOS,
  CMJ_UMBRAL_DEFECTO,
  cmjBuildPlayers,
  cmjPosicionLabel,
  cmjProgJugador,
  cmjProgPerfil,
} from "../calc/cmj.js";

// Pantalla "Progresión" del módulo Salto CMJ. Réplica del boceto: misma
// estructura, mismas medidas y mismos colores. Solo se usan los tests de
// Inicio (siempre el mismo momento de la semana).

const NOMV = ["Altura", "Potencia rel.", "Fuerza rel.", "Velocidad"];
const UN = ["cm", "W/kg", "N/kg", "m/s"];
const DEC = [1, 1, 1, 2];
const C3 = { m: "#3FBF6F", e: "#8CA0BC", b: "#F0605C", n: "#8CA0BC" };
const COL = { m: "var(--grn)", e: "var(--ink2)", b: "var(--red)", n: "var(--muted)" };
const ETQ = { m: "Mejora", e: "Estable", b: "Baja", n: "Pocos datos" };

const sg = (x) => (x > 0 ? "+" : "") + x.toFixed(1).replace(".", ",") + "%";

function fechaCorta(f) {
  if (!f) return "";
  return new Date(`${f}T00:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" }).replace(".", "").replace("sept", "sep");
}

// Adaptador: la serie que calcula cmj.js con los nombres que usa el dibujo.
const adaptar = (z, k) => ({
  a: z.valores, f: z.fechas, bs: z.base, last: z.ultimo, prev: z.previo, d: z.d, rz: z.ruido, est: z.estado,
  general: !z.personalizado, v: k, mejor: z.mejor, vsAnt: z.vsAnterior,
});

function Spark({ x, w = 100, h = 44 }) {
  const a = x.a, bs = x.bs, M = 10;
  const X = (i) => 2 + (i * (w - 4)) / Math.max(a.length - 1, 1);
  const Y = (p) => h / 2 - (Math.max(-M, Math.min(M, p)) / M) * (h / 2 - 3);
  const c = C3[x.est];
  const P = a.map((y) => ((y - bs) / bs) * 100);
  return (
    <svg width={w} height={h}>
      <rect x="2" y={Y(x.rz)} width={w - 4} height={Y(-x.rz) - Y(x.rz)} rx="2" fill="#5B9DF028" />
      <line x1="2" x2={w - 2} y1={Y(0)} y2={Y(0)} stroke="#5A7291" strokeWidth="1" />
      <polyline fill="none" stroke={c} strokeWidth="1.8" strokeLinejoin="round" points={P.map((p, i) => `${X(i)},${Y(p)}`).join(" ")} />
      <circle cx={X(a.length - 1)} cy={Y(P[P.length - 1])} r="2.8" fill={c} />
    </svg>
  );
}

function Grande({ x, w = 560, h = 170, compacto = false }) {
  const a = x.a;
  const pad = compacto ? 26 : 30;
  const top = x.bs * (1 + x.rz / 100), bot = x.bs * (1 - x.rz / 100);
  const mn0 = Math.min(...a, bot), mx0 = Math.max(...a, top);
  const mn = mn0 - (mx0 - mn0) * 0.1, mx = mx0 + (mx0 - mn0) * 0.1;
  const X = (i) => pad + (i * (w - pad - 34)) / Math.max(a.length - 1, 1);
  const Y = (y) => h - 20 - ((y - mn) / (mx - mn)) * (h - 32);
  const c = C3[x.est], d = DEC[x.v];
  const n = a.length;
  // Con muchos Inicios no caben todas las fechas ni todos los valores: se
  // muestran cada pocos puntos (siempre el último).
  const paso = n <= 8 ? 1 : Math.ceil(n / 7);
  const verFecha = (i) => (n - 1 - i) % paso === 0;
  const verValor = (i) => (compacto || n > 8 ? i === n - 1 : true);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%">
      <rect x={pad} y={Y(top)} width={w - pad - 34} height={Y(bot) - Y(top)} fill="#5B9DF033" />
      <line x1={pad} x2={w - 34} y1={Y(x.bs)} y2={Y(x.bs)} stroke="#8CA0BC" strokeDasharray="4 4" />
      <polyline fill="none" stroke={c} strokeWidth="2.2" points={a.map((y, i) => `${X(i)},${Y(y)}`).join(" ")} />
      {a.map((y, i) => (
        <g key={i}>
          <circle cx={X(i)} cy={Y(y)} r="3.2" fill={c} />
          {verValor(i) && (
            <text x={X(i)} y={Y(y) - 8} fill="#F3F6FA" fontSize="10" textAnchor="middle" fontFamily="IBM Plex Mono">{y.toFixed(d)}</text>
          )}
          {verFecha(i) && (
            <text x={X(i)} y={h - 5} fill="#5A7291" fontSize="9" textAnchor="middle" fontFamily="IBM Plex Mono">{fechaCorta(x.f[i])}</text>
          )}
        </g>
      ))}
    </svg>
  );
}

function Datos({ x }) {
  const v = x.v, d = DEC[v];
  const vs = x.vsAnt;
  return (
    <div className="cx-dat">
      <div><small>Línea base</small><b>{x.bs.toFixed(d)} {UN[v]}</b></div>
      <div><small>Último Inicio</small><b>{x.last.toFixed(d)} {UN[v]}</b></div>
      <div><small>Vs anterior</small><b style={{ color: vs == null ? "var(--muted)" : vs >= 0 ? "var(--grn)" : "var(--red)" }}>{vs == null ? "—" : sg(vs)}</b></div>
      <div><small>Mejor marca</small><b>{x.mejor.toFixed(d)} {UN[v]}</b></div>
      <div><small>Lectura</small><b style={{ color: COL[x.est] }}>{ETQ[x.est]}</b></div>
    </div>
  );
}

function Radar({ perfilA, perfilB, nombreB, opciones, radJ, radC, onJ, onC }) {
  const A = perfilA, Bc = perfilB;
  const W = 300, cx = 150, cy = 150, R = 100, MIN = -10, MAX = 10;
  const rr = (p) => Math.max(0, Math.min(1, (p - MIN) / (MAX - MIN))) * R;
  const ang = [-90, 0, 90, 180];
  const pt = (k, p) => [cx + Math.cos((ang[k] * Math.PI) / 180) * rr(p), cy + Math.sin((ang[k] * Math.PI) / 180) * rr(p)];
  const poly = (arr) => arr.map((p, k) => pt(k, p).join(",")).join(" ");
  const ring = (p, st, w, key) => <polygon key={key} points={[0, 1, 2, 3].map((k) => pt(k, p).join(",")).join(" ")} fill="none" stroke={st} strokeWidth={w} />;
  const lab = [[cx, 18, "middle"], [cx + R + 12, cy + 4, "start"], [cx, W - 6, "middle"], [cx - R - 12, cy + 4, "end"]];
  const nom = ["Altura", "Potencia", "Fuerza", "Velocidad"];
  let mx = 0;
  A.mej.forEach((p, k) => { if (p > A.mej[mx]) mx = k; });
  return (
    <div className="cx-radc">
      <h2>Perfil de cambio</h2>
      <p>Cada vértice es una variable. Centro del rombo: −10 %. Borde: +10 % respecto a la línea base.</p>
      <div className="cx-leg">
        <span><i style={{ background: "#F0B42933", border: "2px solid #F0B429" }} />Mejor marca</span>
        <span><i style={{ border: "2px solid #5B9DF0" }} />Último Inicio</span>
        <span><i style={{ border: "2px solid #B07CF0" }} />Línea base (0%)</span>
        {Bc && <span><i style={{ border: "2px solid #E06C8A" }} />Mejor marca de {nombreB}</span>}
      </div>
      <div className="cx-radf">
        <label>Jugador
          <DsSelect value={radJ} onChange={(e) => onJ(e.target.value)}>
            <option value="equipo">Media del equipo</option>
            {opciones.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
          </DsSelect>
        </label>
        <label>Comparar con
          <DsSelect value={radC} onChange={(e) => onC(e.target.value)}>
            <option value="nadie">Nadie</option>
            <option value="equipo">Media del equipo</option>
            {opciones.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
          </DsSelect>
        </label>
      </div>
      <div className="cx-radw">
        <svg viewBox={`0 0 ${W + 60} ${W}`} width="100%" style={{ maxWidth: 400, margin: "0 auto", display: "block" }}>
          <g transform="translate(30,0)">
            {[-10, -5, 5, 10].map((p) => ring(p, "#1E3355", 1, p))}
            {ring(0, "#B07CF0", 1.8, "base")}
            {[0, 1, 2, 3].map((k) => <line key={k} x1={cx} y1={cy} x2={pt(k, MAX)[0]} y2={pt(k, MAX)[1]} stroke="#1E3355" />)}
            {Bc && <polygon points={poly(Bc.mej)} fill="none" stroke="#E06C8A" strokeWidth="1.8" />}
            <polygon points={poly(A.mej)} fill="#F0B42922" stroke="#F0B429" strokeWidth="2" />
            <polygon points={poly(A.ult)} fill="none" stroke="#5B9DF0" strokeWidth="2" />
            {A.mej.map((p, k) => <circle key={k} cx={pt(k, p)[0]} cy={pt(k, p)[1]} r="3.4" fill="#F0B429" />)}
            {lab.map((l, k) => <text key={k} x={l[0]} y={l[1]} textAnchor={l[2]} fill="#8CA0BC" fontSize="11" fontWeight="600">{nom[k]}</text>)}
            <text x={cx + 4} y={cy - rr(0) - 3} fill="#B07CF0" fontSize="8.5" fontFamily="IBM Plex Mono">base</text>
            <text x={cx + 4} y={cy - rr(10) - 3} fill="#5A7291" fontSize="8.5" fontFamily="IBM Plex Mono">+10%</text>
          </g>
        </svg>
        <div className="cx-radt">
          <div className="cx-it cx-h"><span /><span style={{ color: "#5B9DF0" }}>Último</span><span style={{ color: "#F0B429" }}>Mejor</span></div>
          {nom.map((n, k) => (
            <div key={n} className="cx-it"><span>{n}</span><b style={{ color: "#5B9DF0" }}>{sg(A.ult[k])}</b><b style={{ color: "var(--accent)" }}>{sg(A.mej[k])}</b></div>
          ))}
          <div className="cx-radg">Se desplaza más hacia <b>{nom[mx]}</b> ({sg(A.mej[mx])} en su mejor marca).</div>
        </div>
      </div>
      <div style={{ marginTop: 6, fontSize: 11.5, color: "var(--muted)" }}>La mejor marca de cada variable puede salir de Inicios distintos. Con menos de {CMJ_PROG_MIN_INICIOS} Inicios no se dibuja el jugador.</div>
    </div>
  );
}

const Guion = () => <span className="cx-pill" style={{ color: "var(--muted)", borderColor: "var(--border)" }}>—</span>;

export function CmjProgresionReal() {
  const [players, , playersLoaded] = usePlayers();
  const [saltos, setSaltos] = useState([]);
  const [microciclos, setMicrociclos] = useState([]);
  const [umbral, setUmbral] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [v, setV] = useState(0);
  const [modo, setModo] = useState("una");
  const [nb, setNb] = useState(1);
  const [orden, setOrden] = useState("d");
  const [ab, setAb] = useState(null);
  const [radJ, setRadJ] = useState("equipo");
  const [radC, setRadC] = useState("nadie");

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

  const filas = useMemo(() => {
    if (!umbral) return [];
    const { players: built } = cmjBuildPlayers(filasParaMotor, microciclos, umbral.ambarPct, umbral.rojoPct, umbral.individualizar, umbral.protocoloDesde);
    return built.map((p) => {
      const vars = cmjProgJugador(p, nb).map(adaptar);
      const pos = playersById.get(p.jugadorId)?.posicion;
      return { id: p.jugadorId, nombre: p.nombre, pos: pos ? cmjPosicionLabel(pos) : "Sin posición", vs: vars, serie: cmjProgJugador(p, nb) };
    });
  }, [filasParaMotor, microciclos, umbral, nb, playersById]);

  if (!playersLoaded || !loaded || !umbral) return <LoadingBlock />;

  const todas = modo === "todas";
  const R = [...filas];
  // Los jugadores con pocos datos (sin lectura) van siempre al final.
  const sinLectura = (x) => (todas ? x.vs[0].est === "n" : x.vs[v].est === "n");
  const dd = (z) => (z.d == null ? -Infinity : z.d);
  const clave = (x) => (todas ? Math.min(...[0, 1, 2].map((k) => dd(x.vs[k]))) : dd(x.vs[v]));
  R.sort((a, b) => {
    if (orden === "n") return a.nombre.localeCompare(b.nombre);
    const sa = sinLectura(a), sb = sinLectura(b);
    if (sa !== sb) return sa ? 1 : -1;
    if (orden === "d") return todas ? Math.max(...[0, 1, 2, 3].map((k) => dd(b.vs[k]))) - Math.max(...[0, 1, 2, 3].map((k) => dd(a.vs[k]))) : dd(b.vs[v]) - dd(a.vs[v]);
    return clave(a) - clave(b);
  });

  // Atención
  let atencion;
  if (todas) {
    const at = R.map((x) => ({ n: x.nombre, b: x.vs.filter((z) => z.est === "b").length })).filter((x) => x.b >= 2);
    atencion = at.length
      ? <div className="cx-aten"><b>Atención</b><span>{at.map((x) => `${x.n} baja en ${x.b} de 4 variables`).join(" · ")}</span></div>
      : <div className="cx-aten cx-ok"><b>Sin alertas</b><span>Nadie baja en dos o más variables.</span></div>;
  } else {
    const bj = R.filter((x) => x.vs[v].est === "b").map((x) => `${x.nombre} (${sg(x.vs[v].d)})`);
    atencion = bj.length ? <div className="cx-aten"><b>Atención</b><span>Bajan: {bj.join(" · ")}</span></div> : null;
  }

  // Rombo
  const elegibles = filas.filter((x) => x.serie[0].n >= CMJ_PROG_MIN_INICIOS);
  const perfilDe = (sel) => cmjProgPerfil(sel === "equipo" ? elegibles.map((x) => x.serie) : elegibles.filter((x) => x.id === sel).map((x) => x.serie));
  const radJok = radJ === "equipo" || elegibles.some((x) => x.id === radJ) ? radJ : "equipo";
  const radCok = radC === "nadie" || radC === "equipo" || elegibles.some((x) => x.id === radC) ? radC : "nadie";
  const nombreB = radCok === "equipo" ? "la media del equipo" : elegibles.find((x) => x.id === radCok)?.nombre;

  const flecha = (abierto) => <span style={{ color: "var(--ink2)" }}>{abierto ? "▴" : "▾"}</span>;

  return (
    <div>
      <div className="cx-res1" style={todas ? undefined : { marginBottom: atencion ? 14 : 0 }}>{atencion}</div>

      <div className="cx-filtros">
        {!todas && (
          <label>Variable
            <DsSelect value={v} onChange={(e) => setV(+e.target.value)}>
              <option value={0}>Altura (cm)</option>
              <option value={1}>Potencia relativa (W/kg)</option>
              <option value={2}>Fuerza relativa (N/kg)</option>
              <option value={3}>Velocidad (m/s)</option>
            </DsSelect>
          </label>
        )}
        <label>Ver
          <DsSelect value={modo} onChange={(e) => setModo(e.target.value)}>
            <option value="una">Una variable</option>
            <option value="todas">Todas a la vez</option>
          </DsSelect>
        </label>
        <label>Línea base
          <DsSelect value={nb} onChange={(e) => setNb(+e.target.value)}>
            <option value={1}>Primer Inicio</option>
            <option value={3}>Media de los 3 primeros</option>
          </DsSelect>
        </label>
        <label>Ordenar
          <DsSelect value={orden} onChange={(e) => setOrden(e.target.value)}>
            <option value="d">Mayor mejora primero</option>
            <option value="u">Mayor bajada primero</option>
            <option value="n">Nombre</option>
          </DsSelect>
        </label>
      </div>

      {todas && elegibles.length > 0 && (
        <Radar
          perfilA={perfilDe(radJok)}
          perfilB={radCok === "nadie" ? null : perfilDe(radCok)}
          nombreB={nombreB}
          opciones={elegibles}
          radJ={radJok}
          radC={radCok}
          onJ={setRadJ}
          onC={setRadC}
        />
      )}

      <div className={`cx-cab${todas ? " cx-t" : ""}`}>
        {todas
          ? <><span>Jugador</span><span>Altura</span><span>Potencia</span><span>Fuerza</span><span>Velocidad</span><span /></>
          : <><span>Jugador</span><span>Evolución</span><span>Inicios</span><span>Último</span><span>Vs base</span><span /></>}
      </div>

      {R.map((x) => {
        const abierto = ab === x.id;
        const ox = x.vs[v];
        const vacio = ox.a.length === 0;
        const fila = todas ? (
          <div className="cx-rw cx-t" onClick={() => setAb(abierto ? null : x.id)}>
            <div style={{ minWidth: 0, textAlign: "left" }}><div className="cx-nom">{x.nombre}</div><div className="cx-n2">{x.pos} · {x.vs[0].a.length} Inicios</div></div>
            {x.vs.map((z, k) => <div key={k}>{z.est === "n" ? <Guion /> : <span className="cx-d" style={{ color: COL[z.est] }}>{sg(z.d)}</span>}</div>)}
            {flecha(abierto)}
          </div>
        ) : (
          <div className="cx-rw" onClick={() => setAb(abierto ? null : x.id)}>
            <div style={{ minWidth: 0, textAlign: "left" }}><div className="cx-nom">{x.nombre}</div><div className="cx-n2">{x.pos}</div></div>
            <div>{vacio ? null : <Spark x={ox} />}</div>
            <div className="cx-mm">{ox.a.length}</div>
            <div className="cx-mm">{vacio ? "—" : ox.last.toFixed(DEC[v])}</div>
            <div>{ox.est === "n" ? <Guion /> : <span className="cx-d" style={{ color: COL[ox.est] }}>{sg(ox.d)}</span>}</div>
            {flecha(abierto)}
          </div>
        );
        let cuerpo = null;
        if (abierto) {
          if (todas) {
            cuerpo = (
              <div className="cx-cuerpo">
                <div className="cx-leyenda"><span><i style={{ borderColor: "#8CA0BC" }} />Inicios</span><span><i style={{ borderColor: "#8CA0BC", borderTopStyle: "dashed" }} />Línea base</span><span><i className="cx-b" />Ruido normal del jugador</span></div>
                <div className="cx-g4">
                  {x.vs.map((z, k) => (
                    <div key={k} className="cx-mini">
                      <div className="cx-mt"><b>{NOMV[k]}</b><span style={{ color: COL[z.est] }}>{z.a.length === 0 ? "Sin datos" : z.est === "n" ? "Pocos datos" : `${ETQ[z.est]} · ${sg(z.d)}`}</span></div>
                      {z.a.length > 0 && <Grande x={z} w={300} h={120} compacto />}
                    </div>
                  ))}
                </div>
              </div>
            );
          } else if (vacio) {
            cuerpo = <div className="cx-cuerpo"><div className="cx-leyenda">Este jugador todavía no tiene Inicios con esta variable.</div></div>;
          } else {
            cuerpo = (
              <div className="cx-cuerpo">
                <div className="cx-leyenda"><span><i style={{ borderColor: C3[ox.est] }} />Inicios</span><span><i style={{ borderColor: "#8CA0BC", borderTopStyle: "dashed" }} />Línea base</span><span><i className="cx-b" />{ox.general ? "Umbral general" : "Ruido normal del jugador"} (±{ox.rz.toFixed(1).replace(".", ",")}%)</span></div>
                <Grande x={ox} />
                <Datos x={ox} />
              </div>
            );
          }
        }
        return <div key={x.id} className={`cx-fila${abierto ? " cx-ab" : ""}`}>{fila}{cuerpo}</div>;
      })}

      <div className="cx-pie">Solo se usan los tests de Inicio: son siempre el mismo momento de la semana, así que la progresión no se mezcla con la fatiga de MD-2 y MD+1. Se necesitan al menos {CMJ_PROG_MIN_INICIOS} Inicios para mostrar tendencia.</div>
    </div>
  );
}
