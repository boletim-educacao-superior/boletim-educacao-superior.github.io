// Painel do Radar da Educação Superior.
// Lê dados/itens.json e dados/status.json (gerados pelo coletor) e filtra no navegador.
// Marcações ("sinalizada", "sem relevância" e "lida") são da equipe: ficam no servidor de acesso
// (acesso.js / acesso/Acesso.gs) e aparecem para todos, com quem marcou. A "última visita" fica no localStorage.

const VERSAO_APP = "20261215200905"; // carimbado por ferramentas/versao.py; conferido em acesso.js (conferirVersao)

const CONFIG = {
  // Repositório no GitHub ("usuario/repositorio"). Se vazio, é deduzido do
  // endereço do GitHub Pages (usuario.github.io/repositorio).
  repositorio: "boletim-educacao-superior/boletim-educacao-superior.github.io",
  arquivoWorkflow: "coleta.yml",
};

const PRIORIDADES = { urgente: 0, alta: 1, media: 2, baixa: 3 };
// O painel carrega até a média; a baixa nunca aparece. A média só entra quando a pessoa escolhe
// "Urgente, alta e média" no filtro (pedido do Diego, 26/10/2026): o padrão, os cartões, os contadores do menu
// e os avisos por e-mail continuam só com urgente e alta.
const PRIORIDADE_MINIMA = "media";
const ateAlta = (it) => PRIORIDADES[it.prioridade] <= PRIORIDADES.alta;
const ROTULO_PRIORIDADE = { urgente: "Urgente", alta: "Alta", media: "Média", baixa: "Baixa" };
// Nomes completos dos setores do CINEA (os itens trazem a forma curta, de config/regras.toml).
const NOME_SETOR = {
  Hub: "Hub de Integração e Relacionamento",
  "Inovação": "Inovação Pedagógica e Formação Continuada",
  Tecnologias: "Tecnologias e Experiências de Aprendizagem",
};

const estado = {
  itens: [],
  instituicoes: new Set(),
  lidos: new Map(),       // id da notícia → { por, nome, em } (quem da equipe leu primeiro)
  marcas: new Map(),      // id da notícia → { tipo, por, nome, em, motivo }
  ultimaVisita: null,
  somenteNovos: false,
  porData: false,  // "Notícias do período": da mais recente para a mais antiga, sem agrupar por prioridade
  visao: "inicio",
  pagina: 1,
};
const POR_PAGINA = 20;

const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------------ visões --
// Cada item do menu é um recorte. "Sinalizadas" e "Sem relevância" mostram tudo o que foi marcado,
// sem o filtro de período, para nada marcado ficar escondido.
const marca = (it) => estado.marcas.get(it.id)?.tipo;
const VISOES = {
  "inicio": {
    titulo: "Início",
    explica: "Notícias e atos normativos de impacto para a educação superior, monitorados diariamente em MEC, INEP, CNE, CAPES, " +
      "SEMESP, ABMES, ABED, FAPEMIG, CEE-MG e Diário Oficial da União.",
    filtro: (it) => marca(it) !== "irrelevante",
  },
  "sinalizadas": {
    titulo: "Relevantes", explica: "Notícias que alguém da equipe marcou como relevantes para acompanhar. Todos veem as mesmas.",
    filtro: (it) => marca(it) === "sinalizada", semPeriodo: true, semPrioridade: true,
  },
  "nao-lidas": {
    titulo: "Não lidas", explica: "O que ninguém da equipe abriu nem marcou como lido ainda.",
    filtro: (it) => !estado.lidos.has(it.id) && marca(it) !== "irrelevante",
  },
  "lidas": {
    titulo: "Lidas", explica: "O que alguém da equipe já abriu ou marcou como lido, com o nome de quem leu.",
    filtro: (it) => estado.lidos.has(it.id),
  },
  "sem-relevancia": {
    titulo: "Sem relevância", explica: "Notícias que a equipe marcou como fora do nosso interesse. Os motivos ajudam a ajustar as regras de triagem.",
    filtro: (it) => marca(it) === "irrelevante", semPeriodo: true, semPrioridade: true, comRotina: true,
  },
};

// Para quem criou a própria conta (perfil Usuário), relevantes e lidas são pessoais.
const EXPLICA_USUARIO = {
  "sinalizadas": "As notícias que você marcou como relevantes para acompanhar (só você vê).",
  "nao-lidas": "O que você ainda não abriu nem marcou como lido.",
  "lidas": "O que você já abriu ou marcou como lido (só você vê).",
  "sem-relevancia": "Notícias que a equipe do CINEA marcou como fora do escopo do Boletim.",
};

// ------------------------------------------------------------ armazenamento --
function lerLocal(chave, padrao) {
  try {
    const v = localStorage.getItem(chave);
    return v === null ? padrao : JSON.parse(v);
  } catch { return padrao; }
}
function gravarLocal(chave, valor) {
  try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* modo privado */ }
}

// ------------------------------------------------------------------- dados --
async function carregar() {
  const [itens, status, marcacoes] = await Promise.all([
    fetch("dados/itens.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : [])),
    fetch("dados/status.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    lerMarcacoes().catch(() => ({ marcas: [], lidos: [] })),
  ]);
  // Só urgentes e alta prioridade aparecem (pedido do Diego, 23/10/2026). Baixa e média continuam nos dados:
  // se as regras de triagem mudarem e um item subir de prioridade, ele passa a aparecer sozinho.
  estado.itens = itens.filter((it) => PRIORIDADES[it.prioridade] <= PRIORIDADES[PRIORIDADE_MINIMA] && !it.duplicado_de);
  aplicarMarcacoes(marcacoes.marcas);
  aplicarLidos(marcacoes.lidos);
  if (logado()) migrarLidosDoNavegador();
  // "Novos desde a sua última visita" vem do registro de acesso de quem entrou (servidor), não do navegador.
  // Visitante sem login não tem esse registro: o cartão pede para entrar.
  estado.ultimaVisita = logado() && Acesso.perfil.visita_anterior ? brasiliaParaData(Acesso.perfil.visita_anterior) : null;

  montarFiltros();
  restaurarFiltros();
  mostrarStatus(status);
  configurarBotaoColeta();
  irPara(location.hash);
  registrarEvento("abertura", estado.visao);
  registrarCliqueEmail();
}

const logado = () => !!Acesso.perfil;
/** acesso.js abriu o painel com o perfil guardado e o servidor mandou o atual: refaz "novas para você". */
function perfilAtualizado() {
  if (!painelIniciado || !estado.itens.length) return;
  estado.ultimaVisita = logado() && Acesso.perfil.visita_anterior ? brasiliaParaData(Acesso.perfil.visita_anterior) : null;
  render();
}
/** "2026-10-23 14:05:00" (horário de Brasília, como o servidor grava) → Date. */
function brasiliaParaData(t) {
  const d = new Date(String(t).replace(" ", "T") + "-03:00");
  return isNaN(d) ? null : d;
}

/** Marcações: a equipe vê tudo (com nomes); o visitante só o que está "sem relevância", para o Início esconder igual. */
async function lerMarcacoes() {
  if (logado()) return api("marcacoes");
  const r = await servidor("publico");
  return { marcas: r.irrelevantes.map((id) => ({ id, tipo: "irrelevante" })), lidos: [] };
}

function aplicarMarcacoes(lista) {
  estado.marcas = new Map(lista.map((m) => [m.id, m]));
}
function aplicarLidos(lista) {
  estado.lidos = new Map(lista.map((l) => [l.id, l]));
}
const eu = () => ({ por: Acesso.perfil.email, nome: Acesso.perfil.nome, em: new Date().toLocaleDateString("sv-SE") });

// Base compartilhada: busca de novo o que a equipe marcou a cada 90 s e quando a aba volta a ficar visível,
// para o que um colega marca aparecer sem recarregar a página.
const ATUALIZAR_MARCACOES_S = 90;
let ultimaFoto = "";
async function atualizarMarcacoes() {
  if (!painelIniciado || document.hidden || fila.lidas.size || fila.naoLidas.size || [...estado.marcas.values()].some((m) => m.pendente)) return;
  try {
    const r = await lerMarcacoes();
    const foto = JSON.stringify(r);
    if (foto === ultimaFoto) return;
    ultimaFoto = foto;
    aplicarMarcacoes(r.marcas);
    aplicarLidos(r.lidos);
    render();
  } catch { /* tenta na próxima */ }
}
setInterval(atualizarMarcacoes, ATUALIZAR_MARCACOES_S * 1000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) atualizarMarcacoes(); });

// Antes do login, "lido" ficava só no navegador. Na primeira entrada, leva esses lidos para o servidor.
function migrarLidosDoNavegador() {
  const antigos = lerLocal("radar.lidos", null);
  if (!Array.isArray(antigos)) return;
  const novos = antigos.filter((id) => !estado.lidos.has(id));
  novos.forEach((id) => estado.lidos.set(id, eu()));
  try { localStorage.removeItem("radar.lidos"); } catch { /* modo privado */ }
  if (novos.length) api("marcarLidos", novos, true).catch(() => {});
}

function ehNovo(it) {
  return estado.ultimaVisita ? new Date(it.visto_em) > estado.ultimaVisita : false;
}

// ---------------------------------------------------------------- uso do painel --
// Cada navegador ganha um número aleatório (sem nenhum dado pessoal); quem entrou é identificado pela sessão.
// O servidor junta tudo no relatório "Uso da plataforma" dos administradores.
function idVisitante() {
  let v = lerLocal("radar.visitante", null);
  if (!/^[a-z0-9]{10,40}$/.test(v || "")) {
    v = (crypto.randomUUID ? crypto.randomUUID() : `${Math.random()}${Date.now()}`).replace(/[^a-z0-9]/g, "").slice(0, 32);
    gravarLocal("radar.visitante", v);
  }
  return v;
}
/** Chegou por um link de aviso por e-mail (?via=email): registra o clique e limpa o endereço. */
function registrarCliqueEmail() {
  const q = new URLSearchParams(location.search);
  if (q.get("via") !== "email") return;
  const url = urlServidor();
  if (url && url !== "simulado") {
    fetch(url, { method: "POST", keepalive: true,
      body: JSON.stringify({ acao: "cliqueEmail", t: q.get("t") || "", k: q.get("k") || "", dispositivo: innerWidth < 720 ? "celular" : "computador" }) }).catch(() => {});
  }
  ["via", "t", "k"].forEach((n) => q.delete(n));
  history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash);
}
function registrarEvento(tipo, detalhe = "") {
  const url = urlServidor();
  if (!url) return;
  const corpo = { acao: "evento", visitante: idVisitante(), tipo, detalhe: String(detalhe).slice(0, 140),
                  dispositivo: innerWidth < 720 ? "celular" : "computador", sessao: Acesso.sessao || "" };
  if (url === "simulado") { window.SimuladorAcesso?.chamar(corpo); return; }
  // keepalive: o registro sai mesmo se a pessoa abrir a notícia e fechar a aba em seguida.
  fetch(url, { method: "POST", body: JSON.stringify(corpo), keepalive: true }).catch(() => {});
}

// ------------------------------------------------------------------ páginas --
// O endereço manda: #inicio, #relevantes, #nao-lidas, #lidas, #sem-relevancia ou #admin.
// #sinalizadas (nome antigo de Relevantes) continua funcionando.
const APELIDO_VISAO = { relevantes: "sinalizadas" };
function irPara(hash) {
  const bruto = String(hash || "").replace(/^#/, "") || "inicio";
  const nome = APELIDO_VISAO[bruto] || bruto;
  const admin = nome === "admin" && Acesso.perfil?.admin;
  const metodo = nome === "como-funciona", numeros = nome === "em-numeros";
  const avisos = nome === "avisos-email" && Acesso.perfil?.admin;
  $("pagina-radar").hidden = admin || metodo || numeros || avisos;
  $("pagina-avisos").hidden = !avisos;
  $("pagina-admin").hidden = !admin;
  $("pagina-metodo").hidden = !metodo;
  $("pagina-numeros").hidden = !numeros;
  if (metodo || numeros) {
    marcarMenu(nome);
    metodo ? abrirMetodo() : abrirNumeros();
    return;
  }
  if (admin) {
    marcarMenu(null);
    abrirPaginaAdmin();
    return;
  }
  if (avisos) {
    marcarMenu(null);
    abrirAvisosEmail();
    return;
  }
  let visao = VISOES[nome] ? nome : "inicio";
  if (visao !== "inicio" && !logado()) {  // Relevantes, Lidas etc. são de quem tem conta
    pedirLogin(`"${VISOES[visao].titulo}" é uma área para quem tem conta. Entre para acompanhar as notícias relevantes, lidas e sem relevância.`);
    visao = "inicio";
  }
  if (nome === "admin" && !admin) visao = "inicio";
  if (visao !== estado.visao) estado.pagina = 1;
  estado.visao = visao;
  marcarMenu(estado.visao);
  $("visao-titulo").textContent = VISOES[estado.visao].titulo;
  $("visao-explica").textContent = ehUsuario() && EXPLICA_USUARIO[estado.visao] || VISOES[estado.visao].explica;
  // Atalhos de prioridade e "novos" só fazem sentido no Início.
  $("pagina-radar").classList.toggle("visao-inicio", estado.visao === "inicio");
  render();
}
window.addEventListener("hashchange", () => {
  if (!painelIniciado) return;
  irPara(location.hash);
  window.scrollTo(0, 0);
  registrarEvento("visao", String(location.hash || "#inicio").slice(1));
});

// ------------------------------------------------------- página "Como funciona" --
// Lê dados/metodo.json, que o coletor gera a partir de config/regras.toml e config/fontes.toml.
let metodoCarregado = false;
function abrirMetodo() {
  if (metodoCarregado) return;
  fetch("dados/metodo.json?t=" + Date.now()).then((r) => r.json()).then((m) => {
    metodoCarregado = true;
    desenharMetodo(m);
  }).catch(() => { $("metodo-corpo").textContent = "Não foi possível carregar esta página agora. Tente novamente em instantes."; });
}

function desenharMetodo(m) {
  const el = (tag, texto, classe) => { const e = document.createElement(tag); if (texto != null) e.textContent = texto; if (classe) e.className = classe; return e; };
  const raiz = $("metodo-corpo");
  raiz.replaceChildren();
  const bloco = (titulo, ...filhos) => { const s = el("section", null, "metodo-bloco"); s.append(el("h3", titulo), ...filhos); raiz.append(s); return s; };
  const lista = (itens) => { const u = el("ul"); itens.forEach((t) => { const li = el("li"); li.append(t); u.append(li); }); return u; };
  const negrito = (a, b) => { const f = document.createDocumentFragment(); f.append(el("b", a), " " + b); return f; };
  const detalhes = (titulo, termos) => { const d = el("details", null, "metodo-termos"); d.append(el("summary", titulo), el("p", termos.join(" · "))); return d; };

  bloco("Em resumo",
    el("p", "O Boletim lê todos os dias as fontes oficiais abaixo, junta tudo num só lugar e dá uma nota a cada publicação, comparando o título, o resumo " +
      "(e o texto completo, no caso do Diário Oficial) com listas de assuntos de interesse da educação superior. É uma triagem automática por palavras-chave, " +
      "sem inteligência artificial: serve para ajudar a equipe a não perder o que importa, e não substitui a leitura do ato original."),
    el("p", "Como toda triagem automática, pode errar para mais ou para menos. A equipe corrige marcando uma notícia como Relevante ou Sem relevância."));

  const porInst = new Map();
  m.fontes.forEach((f) => { if (!porInst.has(f.instituicao)) porInst.set(f.instituicao, []); porInst.get(f.instituicao).push(f); });
  const fontes = [...porInst].map(([inst, fs]) => {
    const noticias = fs.filter((f) => f.tipo === "Notícias");
    const dou = fs.filter((f) => f.tipo === "Diário Oficial");
    return negrito(inst, noticias.length ? "· " + (noticias[0].nome || "notícias do site") : "· Diário Oficial da União: " + dou.map((f) => f.nome).join("; "));
  });
  bloco("O que é monitorado", lista(fontes),
    el("p", "As coletas rodam automaticamente duas vezes por dia, e quem é da equipe pode pedir uma atualização na hora pelo botão no alto da página."));

  bloco("Como a prioridade é decidida",
    lista([
      negrito("Urgente", "· exige atenção rápida. Vale quando o ato do MEC ou de órgão ligado cita a PUC Minas; quando é um ato normativo (portaria, resolução, parecer, decreto) sobre educação a distância; quando trata de mudança estrutural (marco regulatório, diretrizes curriculares, instrumentos de avaliação, calendário do Enade, carga horária a distância); ou quando traz prazo ou convocação em tema prioritário vindo de órgão oficial."),
      negrito("Alta", "· o assunto afeta diretamente a educação superior. Chega a nota mínima de " + m.limiar_alta + " pontos somando os temas encontrados. Regras oficiais sobre inteligência artificial (MEC, CNE, INEP ou DOU) também entram aqui."),
      negrito("Média", "· há relação com o tema, mas o impacto é menor (nota a partir de " + m.limiar_media + "). Aparece nos filtros, não no Início padrão."),
      negrito("Baixa", "· pouca ou nenhuma relação. Fica guardada, mas não é exibida.")]));

  const temas = el("div", null, "metodo-temas");
  m.temas.forEach((t) => {
    const c = el("div", null, "metodo-tema"), p = el("p");
    p.append(el("b", t.nome), " · vale " + t.peso + " pontos");
    c.append(p, detalhes("Ver palavras buscadas (" + t.termos.length + ")", t.termos));
    temas.append(c);
  });
  bloco("O que ele procura", el("p", "Cada tema encontrado soma pontos à notícia (uma vez por tema). As palavras são comparadas sem acento e sem diferenciar maiúsculas."), temas);

  bloco("O que rebaixa uma notícia",
    lista([
      negrito("Educação básica e assuntos administrativos", "· tiram " + m.ruido.peso + " pontos (por exemplo ensino fundamental, merenda, licitações)."),
      negrito("Atos de rotina de outras instituições", "· tiram " + m.rotina.peso + " pontos (por exemplo autorização ou reconhecimento de um curso específico em outra faculdade). Podem ser ocultados no filtro da página inicial.")]),
    detalhes("Palavras de educação básica e administrativas", m.ruido.termos),
    detalhes("Palavras de atos de rotina", m.rotina.termos));
}

// ------------------------------------------------------------ página "Em números" --
// Lê dados/numeros.json (o coletor refaz a cada coleta). Só desenha: nenhuma conta de regra mora aqui.
let numerosCarregado = false;
function abrirNumeros() {
  if (numerosCarregado) return;
  fetch("dados/numeros.json?t=" + Date.now()).then((r) => r.json()).then((n) => {
    numerosCarregado = true;
    desenharNumeros(n);
  }).catch(() => { $("numeros-corpo").textContent = "Não foi possível carregar os números agora. Tente novamente em instantes."; });
}

function desenharNumeros(n) {
  const el = (tag, texto, classe) => { const e = document.createElement(tag); if (texto != null) e.textContent = texto; if (classe) e.className = classe; return e; };
  const fmt = (v) => Number(v).toLocaleString("pt-BR");
  const raiz = $("numeros-corpo");
  raiz.replaceChildren();
  const bloco = (titulo, nota, ...filhos) => {
    const s = el("section", null, "metodo-bloco");
    s.append(el("h3", titulo));
    if (nota) s.append(el("p", nota, "numeros-nota"));
    s.append(...filhos); raiz.append(s); return s;
  };

  // Cartões
  const cartoes = el("div", null, "numeros-cartoes");
  const cartao = (valor, rotulo, apoio) => { const c = el("div", null, "numeros-cartao"); c.append(el("div", valor, "numeros-valor"), el("div", rotulo, "numeros-rotulo")); if (apoio) c.append(el("div", apoio, "numeros-apoio")); cartoes.append(c); };
  const sel = n.prioridade.urgente + n.prioridade.alta;
  cartao(fmt(n.total), "publicações analisadas", "desde " + n.desde.split("-").reverse().join("/"));
  cartao(fmt(sel), "selecionadas como destaque", "urgentes e de prioridade alta (" + (n.total ? Math.round(sel * 100 / n.total) : 0) + "% do total)");
  cartao(fmt(n.prioridade.urgente), "urgentes", "pedem atenção rápida");
  cartao(fmt(n.coleta.analisadas), "lidas na última coleta", "em todas as fontes monitoradas");
  raiz.append(cartoes);

  // Barras horizontais simples: uma cor, valor escrito ao lado.
  const barras = (linhas, cor) => {
    const max = Math.max(1, ...linhas.map((l) => l.valor));
    const g = el("div", null, "numeros-barras");
    linhas.forEach((l) => {
      const r = el("div", null, "numeros-linha");
      const trilho = el("div", null, "numeros-trilho"), b = el("div", null, "numeros-barra");
      b.style.width = Math.max(l.valor ? 2 : 0, l.valor * 100 / max) + "%";
      b.style.background = l.cor || cor;
      trilho.append(b);
      r.append(el("span", l.nome, "numeros-nome"), trilho, el("span", fmt(l.valor) + (l.extra ? " " + l.extra : ""), "numeros-num"));
      g.append(r);
    });
    return g;
  };

  bloco("Como as publicações foram classificadas",
    "Cada publicação recebe uma prioridade. Só urgentes e altas entram no Início e nos avisos por e-mail.",
    barras([
      { nome: "Urgente", valor: n.prioridade.urgente, cor: "var(--urgente)" },
      { nome: "Alta", valor: n.prioridade.alta, cor: "var(--alta)" },
      { nome: "Média", valor: n.prioridade.media, cor: "var(--media)" },
      { nome: "Baixa", valor: n.prioridade.baixa, cor: "var(--baixa)" }]));

  // Coluna por dia (últimos 30 dias): publicações novas e, em destaque, as selecionadas
  const dias = n.por_dia, maxD = Math.max(1, ...dias.map((d) => d.novas));
  const W = 640, H = 150, base = 128, larg = W / dias.length;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("class", "numeros-svg"); svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Publicações novas por dia nos últimos 30 dias");
  const ret = (x, y, w, h, cor, tip) => { const r = document.createElementNS(NS, "rect"); r.setAttribute("x", x); r.setAttribute("y", y); r.setAttribute("width", w); r.setAttribute("height", Math.max(0, h)); r.setAttribute("rx", 2); r.setAttribute("fill", cor); const t = document.createElementNS(NS, "title"); t.textContent = tip; r.append(t); svg.append(r); };
  dias.forEach((d, i) => {
    const x = i * larg + 2, w = larg - 4, h = d.novas * (base - 12) / maxD, hs = d.selecionadas * (base - 12) / maxD;
    const tip = d.data.split("-").reverse().join("/") + ": " + d.novas + " novas, " + d.selecionadas + " em destaque";
    ret(x, base - h, w, h, "var(--media-fundo)", tip);
    if (d.selecionadas) ret(x, base - hs, w, hs, "var(--alta)", tip);
    if (i % 5 === 0 || i === dias.length - 1) { const t = document.createElementNS(NS, "text"); t.setAttribute("x", x + w / 2); t.setAttribute("y", 144); t.setAttribute("text-anchor", "middle"); t.setAttribute("class", "numeros-eixo"); t.textContent = d.data.slice(8) + "/" + d.data.slice(5, 7); svg.append(t); }
  });
  const leg = el("p", null, "numeros-legenda");
  leg.append(el("span", "■ ", "leg-alta"), "em destaque (urgente ou alta)   ", el("span", "■ ", "leg-novas"), "demais publicações novas");
  bloco("Publicações novas por dia", "O que o Boletim encontrou a cada dia nos últimos 30 dias.", svg, leg);

  bloco("Publicações por mês", "Total lido em cada mês e quantas foram selecionadas como destaque.",
    barras(n.por_mes.map((m) => ({ nome: m.mes, valor: m.total, extra: "(" + fmt(m.destaque) + " em destaque)" })), "var(--marca)"));

  bloco("Destaques por fonte", "Quantas publicações de cada fonte viraram urgente ou alta.",
    barras(n.por_instituicao.map((i) => ({ nome: i.instituicao, valor: i.destaque, extra: "de " + fmt(i.total) })), "var(--alta)"));

  bloco("Assuntos mais frequentes nos destaques", "Os temas que mais aparecem entre as publicações urgentes e altas (uma publicação pode ter mais de um tema).",
    barras(n.por_tema.map((t) => ({ nome: t.tema, valor: t.destaque })), "var(--marca)"));

  raiz.append(el("p", "Atualizado em " + new Date(n.gerado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) + ", a cada coleta.", "numeros-nota"));
}

// Largura de celular: menu rolando para o lado e paginação compacta.
const CELULAR = matchMedia("(max-width: 720px)");
CELULAR.addEventListener?.("change", () => painelIniciado && render());
const MENU = document.querySelector(".menu-principal");
function bordasMenu() {
  const fim = MENU.scrollWidth - MENU.clientWidth;
  MENU.classList.toggle("tem-antes", MENU.scrollLeft > 4);
  MENU.classList.toggle("tem-mais", MENU.scrollLeft < fim - 4);
}
MENU.addEventListener("scroll", bordasMenu, { passive: true });
window.addEventListener("resize", bordasMenu);

function marcarMenu(visao) {
  document.querySelectorAll(".menu-principal [data-visao]").forEach((a) => {
    const atual = a.dataset.visao === visao;
    a.classList.toggle("ativo", atual);
    atual ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
    // No celular o menu rola para o lado: traz a aba aberta para a vista, sem mexer na página.
    if (atual && CELULAR.matches) {
      const nav = a.parentElement;
      nav.scrollLeft = Math.max(0, a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2);
    }
  });
  bordasMenu();
}

function atualizarContadores() {
  // Relevantes e Sem relevância contam tudo o que foi marcado; Não lidas e Lidas, só urgente e alta (o padrão).
  const conta = (v) => estado.itens.filter((it) => VISOES[v].filtro(it) && (VISOES[v].semPrioridade || ateAlta(it))).length;
  for (const v of ["sinalizadas", "nao-lidas", "lidas", "sem-relevancia"]) {
    const n = conta(v);
    $(`c-${v}`).textContent = n ? n : "";
  }
  bordasMenu();  // os números mudam a largura das abas
}

// ----------------------------------------------------------------- filtros --
/** Quantas notícias urgentes e de prioridade alta há em cada valor (o padrão do painel). Valores que só existem na
 *  média entram no fim com 0, para o filtro funcionar também com "Urgente, alta e média". */
function contar(chave) {
  const c = new Map();
  for (const it of estado.itens) {
    for (const v of [].concat(it[chave] || [])) c.set(v, (c.get(v) || 0) + (ateAlta(it) ? 1 : 0));
  }
  return [...c.entries()].sort((a, b) => b[1] - a[1]);
}

function montarFiltros() {
  for (const [sel, chave] of [["f-setor", "setores"], ["f-tema", "temas"], ["f-tipo", "tipo"]]) {
    for (const [v, n] of contar(chave)) {
      const o = document.createElement("option");
      o.value = v; o.textContent = `${NOME_SETOR[v] && chave === "setores" ? NOME_SETOR[v] : v}${n ? ` (${n})` : ""}`;
      $(sel).appendChild(o);
    }
  }
  const caixa = $("f-instituicoes");
  for (const [v, n] of contar("instituicao")) {
    const b = document.createElement("button");
    b.className = "chip"; b.type = "button"; b.dataset.valor = v;
    b.setAttribute("aria-pressed", "false");
    b.innerHTML = n ? `${v}<span class="qtd">${n}</span>` : v;
    b.addEventListener("click", () => {
      estado.instituicoes.has(v) ? estado.instituicoes.delete(v) : estado.instituicoes.add(v);
      b.setAttribute("aria-pressed", String(estado.instituicoes.has(v)));
      estado.pagina = 1;
      render();
    });
    caixa.appendChild(b);
  }
  for (const id of ["f-busca", "f-prioridade", "f-setor", "f-tema", "f-tipo", "f-periodo", "f-rotina"]) {
    $(id).addEventListener(id === "f-busca" ? "input" : "change", () => { estado.somenteNovos = false; estado.porData = false; estado.pagina = 1; render(); });
  }
  document.querySelectorAll("[data-atalho]").forEach((b) =>
    b.addEventListener("click", () => aplicarAtalho(b.dataset.atalho)));
  $("btn-limpar").addEventListener("click", () => aplicarAtalho("limpar"));
  ligarInfos();
  $("btn-csv").addEventListener("click", exportarCSV);
  // Visitante: o cartão de novidades leva à entrada (não há registro de visita sem login).
  if (!logado()) {
    $("n-novos-rot").textContent = "Entre para ver o que chegou desde a sua última visita";
    $("n-novos").textContent = "🔒";
  }
  // Botão "Buscar" (e Enter): a busca já filtra enquanto se digita; o botão confirma e leva ao resultado.
  $("form-busca").addEventListener("submit", () => {
    if ($("f-busca").value.trim()) registrarEvento("busca", $("f-busca").value.trim().slice(0, 80));
    estado.somenteNovos = false; estado.porData = false; estado.pagina = 1; render();
    $("contagem").scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

// Balões dos (i) (data-info = id do balão): abrem logo abaixo do botão clicado, sem sair da tela;
// fecham ao clicar fora, com Esc ou ao rolar a página. O mesmo balão serve a mais de um (i).
function ligarInfos() {
  let aberto = null;  // { pop, botao }
  const fechar = () => {
    if (!aberto) return;
    aberto.pop.hidden = true; aberto.botao.setAttribute("aria-expanded", "false"); aberto = null;
  };
  document.querySelectorAll(".botao-info[data-info]").forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    const pop = $(b.dataset.info), mesmo = aberto && aberto.botao === b;
    fechar();
    if (mesmo) return;
    pop.hidden = false;
    const r = b.getBoundingClientRect(), largura = pop.offsetWidth;
    pop.style.left = Math.max(16, Math.min(r.left - 8, innerWidth - largura - 16)) + "px";
    pop.style.top = r.bottom + 6 + "px";
    b.setAttribute("aria-expanded", "true");
    aberto = { pop, botao: b };
  }));
  document.addEventListener("click", (e) => { if (aberto && !aberto.pop.contains(e.target)) fechar(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && aberto) { const b = aberto.botao; fechar(); b.focus(); } });
  addEventListener("scroll", fechar, { passive: true });
  addEventListener("resize", fechar);
}

function aplicarAtalho(nome) {
  $("f-busca").value = ""; $("f-tema").value = ""; $("f-setor").value = ""; $("f-tipo").value = "";
  $("f-rotina").checked = true;
  estado.instituicoes.clear();
  document.querySelectorAll(".chip[data-valor]").forEach((c) => c.setAttribute("aria-pressed", "false"));
  if (nome === "novos" && !logado()) {
    pedirLogin("Para ver o que é novo desde a sua última visita, entre com seu usuário: a última visita é registrada no login.");
    return;
  }
  estado.somenteNovos = nome === "novos";
  estado.porData = nome === "todos";
  // Cada cartão mostra só o que conta: "Notícias do período" inclui a média.
  $("f-prioridade").value = nome === "urgente" || nome === "alta" ? nome : nome === "todos" ? "media+" : "alta+";
  if (nome === "limpar") $("f-periodo").value = PERIODO_INICIAL;
  estado.pagina = 1;
  render();
}

// Todo mundo (com ou sem login) abre igual: urgente e alta dos últimos 30 dias, urgentes primeiro
// (pedido do Diego, 26/10/2026). Os filtros não são guardados entre uma visita e outra.
const PRIORIDADE_INICIAL = "alta+";
const PERIODO_INICIAL = "30";
function restaurarFiltros() {
  $("f-prioridade").value = PRIORIDADE_INICIAL;
  $("f-periodo").value = PERIODO_INICIAL;
}

function semAcento(s) {
  return (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function filtrar() {
  const visao = VISOES[estado.visao];
  const busca = semAcento($("f-busca").value.trim());
  const prio = visao.semPrioridade ? "" : $("f-prioridade").value;
  const tema = $("f-tema").value;
  const setor = $("f-setor").value;
  const tipo = $("f-tipo").value;
  const dias = visao.semPeriodo ? "" : $("f-periodo").value;
  const ocultarRotina = $("f-rotina").checked && !visao.comRotina;
  const limite = limitePeriodo(dias);
  // "alta+" e "media+" somam as de cima; "urgente", "alta" e "media" mostram uma só (pedido do Diego, 27/10/2026).
  const aceitas = { urgente: ["urgente"], alta: ["alta"], media: ["media"],
                    "alta+": ["urgente", "alta"], "media+": ["urgente", "alta", "media"] }[prio];

  const lista = estado.itens.filter((it) => {
    if (!visao.filtro(it)) return false;
    if (estado.somenteNovos && !ehNovo(it)) return false;
    if (aceitas && !aceitas.includes(it.prioridade)) return false;
    if (estado.instituicoes.size && !estado.instituicoes.has(it.instituicao)) return false;
    if (tema && !(it.temas || []).includes(tema)) return false;
    if (setor && !(it.setores || []).includes(setor)) return false;
    if (tipo && it.tipo !== tipo) return false;
    if (limite && (it.data || "") < limite) return false;
    if (ocultarRotina && it.rotina && it.prioridade !== "urgente" && !marca(it)) return false;
    if (busca && !semAcento(`${it.titulo} ${it.resumo} ${it.orgao} ${it.fonte}`).includes(busca)) return false;
    return true;
  });
  // Urgentes primeiro, depois alta; dentro de cada uma, da mais recente para a mais antiga (os itens já vêm por data).
  if (estado.porData && !visao.semPrioridade)
    return lista.sort((a, b) => (b.data || "").localeCompare(a.data || "") || PRIORIDADES[a.prioridade] - PRIORIDADES[b.prioridade]);
  return visao.semPrioridade ? lista : lista.sort((a, b) => PRIORIDADES[a.prioridade] - PRIORIDADES[b.prioridade]);
}

// -------------------------------------------------------------- renderização --
function formatarData(iso) {
  if (!iso) return "";
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

function render() {
  atualizarContadores();
  const visiveis = filtrar();
  preencherCartoes();
  const paginas = Math.max(1, Math.ceil(visiveis.length / POR_PAGINA));
  estado.pagina = Math.min(Math.max(1, estado.pagina), paginas);
  const ini = (estado.pagina - 1) * POR_PAGINA;
  const total = estado.somenteNovos ? `${visiveis.length} item(ns) novo(s) desde sua última visita`
    : `${visiveis.length} item(ns) com os filtros atuais`;
  $("contagem").textContent = visiveis.length > POR_PAGINA
    ? `${total} · mostrando ${ini + 1}–${Math.min(ini + POR_PAGINA, visiveis.length)}` : total;
  montarPaginacao(paginas);

  const lista = $("lista");
  lista.replaceChildren();
  if (!visiveis.length) {
    const li = document.createElement("li");
    li.className = "vazio";
    const vazio = {
      "sinalizadas": 'Nenhuma notícia marcada como relevante. Use "☆ Relevante" numa notícia para a equipe acompanhar.',
      "sem-relevancia": "Nada foi marcado como sem relevância.",
      "lidas": "Você ainda não leu nenhuma notícia com esses filtros.",
      "nao-lidas": "Você já leu tudo o que aparece com esses filtros.",
    }[estado.visao];
    li.textContent = !estado.itens.length ? "Ainda não há dados. Rode a primeira coleta."
      : vazio || "Nenhum item com esses filtros. Experimente ampliar o período ou limpar os filtros.";
    lista.appendChild(li);
    return;
  }
  const frag = document.createDocumentFragment();
  for (const it of paginaAtual(visiveis)) frag.appendChild(montarItem(it));
  lista.appendChild(frag);
}

/**
 * Cartões do Início: o número segue o período do filtro ("nos últimos 30 dias"); a linha de baixo
 * dá a referência do ano ("72 desde janeiro"), para ter noção de escala. Sem relevância não conta.
 */
function preencherCartoes() {
  const periodo = $("f-periodo").value, limite = limitePeriodo(periodo);
  // "Notícias do período" conta tudo o que o painel mostra, média inclusive (pedido do Diego, 27/10/2026).
  // Seguem também "Ocultar atos de rotina do DOU", para o número bater com a lista que o cartão abre.
  const rotina = $("f-rotina").checked;
  const todos = estado.itens.filter((it) => marca(it) !== "irrelevante"
    && !(rotina && it.rotina && it.prioridade !== "urgente" && !marca(it)));
  const validos = todos.filter(ateAlta);
  const conta = (lista) => lista.filter((it) => !limite || (it.data || "") >= limite).length;
  $("n-urgente").textContent = conta(validos.filter((it) => it.prioridade === "urgente"));
  $("n-alta").textContent = conta(validos.filter((it) => it.prioridade === "alta"));
  $("n-total").textContent = conta(todos);
  const PERIODO_CURTO = { "7": "últimos 7 dias", "30": "últimos 30 dias", "90": "últimos 90 dias", "180": "últimos 6 meses",
                          "365": "últimos 12 meses", "ano": "desde janeiro" };
  $("n-total-rot").textContent = `Urgentes, alta e média prioridade · ${PERIODO_CURTO[periodo] || "todo o histórico"}`;
  // Legenda simples (pedido do Diego, 26/10/2026): "Indicadores dos últimos 30 dias. Para mudar, use o filtro "Período"."
  const maisAntigo = todos.reduce((m, it) => (it.data && it.data < m ? it.data : m), "9999-12-31");
  const NOME_PERIODO = { "7": "dos últimos 7 dias", "30": "dos últimos 30 dias", "90": "dos últimos 90 dias",
                         "180": "dos últimos 6 meses", "365": "dos últimos 12 meses",
                         "ano": `de ${new Date().getFullYear()} (desde janeiro)` };
  $("resumo-periodo").innerHTML = `Indicadores <b>${NOME_PERIODO[periodo] || `de todo o histórico (desde ${formatarData(maisAntigo)})`}</b>. ` +
    'Para mudar, use o filtro "Período".';
  if (logado()) {
    $("n-novos").textContent = estado.itens.filter((it) => ehNovo(it) && ateAlta(it)).length;
    $("n-novos-det").textContent = estado.ultimaVisita
      ? `desde ${estado.ultimaVisita.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`
      : "esta é a sua primeira visita";
  }
}

/** Data mais antiga do período escolhido ("" = sem limite). */
function limitePeriodo(dias) {
  return !dias ? "" : dias === "ano" ? `${new Date().getFullYear()}-01-01`
    : new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10);
}

function paginaAtual(lista) {
  return lista.slice((estado.pagina - 1) * POR_PAGINA, estado.pagina * POR_PAGINA);
}

/** « Anterior · 1 … 4 5 6 … 204 · Próxima » — 20 notícias por página. */
function montarPaginacao(paginas) {
  const nav = $("paginacao");
  nav.hidden = paginas <= 1;
  if (paginas <= 1) { nav.replaceChildren(); return; }
  const p = estado.pagina, raio = CELULAR.matches ? 1 : 2;  // no celular, só as vizinhas, para caber numa linha
  const numeros = [...new Set([1, paginas, ...Array.from({ length: 2 * raio + 1 }, (_, i) => p - raio + i)])].filter((n) => n >= 1 && n <= paginas).sort((a, b) => a - b);
  const botao = (rotulo, destino, extra = "") =>
    `<button type="button" class="pag${extra}" data-pagina="${destino}"${destino === p && !extra ? ' aria-current="page"' : ""}` +
    `${extra ? ` aria-label="${destino < p ? "Página anterior" : "Próxima página"}"` : ""}` +
    `${destino < 1 || destino > paginas ? " disabled" : ""}>${rotulo}</button>`;
  let html = botao('<span class="pag-longo">‹ Anterior</span><span class="pag-curto">‹</span>', p - 1, " pag-seta");
  numeros.forEach((n, i) => {
    if (i && n - numeros[i - 1] > 1) html += '<span class="pag-reticencias">…</span>';
    html += botao(String(n), n);
  });
  html += botao('<span class="pag-longo">Próxima ›</span><span class="pag-curto">›</span>', p + 1, " pag-seta");
  nav.innerHTML = html;
  nav.querySelectorAll("[data-pagina]").forEach((b) => b.addEventListener("click", () => {
    estado.pagina = Number(b.dataset.pagina);
    render();
    $("contagem").scrollIntoView({ block: "start" });
  }));
}

function montarItem(it) {
  const el = $("tpl-item").content.firstElementChild.cloneNode(true);
  el.dataset.id = it.id;
  el.classList.add(`p-${it.prioridade}`);
  if (ehNovo(it)) el.classList.add("e-novo");
  el.querySelector(".badge-prio").textContent = ROTULO_PRIORIDADE[it.prioridade];
  el.querySelector(".badge-inst").textContent = it.instituicao;
  el.querySelector(".item-tipo").textContent = it.tipo;
  const t = el.querySelector(".item-data");
  t.textContent = formatarData(it.data); t.dateTime = it.data;
  const a = el.querySelector(".item-titulo a");
  a.href = it.link; a.textContent = it.titulo;
  a.addEventListener("click", () => {
    registrarEvento("noticia", `${it.instituicao}|${it.prioridade}|${it.titulo.slice(0, 100)}`);
    if (logado() && !estado.lidos.has(it.id)) marcarLidos([it.id], true);
  });
  el.querySelector(".motivo").textContent = it.motivo_urgencia ? `⚑ ${it.motivo_urgencia}` : "";
  el.querySelector(".item-resumo").textContent = it.resumo ? it.resumo.slice(0, 320) + (it.resumo.length > 320 ? "…" : "") : "";
  const setores = el.querySelector(".setores");
  for (const s of it.setores || []) {
    const span = document.createElement("span");
    span.className = "tag-setor"; span.textContent = s; span.title = `Setor indicado: ${NOME_SETOR[s] || s}`;
    setores.appendChild(span);
  }
  const temas = el.querySelector(".temas");
  for (const tm of it.temas || []) {
    const s = document.createElement("span"); s.className = "tag"; s.textContent = tm; temas.appendChild(s);
  }
  const org = el.querySelector(".orgao");
  org.textContent = [it.fonte, it.orgao, it.tambem?.length ? `também em ${it.tambem.join(", ")}` : ""].filter(Boolean).join(" · ");
  org.title = org.textContent;
  if (!logado()) {
    // Visitante: os botões aparecem com cadeado e explicam que é preciso entrar.
    const precisa = { "btn-sinalizar": "Para marcar como relevante, você precisa estar logado. Não tem conta? Crie a sua, é grátis.",
                      "btn-irrelevante": "Para marcar como sem relevância, você precisa estar logado.",
                      "btn-lido": "Para marcar como lida, você precisa estar logado. Não tem conta? Crie a sua, é grátis." };
    for (const [classe, texto] of Object.entries(precisa)) {
      const b = el.querySelector(`.${classe}`);
      b.classList.add("bloqueada");
      b.title = texto;
      b.addEventListener("click", () => pedirLogin(texto));
    }
    pintarItem(el, it);
    return el;
  }
  el.querySelector(".btn-sinalizar").addEventListener("click", () => alternarMarca(it, "sinalizada"));
  if (ehUsuario()) {
    const b = el.querySelector(".btn-irrelevante");
    b.classList.add("bloqueada");
    b.title = "Só a equipe do CINEA marca notícias como sem relevância (vale para todos).";
    b.addEventListener("click", () => aviso(b.title));
    el.querySelector(".btn-lido").addEventListener("click", () => marcarLidos([it.id], !estado.lidos.has(it.id)));
    pintarItem(el, it);
    return el;
  }
  el.querySelector(".btn-irrelevante").addEventListener("click", () =>
    marca(it) === "irrelevante" ? alternarMarca(it, "irrelevante") : pedirMotivo(it));
  el.querySelector(".btn-lido").addEventListener("click", () => marcarLidos([it.id], !estado.lidos.has(it.id)));
  pintarItem(el, it);
  return el;
}

/** Atualiza só a aparência de um item (marcas e lido), sem refazer a lista. */
function pintarItem(el, it) {
  const m = estado.marcas.get(it.id), lido = estado.lidos.has(it.id);
  el.classList.toggle("lido", lido);
  el.classList.toggle("sinalizada", m?.tipo === "sinalizada");
  el.classList.toggle("irrelevante", m?.tipo === "irrelevante");
  const s = el.querySelector(".btn-sinalizar");
  if (!logado()) {  // visitante: rótulos fixos com cadeado; nada de nomes da equipe
    s.textContent = "🔒 Relevante";
    el.querySelector(".btn-irrelevante").textContent = "🔒 Sem relevância";
    el.querySelector(".btn-lido").textContent = "🔒 Marcar como lida";
    el.querySelector(".marca-info").textContent = "";
    return;
  }
  s.textContent = m?.tipo === "sinalizada" ? "★ Relevante" : "☆ Relevante";
  s.setAttribute("aria-pressed", String(m?.tipo === "sinalizada"));
  s.title = m?.tipo === "sinalizada" ? "Desmarcar como relevante (para toda a equipe)" : "Marcar como relevante para a equipe acompanhar";
  el.querySelector(".btn-irrelevante").textContent = ehUsuario() ? "🔒 Sem relevância"
    : m?.tipo === "irrelevante" ? "↺ Desfazer “sem relevância”" : "Sem relevância";
  el.querySelector(".btn-lido").textContent = lido ? "Marcar como não lida" : "Marcar como lida";
  const info = el.querySelector(".marca-info");
  info.className = "marca-info" + (m ? ` marca-${m.tipo}` : "");
  const quando = (x) => (x.em ? ` em ${formatarData(String(x.em).slice(0, 10))}` : "");
  const quem = (x) => (x.por && x.por === Acesso.perfil?.email ? "você" : x.nome || x.por);
  const partes = [];
  if (m) partes.push(m.pendente ? "Salvando…"
    : m.tipo === "irrelevante" && !m.por ? "Marcada pela equipe como sem relevância"
    : `${m.tipo === "sinalizada" ? "Relevante" : "Sem relevância"} por ${quem(m)}${quando(m)}${m.motivo ? ` · “${m.motivo}”` : ""}`);
  if (lido) { const l = estado.lidos.get(it.id); partes.push(`Lida por ${quem(l)}${quando(l)}`); }
  info.textContent = partes.join(" · ");
}

function repintar(id) {
  const it = estado.itens.find((x) => x.id === id);
  const el = document.querySelector(`#lista [data-id="${CSS.escape(id)}"]`);
  if (it && el) pintarItem(el, it);
}

// ---------------------------------------------------------------- marcações --
// A tela muda na hora; o servidor (que leva alguns segundos) confirma depois. Se der erro, desfaz e avisa.
async function alternarMarca(it, tipo, motivo = "") {
  const antes = estado.marcas.get(it.id);
  const ativo = antes?.tipo !== tipo;
  if (ativo) estado.marcas.set(it.id, { id: it.id, tipo, por: Acesso.perfil.email, nome: Acesso.perfil.nome, motivo, pendente: true });
  else estado.marcas.delete(it.id);
  repintar(it.id); atualizarContadores();
  try {
    aplicarMarcacoes(await api("marcar", it.id, tipo, ativo, motivo, it.titulo, it.link));
    aviso(ativo ? (tipo === "sinalizada" ? (ehUsuario() ? "Marcada como relevante para você acompanhar." : "Marcada como relevante para a equipe.")
      : "Marcada como sem relevância.") : "Marcação desfeita.");
  } catch (e) {
    antes ? estado.marcas.set(it.id, antes) : estado.marcas.delete(it.id);
    aviso(`Não foi possível salvar: ${e.message}`, true);
  }
  // Sair ou entrar no recorte atual (ex.: tirar a sinalização dentro de "Sinalizadas") refaz a lista.
  render();
}

const SUGESTOES_MOTIVO = ["Ato de outra instituição", "Educação básica", "Fora do nosso escopo", "Notícia repetida", "Evento sem relação"];
let itemMotivo = null;
function pedirMotivo(it) {
  itemMotivo = it;
  $("irr-noticia").textContent = it.titulo;
  $("irr-motivo").value = "";
  $("irr-sugestoes").innerHTML = SUGESTOES_MOTIVO.map((s) => `<button type="button" class="chip">${escapar(s)}</button>`).join("");
  $("irr-sugestoes").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { $("irr-motivo").value = b.textContent; }));
  $("dlg-irrelevante").showModal();
  $("irr-motivo").focus();
}
$("form-irrelevante").addEventListener("submit", (ev) => {
  ev.preventDefault();
  $("dlg-irrelevante").close();
  if (itemMotivo) alternarMarca(itemMotivo, "irrelevante", $("irr-motivo").value.trim());
});

// Lidas: a tela muda na hora e os pedidos ao servidor são juntados (um clique atrás do outro vira um pedido só).
const fila = { lidas: new Set(), naoLidas: new Set(), timer: null };
function marcarLidos(ids, lido) {
  for (const id of ids) {
    if (lido) { if (!estado.lidos.has(id)) estado.lidos.set(id, eu()); } else estado.lidos.delete(id);
    (lido ? fila.lidas : fila.naoLidas).add(id);
    (lido ? fila.naoLidas : fila.lidas).delete(id);
  }
  clearTimeout(fila.timer);
  fila.timer = setTimeout(enviarLidos, 1200);
  if (ids.length === 1 && estado.visao !== "lidas" && estado.visao !== "nao-lidas") { repintar(ids[0]); atualizarContadores(); }
  else render();
}
async function enviarLidos() {
  const lidas = [...fila.lidas], naoLidas = [...fila.naoLidas];
  fila.lidas.clear(); fila.naoLidas.clear();
  try {
    if (lidas.length) await api("marcarLidos", lidas, true);
    if (naoLidas.length) await api("marcarLidos", naoLidas, false);
  } catch (e) {
    aviso(`Não foi possível salvar as notícias lidas: ${e.message}`, true);
  }
}
// Se a pessoa fechar a aba logo depois de marcar, ainda tenta mandar.
window.addEventListener("pagehide", () => { if (fila.lidas.size || fila.naoLidas.size) enviarLidos(); });

function aviso(texto, erro = false, duracao = erro ? 6000 : 2500) {
  let a = $("aviso");
  if (!a) {
    a = document.createElement("div");
    a.id = "aviso"; a.className = "aviso"; a.setAttribute("role", "status");
    document.body.appendChild(a);
  }
  a.textContent = texto;
  a.classList.toggle("aviso-erro", erro);
  a.classList.add("visivel");
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => a.classList.remove("visivel"), duracao);
}

// --------------------------------------------------------------- utilidades --
function mostrarStatus(status) {
  if (!status) { $("atualizado").textContent = "Sem informação de coleta"; return; }
  const quando = new Date(status.ultima_execucao);
  $("atualizado").textContent = `Notícias atualizadas em ${quando.toLocaleDateString("pt-BR")}, às ` +
    quando.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  mostrarAgenda(status.agenda);
  mostrarAvisoFontes(status);
  const falhas = status.fontes.filter((f) => !f.ok);
  $("status-resumo").textContent = falhas.length
    ? `· ${falhas.length} fonte(s) com erro`
    : `· todas as ${status.fontes.length} fontes ok`;
  const corpo = $("status-tabela");
  corpo.replaceChildren();
  for (const f of status.fontes) {
    const tr = document.createElement("tr");
    const situacao = f.ok ? '<span class="ok">ok</span>' : `<span class="erro">erro: ${escapar(f.erro)}</span>`;
    tr.innerHTML = `<td>${escapar(f.fonte)}</td><td>${situacao}</td><td>${f.ok ? f.itens : "–"}</td>`;
    corpo.appendChild(tr);
  }
}

/** Faixa no alto quando uma fonte está há mais de um dia sem atualizar, para ninguém achar que "não saiu nada". */
function mostrarAvisoFontes(status) {
  const faixa = $("aviso-fontes"), UM_DIA = 24 * 60 * 60 * 1000;
  const longas = (status.fontes || []).filter((f) => !f.ok && f.falhando_desde && Date.now() - new Date(f.falhando_desde) > UM_DIA);
  if (!longas.length) { faixa.hidden = true; return; }
  const porFonte = new Map();
  longas.forEach((f) => { const d = new Date(f.falhando_desde); if (!porFonte.has(f.instituicao) || d < porFonte.get(f.instituicao)) porFonte.set(f.instituicao, d); });
  const partes = [...porFonte].map(([inst, d]) => `${inst} (desde ${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })})`);
  const plano_b = (status.fontes || []).some((f) => f.ok && f.instituicao.endsWith("(alternativa)"));
  faixa.textContent = `ⓘ ${partes.join(", ")} fora do ar${plano_b ? ": usando uma busca alternativa, que traz só os títulos." : ": publicações dessa fonte podem estar incompletas."}`;
  faixa.hidden = false;
}

/**
 * No (i) ao lado de "Notícias atualizadas em…": "As fontes são verificadas automaticamente todos os dias, às 4h17 e 10h17."
 * O horário vem do agendamento do GitHub (o coletor lê o coleta.yml), em horário de Brasília.
 */
function mostrarAgenda(ag) {
  if (!ag || !ag.horas?.length) return;
  const el = $("agenda");
  const proxima = proximaColeta(ag);
  el.textContent = `As fontes são verificadas automaticamente ${ag.descricao.charAt(0).toLowerCase()}${ag.descricao.slice(1)}.`;
  if (proxima) {
    $("proxima").innerHTML = `<b>Próxima atualização:</b> ${escapar(proxima)}.`;
    $("proxima").hidden = false;
  }
}

function proximaColeta(ag) {
  // "Agora" em Brasília (UTC-3, sem horário de verão).
  const agora = new Date(Date.now() - 3 * 3600e3);
  const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  for (let d = 0; d < 8; d++) {
    const dia = new Date(agora.getTime() + d * 864e5);
    if (!ag.dias.includes(dia.getUTCDay())) continue;
    for (const h of ag.horas) {
      const minutos = h * 60 + (ag.minuto || 0);
      if (d === 0 && minutos <= agora.getUTCHours() * 60 + agora.getUTCMinutes()) continue;
      const hora = `${h}h${ag.minuto ? String(ag.minuto).padStart(2, "0") : ""}`;
      return d === 0 ? `hoje às ${hora}` : d === 1 ? `amanhã às ${hora}` : `${DIAS[dia.getUTCDay()]} às ${hora}`;
    }
  }
  return "";
}

// "Verificar novas notícias" (só administradores; pedido do Diego, 29/10/2026): o servidor de acesso dispara a coleta
// no GitHub Actions (até 2 vezes por hora, somando todos) e o painel espera o status.json novo para recarregar as notícias.
const ESPERA_COLETA_MS = 8 * 60 * 1000;
function configurarBotaoColeta() {
  const btn = $("btn-coletar");
  if (btn.dataset.ligado) return;
  btn.dataset.ligado = "1";
  btn.addEventListener("click", verificarAgora);
}

async function verificarAgora() {
  const btn = $("btn-coletar");
  const ok = await confirmar("Buscar novas notícias agora nas fontes? Leva de 2 a 4 minutos. " +
    "Para não sobrecarregar, são no máximo 2 atualizações por hora, somando todos os administradores.", "Atualizar agora");
  if (!ok) return;
  const rotulo = btn.textContent;
  btn.disabled = true; btn.textContent = "Iniciando…";
  try {
    const r = await api("coletarAgora");
    btn.textContent = "Atualizando…";
    aviso("Atualização iniciada. As notícias novas aparecem aqui sozinhas em alguns minutos." +
      (r.restantes ? "" : ` Próxima atualização manual liberada às ${r.libera_as}.`), false, 7000);
    const status = await esperarColeta(Date.parse(r.pedido_em));
    if (status) {
      await recarregarNoticias(status);
      const n = status.novos_nesta_execucao || 0;
      aviso(n ? `Notícias atualizadas: ${n} nova(s) nas fontes.` : "Notícias atualizadas: nada novo nas fontes desde a última coleta.", false, 6000);
    } else {
      aviso("A atualização está demorando mais que o normal. Recarregue a página daqui a pouco.", true);
    }
  } catch (e) {
    aviso(e.message, true);
  } finally {
    btn.disabled = false; btn.textContent = rotulo;
  }
}

/** Espera o status.json de uma coleta que começou depois do pedido (null se passar do tempo). */
async function esperarColeta(pedidoEm) {
  const limite = Date.now() + ESPERA_COLETA_MS;
  while (Date.now() < limite) {
    await new Promise((ok) => setTimeout(ok, 20000));
    const s = await fetch(`dados/status.json?t=${Date.now()}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (s && Date.parse(s.ultima_execucao) >= pedidoEm - 60000) return s;  // folga para o relógio do GitHub
  }
  return null;
}

/** Traz as notícias da coleta nova sem recarregar a página (mantém filtros, página e marcações). */
async function recarregarNoticias(status) {
  const itens = await fetch(`dados/itens.json?t=${Date.now()}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null));
  if (!itens) return;
  estado.itens = itens.filter((it) => PRIORIDADES[it.prioridade] <= PRIORIDADES[PRIORIDADE_MINIMA] && !it.duplicado_de);
  mostrarStatus(status);
  render();
}

function escapar(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function exportarCSV() {
  registrarEvento("csv", estado.visao);
  const cols = ["data", "prioridade", "instituicao", "tipo", "titulo", "setores", "temas", "motivo_urgencia", "marcacao", "orgao", "link"];
  const linhas = [cols.join(";")];
  for (const it of filtrar()) {
    const m = estado.marcas.get(it.id);
    const linha = { ...it, marcacao: m ? `${m.tipo === "sinalizada" ? "Relevante" : "Sem relevância"} (${m.nome || m.por})` : "" };
    linhas.push(cols.map((c) => {
      const v = Array.isArray(linha[c]) ? linha[c].join(", ") : linha[c] ?? "";
      return `"${String(v).replace(/"/g, '""')}"`;
    }).join(";"));
  }
  // BOM para o Excel abrir com acentos corretos.
  const blob = new Blob(["﻿" + linhas.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `radar-${estado.visao}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

// Chamado por acesso.js depois que a pessoa entra (uma vez por página).
let painelIniciado = false;
function iniciarPainel() {
  if (painelIniciado) return;
  painelIniciado = true;
  carregar().catch((e) => {
    $("lista").innerHTML = `<li class="vazio">Não foi possível carregar os dados (${escapar(e.message)}).</li>`;
  });
}
