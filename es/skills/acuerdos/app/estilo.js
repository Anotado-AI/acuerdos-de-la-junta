// Lo que esta app necesita además del armazón. Usa sus mismas variables. Se pone una sola vez, al cargar este archivo.
const CSS = `
.q-cara { display: inline-grid; place-items: center; flex: none; width: 26px; height: 26px; border-radius: 50%; background: var(--tono-dcebfb); color: var(--azul-hondo); font: 700 10.5px/1 Inter; letter-spacing: 0; }
.q-cara[data-tam=media] { width: 38px; height: 38px; font-size: 14px; } .q-cara[data-tam=grande] { width: 54px; height: 54px; font-size: 19px; background: linear-gradient(180deg, var(--tono-7fb9f0), var(--tono-3f8fdd)); color: #fff; box-shadow: 0 0 0 3px #fff, 0 8px 18px -8px var(--tono-104886-60); }

/* fichas para escoger: personas, fechas, motivos */
.q-escoge { display: grid; gap: 8px; } .q-escoge > span { font-size: var(--t2); font-weight: 600; }
.q-fichas { display: flex; flex-wrap: wrap; gap: 7px; }
.q-fichas button { display: inline-flex; align-items: center; gap: 7px; min-height: 38px; padding: 0 12px; border-radius: 99px; background: #fff; box-shadow: inset 0 0 0 1px var(--tono-c2d1e2); font-size: var(--t2); font-weight: 600; transition: background .16s, color .16s; }
.q-fichas button .q-cara { margin-left: -8px; } .q-fichas button small { display: block; font-weight: 400; font-size: var(--t1); color: var(--sec); }
.q-fichas button[aria-pressed=true] { background: var(--azul); color: #fff; box-shadow: none; } .q-fichas button[aria-pressed=true] small { color: var(--tono-e1eefc); } .q-fichas button[aria-pressed=true] .q-cara { background: rgb(255 255 255 / .24); color: #fff; }
.q-fichas.fechas { display: grid; grid-template-columns: 1fr 1fr; } .q-fichas.fechas button { border-radius: 14px; min-height: 52px; padding: 6px 13px; text-align: left; line-height: 1.25; } .q-fichas.fechas .v-sim { width: 17px; height: 17px; color: var(--azul); } .q-fichas.fechas button[aria-pressed=true] .v-sim { color: #fff; }
.q-fichas[data-tono=falta] button[aria-pressed=true] { background: var(--celda); color: var(--sec); box-shadow: inset 0 0 0 1px var(--tono-c2d1e2); text-decoration: line-through; } .q-fichas[data-tono=falta] button[aria-pressed=true] .q-cara { background: var(--tono-e3e9f0); color: var(--ter); }
.q-error { color: var(--rojo); font-size: var(--t2); font-weight: 600; } .q-error:empty { display: none; }
.q-nota { font-size: var(--t2); color: var(--sec); }

/* encabezado de una persona dentro de una lista */
.q-grupo { display: flex; align-items: center; gap: 9px; padding: 15px 0 5px; font-size: var(--t2); color: var(--sec); } .q-grupo:first-child { padding-top: 5px; }
.q-grupo b { color: var(--tinta); font-size: var(--t3); letter-spacing: -.015em; margin-right: auto; } .q-grupo + .v-renglon::before { display: none; }
.q-lista .v-r1 { align-items: flex-start; } .q-lista .v-numero { margin-top: -1px; } .q-lista .v-r-monto { font-size: var(--t2); font-weight: 600; line-height: 1.45; } .q-lista .v-renglon[data-estado=hecho] .v-r-nombre { font-weight: 400 !important; }

/* cuántas veces ha cambiado de fecha */
.q-cambios { color: #9A4A00; font-weight: 600; white-space: nowrap; }
.q-con-cara { display: flex; align-items: flex-start; gap: 9px; } .q-con-cara .q-cara { margin-top: -2px; }

/* la ficha de un acuerdo */
.q-lado .v-ficha-pie.q-arriba { margin: 2px 0 0; } .q-lado .q-ligas { margin: -14px 0 -12px; gap: 0 14px; justify-content: flex-start; } .q-lado .v-ficha-pie { grid-auto-columns: auto; } .q-lado .v-ficha-pie .v-boton { padding: 0 6px !important; font-size: 14px !important; white-space: nowrap; } .q-lado .v-panel-cab h2 { font-size: 18px; line-height: 1.28; } .q-completa .v-ficha-quien h1 { font-size: 23px; line-height: 1.24; letter-spacing: -.024em; }

/* pendientes por semana: una ficha por acuerdo */
.q-semanas { display: grid; grid-auto-flow: column; grid-template-rows: 1fr auto; grid-auto-columns: minmax(0, 1fr); gap: 0 4px; }
.q-semana { display: grid; grid-row: span 2; grid-template-rows: subgrid; min-width: 0; }
.q-semana > div { display: flex; flex-direction: column-reverse; gap: 4px; min-height: 56px; padding: 6px 2px; border-bottom: 1.5px solid var(--g-eje); } .q-semana[data-hoy] > div { background: linear-gradient(180deg, var(--tono-e8f2fd-0), var(--azul-fondo)); border-radius: 8px 8px 0 0; }
.q-semana > span { padding-top: 6px; text-align: center; font-size: 11.5px; line-height: 1.2; color: var(--ter); } .q-semana[data-hoy] > span { color: var(--azul); font-weight: 700; }
.q-semanas.muchas .q-semana > span { white-space: nowrap; font-size: 10.6px; letter-spacing: -.02em; }
.q-ficha { position: relative; display: grid; place-items: center; width: 100%; max-width: 52px; overflow: hidden; white-space: nowrap; height: 27px; margin: 0 auto; border-radius: 8px; background: var(--tono-cbe1f8); color: var(--azul-hondo); font: 700 11px/1 Inter; letter-spacing: -.01em; transition: transform .16s var(--ease); }
button.q-ficha:hover { transform: translateY(-2px); } .q-ficha[data-tono=mal] { background: #F6CFCB; color: #8E1F19; } .q-ficha[data-tono=cuidado] { background: #FBDFB4; color: #7A3C00; } .q-ficha[data-tono=bien] { background: #BFE6CA; color: #0B5E2A; } .q-ficha[data-tono=gris] { background: var(--tono-dde5ee); color: var(--sec); }
.q-ficha u { position: absolute; left: 0; right: 0; bottom: 3px; display: flex; justify-content: center; gap: 2px; text-decoration: none; } .q-ficha u i { width: 3px; height: 3px; border-radius: 50%; background: currentColor; } .q-ficha:has(u) { padding-bottom: 5px; }
.q-leyenda { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 12px; font-size: var(--t1); color: var(--sec); } .q-leyenda span { display: inline-flex; align-items: center; gap: 6px; } .q-leyenda i { width: 12px; height: 12px; border-radius: 4px; background: var(--tono-cbe1f8); } .q-leyenda i[data-tono=mal] { background: #F6CFCB; } .q-leyenda i[data-tono=cuidado] { background: #FBDFB4; } .q-leyenda i[data-tono=bien] { background: #BFE6CA; } .q-leyenda i[data-tono=verde] { background: var(--verde); } .q-leyenda i[data-tono=gris] { background: var(--tono-dde5ee); } .q-leyenda.q-fuerte i[data-tono=cuidado] { background: #F2B65A; } .q-leyenda.q-fuerte i[data-tono=mal] { background: var(--g-rojo); } .q-leyenda i[data-tono=punto] { width: 4px; height: 4px; border-radius: 50%; background: var(--sec); }

/* aviso en un renglón, como lo que espera una decisión */
.q-aviso { display: flex; align-items: center; gap: 10px; width: 100%; padding: 12px 14px; border-radius: 18px; background: var(--ambar-fondo); --corte: var(--ambar-fondo); color: #6B3500; font-size: var(--t2); font-weight: 600; text-align: left; box-shadow: inset 0 0 0 1px #F0D6A8; } .q-aviso > .v-sim:first-child { width: 20px; height: 20px; color: #B4660C; } .q-aviso span { flex: 1; } .q-aviso small { display: block; font-size: var(--t2); font-weight: 400; }
/* lo que alguien tiene que decidir o completar: la pregunta, de qué se trata y su botón */
.q-decide { background: linear-gradient(180deg, #FFF7E8, #fff 88px); box-shadow: inset 0 0 0 1px #F0D6A8, var(--s-alta); display: grid; gap: 12px; } .q-decide h2 { display: flex; align-items: center; gap: 8px; font-size: var(--t4); font-weight: 700; letter-spacing: -.02em; } .q-decide h2 .v-sim { width: 20px; height: 20px; color: #B4660C; } .q-quien-es { margin: -8px 0 0 28px; font-size: var(--t2); color: var(--sec); }
.q-decide ul { display: grid; gap: 12px; } .q-decide li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px 12px; } .q-decide li + li { border-top: 1px solid var(--raya); padding-top: 12px; } .q-decide b { display: block; font-weight: 600; line-height: 1.34; } .q-decide small { display: block; margin-top: 2px; font-size: var(--t2); line-height: 1.36; color: var(--sec); }
.q-aviso i { flex: 0; } .q-aviso > .v-sim:last-child { width: 14px; height: 14px; }

/* el repaso */
.q-tira { display: flex; gap: 3px; } .q-tira button { flex: 1; min-width: 0; height: 44px; padding: 17px 0; } .q-tira { margin-block: -6px; } .q-tira button::before { content: ''; display: block; height: 10px; border-radius: 4px; background: var(--tono-c3d7ec); transition: background .2s; } .q-tira button[data-tono=bien]::before { background: var(--verde); } .q-tira button[data-tono=azul]::before { background: var(--azul); } .q-tira button[data-tono=gris]::before { background: var(--tono-7f9dbd); } .q-tira button[aria-current]::before { box-shadow: 0 0 0 2px #fff, 0 0 0 4px var(--azul); } .q-tira button[data-corte] { margin-left: 7px; }
.q-repaso { display: grid; gap: 18px; padding: 20px 18px 16px; }
.q-repaso-quien { display: flex; align-items: center; gap: 13px; } .q-repaso-quien b { display: block; font-size: 18px; font-weight: 700; letter-spacing: -.02em; line-height: 1.25; } .q-repaso-quien span { font-size: var(--t2); color: var(--sec); } .q-repaso-quien > .v-enlace { margin-left: auto; min-height: 44px; } .q-repaso h2:focus { outline: none; }
.q-repaso h2 { font-size: 23px; font-weight: 700; letter-spacing: -.026em; line-height: 1.22; } .q-repaso-datos { display: grid; gap: 5px; color: var(--sec); }
.q-porque { margin: -14px 0 -8px; } .q-porque summary { display: inline-flex; align-items: center; gap: 5px; min-height: 44px; color: var(--azul); font-size: var(--t2); font-weight: 600; cursor: pointer; list-style: none; } .q-porque summary::-webkit-details-marker { display: none; } .q-porque summary::after { content: ''; width: 7px; height: 7px; margin: -3px 2px 0; border: solid currentColor; border-width: 0 1.8px 1.8px 0; transform: rotate(45deg); transition: transform .2s; } .q-porque[open] summary::after { transform: rotate(225deg); margin-top: 4px; } .q-porque ul { display: grid; gap: 8px; padding-bottom: 6px; font-size: var(--t2); color: var(--sec); line-height: 1.4; } .q-porque li { padding-left: 11px; border-left: 2px solid var(--tono-d5e2f0); }
.q-parejo { grid-template-columns: 1fr 1fr; } .q-parejo .v-boton { padding-inline: 8px; }
.q-dicho { padding: 11px 14px; border-radius: 14px; background: var(--celda); font-size: var(--t3); } .q-dicho > b:first-child { display: block; font-size: var(--t2); color: var(--sec); font-weight: 600; margin-bottom: 1px; } .q-dicho[data-tono=cuidado] { background: var(--ambar-fondo); } .q-dicho[data-tono=cuidado] > b:first-child { color: var(--ambar); } .q-dicho[data-tono=bien] { background: var(--verde-fondo); } .q-dicho[data-tono=bien] > b:first-child { color: var(--verde-hondo); }
.q-tres { display: grid; grid-template-columns: minmax(0, auto) minmax(0, auto); gap: 8px; } .q-tres > :first-child { grid-column: 1 / -1; } .q-tres .v-boton { min-height: 52px; font-size: 15.5px !important; padding-inline: 8px; } .q-tres .v-boton span { white-space: nowrap; } .q-tres > :first-child { font-size: 16px !important; }
.q-ligas { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 16px; margin: -8px 0 -6px; } .q-ligas .v-enlace { min-height: 44px; }
.q-pasos { display: flex; justify-content: space-between; padding: 0 2px; } .q-pasos .v-enlace { min-height: 44px; }
.q-entra { animation: q-entra .32s var(--ease); } @keyframes q-entra { from { opacity: 0; transform: translateX(10px); } }
.q-orden .v-renglon { padding-block: 7px; } .q-orden .v-r-nombre { font-size: 14px !important; font-weight: 400 !important; }

/* los botones para mandar, fijos al pie de la hoja */
.v-hoja-pie .q-mandar.v-boton { padding-inline: 8px !important; } @media (max-width: 359px) { .v-hoja-pie .q-mandar.v-boton svg { display: none; } }

/* junta nueva */
.q-propuesta { display: grid; gap: 12px; } .q-propuesta[data-viva] { box-shadow: 0 0 0 2px var(--celeste), var(--s-alta); }
.q-cita { position: relative; padding-left: 12px; font-size: var(--t2); color: var(--sec); line-height: 1.4; } .q-cita::before { content: ''; position: absolute; left: 0; top: 2px; bottom: 2px; width: 3px; border-radius: 2px; background: var(--tono-bcd5ef); }
.q-propuesta h3 { font-size: var(--t4); font-weight: 700; letter-spacing: -.02em; line-height: 1.28; } .q-tipo { display: flex; align-items: center; gap: 5px; font-size: var(--t2); font-weight: 600; color: var(--azul); } .q-tipo > .v-sim { width: 15px; height: 15px; } .q-tipo .v-enlace { margin: -10px 0 -10px auto; min-height: 44px; }
.q-datos { display: flex; flex-wrap: wrap; gap: 7px; } .q-dato { display: inline-flex; align-items: center; gap: 7px; min-height: 38px; padding: 0 13px; border-radius: 99px; background: var(--celda); font-size: var(--t2); font-weight: 600; } .q-dato .q-cara { margin-left: -7px; } .q-dato .v-sim { width: 16px; height: 16px; color: var(--azul); } .q-dato s { color: var(--ter); font-weight: 400; } button.q-dato { background: #fff; box-shadow: inset 0 0 0 1px var(--tono-c2d1e2); } .q-dato .v-sim:last-child:not(:first-child) { width: 13px; height: 13px; margin-left: -1px; opacity: .8; }
.q-propuesta .q-dicho { font-size: var(--t2); } .q-espera { display: flex; align-items: center; min-height: 48px; font-size: var(--t2); line-height: 1.3; color: #6B3500; font-weight: 600; }
.q-pregunta { display: grid; gap: 9px; padding: 12px 13px 13px; border-radius: 16px; background: var(--ambar-fondo); } .q-pregunta[data-corta] { grid-template-columns: 1fr auto; align-items: center; } .q-pregunta[data-corta] > div { display: grid; gap: 4px; } .q-pregunta[data-corta] b { font-size: var(--t2); color: #6B3500; } .q-pregunta > b { font-size: var(--t2); color: #6B3500; } .q-pregunta .v-opciones { border-radius: 14px; overflow: hidden; }
.q-si-no { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; } .q-si-no > .v-enlace { grid-column: 1 / -1; justify-self: center; min-height: 44px; margin: -4px 0 -12px; }
.q-lista-ya { display: grid; } .q-ya { display: grid; grid-template-columns: 22px 1fr auto; gap: 3px 10px; align-items: start; padding: 11px 0; } .q-ya:not(:has(small)) { align-items: center; } .q-ya + .q-ya { border-top: 1px solid var(--raya); } .q-ya > .v-sim { width: 21px; height: 21px; color: var(--verde-hondo); } .q-ya[data-tono=gris] > .v-sim { color: var(--tono-8ca0b8); } .q-ya b { font-weight: 600; line-height: 1.32; } .q-ya small { display: block; font-size: var(--t2); color: var(--sec); font-weight: 400; margin-top: 1px; } .q-ya .v-enlace { min-height: 44px; margin: -10px 0; } .q-ya-panel .v-enlace, .v-panel-cab .v-enlace { min-height: 44px; margin-block: -7px; }
.q-notas { white-space: pre-wrap; font-size: 14.5px; line-height: 1.62; } .q-notas mark { border-radius: 5px; padding: 1px 2px; margin: 0 -2px; background: var(--tono-dcecfd); color: inherit; cursor: pointer; transition: background .16s; box-decoration-break: clone; -webkit-box-decoration-break: clone; } .q-notas mark[data-estado=tapada] { background: #ECECF0; color: #6E6E73; padding: 1px 6px; margin: 0; cursor: default; } .q-notas mark[data-estado=si] { background: #D3EFDB; } .q-notas mark[data-estado=no] { background: var(--celda); color: var(--ter); } .q-notas mark[data-viva] { background: var(--tono-9fd0ff); }
.q-pega textarea { min-height: 230px; line-height: 1.55 !important; }
.q-propuesta .q-dicho small { display: block; color: var(--sec); }
.q-lado-a-lado { display: flex; gap: 0 16px; } .q-apiladas { display: grid; justify-items: end; } .q-apiladas .v-enlace { margin: 0; } .q-apiladas .v-enlace:first-child { margin-top: -10px; } .q-apiladas .v-enlace:last-child { margin-bottom: -10px; }
/* las notas cerradas: su silueta, un renglón por raya */
.q-silueta { display: grid; grid-auto-rows: minmax(0, 1fr); align-items: center; height: min(232px, calc(var(--n) * 13px)); padding: 0 2px; } .q-silueta i { height: 62%; max-height: 8px; min-height: 1px; border-radius: 4px; background: var(--tono-e1e8f0); } .q-silueta i[data-estado=falta] { background: var(--tono-7db6f0); } .q-silueta i[data-estado=si] { background: #8FD3A5; }
.q-leyenda.q-de-notas { margin: 12px 0 14px; } .q-leyenda.q-de-notas i { height: 7px; width: 14px; border-radius: 4px; } .q-leyenda.q-de-notas i[data-tono=falta] { background: var(--tono-7db6f0); } .q-leyenda.q-de-notas i[data-tono=si] { background: #8FD3A5; } .q-leyenda.q-de-notas i[data-tono=resto] { background: var(--tono-e1e8f0); }
.q-ver-notas { display: grid; gap: 7px; margin-top: 12px; } .q-ver-notas small { font-size: var(--t2); color: var(--sec); text-align: center; }
/* lo que no se tomó como acuerdo, cerrado hasta que se pide */
.q-plegable { padding-block: 6px !important; } .q-abre { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 1px 14px; width: 100%; min-height: 44px; padding: 10px 0; text-align: left; } .q-abre b { font-size: var(--t4); font-weight: 700; letter-spacing: -.02em; line-height: 1.28; } .q-abre small { grid-row: 2; font-size: var(--t2); line-height: 1.4; color: var(--sec); }
.q-abre::after { content: ''; grid-area: 1 / 2 / span 2; width: 8px; height: 8px; margin: -4px 4px 0 0; border: solid var(--azul); border-width: 0 2px 2px 0; transform: rotate(45deg); transition: transform .2s; } .q-abre[aria-expanded=true]::after { grid-area: 1 / 2; margin-top: 4px; transform: rotate(225deg); }

/* personas y minuta */
.q-partes { max-width: 420px; }
.q-barra { display: block; width: 100%; max-width: 40px; height: 10px; margin: 0 auto; border-radius: 3px; background: var(--tono-dde5ee); flex: none; } .q-barra[data-tono=bien] { background: var(--verde); } .q-barra[data-tono=cuidado] { background: #F2B65A; } .q-barra[data-tono=mal] { background: var(--g-rojo); } .q-semana > div > b { text-align: center; font-size: 12px; line-height: 1.3; font-weight: 700; color: var(--sec); }
.q-numerados { display: grid; gap: 7px; counter-reset: n; } .q-numerados li { counter-increment: n; display: grid; grid-template-columns: 22px 1fr; font-size: var(--t2); color: var(--sec); } .q-numerados li::before { content: counter(n) '.'; font-weight: 700; color: var(--tinta); }
.q-leida { display: grid; gap: 6px; } .q-leida + .q-leida { border-top: 1px solid var(--raya); padding-top: 12px; }
.q-juntas a { display: flex; width: 100%; padding: 10px 12px; border-radius: 14px; } .q-juntas a small { display: block; font-size: var(--t2); color: var(--sec); font-weight: 400; } .q-juntas a[aria-current] { background: var(--azul-fondo); color: var(--azul-hondo); }
.q-ya-panel { padding-block: 4px !important; }

/* al cerrar: se lee en voz alta */
.q-lee { display: grid; gap: 16px; } .q-lee > li { display: grid; grid-template-columns: 38px 1fr; column-gap: 12px; } .q-lee > li + li { border-top: 1px solid var(--raya); padding-top: 16px; } .q-lee b { font-size: var(--t4); letter-spacing: -.02em; line-height: 38px; } .q-lee ul { grid-column: 2; display: grid; gap: 9px; } .q-lee ul li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 10px; } .q-lee ul li .v-enlace { min-height: 44px; margin: -11px 0; align-self: start; } .q-lee ul li { font-size: 16.5px; line-height: 1.38; } .q-lee ul small { display: block; font-size: var(--t2); color: var(--sec); } .q-lee ul small[data-tono=cuidado] { color: var(--ambar); font-weight: 600; }

/* minuta */
.q-cual { display: flex; align-items: center; gap: 11px; width: 100%; padding: 11px 15px; border-radius: 18px; background: #fff; box-shadow: var(--s-alta); text-align: left; font-weight: 600; } .q-cual > .v-sim { width: 20px; height: 20px; color: var(--azul); } .q-cual span { flex: 1; } .q-cual small { display: block; font-size: var(--t2); color: var(--sec); font-weight: 400; } .q-cual em { font-style: normal; font-size: var(--t2); color: var(--azul); }
.q-renglon { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 10px 0 2px; font-size: 14px; font-weight: 600; } .q-renglon span, .q-seccion { display: inline-flex; align-items: center; gap: 7px; } .q-renglon span::before, .q-seccion::before { content: ''; flex: none; width: 9px; height: 9px; border-radius: 3px; background: var(--tono-9db1c8); print-color-adjust: exact; -webkit-print-color-adjust: exact; } .q-minuta [data-tono=azul]::before { background: var(--azul); } .q-minuta [data-tono=bien]::before { background: var(--verde); } .q-minuta [data-tono=mal]::before { background: var(--g-rojo); } .q-minuta [data-tono=cuidado]::before { background: var(--g-ambar); }
.q-plegado summary { display: flex; align-items: center; justify-content: space-between; min-height: 44px; font-weight: 700; cursor: pointer; list-style: none; } .q-plegado summary::-webkit-details-marker { display: none; } .q-plegado summary::after { content: ''; width: 8px; height: 8px; margin-right: 4px; border: solid var(--azul); border-width: 0 2px 2px 0; transform: rotate(45deg); } .q-plegado[open] summary::after { transform: rotate(225deg); } .q-asistieron { margin-top: 8px; color: var(--sec); font-size: 13px; }
.q-minuta li small, .q-mini small { display: block; color: var(--sec); font-size: 12.8px; line-height: 1.38; margin-top: 1px; font-weight: 400; } .q-minuta li + li, .q-mini li + li { margin-top: 8px; } .q-minuta .v-papel-entrada { font-weight: 400; font-size: 14.5px; }
.q-carga { display: inline-flex; gap: 3px; } .q-carga i { width: 11px; height: 11px; border-radius: 3.5px; background: var(--tono-9cc6ef); } .q-carga i[data-tono=mal] { background: var(--g-rojo); } .q-carga i[data-tono=cuidado] { background: var(--g-ambar); }
.q-candado { display: flex; align-items: center; gap: 7px; font-size: var(--t2); color: var(--sec); } .q-candado .v-sim { width: 16px; height: 16px; flex: none; }

@media (max-width: 999px) {
  /* lo que se toca con el dedo mide 44; en las fichas por semana, 4 son el espacio entre una y otra */
  .q-fichas button, button.q-dato { min-height: 44px; } .q-semana > div { gap: 0; } button.q-ficha { height: 44px; border-block: 2px solid transparent; border-radius: 10px; background-clip: padding-box !important; }
  .q-repaso { gap: 13px; padding: 14px 16px 12px; } .q-repaso .q-cara[data-tam=grande] { width: 40px; height: 40px; font-size: 14.5px; } .q-repaso-quien { gap: 11px; } .q-repaso-quien b { font-size: 16.5px; } .q-repaso h2 { font-size: 21px; } .q-repaso .q-dicho { padding: 9px 13px; }
  .q-decide li { grid-template-columns: 1fr; } .q-decide li .v-boton { justify-self: start; }
  /* en el repaso los botones quedan abajo: el aviso sale arriba para no taparlos */
  body:has(.q-repaso) > .v-aviso { bottom: auto; top: calc(66px + env(safe-area-inset-top)); }
}
@media (max-width: 420px) { .q-semanas:has(> :nth-child(8)) .q-semana > span { font-size: 10.2px; letter-spacing: -.03em; } }
@media (max-width: 374px) { .q-tres { grid-template-columns: 1fr 1fr; } .q-tres > :not(:first-child) svg { display: none; } .q-tres .v-boton { font-size: 15px !important; padding-inline: 4px; } .q-tres .v-boton span { white-space: normal; } }
@media (min-width: 1000px) {
  .q-completa .v-ficha-quien h1 { font-size: 27px; max-width: 34ch; }
  .q-repaso { padding: 24px 30px 14px; gap: 17px; } .q-repaso h2 { font-size: 32px; line-height: 1.15; } .q-repaso-quien b { font-size: 21px; } .q-repaso-quien span, .q-repaso-datos { font-size: 17px; } .q-repaso-datos .v-motivo { font-size: 17px; } .q-dicho { font-size: 17.5px; padding: 11px 16px; line-height: 1.38; } .q-dicho b { font-size: 16px; }
  .q-tres { grid-template-columns: repeat(3, 1fr); } .q-tres > :first-child { grid-column: auto; } .q-tres .v-boton { min-height: 56px; font-size: 17.5px !important; } .q-ligas { justify-content: flex-start; gap: 0 26px; } .q-repaso .q-ligas .v-enlace { font-size: 16.5px !important; } .q-repaso-datos .v-motivo .v-sim { margin-top: 4.5px; }
  .q-orden-fijo { position: sticky; top: 14px; max-height: calc(100dvh - 246px); overflow-y: auto; } .q-orden-fijo .v-r-nombre { font-size: 16px !important; line-height: 1.32; } .q-orden-fijo .q-grupo b { font-size: 16.5px; }
  .q-semana > div { min-height: 76px; } .q-semana > span { font-size: var(--t1); } .q-ficha { height: 28px; font-size: 12px; max-width: 104px; } .q-decide.q-decide ul { grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 12px 30px; } .q-decide li + li { border-top: 0; padding-top: 0; }
  .q-fijo { position: sticky; top: 18px; max-height: calc(100dvh - 36px); overflow-y: auto; } .q-rejilla-nueva { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.12fr); gap: 18px; align-items: start; } .q-rejilla-nueva[data-notas=cerradas] { grid-template-columns: 328px minmax(0, 1fr); }
  .q-lee ul li { font-size: 19px; } .q-lee b { font-size: 20px; }
  .q-elige-junta { display: grid; grid-template-columns: 236px minmax(0, 1fr); gap: 18px; align-items: start; }
}

/* al terminar el repaso la nota es opcional: no debe parecer una tarea por renglón */
.q-final .v-boton, .q-final .v-capsula { min-height: 34px; padding: 0 !important; background: none !important; box-shadow: none; color: var(--azul) !important; }
.q-vence { font-weight: 600; } .q-vence[data-tono=mal] { color: var(--rojo); } .q-vence[data-tono=cuidado] { color: var(--ambar); } .q-antes { margin-bottom: 12px; }
.q-tira-fila { display: flex; align-items: center; gap: 18px; } .q-tira-fila > .q-tira { flex: 1; min-width: 0; } .q-tira-fila > span:empty { display: none; }
/* en papel: la hoja de la pantalla sale sola; lo demás, sin botones */
.q-papel { display: none; }
.q-tabla { width: 100%; border-collapse: collapse; font-size: 13px; line-height: 1.35; } .q-tabla th, .q-tabla td { text-align: left; vertical-align: top; padding: 6px 8px; border: 1px solid var(--tono-b9c6d6); } .q-tabla small { display: block; color: var(--sec); font-size: 11.5px; margin-top: 1px; } .q-tabla thead th { font-weight: 600; color: var(--sec); border-width: 0 0 1px; } .q-tabla b { font-weight: 600; } .q-tabla b[data-tono=mal] { color: var(--rojo); } .q-tabla b[data-tono=cuidado] { color: var(--ambar); } .q-tabla .q-de th { background: var(--tono-edf3fa); font-weight: 700; }
.q-tabla:not(.q-nuevos) tr > :nth-child(1):not([colspan]) { width: 26px; } .q-tabla:not(.q-nuevos) tr > :nth-child(3) { width: 21%; } .q-tabla:not(.q-nuevos) tr > :nth-child(4) { width: 34%; } .q-nuevos tr > :nth-child(1) { width: 58%; } .q-nuevos td { height: 34px; }
@media print {
  .v-contenido:has(> .q-papel) > :not(.q-papel) { display: none !important; } .q-papel { display: block; margin: 0 !important; box-shadow: none !important; padding: 0 !important; border-radius: 0 !important; }
  .q-minuta, .q-hoja { font-size: 10pt !important; } .q-minuta li, .q-mini li, .q-tabla tr { break-inside: avoid; } .q-tabla { font-size: 9.5pt; } .q-tabla small, .q-mini small { font-size: 8.5pt; } .q-tabla thead { display: table-header-group; } .q-tabla .q-de { break-after: avoid; } .q-tabla .q-de th { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .q-minuta > header, .q-hoja > header { padding-bottom: 6pt; } .q-minuta section, .q-hoja section { break-inside: auto; margin-top: 9pt; } .q-minuta section h3, .q-hoja section h3 { break-after: avoid; margin-bottom: 3pt; } .q-minuta .q-renglon { margin: 5pt 0 0; font-size: 9.5pt; }
  .q-minuta li { display: grid; grid-template-columns: minmax(0, 1fr) 72mm; column-gap: 5mm; padding: 2.4pt 0; margin: 0 !important; border-bottom: .5pt solid var(--tono-dce4ee); } .q-minuta li small { display: contents; } .q-minuta li small > * { font-size: 8.8pt; line-height: 1.32; color: var(--sec); font-weight: 400; } .q-minuta li > span { grid-area: 1 / 1; } .q-minuta li .q-quien { grid-area: 1 / 2; } .q-minuta li .q-punto { display: none; } .q-minuta li small > :last-child:not(.q-quien) { grid-area: 2 / 1 / 3 / 3; }
  .q-minuta footer, .q-hoja footer { margin-top: 8pt; padding-top: 5pt; break-before: avoid; break-inside: avoid; }
  [data-app=acuerdos] .v-contenido :is(.v-boton, .v-capsula, .v-enlace, .v-filtros, .v-busca, input, .v-segmentos, .q-pasos, .q-tira, .q-ligas, .q-tres, .v-frase-acciones, .v-regresa) { display: none !important; } [data-app=acuerdos] .v-contenido :is(.v-panel, .q-aviso) { box-shadow: none !important; border: .5pt solid var(--tono-dce4ee); } [data-app=acuerdos] .v-contenido :is(li, .q-semanas, .v-panel:not(:has(li))) { break-inside: avoid; } [data-app=acuerdos] .v-contenido * { print-color-adjust: exact; -webkit-print-color-adjust: exact; } .q-orden-fijo, .q-fijo { position: static !important; max-height: none !important; overflow: visible !important; }
}
`;
if (globalThis.document && !document.getElementById('estilo-acuerdos')) { const s = document.createElement('style'); s.id = 'estilo-acuerdos'; s.textContent = CSS; document.head.querySelector('link[href$="propio.css"]').before(s); }
