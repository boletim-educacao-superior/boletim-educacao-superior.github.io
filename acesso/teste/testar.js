// Testes do servidor de acesso (Acesso.gs) sem o Google: simula os serviços do Apps Script em Node.
// Rodar:  node acesso/teste/testar.js
"use strict";
const vm = require("vm");
const { novoAmbiente } = require("./ambiente");

// ---------------------------------------------------------------- testes --
let falhas = 0, total = 0;
function conferir(descricao, condicao, extra) {
  total++;
  if (condicao) console.log("  ok  " + descricao);
  else { falhas++; console.log("  FALHOU  " + descricao + (extra !== undefined ? "  →  " + JSON.stringify(extra) : "")); }
}
function cenario(nome, fn) { console.log("\n" + nome); fn(novoAmbiente()); }

const DIEGO = "diego.teste@exemplo.org";
const ANA = "ana.teste@pucminas.br";
const SENHA = "radar2026ok";

function primeiroAcesso(a, email, senha) {
  a.avancar(2); // o servidor só aceita um pedido de código por minuto
  a.chamar({ acao: "pedirCodigo", email });
  return a.chamar({ acao: "definirSenha", email, codigo: a.ultimoCodigo(email), senha });
}

cenario("Configuração", (a) => {
  a.g.configurar();
  conferir("cria segredo e planilha", !!a.props.SEGREDO && !!a.props.PLANILHA_ID);
  const equipe = a.aba("Equipe");
  conferir("cabeçalho da Equipe", equipe[0].join() === "email,nome,admin,cadastrado_por,cadastrado_em,boasvindas_em,senha,senha_em,ultimo_acesso,visita_anterior,perfil,avisos_imediato,avisos_semanal,avisos_por", equipe[0]);
  conferir("Diego entra como administrador", equipe[1][0] === DIEGO && equipe[1][2] === true);
  const pasta = "1yCblAdeKF9ZPn2Ao_4ft5-KL-7HB9Boe"; // PASTA_ID do Acesso.gs
  conferir("planilha vai para a pasta do Radar", a.pastas[a.props.PLANILHA_ID] === pasta, a.pastas);
  conferir("script vai para a pasta do Radar", a.pastas["script-radar"] === pasta, a.pastas);
  a.g.configurar();
  conferir("rodar de novo não duplica", a.aba("Equipe").length === 2);
  conferir("cria os gatilhos dos avisos uma vez só", a.gatilhos.length === 2
    && a.gatilhos.some((g) => g.funcao === "verificarAvisos" && g.minutos === 15)
    && a.gatilhos.some((g) => g.funcao === "resumoSemanal" && g.dia === "MONDAY" && g.hora === 8), a.gatilhos);
});

cenario("Primeiro acesso, entrada e sessão", (a) => {
  a.g.configurar();
  let r = a.chamar({ acao: "pedirCodigo", email: "fora@exemplo.com" });
  conferir("e-mail fora da equipe é recusado com aviso", !r.ok && /não está cadastrado/.test(r.erro), r);
  conferir("nenhum e-mail sai para quem não é da equipe", a.emails.length === 0);

  r = a.chamar({ acao: "entrar", email: DIEGO, senha: "qualquer1" });
  conferir("sem senha criada, orienta o primeiro acesso", !r.ok && /Primeiro acesso/.test(r.erro), r);

  r = a.chamar({ acao: "pedirCodigo", email: DIEGO.toUpperCase() });
  conferir("pede código (e-mail em maiúsculas)", r.ok, r);
  const codigo = a.ultimoCodigo(DIEGO);
  conferir("código de 6 dígitos chega por e-mail", /^\d{6}$/.test(codigo || ""));
  r = a.chamar({ acao: "pedirCodigo", email: DIEGO });
  conferir("segundo pedido no mesmo minuto é barrado", !r.ok && /Aguarde/.test(r.erro), r);

  r = a.chamar({ acao: "definirSenha", email: DIEGO, codigo, senha: "curta1" });
  conferir("senha curta é recusada", !r.ok && /pelo menos 8/.test(r.erro), r);
  r = a.chamar({ acao: "definirSenha", email: DIEGO, codigo, senha: "somenteletras" });
  conferir("senha sem número é recusada", !r.ok && /letras e números/.test(r.erro), r);
  r = a.chamar({ acao: "definirSenha", email: DIEGO, codigo, senha: "diego.teste1" });
  conferir("senha com o e-mail é recusada", !r.ok && /e-mail/.test(r.erro), r);
  r = a.chamar({ acao: "definirSenha", email: DIEGO, codigo: "000000", senha: SENHA });
  conferir("código errado é recusado e conta tentativas", !r.ok && /Restam 4/.test(r.erro), r);

  r = a.chamar({ acao: "definirSenha", email: DIEGO, codigo, senha: SENHA });
  conferir("código certo cria a senha e abre sessão", r.ok && r.dados.sessao && r.dados.perfil.admin, r);
  const guardada = a.aba("Equipe")[1][6];
  conferir("planilha guarda só o hash", /^v1\$500\$/.test(guardada) && guardada.indexOf(SENHA) < 0, guardada);
  r = a.chamar({ acao: "definirSenha", email: DIEGO, codigo, senha: SENHA });
  conferir("código não pode ser usado duas vezes", !r.ok && /expirado/.test(r.erro), r);

  r = a.chamar({ acao: "entrar", email: DIEGO, senha: "errada123" });
  conferir("senha errada: mensagem genérica", !r.ok && r.erro === "E-mail ou senha incorretos.", r);
  r = a.chamar({ acao: "entrar", email: "fora@exemplo.com", senha: "errada123" });
  conferir("e-mail desconhecido: mesma mensagem", !r.ok && r.erro === "E-mail ou senha incorretos.", r);
  r = a.chamar({ acao: "entrar", email: DIEGO, senha: SENHA });
  conferir("senha certa entra", r.ok && r.dados.perfil.nome === "Diego Eduardo", r);
  const sessao = r.dados.sessao;

  r = a.api(sessao, "perfil");
  conferir("sessão válida devolve o perfil", r.ok && r.dados.email === DIEGO, r);
  conferir("sessão guardada só como hash", !Object.keys(a.props).some((k) => k.indexOf(sessao) >= 0));
  r = a.api("sessao-inventada", "perfil");
  conferir("sessão inventada é recusada", !r.ok && r.erro === "SESSAO_INVALIDA", r);
  r = a.api(sessao, "naoExiste");
  conferir("ação desconhecida é recusada", !r.ok && /desconhecida/.test(r.erro), r);

  a.chamar({ acao: "sair", sessao });
  r = a.api(sessao, "perfil");
  conferir("depois de sair, a sessão não vale mais", !r.ok && r.erro === "SESSAO_INVALIDA", r);
});

cenario("Bloqueio por senha errada", (a) => {
  a.g.configurar();
  primeiroAcesso(a, DIEGO, SENHA);
  for (let i = 0; i < 5; i++) a.chamar({ acao: "entrar", email: DIEGO, senha: "errada" + i + "x" });
  let r = a.chamar({ acao: "entrar", email: DIEGO, senha: SENHA });
  conferir("após 5 erros, bloqueia até a senha certa", !r.ok && /Aguarde 15 minutos/.test(r.erro), r);
  a.avancar(16);
  r = a.chamar({ acao: "entrar", email: DIEGO, senha: SENHA });
  conferir("depois de 15 minutos, volta a entrar", r.ok, r);
});

cenario("Administração da equipe", (a) => {
  a.g.configurar();
  const adm = primeiroAcesso(a, DIEGO, SENHA).dados.sessao;

  let r = a.api(adm, "salvarMembro", ANA, "Ana Teste", false, true);
  conferir("admin cadastra pessoa", r.ok && r.dados.some((p) => p.email === ANA && !p.admin && !p.tem_senha), r);
  const bv = a.emails.filter((e) => e.para === ANA).pop();
  conferir("e-mail de boas-vindas com o link e o passo a passo", bv && /Primeiro acesso/.test(bv.corpo) && /boletim-educacao-superior\.github\.io\//.test(bv.corpo));
  conferir("lista da equipe não expõe hash de senha", !JSON.stringify(r.dados).includes("v1$"));

  r = a.api(adm, "salvarMembro", "=HIPERLINK(\"x\")@a.com", "x", false, false);
  conferir("e-mail inválido é recusado", !r.ok, r);
  r = a.api(adm, "salvarMembro", "beto@pucminas.br", "=IMPORTXML(\"http://x\")", false, false);
  conferir("nome com fórmula é gravado como texto", r.ok && a.aba("Equipe").some((l) => l[1] === "'=IMPORTXML(\"http://x\")"), r);

  const ana = primeiroAcesso(a, ANA, "outra2026senha").dados.sessao;
  r = a.api(ana, "equipe");
  conferir("quem não é admin não vê a equipe", !r.ok && /administradores/.test(r.erro), r);
  r = a.api(ana, "registro");
  conferir("quem não é admin não vê o registro", !r.ok, r);
  r = a.api(ana, "salvarMembro", "x@y.com", "X", true, false);
  conferir("quem não é admin não cadastra", !r.ok, r);

  r = a.api(adm, "apagarSenha", ANA);
  conferir("admin apaga a senha de alguém", r.ok && r.dados.find((p) => p.email === ANA).tem_senha === false, r);
  r = a.api(ana, "perfil");
  conferir("com a senha apagada, a sessão dela cai", !r.ok && r.erro === "SESSAO_INVALIDA", r);

  const ana2 = primeiroAcesso(a, ANA, "nova2026senha").dados.sessao;
  r = a.api(adm, "removerMembro", ANA);
  conferir("admin remove pessoa", r.ok && !r.dados.some((p) => p.email === ANA), r);
  r = a.api(ana2, "perfil");
  conferir("pessoa removida perde a sessão na hora", !r.ok && r.erro === "SESSAO_INVALIDA", r);
  r = a.api(adm, "removerMembro", DIEGO);
  conferir("admin não remove a si mesmo", !r.ok && /si mesmo/.test(r.erro), r);

  r = a.api(adm, "registro");
  const acoes = r.ok ? r.dados.map((x) => x.acao) : [];
  conferir("registro guarda cadastro, remoção e senhas", ["membro_cadastrado", "membro_removido", "senha_apagada", "senha_criada"].every((x) => acoes.includes(x)), acoes);
  conferir("registro nunca contém código ou senha", !JSON.stringify(a.aba("Registro")).match(/radar2026ok|nova2026senha|\b\d{6}\b(?!.*:)/));
});

cenario("Senha guardada com 2000 repetições (versão anterior) continua valendo", (a) => {
  a.g.configurar();
  primeiroAcesso(a, DIEGO, SENHA);
  const linha = a.aba("Equipe")[1];
  const sal = linha[6].split("$")[2];
  linha[6] = vmHash(a, SENHA, sal, 2000);
  conferir("entra com a senha antiga", a.chamar({ acao: "entrar", email: DIEGO, senha: SENHA }).ok);
  conferir("senha errada continua barrada", !a.chamar({ acao: "entrar", email: DIEGO, senha: "outra2026x" }).ok);
});
function vmHash(a, senha, sal, it) { return vm.runInContext(`hashSenha_(${JSON.stringify(senha)}, ${JSON.stringify(sal)}, ${it})`, a.g); }

cenario("Meu perfil", (a) => {
  a.g.configurar();
  const s = primeiroAcesso(a, DIEGO, SENHA).dados.sessao;
  let r = a.api(s, "perfil");
  conferir("perfil traz cadastro e data da senha", r.ok && r.dados.cadastrado_por === "Conta do sistema" && !!r.dados.senha_em && r.dados.admin, r);
  conferir("perfil não traz o hash da senha", !JSON.stringify(r.dados).includes("v1$"));
  r = a.api(s, "salvarMeuNome", "  Diego   E. Silva ");
  conferir("troca o próprio nome (espaços arrumados)", r.ok && r.dados.nome === "Diego E. Silva", r);
  conferir("planilha guarda o nome novo", a.aba("Equipe")[1][1] === "Diego E. Silva");
  r = a.api(s, "salvarMeuNome", "   ");
  conferir("nome vazio é recusado", !r.ok && /Digite o seu nome/.test(r.erro), r);
  r = a.api(s, "salvarMeuNome", "=HYPERLINK(1)");
  conferir("nome com fórmula vira texto", r.ok && a.aba("Equipe")[1][1] === "'=HYPERLINK(1)", a.aba("Equipe")[1]);
});

cenario("Marcações: sinalizada, sem relevância e lidas", (a) => {
  a.g.configurar();
  const adm = primeiroAcesso(a, DIEGO, SENHA).dados.sessao;
  a.api(adm, "salvarMembro", ANA, "Ana Teste", false, false);
  const ana = primeiroAcesso(a, ANA, "outra2026senha").dados.sessao;
  const N1 = "0123456789abcdef", N2 = "fedcba9876543210";

  let r = a.api(ana, "marcar", N1, "sinalizada", true, "", "Portaria SERES 1", "https://www.in.gov.br/x");
  conferir("pessoa da equipe sinaliza", r.ok && r.dados.length === 1 && r.dados[0].tipo === "sinalizada" && r.dados[0].nome === "Ana Teste", r);
  r = a.api(adm, "marcacoes");
  conferir("a sinalização é vista pela equipe toda", r.ok && r.dados.marcas.some((m) => m.id === N1 && m.por === ANA), r);
  r = a.api(adm, "marcar", N1, "irrelevante", true, "  Ato de outra IES  ", "Portaria SERES 1", "javascript:alert(1)");
  conferir("marcar sem relevância tira a sinalização", r.ok && r.dados.length === 1 && r.dados[0].tipo === "irrelevante" && r.dados[0].motivo === "Ato de outra IES", r);
  conferir("link que não é https não é gravado", a.aba("Marcacoes")[1][6] === "", a.aba("Marcacoes")[1]);
  r = a.api(adm, "marcar", N1, "irrelevante", false);
  conferir("desfazer tira a marcação", r.ok && r.dados.length === 0, r);
  r = a.api(adm, "marcar", "../../etc", "sinalizada", true);
  conferir("id de notícia inválido é recusado", !r.ok && /inválida/.test(r.erro), r);
  r = a.api(adm, "marcar", N1, "apagar", true);
  conferir("tipo de marcação inválido é recusado", !r.ok, r);

  r = a.api(ana, "marcarLidos", [N1, N2, N1, "lixo"], true);
  conferir("marca lidas (ignora repetidas e inválidas)", r.ok && a.aba("Lidos").length === 3, a.aba("Lidos"));
  a.api(adm, "marcarLidos", [N1], true);
  conferir("outra pessoa lendo de novo não duplica (fica quem leu primeiro)", a.aba("Lidos").length === 3);
  const lidosAdm = a.api(adm, "marcacoes").dados.lidos;
  conferir("lidas são da equipe: o admin vê o que a Ana leu, com o nome dela",
    lidosAdm.length === 2 && lidosAdm.every((l) => l.por === ANA && l.nome === "Ana Teste"), lidosAdm);
  a.api(adm, "marcarLidos", [N2], false);
  conferir("não lida volta para todos", JSON.stringify(a.api(ana, "marcacoes").dados.lidos.map((l) => l.id)) === JSON.stringify([N1]));
  conferir("voltar para não lida entra no registro", a.api(adm, "registro").dados.some((x) => x.acao === "item_nao_lida"));
  const acoes = a.api(adm, "registro").dados.map((x) => x.acao);
  conferir("sinalizar e desfazer entram no registro", ["item_sinalizada", "item_irrelevante", "item_irrelevante_desfeito"].every((x) => acoes.includes(x)), acoes);
});

cenario("Painel aberto: leitura pública, uso e última visita", (a) => {
  a.g.configurar();
  const adm = primeiroAcesso(a, DIEGO, SENHA).dados.sessao;
  const N1 = "0123456789abcdef", N2 = "fedcba9876543210";
  a.api(adm, "marcar", N1, "irrelevante", true, "Ato de outra IES", "T1", "https://x.gov.br/1");
  a.api(adm, "marcar", N2, "sinalizada", true, "", "T2", "https://x.gov.br/2");
  let r = a.chamar({ acao: "publico" });
  conferir("visitante vê só os ids sem relevância, sem nomes", r.ok && JSON.stringify(r.dados) === JSON.stringify({ irrelevantes: [N1] }), r);
  a.api(adm, "marcar", N1, "irrelevante", false);
  r = a.chamar({ acao: "publico" });
  conferir("desmarcar atualiza o que o visitante vê na hora", r.ok && r.dados.irrelevantes.length === 0, r);

  const V1 = "visitante0001", V2 = "visitante0002";
  conferir("evento de visitante é registrado", a.chamar({ acao: "evento", visitante: V1, tipo: "abertura", detalhe: "inicio", dispositivo: "celular" }).dados === true);
  a.chamar({ acao: "evento", visitante: V1, tipo: "noticia", detalhe: "MEC|urgente|Portaria X" });
  a.chamar({ acao: "evento", visitante: V2, tipo: "abertura", sessao: adm, detalhe: "inicio" });
  a.chamar({ acao: "evento", visitante: V2, tipo: "busca", detalhe: "  Marco   Regulatório " });
  conferir("evento inválido é ignorado sem erro", a.chamar({ acao: "evento", visitante: "x", tipo: "abertura" }).dados === false
    && a.chamar({ acao: "evento", visitante: V1, tipo: "apagarTudo" }).dados === false);
  conferir("evento com fórmula vira texto", a.chamar({ acao: "evento", visitante: V1, tipo: "busca", detalhe: "=IMPORTXML(1)" }).ok
    && a.aba("Acessos").some((l) => l[4] === "'=IMPORTXML(1)"));
  const linhaEquipe = a.aba("Acessos").find((l) => l[1] === V2 && l[3] === "abertura");
  conferir("evento com sessão guarda o e-mail; sem sessão, não", linhaEquipe[2] === DIEGO && a.aba("Acessos").find((l) => l[1] === V1)[2] === "");

  r = a.api(adm, "uso", 30);
  const u = r.dados || {};
  conferir("relatório conta aberturas, equipe e público", r.ok && u.aberturas === 2 && u.aberturas_equipe === 1 && u.aberturas_publico === 1 && u.aberturas_usuarios === 0, u);
  conferir("relatório traz visitantes únicos e dispositivo", u.visitantes === 2 && u.visitantes_publico === 1 && u.dispositivos.celular === 1, u);
  conferir("mapa de calor tem 7 dias x 24 horas e soma as aberturas", u.calor.length === 7 && u.calor.every((d) => d.length === 24)
    && u.calor.flat().reduce((x, y) => x + y, 0) === 2);
  conferir("série diária com 30 dias", u.serie.length === 30 && u.serie.at(-1).equipe === 1 && u.serie.at(-1).publico === 1, u.serie.at(-1));
  conferir("top de instituições, notícias e buscas", u.instituicoes[0].chave === "MEC" && u.noticias[0].chave === "Portaria X"
    && u.buscas.some((b) => b.chave === "marco regulatório"), u);
  conferir("quem da equipe usa, com nome", u.equipe.length === 1 && u.equipe[0].nome === "Diego Eduardo");
  a.api(adm, "salvarMembro", ANA, "Ana Teste", false, false);
  const ana = primeiroAcesso(a, ANA, "outra2026senha").dados.sessao;
  conferir("relatório de uso é só para administradores", !a.api(ana, "uso", 30).ok);

  // última visita: a segunda visita (mais de 30 min depois) mostra quando foi a primeira
  let p1 = a.api(ana, "perfil").dados;
  conferir("primeira visita não tem visita anterior", p1.visita_anterior === "", p1);
  a.avancar(45);
  const p2 = a.api(ana, "perfil").dados;
  conferir("depois de 30 min, a visita anterior é o acesso passado", p2.visita_anterior === p1.ultimo_acesso && p2.ultimo_acesso > p1.ultimo_acesso, [p1, p2]);
  a.avancar(5);
  const p3 = a.api(ana, "perfil").dados;
  conferir("dentro da mesma visita, a visita anterior não muda", p3.visita_anterior === p2.visita_anterior, [p2, p3]);
});

cenario("Cadastro aberto: perfil Usuário com marcações pessoais", (a) => {
  a.g.configurar();
  const adm = primeiroAcesso(a, DIEGO, SENHA).dados.sessao;
  const BIA = "bia.externa@gmail.com", N1 = "0123456789abcdef", N2 = "fedcba9876543210";
  a.avancar(2);
  let r = a.chamar({ acao: "cadastrar", nome: "Bia Externa", email: BIA });
  conferir("qualquer pessoa cria conta e recebe o código", r.ok && /^\d{6}$/.test(a.ultimoCodigo(BIA) || ""), r);
  const linha = a.aba("Equipe").find((l) => l[0] === BIA);
  conferir("conta nasce com perfil usuário, sem admin, cadastrada por autocadastro", linha[10] === "usuario" && linha[2] === false && linha[3] === "autocadastro", linha);
  r = a.chamar({ acao: "definirSenha", email: BIA, codigo: a.ultimoCodigo(BIA), senha: "bia2026senha" });
  conferir("cria a senha e entra", r.ok && r.dados.perfil.tipo === "usuario" && !r.dados.perfil.admin, r);
  const bia = r.dados.sessao;
  a.avancar(2);
  r = a.chamar({ acao: "cadastrar", nome: "Bia", email: BIA });
  conferir("cadastrar de novo um e-mail que já tem conta é recusado", !r.ok && /já tem conta/.test(r.erro), r);
  r = a.chamar({ acao: "cadastrar", nome: "A", email: "x@y.com" });
  conferir("nome curto demais é recusado", !r.ok && /seu nome/.test(r.erro), r);

  a.api(adm, "marcar", N2, "irrelevante", true, "Fora do escopo", "T2", "https://x.gov.br/2");
  r = a.api(bia, "marcar", N1, "sinalizada", true, "", "T1", "https://x.gov.br/1");
  conferir("usuário sinaliza só para si", r.ok && r.dados.some((m) => m.id === N1 && m.pessoal), r);
  conferir("a sinalização dele não aparece para a equipe", !a.api(adm, "marcacoes").dados.marcas.some((m) => m.id === N1));
  conferir("usuário recebe as 'sem relevância' da equipe (só o id)", r.dados.some((m) => m.id === N2 && m.tipo === "irrelevante" && !m.nome), r.dados);
  r = a.api(bia, "marcar", N1, "irrelevante", true, "x", "T1", "https://x.gov.br/1");
  conferir("usuário não marca sem relevância", !r.ok && /Só a equipe/.test(r.erro), r);
  a.api(bia, "marcarLidos", [N1], true);
  conferir("lida do usuário é pessoal", a.api(bia, "marcacoes").dados.lidos.length === 1 && a.api(adm, "marcacoes").dados.lidos.length === 0);
  conferir("usuário não vê a equipe nem o relatório", !a.api(bia, "equipe").ok && !a.api(bia, "uso", 30).ok);

  r = a.api(adm, "equipe");
  conferir("admin vê a pessoa com perfil usuário", r.ok && r.dados.find((p) => p.email === BIA).perfil === "usuario", r);
  r = a.api(adm, "salvarMembro", BIA, "Bia Externa", false, false, "equipe");
  conferir("admin promove usuário a equipe", r.ok && r.dados.find((p) => p.email === BIA).perfil === "equipe", r);
  conferir("promovida, passa a marcar para todos", a.api(bia, "marcar", N1, "sinalizada", true, "", "T1", "https://x").ok
    && a.api(adm, "marcacoes").dados.marcas.some((m) => m.id === N1 && m.por === BIA));

  for (let i = 0; i < 15; i++) { a.avancar(2); a.chamar({ acao: "cadastrar", nome: "Pessoa " + i, email: `p${i}@exemplo.com` }); }
  r = a.chamar({ acao: "cadastrar", nome: "Mais Uma", email: "extra@exemplo.com" });
  conferir("limite de cadastros por dia", !r.ok && /limite de cadastros/.test(r.erro), r);
});

cenario("Troca de senha", (a) => {
  a.g.configurar();
  const s1 = primeiroAcesso(a, DIEGO, SENHA).dados.sessao;
  const s2 = a.chamar({ acao: "entrar", email: DIEGO, senha: SENHA }).dados.sessao;
  let r = a.api(s1, "alterarSenha", "errada123", "nova2026abc");
  conferir("senha atual errada é recusada", !r.ok && /não confere/.test(r.erro), r);
  r = a.api(s1, "alterarSenha", SENHA, "nova2026abc");
  conferir("troca a senha e devolve sessão nova", r.ok && r.dados.sessao, r);
  conferir("a sessão nova funciona", a.api(r.dados.sessao, "perfil").ok);
  conferir("sessões antigas (outros navegadores) caem", !a.api(s2, "perfil").ok && !a.api(s1, "perfil").ok);
  conferir("senha antiga não entra mais", !a.chamar({ acao: "entrar", email: DIEGO, senha: SENHA }).ok);
  conferir("senha nova entra", a.chamar({ acao: "entrar", email: DIEGO, senha: "nova2026abc" }).ok);
});

cenario("Cota de e-mail compartilhada com os certificados", (a) => {
  a.g.configurar();
  a.g.MailApp.cota = 30;
  const r = a.chamar({ acao: "pedirCodigo", email: DIEGO });
  conferir("com 30 e-mails restantes, o Radar não envia (reserva dos certificados)", !r.ok && /limite de e-mails/.test(r.erro) && a.emails.length === 0, r);
});

cenario("Erros internos não vazam", (a) => {
  const r = a.chamar({ acao: "entrar", email: DIEGO, senha: SENHA }); // sem configurar(): planilha não existe
  conferir("servidor sem configuração avisa com mensagem própria", !r.ok && /configurar/.test(r.erro), r);
  a.g.configurar();
  a.g.SpreadsheetApp.openById = () => { throw new TypeError("detalhe interno do Google"); };
  const r2 = a.chamar({ acao: "entrar", email: DIEGO, senha: SENHA });
  conferir("erro interno vira mensagem genérica", !r2.ok && r2.erro === "Erro no servidor. Tente de novo em instantes.", r2);
});

cenario("Avisos por e-mail", (a) => {
  a.g.configurar();
  const adm = primeiroAcesso(a, DIEGO, SENHA).dados.sessao;
  a.api(adm, "salvarMembro", ANA, "Ana Teste", false, false);
  const ana = primeiroAcesso(a, ANA, "anaradar2026").dados.sessao;
  const item = (id, prioridade, visto) => ({ id, prioridade, visto_em: visto, data: visto.slice(0, 10), instituicao: "MEC",
    titulo: "Notícia " + id + " <b>", link: "https://www.gov.br/" + id, tipo: "Portaria", resumo: "Resumo",
    motivo_urgencia: prioridade === "urgente" ? "Mudança normativa" : "" });
  const U1 = "a".repeat(16), A1 = "b".repeat(16), U2 = "c".repeat(16), A2 = "d".repeat(16);
  a.avisos.itens = [item(U1, "urgente", "2026-10-20T07:00:00+00:00"), item(A1, "alta", "2026-10-20T07:00:00+00:00")];

  let r = a.api(ana, "perfil");
  conferir("perfil traz os avisos (nada escolhido)", r.ok && r.dados.avisos.imediato.length === 0 && r.dados.avisos.semanal.length === 0, r);
  r = a.api(ana, "salvarAvisos", ["urgente", "xss"], ["urgente", "alta"]);
  conferir("salva as escolhas e ignora prioridade inválida", r.ok && r.dados.avisos.imediato.join() === "urgente" && r.dados.avisos.semanal.join() === "urgente,alta", r);
  r = a.api(adm, "salvarAvisos", [], ["alta"]);
  conferir("cada pessoa escolhe a sua", r.ok && r.dados.avisos.semanal.join() === "alta");
  conferir("lista da equipe mostra os avisos de cada um", a.api(adm, "equipe").dados.find((p) => p.email === ANA).avisos.imediato.join() === "urgente");

  const antes = a.emails.length;
  a.g.verificarAvisos();
  conferir("primeira conferência só marca o ponto de partida (não manda o histórico)", a.emails.length === antes && a.props.AVISOS_ULTIMO === "2026-10-20T07:00:00+00:00", a.props.AVISOS_ULTIMO);
  conferir("lê o avisos.json do painel sem cache", /dados\/avisos\.json\?t=\d+$/.test(a.buscas[0] || ""), a.buscas);

  a.avisos.itens.push(item(U2, "urgente", "2026-10-26T07:00:00+00:00"), item(A2, "alta", "2026-10-26T07:00:00+00:00"));
  a.g.verificarAvisos();
  const novos = a.emails.slice(antes);
  conferir("coleta nova: aviso imediato só para quem pediu", novos.length === 1 && novos[0].para === ANA, novos.map((e) => e.para));
  conferir("o aviso traz só a prioridade escolhida e só o que é novo", novos[0] && /Notícia c{16}/.test(novos[0].corpo) && !/Notícia d{16}/.test(novos[0].corpo) && !/Notícia a{16}/.test(novos[0].corpo), novos[0] && novos[0].corpo);
  conferir("assunto diz o que chegou", novos[0] && /^Urgente: Notícia c{16}/.test(novos[0].assunto), novos[0] && novos[0].assunto);
  conferir("HTML escapa o título", novos[0] && /Notícia c{16} &lt;b&gt;/.test(novos[0].html) && novos[0].html.indexOf("c".repeat(16) + " <b>") < 0);
  a.g.verificarAvisos();
  conferir("sem coleta nova, não repete", a.emails.length === antes + 1);

  a.avancar(60 * 24 * 3);  // 26/10
  const antesSemana = a.emails.length;
  a.g.resumoSemanal();
  const semana = a.emails.slice(antesSemana);
  const daAna = semana.find((e) => e.para === ANA), doDiego = semana.find((e) => e.para === DIEGO);
  conferir("resumo semanal para quem pediu, com as prioridades de cada um", semana.length === 2 && daAna && doDiego, semana.map((e) => e.para));
  conferir("resumo da Ana: urgente e alta da semana", daAna && /Notícia a{16}/.test(daAna.corpo) && /Notícia d{16}/.test(daAna.corpo) && /Resumo da semana/.test(daAna.assunto), daAna && daAna.assunto);
  conferir("resumo do Diego: só alta", doDiego && /Notícia b{16}/.test(doDiego.corpo) && !/Notícia a{16}/.test(doDiego.corpo));

  a.avancar(60 * 24 * 14);  // duas semanas sem nada novo
  const antesVazio = a.emails.length;
  a.g.resumoSemanal();
  conferir("semana sem novidade: nenhum resumo", a.emails.length === antesVazio);

  // Notícia marcada como sem relevância pela equipe não vai no aviso.
  const U3 = "e".repeat(16);
  a.avisos.itens.push(item(U3, "urgente", "2026-11-09T07:00:00+00:00"));
  a.api(adm, "marcar", U3, "irrelevante", true, "fora do escopo", "T", "https://x");
  a.g.verificarAvisos();
  conferir("sem relevância não gera aviso", a.emails.length === antesVazio);

  // Cota: abaixo da reserva dos certificados, o aviso espera na fila.
  const U4 = "f".repeat(16);
  a.avisos.itens.push(item(U4, "urgente", "2026-11-09T08:00:00+00:00"));
  a.g.MailApp.cota = 30;
  a.g.verificarAvisos();
  conferir("sem cota: não envia e guarda na fila", a.emails.length === antesVazio && JSON.parse(a.props.AVISOS_FILA).length === 1, a.props.AVISOS_FILA);
  a.g.MailApp.cota = 100;
  a.g.verificarAvisos();
  conferir("com cota de volta: envia o que esperava", a.emails.length === antesVazio + 1 && /Notícia f{16}/.test(a.emails[a.emails.length - 1].corpo)
    && JSON.parse(a.props.AVISOS_FILA).length === 0);

  // Exemplo para mim
  r = a.api(ana, "testarAvisos");
  conferir("exemplo sai para a própria pessoa, marcado como exemplo", r.ok && a.emails[a.emails.length - 1].para === ANA && /^\[Exemplo\]/.test(a.emails[a.emails.length - 1].assunto), r);
  a.api(ana, "testarAvisos"); a.api(ana, "testarAvisos");
  r = a.api(ana, "testarAvisos");
  conferir("no máximo 3 exemplos por dia", !r.ok && /3 exemplos/.test(r.erro), r);

  // Parar de receber pelo link do e-mail
  const link = (a.emails.filter((e) => e.para === ANA).pop().corpo.match(/#parar-avisos=([A-Za-z0-9_-]+)/) || [])[1];
  conferir("rodapé tem o link para parar de receber, sem o e-mail", !!link && link.length === 32 && !/ana/i.test(link), link);
  r = a.chamar({ acao: "cancelarAvisos", chave: "x".repeat(32) });
  conferir("link inventado é recusado", !r.ok && /inválido/.test(r.erro), r);
  r = a.chamar({ acao: "cancelarAvisos", chave: link });
  conferir("link certo cancela todos os avisos da pessoa", r.ok && r.dados.nome === "Ana Teste"
    && a.api(ana, "perfil").dados.avisos.imediato.length === 0 && a.api(ana, "perfil").dados.avisos.semanal.length === 0, r);
  conferir("cancelamento entra no registro", a.aba("Registro").some((l) => l[2] === "avisos_cancelados" && l[1] === ANA));
  r = a.api(ana, "testarAvisos");
  conferir("sem nada escolhido, o exemplo pede para escolher", !r.ok && /Escolha pelo menos/.test(r.erro), r);
});

cenario("Modelos de e-mail", (a) => {
  a.g.configurar();
  const ultimo = (para) => a.emails.filter((e) => e.para === para).pop();
  a.chamar({ acao: "cadastrar", nome: "Nova Pessoa", email: "nova@exemplo.com" });
  let e = ultimo("nova@exemplo.com");
  conferir("cadastro novo: código com título de confirmação", e && /Confirme seu e-mail/.test(e.html) && /^\d{6} é o seu código/.test(e.assunto), e && e.assunto);
  a.avancar(2);
  a.chamar({ acao: "pedirCodigo", email: DIEGO });
  e = ultimo(DIEGO);
  conferir("primeiro acesso: código com título de criar senha", e && /Crie a sua senha/.test(e.html));
  primeiroAcesso(a, DIEGO, SENHA);
  a.avancar(2);
  a.chamar({ acao: "pedirCodigo", email: DIEGO });
  e = ultimo(DIEGO);
  conferir("esqueci a senha: código com título de troca", e && /Troque a sua senha/.test(e.html) && /sua senha continua a mesma/.test(e.corpo));
  conferir("todos no molde do Boletim (cabeçalho, endereço e CINEA)", a.emails.every((x) => /<h1/.test(x.html)
    && x.html.indexOf("boletim-educacao-superior.github.io") > 0 && /CINEA/.test(x.html)), a.emails.length);
});

cenario("Administrador inscreve alguém nos avisos (gestor que não entra na plataforma)", (a) => {
  a.g.configurar();
  const adm = primeiroAcesso(a, DIEGO, SENHA).dados.sessao;
  const GESTOR = "gestor@pucminas.br";
  const item = (id, prioridade, visto) => ({ id, prioridade, visto_em: visto, data: visto.slice(0, 10), instituicao: "CNE",
    titulo: "Notícia " + id, link: "https://www.gov.br/" + id, tipo: "Resolução", resumo: "" });
  a.avisos.itens = [item("1".repeat(16), "urgente", "2026-10-20T07:00:00+00:00")];
  a.g.verificarAvisos();  // ponto de partida

  const antes = a.emails.length;
  let r = a.api(adm, "salvarMembro", GESTOR, "João Gestor", false, false, "", { imediato: ["urgente"], semanal: ["urgente", "alta"] });
  conferir("cadastra já com os avisos", r.ok && r.dados.find((p) => p.email === GESTOR).avisos.semanal.join() === "urgente,alta", r);
  const insc = a.emails.slice(antes);
  conferir("sem boas-vindas: sai só o e-mail de inscrição", insc.length === 1 && /^Inscrição nos avisos/.test(insc[0].assunto), insc.map((e) => e.assunto));
  conferir("inscrição explica o que vai receber, sem citar o nome de quem inscreveu", /equipe do CINEA/.test(insc[0].corpo) && !/Diego/.test(insc[0].corpo + insc[0].html) && /Na hora/.test(insc[0].corpo)
    && /Resumo semanal/.test(insc[0].corpo) && /#parar-avisos=/.test(insc[0].corpo));
  conferir("quem inscreveu fica guardado", r.dados.find((p) => p.email === GESTOR).avisos_por === "Diego Eduardo");

  a.avisos.itens.push(item("2".repeat(16), "urgente", "2026-10-26T07:00:00+00:00"));
  a.g.verificarAvisos();
  const aviso = a.emails.filter((e) => e.para === GESTOR).pop();
  conferir("recebe o aviso na hora mesmo sem senha", aviso && /Notícia 2{16}/.test(aviso.corpo), aviso && aviso.assunto);
  conferir("rodapé diz que foi a equipe, sem o nome", aviso && /equipe do CINEA inscreveu você/.test(aviso.corpo) && /equipe do CINEA inscreveu você/.test(aviso.html) && !/Diego/.test(aviso.corpo + aviso.html));

  r = a.api(adm, "salvarAvisosDe", GESTOR, [], ["urgente"], true);
  conferir("administrador muda os avisos de outra pessoa", r.ok && r.dados.find((p) => p.email === GESTOR).avisos.imediato.length === 0, r);
  conferir("mudança entra no registro", a.aba("Registro").some((l) => l[2] === "avisos_de_outro"));
  const n = a.emails.length;
  r = a.api(adm, "salvarAvisosDe", GESTOR, [], [], true);
  conferir("tirar todos os avisos não manda e-mail", r.ok && a.emails.length === n);

  a.api(adm, "salvarMembro", ANA, "Ana Teste", false, false);
  const ana = primeiroAcesso(a, ANA, "anaradar2026").dados.sessao;
  r = a.api(ana, "salvarAvisosDe", GESTOR, ["urgente"], [], true);
  conferir("só administrador inscreve outra pessoa", !r.ok && /administradores/.test(r.erro), r);

  const BV = "bv@pucminas.br", n2 = a.emails.length;
  a.api(adm, "salvarMembro", BV, "Bia Boas", false, true, "", { imediato: ["urgente"], semanal: [] });
  const bv = a.emails.slice(n2);
  conferir("com boas-vindas: um e-mail só, que já conta dos avisos", bv.length === 1 && /liberado/.test(bv[0].assunto) && /também inscreveu você/.test(bv[0].html), bv.map((e) => e.assunto));
});

cenario("Atualizar as notícias agora (botão Verificar novas notícias)", (a) => {
  a.g.configurar();
  const adm = primeiroAcesso(a, DIEGO, SENHA).dados.sessao;
  let r = a.api(adm, "coletarAgora");
  conferir("sem a chave do GitHub, explica que falta configurar", !r.ok && /não foi configurada/.test(r.erro), r);
  conferir("situação avisa que não está configurado", a.api(adm, "situacaoColeta").dados.configurado === false);

  a.props.GITHUB_TOKEN = "chave-de-teste";
  r = a.api(adm, "coletarAgora");
  const p = a.github.pedidos[0];
  conferir("dispara o workflow da coleta no GitHub", r.ok && p && /actions\/workflows\/coleta\.yml\/dispatches$/.test(p.url)
    && p.opcoes.method === "post" && JSON.parse(p.opcoes.payload).ref === "main", p);
  conferir("manda a chave só no cabeçalho", p && p.opcoes.headers.Authorization === "Bearer chave-de-teste" && !/chave-de-teste/.test(p.url));
  conferir("devolve quantas ainda dá para pedir na hora", r.ok && r.dados.restantes === 1 && r.dados.pedido_em, r);
  conferir("fica no registro", a.aba("Registro").some((l) => l[2] === "coleta_manual"));

  a.avancar(10);
  r = a.api(adm, "coletarAgora");
  conferir("segunda na mesma hora passa", r.ok && r.dados.restantes === 0 && /^\d\dh\d\d$/.test(r.dados.libera_as), r);
  const libera = r.ok && r.dados.libera_as;
  r = a.api(adm, "coletarAgora");
  conferir("terceira na mesma hora é recusada, com o horário de liberação",
    !r.ok && /2 vezes na última hora/.test(r.erro) && r.erro.includes(libera), r);
  conferir("a recusada nem chega ao GitHub", a.github.pedidos.length === 2);

  a.avancar(51);
  r = a.api(adm, "coletarAgora");
  conferir("passada uma hora da primeira, libera de novo", r.ok && r.dados.restantes === 0, r);

  a.avancar(120);
  a.github.codigo = 401;
  r = a.api(adm, "coletarAgora");
  conferir("chave recusada pelo GitHub: avisa e não gasta o limite", !r.ok && /recusou/.test(r.erro)
    && a.api(adm, "situacaoColeta").dados.restantes === 2, r);
  a.github.codigo = 204;

  a.api(adm, "salvarMembro", ANA, "Ana Teste", false, false);
  const ana = primeiroAcesso(a, ANA, "anaradar2026").dados.sessao;
  r = a.api(ana, "coletarAgora");
  conferir("só administrador atualiza as notícias", !r.ok && /administradores/.test(r.erro), r);
});

cenario("Reserva da coleta agendada (quando o GitHub pula o horário)", (a) => {
  a.g.configurar();
  // Relógio do teste: 23/10/2026 09h00 em Brasília. Última coleta: 22/10 às 10h20.
  a.status.ultima_execucao = "2026-10-22T13:20:00+00:00";
  a.g.verificarAvisos();
  conferir("sem a chave do GitHub, não faz nada", a.github.pedidos.length === 0);

  a.props.GITHUB_TOKEN = "chave-de-teste";
  a.g.verificarAvisos();  // 09h00: 4h17 já passou da janela de 4 h; 10h17 ainda não chegou
  conferir("fora da janela, não dispara", a.github.pedidos.length === 0);

  a.avancar(20 * 60 + 30);  // 24/10 05h30: 4h17 + 73 min, ainda dentro da tolerância
  a.g.verificarAvisos();
  conferir("dá tolerância ao atraso normal do GitHub", a.github.pedidos.length === 0);

  a.avancar(20);  // 05h50: passou 1h30 e a coleta das 4h17 não rodou
  a.g.verificarAvisos();
  conferir("GitHub pulou as 4h17: o servidor dispara a coleta", a.github.pedidos.length === 1
    && /coleta\.yml\/dispatches$/.test(a.github.pedidos[0].url));
  conferir("fica no registro", a.aba("Registro").some((l) => l[2] === "coleta_reserva" && /4h17/.test(l[3])));
  a.avancar(15);
  a.g.verificarAvisos();
  conferir("dispara uma vez só por horário", a.github.pedidos.length === 1);

  a.status.ultima_execucao = "2026-10-24T09:06:00+00:00";  // a coleta de reserva rodou às 06h06
  a.avancar(5 * 60 + 40);  // 11h45: a das 10h17 rodou no horário
  a.status.ultima_execucao = "2026-10-24T13:20:00+00:00";
  a.g.verificarAvisos();
  conferir("se o GitHub rodou, não dispara", a.github.pedidos.length === 1);
});

cenario("Nota 'como escolhemos' nos avisos", (a) => {
  a.g.configurar();
  const adm = primeiroAcesso(a, DIEGO, SENHA).dados.sessao;
  const BETO = "beto@pucminas.br";
  a.api(adm, "salvarMembro", BETO, "Beto Alta", false, false, "", { imediato: ["alta"], semanal: ["alta"] });
  const ID = "e".repeat(16);
  a.avisos.itens = [{ id: ID, prioridade: "alta", visto_em: "2026-10-20T07:00:00+00:00", data: "2026-10-20", instituicao: "MEC",
    titulo: "Portaria sobre EAD", link: "https://www.gov.br/y", tipo: "Notícia", resumo: "", motivo_urgencia: "" }];
  a.avisos.analisadas = 1234; a.avisos.fontes = 17; a.avisos.analisadas_semana = 4321;
  const antes = a.emails.length;
  a.g.verificarAvisos();
  a.avisos.itens.push({ id: "d".repeat(16), prioridade: "alta", visto_em: "2026-10-21T07:00:00+00:00", data: "2026-10-21", instituicao: "CNE",
    titulo: "Parecer novo", link: "https://www.gov.br/z", tipo: "Notícia", resumo: "", motivo_urgencia: "" });
  a.g.verificarAvisos();
  const e = a.emails.slice(antes).find((x) => x.para === BETO);
  conferir("o aviso diz quantas publicações a coleta analisou, com ponto de milhar e número de fontes",
    e && /analisou 1\.234 publicações em 17 fontes/.test(e.html) && /analisou 1\.234/.test(e.corpo), e && e.corpo);
  conferir("tem o link da página Como funciona", e && /#como-funciona/.test(e.html) && /#como-funciona/.test(e.corpo));
  a.avisos.analisadas = 0;
  a.avisos.itens.push({ id: "c".repeat(16), prioridade: "alta", visto_em: "2026-10-22T07:00:00+00:00", data: "2026-10-22", instituicao: "INEP",
    titulo: "Edital novo", link: "https://www.gov.br/w", tipo: "Notícia", resumo: "", motivo_urgencia: "" });
  const n = a.emails.length;
  a.g.verificarAvisos();
  const e2 = a.emails.slice(n).find((x) => x.para === BETO);
  conferir("sem a contagem do coletor, o aviso sai normal e sem a nota", e2 && !/analisou/.test(e2.html));
});

cenario("Cliques nos e-mails de aviso", (a) => {
  a.g.configurar();
  const adm = primeiroAcesso(a, DIEGO, SENHA).dados.sessao;
  const BETO = "beto@pucminas.br";
  a.api(adm, "salvarMembro", BETO, "Beto Alta", false, false, "", { imediato: ["alta"], semanal: [] });
  const LINK = "https://www.gov.br/y?a=1&b=2";
  a.avisos.itens = [{ id: "e".repeat(16), prioridade: "alta", visto_em: "2026-10-20T07:00:00+00:00", data: "2026-10-20", instituicao: "MEC",
    titulo: "Portaria sobre EAD", link: LINK, tipo: "Notícia", resumo: "", motivo_urgencia: "" }];
  a.g.verificarAvisos();
  a.avisos.itens.push({ id: "d".repeat(16), prioridade: "alta", visto_em: "2026-10-21T07:00:00+00:00", data: "2026-10-21", instituicao: "CNE",
    titulo: "Parecer novo", link: LINK, tipo: "Notícia", resumo: "", motivo_urgencia: "" });
  const antes = a.emails.length;
  a.g.verificarAvisos();
  const e = a.emails.slice(antes).find((x) => x.para === BETO);
  const href = (e.html.match(/href="([^"]*r\.html[^"]*)"/) || [])[1];
  const q = new URLSearchParams((href || "").replace(/&amp;/g, "&").split("?")[1]);
  conferir("o título da notícia passa por r.html com destino, assinatura e chave", href && q.get("u") === LINK && q.get("s") && q.get("k") && q.get("t") === "imediato", href);
  conferir("o botão do painel leva a marca ?via=email", /\?via=email&amp;t=imediato&amp;k=/.test(e.html));
  conferir("a chave não expõe o e-mail", !/beto%40|beto@pucminas/.test(href || "") );
  conferir("cada e-mail enviado fica registrado", a.aba("Acessos").some((r) => r[3] === "email_enviado" && r[2] === BETO));

  conferir("o link traz o id da notícia", q.get("i") === "d".repeat(16), q.get("i"));
  const r1 = a.chamar({ acao: "cliqueEmail", u: q.get("u"), s: q.get("s"), t: "imediato", k: q.get("k"), i: q.get("i") });
  conferir("clique com assinatura certa devolve o destino", r1.ok && r1.dados.url === LINK, JSON.stringify(r1));
  conferir("o clique é registrado com a pessoa certa", a.aba("Acessos").some((r) => r[3] === "email_clique" && r[2] === BETO && /^imediato\|noticia/.test(r[4])));
  a.chamar({ acao: "cliqueEmail", u: q.get("u"), s: q.get("s"), t: "imediato", k: q.get("k") });
  conferir("o mesmo link repetido logo em seguida conta uma vez", a.aba("Acessos").filter((r) => r[3] === "email_clique").length === 1);
  const r2 = a.chamar({ acao: "cliqueEmail", u: "https://site-falso.example/", s: q.get("s"), t: "imediato", k: q.get("k") });
  conferir("destino com assinatura que não confere é recusado", !r2.ok);
  const r3 = a.chamar({ acao: "cliqueEmail", t: "imediato", k: "x".repeat(32) });
  conferir("chave desconhecida não registra nada", r3.ok && a.aba("Acessos").filter((r) => r[3] === "email_clique").length === 1);
  a.chamar({ acao: "cliqueEmail", t: "imediato", k: q.get("k"), dispositivo: "celular" });
  const rel = a.api(adm, "avisosEmail", 30).dados;
  const nt = rel.noticias.find((n) => n.id === "d".repeat(16));
  conferir("o relatório lista a notícia com título, quem recebeu e quem clicou", nt && nt.titulo === "Parecer novo" && nt.enviados === 1 &&
    nt.clicaram === 1 && nt.destinatarios[0].nome === "Beto Alta" && nt.destinatarios[0].clicou, JSON.stringify(rel.noticias));
  const pb = rel.pessoas.find((x) => x.email === BETO);
  conferir("o relatório mostra a pessoa como quem clica", pb && pb.situacao === "clica" && pb.recebidos === 1 && pb.cliques === 2, JSON.stringify(pb));
  conferir("o mapa de calor soma os cliques", rel.calor.flat().reduce((x, y) => x + y, 0) === 2 && rel.cliques === 2);
  const semAdm = a.api(primeiroAcesso(a, BETO, SENHA).dados.sessao, "avisosEmail", 30);
  conferir("só administrador abre o relatório", !semAdm.ok);
  const uso = a.api(adm, "uso", 30).dados;
  conferir("o relatório de uso traz enviados, cliques e pessoas", uso.emails && uso.emails.enviados === 1 && uso.emails.cliques === 2 &&
    uso.emails.pessoas_clicaram === 1 && uso.emails.pessoas[0].nome === "Beto Alta", JSON.stringify(uso.emails));
});

cenario("Alerta de fonte fora do ar", (a) => {
  a.g.configurar();
  const adm = primeiroAcesso(a, DIEGO, SENHA).dados.sessao;
  a.api(adm, "salvarMembro", ANA, "Ana Teste", false, false);
  const emailsDe = () => a.emails.filter((e) => /^(Atenção|Voltou): DOU/.test(e.assunto));
  const antes = a.emails.length;
  a.status.fontes = [{ fonte: "DOU: CNE", instituicao: "DOU", ok: false, erro: "estrutura mudou", falhando_desde: "2026-10-22T20:00:00+00:00" },
                     { fonte: "DOU: SERES", instituicao: "DOU", ok: false, erro: "estrutura mudou", falhando_desde: "2026-10-22T20:00:00+00:00" },
                     { fonte: "Google Notícias: MEC", instituicao: "MEC", ok: true, itens: 10 }];
  a.g.verificarAvisos();
  conferir("falha com menos de 24 h não alerta ninguém", emailsDe().length === 0, a.emails.slice(antes).map((e) => e.assunto));

  a.avancar(24 * 60);  // um dia depois
  a.g.verificarAvisos();
  const e = emailsDe();
  conferir("passou de 24 h: só os administradores recebem, uma vez por instituição", e.length === 1 && e[0].para === DIEGO, e.map((x) => x.para));
  conferir("o e-mail diz a instituição, a data e quantas buscas falham", e[0] && /sem atualizar desde 22\/10/.test(e[0].assunto) && /2 buscas falhando/.test(e[0].html));
  conferir("fica no registro", a.aba("Registro").some((l) => l[2] === "fonte_com_falha" && /DOU/.test(l[3])));
  a.avancar(60);
  a.g.verificarAvisos();
  conferir("não repete o alerta enquanto a falha continua", emailsDe().length === 1);

  a.status.fontes = a.status.fontes.map((f) => ({ fonte: f.fonte, instituicao: f.instituicao, ok: true, itens: 5 }));
  a.g.verificarAvisos();
  const v = emailsDe().filter((x) => /^Voltou/.test(x.assunto));
  conferir("quando a fonte volta, os administradores recebem o aviso de que voltou", v.length === 1 && v[0].para === DIEGO);
  a.g.verificarAvisos();
  conferir("o aviso de volta sai uma vez só", emailsDe().filter((x) => /^Voltou/.test(x.assunto)).length === 1);
  delete a.status.fontes;
});

cenario("Boletim especial (envio avulso de uma notícia)", (a) => {
  a.g.configurar();
  const adm = primeiroAcesso(a, DIEGO, SENHA).dados.sessao;
  a.api(adm, "salvarMembro", ANA, "Ana Teste", false, false);
  const ana = primeiroAcesso(a, ANA, "anaradar2026").dados.sessao;
  const BETO = "beto@pucminas.br", CLEO = "cleo@pucminas.br", DUDA = "duda@pucminas.br", ELI = "eli@pucminas.br";
  a.api(adm, "salvarMembro", BETO, "Beto Alta", false, false, "", { imediato: ["alta"], semanal: [] });
  a.api(adm, "salvarMembro", CLEO, "Cléo Semanal", false, false, "", { imediato: [], semanal: ["urgente", "alta"] });
  a.api(adm, "salvarMembro", DUDA, "Duda Urgente", false, false, "", { imediato: ["urgente"], semanal: [] });
  a.api(adm, "salvarMembro", ELI, "Eli Nada", false, false);
  a.api(ana, "salvarAvisos", [], []);

  const ID = "f".repeat(16);
  const vm = require("vm");
  vm.runInContext("BOLETINS_ESPECIAIS.length = 0; BOLETINS_ESPECIAIS.push({ id: 'teste-ia', ids: ['" + ID + "'] })", a.g);
  a.avisos.itens = [{ id: ID, prioridade: "alta", visto_em: "2026-10-20T07:00:00+00:00", data: "2026-10-20", instituicao: "MEC",
    titulo: "MEC estabelece diretrizes para uso responsável da IA", link: "https://www.gov.br/x", tipo: "Notícia", resumo: "", motivo_urgencia: "" }];

  const antes = a.emails.length;
  a.g.verificarAvisos();  // primeira conferência: só marca o ponto de partida
  a.g.verificarAvisos();  // a partir da segunda, o boletim especial sai
  const envios = () => a.emails.slice(antes).filter((e) => /^Destaque:/.test(e.assunto));
  conferir("o boletim sai no primeiro ciclo, para quem recebe avisos da prioridade da notícia (na hora ou semanal)",
    envios().map((e) => e.para).sort().join() === [BETO, CLEO].sort().join(), envios().map((e) => e.para));
  conferir("não vai para quem só quer urgentes, para quem não escolheu aviso nem para quem desligou",
    !envios().some((e) => [DUDA, ELI, ANA, DIEGO].includes(e.para)));
  const e = envios()[0];
  conferir("assunto e título dizem que é um destaque, com o título da notícia",
    e && e.assunto === "Destaque: MEC estabelece diretrizes para uso responsável da IA" && /Destaque do Boletim/.test(e.html), e && e.assunto);
  conferir("texto não diz que foi a última coleta", e && /separou uma notícia/.test(e.corpo) && !/última coleta/.test(e.corpo + e.html));
  conferir("traz o link da notícia e o de parar de receber", e && /gov\.br(%2F|\/)x/.test(e.html) && /#parar-avisos=/.test(e.html));
  conferir("fica no registro", a.aba("Registro").some((l) => l[2] === "boletim_especial" && /teste-ia: 2 e-mail/.test(l[3])));

  a.g.verificarAvisos();
  a.g.verificarAvisos();
  conferir("nunca repete o mesmo boletim", envios().length === 2, envios().length);

  // cota: só sai o que cabe acima da reserva dos certificados; o resto espera e não repete quem já recebeu
  vm.runInContext("BOLETINS_ESPECIAIS.push({ id: 'teste-cota', ids: ['" + ID + "'] })", a.g);
  a.api(adm, "salvarMembro", "fabi@pucminas.br", "Fabi Alta", false, false, "", { imediato: ["alta"], semanal: [] });
  a.api(adm, "salvarMembro", "gui@pucminas.br", "Gui Alta", false, false, "", { imediato: ["alta"], semanal: [] });
  const tot = a.emails.length;
  const cotaAntes = a.g.MailApp.cota;
  a.g.MailApp.cota = 31;  // só 1 e-mail acima da reserva de 30
  a.g.verificarAvisos();
  const cota1 = a.emails.slice(tot).filter((x) => /^Destaque:/.test(x.assunto));
  conferir("sem cota, manda só o que cabe acima da reserva", cota1.length === 1, cota1.map((x) => x.para));
  a.g.MailApp.cota = 100;
  a.g.verificarAvisos();
  const cota2 = a.emails.slice(tot).filter((x) => /^Destaque:/.test(x.assunto));
  const paras = cota2.map((x) => x.para);
  conferir("com cota de volta, termina sem repetir ninguém", new Set(paras).size === paras.length && paras.length === 4, paras);
  a.g.MailApp.cota = cotaAntes;

  // sem relevância marcada pela equipe: não manda
  vm.runInContext("BOLETINS_ESPECIAIS.push({ id: 'teste-irr', ids: ['" + ID + "'] })", a.g);
  a.api(adm, "marcar", ID, "irrelevante", true, "", "MEC estabelece diretrizes", "https://www.gov.br/x");
  const n = a.emails.length;
  a.g.verificarAvisos();
  conferir("notícia marcada como sem relevância não é enviada", a.emails.length === n);
});


console.log(`\n${total - falhas} de ${total} verificações passaram.`);
process.exit(falhas ? 1 : 0);
