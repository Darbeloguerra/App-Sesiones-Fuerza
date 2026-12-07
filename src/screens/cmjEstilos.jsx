import { ds, dsF } from "../core/designSystem.jsx";

// Estilos compartidos de las pantallas del módulo CMJ (Progresión, Ranking,
// Microciclos y Subir CSV). Salen tal cual del boceto: mismas medidas, mismos
// colores y los mismos puntos de corte; solo se les ha puesto el prefijo "cx-"
// para que no choquen con ninguna otra clase de la app.
export const CMJ_ESTILOS = `
.cx{--canvas:${ds.canvas};--elev:${ds.bgElevated};--surface:${ds.surface};--raised:${ds.surfaceRaised};--border:${ds.border};--ink:${ds.ink};--ink2:${ds.inkSecondary};--muted:${ds.inkMuted};--accent:${ds.accent};--red:${ds.danger};--amb:${ds.warning};--grn:${ds.success};--blue:#5B9DF0}
.cx,.cx *{box-sizing:border-box}
.cx-filtros{background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:12px;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
.cx-filtros label{display:flex;flex-direction:column;gap:4px;font:700 10px ${dsF.mono};letter-spacing:.08em;color:var(--muted);text-transform:uppercase}
.cx select{height:42px;border-radius:10px;border:1px solid var(--border);background:var(--elev);color:var(--ink);padding:0 10px;font:500 13px ${dsF.sans};width:100%}
.cx-cab{display:grid;grid-template-columns:minmax(0,1fr) 96px 64px 72px 70px 18px;gap:8px;padding:0 12px 6px;font:700 9.5px ${dsF.mono};letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.cx-cab>*:not(:first-child){text-align:center}
.cx-fila{border:1px solid var(--border);background:var(--surface);border-radius:14px;margin-bottom:8px;overflow:hidden}
.cx-fila.cx-ab{border:2px solid var(--accent);background:#F0B42912}
.cx-rw{display:grid;grid-template-columns:minmax(0,1fr) 96px 64px 72px 70px 18px;gap:8px;align-items:center;padding:10px 12px;min-height:54px;cursor:pointer}
.cx-rw>*:not(:first-child){text-align:center}
.cx-nom{font:600 14px ${dsF.sans};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cx-n2{font-size:11.5px;color:var(--muted)}
.cx-mm{font:500 12px ${dsF.mono};color:var(--ink)}
.cx-d{font:700 13px ${dsF.mono}}
.cx-pill{display:inline-block;height:21px;line-height:21px;padding:0 8px;border-radius:7px;font:700 10.5px ${dsF.sans};border:1px solid}
.cx-cuerpo{border-top:1px solid var(--border);padding:12px;display:grid;gap:12px}
.cx-leyenda{display:flex;gap:14px;flex-wrap:wrap;font-size:11.5px;color:var(--ink2)}
.cx-leyenda i{display:inline-block;width:14px;height:0;border-top:2px solid;vertical-align:middle;margin-right:5px}
.cx-leyenda .cx-b{display:inline-block;width:14px;height:9px;margin-right:5px;background:#5B9DF033;border:0;vertical-align:middle}
.cx-dat{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}
.cx-dat div{background:var(--raised);border:1px solid var(--border);border-radius:10px;padding:8px 10px}
.cx-dat small{display:block;font:700 9.5px ${dsF.mono};letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.cx-dat b{font:700 14px ${dsF.mono}}
.cx-pie{font-size:11.5px;color:var(--muted);margin-top:4px}
.cx-res1{margin-bottom:14px}
.cx-aten{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;background:#E5534B1A;border:1px solid #E5534B55;border-radius:14px;padding:10px 14px;font-size:13px}
.cx-aten b{color:var(--red);font:700 11px ${dsF.mono};letter-spacing:.08em;text-transform:uppercase}
.cx-aten.cx-ok{background:var(--surface);border-color:var(--border)}
.cx-aten.cx-ok b{color:var(--grn)}
.cx-cab.cx-t,.cx-rw.cx-t{grid-template-columns:minmax(0,1fr) repeat(4,68px) 18px}
.cx-g4{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
@media(max-width:640px){.cx-g4{grid-template-columns:1fr}}
.cx-mini{background:var(--raised);border:1px solid var(--border);border-radius:12px;padding:8px 10px}
.cx-mt{display:flex;justify-content:space-between;gap:8px;font-size:12px}
.cx-mt b{font-weight:600}
.cx-radc{background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:12px;margin-bottom:14px}
.cx-radc h2{font:700 14px ${dsF.display};margin:0 0 2px}
.cx-radc p{margin:0 0 10px;font-size:12px;color:var(--ink2)}
.cx-radf{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:8px}
.cx-radf label{display:flex;flex-direction:column;gap:4px;font:700 10px ${dsF.mono};letter-spacing:.08em;color:var(--muted);text-transform:uppercase}
.cx-radw{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:14px;align-items:center}
@media(max-width:640px){.cx-radw{grid-template-columns:1fr}}
.cx-radt{display:grid;gap:6px}
.cx-radt .cx-it{background:var(--raised);border:1px solid var(--border);border-radius:10px;padding:7px 10px;display:grid;grid-template-columns:1fr auto auto;gap:10px;font-size:12px;align-items:baseline}
.cx-radt .cx-it b{font:700 12px ${dsF.mono}}
.cx-radt .cx-h{background:none;border:0;padding:0 10px;font:700 9.5px ${dsF.mono};letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.cx-leg{display:flex;gap:8px;flex-wrap:wrap;margin:2px 0 8px}
.cx-leg span{display:inline-flex;align-items:center;gap:7px;height:28px;padding:0 10px;border-radius:99px;border:1px solid var(--border);background:var(--raised);font-size:12px;color:var(--ink)}
.cx-leg i{display:inline-block;width:18px;height:10px;border-radius:3px;box-sizing:border-box}
.cx-radg{font-size:12.5px;margin-top:2px}
.cx-radg b{color:var(--accent)}
.cx-cap{font:700 10px ${dsF.mono};letter-spacing:.08em;color:var(--muted);text-transform:uppercase;margin-bottom:5px}
.cx-rk{display:grid;grid-template-columns:34px minmax(0,1fr) 110px 64px 70px;gap:10px;align-items:center;padding:10px 12px;min-height:56px;border:1px solid var(--border);background:var(--surface);border-radius:14px;margin-bottom:8px}
.cx-rkh{display:grid;grid-template-columns:34px minmax(0,1fr) 110px 64px 70px;gap:10px;padding:0 12px 6px;font:700 9.5px ${dsF.mono};letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.cx-rkh>*:nth-child(n+3){text-align:center}
.cx-rk>*:nth-child(n+3){text-align:center}
.cx-val{font:700 14px ${dsF.mono}}
.cx-val small{font:500 11px ${dsF.sans};color:var(--muted)}
.cx-pos{width:28px;height:28px;border-radius:9px;display:grid;place-items:center;font:700 13px ${dsF.mono};color:var(--muted);background:var(--raised)}
.cx-rk.cx-p1{border:2px solid var(--accent);background:#F0B42912}
.cx-rk.cx-p1 .cx-pos{background:var(--accent);color:#0A1220}
.cx-rk.cx-p2{border-color:#8CA0BC88}
.cx-rk.cx-p2 .cx-pos{background:#8CA0BC;color:#0A1220}
.cx-rk.cx-p3{border-color:#5B9DF088}
.cx-rk.cx-p3 .cx-pos{background:#5B9DF0;color:#0A1220}
.cx-rec{display:block;color:var(--grn);font:700 10px ${dsF.sans};margin-top:1px}
.cx-fe{font-size:11.5px;color:var(--ink2)}
@media(max-width:640px){.cx-rk,.cx-rkh{grid-template-columns:30px minmax(0,1fr) 96px}.cx-rk .cx-c4,.cx-rk .cx-c5,.cx-rkh .cx-c4,.cx-rkh .cx-c5{display:none}}
.cx-sec{font:700 11px ${dsF.mono};letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin:16px 0 8px}
.cx-card{background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:14px;margin-bottom:14px}
.cx-card h2{font:700 15px ${dsF.display};margin:0 0 2px}
.cx-card p{margin:0;font-size:12px;color:var(--ink2);line-height:1.5}
.cx-inp{height:42px;border-radius:10px;border:1px solid var(--border);background:var(--elev);color:var(--ink);padding:0 10px;font:500 13px ${dsF.sans};width:100%}
.cx-ms{position:relative}
.cx-ms>button{height:42px;width:100%;border-radius:10px;border:1px solid var(--border);background:var(--elev);color:var(--ink);padding:0 12px;font:500 13px ${dsF.sans};display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left}
.cx-ms>button:after{content:'';width:7px;height:7px;border-right:2px solid var(--ink2);border-bottom:2px solid var(--ink2);transform:rotate(45deg) translate(-2px,-2px);flex:none}
.cx-ms.cx-open>button{border-color:var(--accent)}
.cx-ms .cx-pn{position:absolute;left:0;right:0;top:46px;z-index:20;background:var(--raised);border:1px solid var(--border);border-radius:12px;padding:6px;box-shadow:0 10px 28px #000a}
.cx-ms .cx-op{display:flex;align-items:center;gap:10px;height:40px;padding:0 10px;border-radius:8px;font-size:13px;cursor:pointer}
.cx-ms .cx-op:hover{background:var(--surface)}
.cx-ms .cx-op i{width:18px;height:18px;border-radius:5px;border:2px solid var(--muted);display:grid;place-items:center;font:700 12px ${dsF.sans};color:#0A1220;font-style:normal;flex:none}
.cx-ms .cx-op.cx-on i{background:var(--c,var(--accent));border-color:var(--c,var(--accent))}
.cx-ms .cx-op.cx-on i:after{content:'✓'}
.cx-ms .cx-sep{height:1px;background:var(--border);margin:4px 6px}
.cx-fgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(170px,100%),1fr));gap:12px}
.cx-fgrid .cx-cl{min-width:0}
.cx-inp{min-width:0}
.cx input[type=date],.cx-inp{-webkit-appearance:none;appearance:none;display:block;width:100%;min-width:0;max-width:100%;box-sizing:border-box;margin:0;text-align:left;line-height:40px}
.cx input[type=date]::-webkit-date-and-time-value{text-align:left;min-height:1.2em}
.cx-fgrid{grid-template-columns:repeat(auto-fit,minmax(170px,1fr))}
.cx-fgrid>label,.cx-rowb>label{min-width:0}
.cx-g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
@media(max-width:640px){.cx-g3{grid-template-columns:1fr}}
.cx-cl{display:flex;flex-direction:column;gap:5px;font:700 10px ${dsF.mono};letter-spacing:.08em;text-transform:uppercase}
.cx-btn{height:42px;padding:0 16px;border-radius:10px;border:1px solid var(--border);background:var(--raised);color:var(--ink);font:600 13px ${dsF.sans}}
.cx-btn.cx-pri{background:var(--accent);color:#0A1220;border-color:var(--accent)}
.cx-btn.cx-pel{color:var(--red);background:transparent}
.cx-rowb{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.cx-mc{display:grid;grid-template-columns:54px minmax(0,1fr) 84px 130px;gap:10px;align-items:center;padding:10px 12px;min-height:56px;border:1px solid var(--border);background:var(--surface);border-radius:14px;margin-bottom:8px}
.cx-mc.cx-cur{border:2px solid var(--accent);background:#F0B42912}
.cx-mc .cx-n{font:700 14px ${dsF.mono}}
.cx-fch{display:flex;gap:14px;flex-wrap:wrap;font-size:12px}
.cx-fch span{display:inline-flex;align-items:center;gap:6px;color:var(--ink)}
.cx-fch i{width:8px;height:8px;border-radius:99px;background:var(--c)}
.cx-fch em{font-style:normal;color:var(--muted);font:700 9.5px ${dsF.mono};letter-spacing:.06em}
.cx-mc .cx-cu{text-align:center}
.cx-mc .cx-ac{display:flex;gap:12px;justify-content:flex-end;font-size:12px}
.cx-mc .cx-ac a{color:var(--ink2)}
.cx-mc .cx-ac a.cx-d{color:var(--red)}
@media(max-width:640px){.cx-mc{grid-template-columns:46px minmax(0,1fr)}.cx-mc .cx-cu,.cx-mc .cx-ac{grid-column:2}.cx-mc .cx-ac{justify-content:flex-start}}
.cx-csv{border:1px solid var(--border);background:var(--surface);border-radius:14px;margin-bottom:8px;padding:10px 12px;display:grid;grid-template-columns:minmax(0,1fr) minmax(180px,1.2fr);gap:10px;align-items:center}
.cx-csv.cx-nv{border-color:#F0605C77}
.cx-csv .cx-st{font-size:11.5px;color:var(--muted)}
.cx-ok{color:var(--grn)}
.cx-bad{color:var(--red)}
@media(max-width:640px){.cx-csv{grid-template-columns:1fr}}
.cx-pie2{font-size:11.5px;color:var(--muted);margin-top:8px;line-height:1.5}
.cx-barra{position:sticky;bottom:0;margin:14px -14px 0;padding:12px 14px;background:linear-gradient(transparent,var(--canvas) 30%);display:flex;gap:10px;justify-content:flex-end}
.cx select.ds-select{padding-right:34px}
.cx-mc .cx-ac a{cursor:pointer}
@media (pointer: coarse), (max-width: 1100px){.cx-ms>button{font-size:16px}}
`;

export function CmjEstilos() {
  return <style>{CMJ_ESTILOS}</style>;
}
