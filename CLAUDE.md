# Boletim da Educação Superior (Radar da Educação Superior) · CINEA / NED · PUC Minas

Nome trocado em 23/10/2026 a pedido do Diego: primeiro "Observatório", depois (mesmo dia) **"Boletim da Educação Superior"**
(ele achou "Observatório" estranho; queria algo de notícias e informes), com "Radar da Educação Superior"
como subtítulo — trocado depois por **"Centro de Inovação em Ensino e Aprendizagem (CINEA) - NED (PUC Minas)"**.
Endereço trocado no mesmo dia para **…/boletim-educacao-superior/** (repositório renomeado); o antigo
**…/radar-educacao-superior/** virou um repositório só com uma página que redireciona (mantém #seção e ?parâmetros).
Em 26/10/2026 ganhou **domínio próprio**, https://boletim-educacao-superior.github.io/ (o Diego queria mandar o link
para pessoas de fora sem ligação com o projeto de certificados): repositório transferido para a organização
`boletim-educacao-superior` e renomeado para `boletim-educacao-superior.github.io`; os dois endereços antigos redirecionam.
Os nomes internos (pasta local, pacote `radar/`, planilha, pasta do Drive) continuam "Radar".
Desde a mesma data, "Lida" também é compartilhada pela equipe (como Sinalizada e Sem relevância).

Contexto para retomar o trabalho em qualquer sessão. A conta do Claude é compartilhada: **não usar a memória do Claude**,
o contexto fica neste arquivo (mesma regra do sistema de certificados, em `Documents/certificados-ned/CLAUDE.md`).

## Quem e para quê
- Diego Eduardo (Tecnologias e Experiências de Aprendizagem do CINEA, NED/Prograd, PUC Minas) é o responsável.
- Quem usa é o **Hub de Integração e Relacionamento**, que cuida da atividade "Articulação com instituições e entidades da
  educação superior (MEC, INEP, SEMESP, ABMES, ABED)". O João (gestão) quer a equipe a par de ações, comunicados, notícias e editais.
- NED = Núcleo de **Educação Digital** (não "de EAD"). O CINEA tem três setores: Hub; Inovação Pedagógica e Formação Continuada;
  Tecnologias e Experiências de Aprendizagem. Documento de referência: `Downloads/Contextualizacao_CINEA_Setores_e_Atuacao.md`.

## Restrições combinadas (23/10/2026)
- Script automatizado e **sem custo**, fácil de manter, sem depender de bancos ou sistemas internos.
- **Não usar o Monday** para isso (o Diego verificou).
- Entrega numa página web (plano B: e-mail). Coleta sob demanda + automática só para alertar urgentes.

## Onde está cada coisa
| Parte | Local |
|---|---|
| Repositório | https://github.com/boletim-educacao-superior/boletim-educacao-superior.github.io (público; organização própria, criada pelo Diego em 26/10/2026, dona = conta pessoal Diegoeduardosc) |
| Painel | https://boletim-educacao-superior.github.io/ (GitHub Pages na raiz do domínio, pasta `docs/`) |
| Redirecionamentos | https://github.com/certificacao-cinea/radar-educacao-superior e https://github.com/certificacao-cinea/boletim-educacao-superior (só `index.html`/`404.html` que mandam para o domínio novo; não pôr código nem dados) |
| Coleta | GitHub Actions `.github/workflows/coleta.yml` (manual + todo dia às 4h17 e 10h17 de Brasília (a das 10h17 é reserva, desde 27/10/2026, porque o GitHub atrasa/pula agendamentos); antes: 4h desde 23/10, e dias úteis 8h/12h/17h) |
| Fontes e regras | `config/fontes.toml`, `config/regras.toml` |
| Pasta no Drive (cineaned) | **Radar da Educação Superior**, `1yCblAdeKF9ZPn2Ao_4ft5-KL-7HB9Boe`: script de acesso e planilha da equipe (pedido do Diego: centralizar tudo do Radar) |
| Acesso (login) | Apps Script na conta cineaned, `acesso/` (ver `acesso/README.md`). Painel: `docs/acesso.js` |

## Acesso (23/10/2026)
- Pedido do Diego: página de acesso com controle de usuário, cadastro de senha e admin, "usando a lógica da certificação".
- Decisões dele: **só tela de entrada** (os dados continuam públicos; ele foi avisado de que isso não protege os dados),
  **senha + código** por e-mail no primeiro acesso e no "esqueci a senha", **equipe própria** (planilha separada da certificação).
- A cota de e-mail da cineaned é compartilhada com os certificados: o Radar reserva 30 e manda no máximo 20 códigos por dia.
- Topo depois de entrar (pedido do Diego, "mesma lógica do certificado"): "Conectado como" + nome (abre Meu perfil) · sair
  + etiqueta do perfil, sigla do nome num círculo e engrenagem com Meu perfil, Alterar senha e, só para admin, Equipe e Registro.
  No celular ficam só a sigla e a engrenagem. Meu perfil troca só o próprio nome (`salvarMeuNome`).
- Menu (pedido do Diego): Início · Sinalizadas · Não lidas · Lidas · Sem relevância, com endereço próprio (#sinalizadas...).
  Decisão minha, avisada a ele: **sinalizada e sem relevância são da equipe** (abas `Marcacoes`), **lida é por pessoa**
  (aba `Lidos`), as duas no servidor. Sinalizada e sem relevância não convivem. Os motivos de "sem relevância" servem para ajustar `regras.toml`.
- Administrador é página própria (`#admin`), aberta pela engrenagem (itens "Administrador" e "Registro de atividades").
- Agenda abaixo de "Última coleta": o coletor lê a linha `cron` do coleta.yml e grava `agenda` no status.json (horário de Brasília).
- Logo depois de `clasp update-deployment`, o `/exec` pode responder por alguns segundos com uma página de erro do Drive: é passageiro.
- Varredura retroativa (pedido do Diego, 23/10/2026): `python -m radar --desde 2026-01-01`. Google Notícias aceita
  `after:`/`before:` (máx. ~100 por busca: períodos de 15 dias, divididos se lotar); DOU aceita período `personalizado`
  mas **não pagina** (máx. 20): semanas, divididas até dia a dia. `manter_desde = "2026-01-01"` segura o histórico.
  Texto integral do DOU fica em `dados/textos_dou.json` (fora de docs/, o painel não baixa).
- Topo (pedido do Diego, 23/10/2026): título | conta + engrenagem + tema; segunda linha com Última coleta, Coleta automática e
  Próxima atualização (cada uma numa linha) e "Coletar agora" alinhado à direita da página. Tema como nos certificados: abre
  sempre claro, escuro só para quem escolhe (`radar.tema` no navegador). Busca com botão; lista com 20 notícias por página.
- Painel mostra só **urgente e alta** (`PRIORIDADE_MINIMA` em app.js; pedido do Diego, 23/10/2026). Média e baixa ficam nos
  dados e reaparecem se a triagem subir a prioridade. "Coletar agora" fica na linha do menu, à direita.
- **Painel aberto** (pedido do Diego, 23/10/2026): sem login vê o Início (urgente/alta); ações (sinalizar, sem relevância,
  lida), abas da equipe, "novos desde a sua última visita" e "Coletar agora" pedem login. Servidor: `publico` (só ids sem
  relevância, sem nomes), `evento` (uso: abertura, visao, noticia, busca, csv; aba `Acessos`, visitante = id aleatório por
  navegador) e `uso` (relatório agregado, só admin). "Última visita" = coluna `visita_anterior` da Equipe (nova visita
  após 30 min). Entrar ou sair recarrega a página. A aba `Acessos` cresce sem limite: se ficar lenta, arquivar linhas antigas.
- **Cadastro aberto** (pedido do Diego, 23/10/2026; ele escolheu "qualquer e-mail" e "marcações pessoais"): qualquer pessoa
  cria conta em "Criar minha conta" (ação `cadastrar`, máx. 15/dia por causa da cota da cineaned). Perfis (`tipoDe_`):
  admin · equipe (cadastrada pelo admin, marca para todos) · usuario (coluna `perfil`='usuario': sinaliza e marca lidas só
  para si, aba `Pessoais`; não marca sem relevância; não vê "Coletar agora"). Admin promove ("Tornar equipe CINEA") ou rebaixa.
  Visitante vê as abas da equipe com cadeado (convite para criar conta).
- **Avisos por e-mail** (pedido do Diego, 26/10/2026): cada pessoa com conta escolhe em Meu perfil (ou engrenagem ›
  Avisos por e-mail) uma grade prioridade × frequência: urgente e/ou alta, **na hora** (depois de cada coleta) e/ou
  **resumo semanal** (segundas, 8h, só se houver novidade). Colunas `avisos_imediato` / `avisos_semanal` da Equipe
  ("urgente,alta"). O coletor grava `docs/dados/avisos.json` (urgente e alta, 35 dias); o Apps Script lê esse arquivo
  (UrlFetchApp, escopo `script.external_request`) em dois gatilhos criados por `configurar()` (escopo `script.scriptapp`):
  `verificarAvisos` a cada 15 min (manda o que tem `visto_em` maior que a propriedade `AVISOS_ULTIMO`; na primeira vez só
  marca o ponto de partida) e `resumoSemanal`. Sem relevância não entra. Sem cota (reserva de 30 dos certificados), o
  aviso espera na fila `AVISOS_FILA`. Rodapé tem link `#parar-avisos=<HMAC do e-mail>`: o painel confirma e chama
  `cancelarAvisos` (sem login). "Enviar um exemplo para mim": até 3 por dia. A issue no GitHub continua existindo.
- **Prioridade média como opção** (26/10/2026): o painel carrega até a média (`PRIORIDADE_MINIMA = "media"`), mas ela só
  aparece com "Urgente, alta e média" no filtro. Padrão, cartões, contadores do menu, números dos filtros e avisos por e-mail
  continuam só com urgente e alta (`ateAlta` em app.js). Em 30 dias a média somava ~46 itens (vs. 37 urgente+alta).
- **"Sinalizadas" virou "Relevantes"** (26/10/2026, par com "Sem relevância"): só os textos mudaram. Por dentro a marca
  continua `sinalizada` (planilha, servidor, visão `sinalizadas`); o endereço novo é #relevantes e #sinalizadas ainda
  funciona (`APELIDO_VISAO` em app.js). Botão da notícia: "☆ Relevante" / "★ Relevante".
- Ícones (i) com balão (`ligarInfos` em app.js; `data-info` = id do balão no fim do index.html): no fim do menu (o que é
  cada seção), no cartão Urgentes e no filtro Prioridade (os dois abrem a mesma legenda de Urgente/Alta).
- **Administrador inscreve nos avisos** (26/10/2026, ex.: gestor que não entra na plataforma): no cadastro (grade "Avisos
  por e-mail", desmarcando boas-vindas) ou em "Avisos por e-mail" na linha da pessoa (`salvarAvisosDe`). Quem recebe não
  precisa ter senha. Coluna `avisos_por` = nome de quem inscreveu (vai no rodapé dos avisos); vazia quando a própria pessoa
  escolhe. Sem boas-vindas, sai o e-mail `emailInscricao_`; com boas-vindas, ele já conta dos avisos.
- **Modelos de e-mail** (26/10/2026): todos saem do molde `emailHtml_` no Acesso.gs (cores do painel, tema claro;
  tabelas e estilos na linha, para Gmail/Outlook) + versão em texto. Modelos: `emailCodigo_` (cadastro / primeiro acesso /
  troca de senha, escolhido pelo servidor), `emailBoasVindas_`, `emailAviso_` (na hora, resumo semanal, exemplo).
  Sem "Por que é urgente" nos avisos (pedido do Diego, 26/10/2026). Prévia de todos: `node acesso/teste/previa-emails.js` → `acesso/teste/previa-emails.html` (fora do git).
  O simulador do Google dos testes fica em `acesso/teste/ambiente.js`.
- Ajustes de 26/10/2026 (pedido do Diego): todo mundo abre em "Urgente e alta" + "Últimos 30 dias", urgentes primeiro
  (filtros não são guardados entre visitas); legenda "Indicadores dos últimos 30 dias. Para mudar, use o filtro "Período"";
  o que é Urgente/Alta fica num ícone (i) discreto ao lado do filtro "Prioridade" (balão ao clicar); texto do Início pensado para quem é de fora; "Coletar agora" virou
  **"Verificar novas notícias"** e só aparece para administradores (classe `so-admin` + `body.perfil-admin`);
  assinatura em duas linhas: "Centro de Inovação em Ensino e Aprendizagem (CINEA)" / "Núcleo de Educação Digital (NED) - PUC Minas"
  (no site e nos e-mails).
- 29/10/2026: "Verificar novas notícias" deixou de abrir o GitHub: chama `coletarAgora` no Apps Script, que dispara o
  workflow pela API (token em `GITHUB_TOKEN`, nas propriedades do script) com limite de 2 por hora somando os administradores;
  o painel espera o `status.json` novo e recarrega as notícias sozinho (`verificarAgora` em app.js). Ver acesso/README.md.
- 30/10/2026: o GitHub pulava a coleta das 4h17 todo dia. `verificarAvisos` (a cada 15 min) chama `garantirColetaAgendada_`:
  se passou 1h30 de um horário da agenda (lida do `status.json`) e a última coleta é de antes dele, dispara a coleta pela API
  (uma vez por horário; registro `coleta_reserva`). Login: o painel abre com o perfil guardado (`radar.perfil` no navegador)
  e confere a sessão em segundo plano, em vez de mostrar a tela de entrada enquanto o Google responde.
- **Antes de publicar mudanças em `docs/`, rode `python ferramentas/versao.py`.** O Pages guarda cada arquivo 10 min no
  navegador; sem o carimbo, a página nova com um script antigo quebrava o "Entrar" sem mostrar erro (relato do Diego, 23/10/2026).
  Com versões diferentes, o painel recarrega sozinho uma vez (`conferirVersao` em acesso.js).
- Hash da senha: 500 repetições (com 2000 a entrada demorava; cada hash guarda o próprio número, então os antigos valem).
- `clasp create` sobrescreve o `appsscript.json`: conferir antes do push.
- O token do clasp só tem `drive.file`: ele cria pastas, mas não move o script. Quem move é o `configurar()` (escopo `drive`).
- Para saber se o `configurar()` rodou: a planilha aparece na pasta; enquanto a cineaned não autorizar, o `/exec` responde "Acesso negado".

## Pendências
Ver `BACKLOG.md`. Os avisos por e-mail foram feitos em 26/10/2026; falta o domínio próprio (organização no GitHub).

## Lições aprendidas
- Os portais gov.br do MEC e do CNE bloqueiam robôs (F5). Por isso a coleta usa o RSS do Google Notícias por site.
- A busca do DOU recusa (403) pedidos sem o cabeçalho `Accept`.
- A org `certificacao-cinea` bloqueia permissão de escrita *padrão* para workflows; o `permissions:` explícito no YAML funciona.
- O Google Notícias devolve itens antigos às vezes: descartar os de fora da retenção antes de contar como novos.
- Atos de rotina do DOU citam "portaria normativa", DCNs etc. na fundamentação: termos críticos não valem para rotina.
- 12/11/2026: a notícia "MEC estabelece diretrizes para uso responsável da IA na educação" ficou como baixa porque a sigla
  "IA" não era termo de tema (o Google Notícias só traz o título). Agora "ia"/"ias" estão em *Tecnologias e dados educacionais*
  e há a regra `[destaque_ia]` em regras.toml: título de MEC/CNE/INEP/DOU com IA + palavra de norma (diretriz, regras,
  estabelece, institui…) sobe para **alta**; fora de órgão oficial ou sem norma no título fica em média. Toda coleta
  reclassifica o histórico com as regras atuais.

## Página "Como funciona" e nota nos avisos (25/11/2026)
- `docs/dados/metodo.json` é gerado a cada coleta a partir de `config/fontes.toml` e `config/regras.toml` (função `gerar_metodo`); a aba "Como funciona" do painel (`abrirMetodo`/`desenharMetodo` em `docs/app.js`) só desenha esse arquivo. Texto fixo da aba (regras de urgência) fica em `desenharMetodo`: revisar se as regras de `[urgencia]` mudarem.
- `avisos.json` ganhou `analisadas`, `fontes` e `analisadas_semana`; os e-mails de aviso mostram "Nesta coleta o Boletim analisou N publicações em F fontes" (`notaAnalise_` no `Acesso.gs`). Sem esses campos, a nota some.
- Fontes aceitam `janela` própria (ex.: ABED usa "30d").

## Plano B do Diário Oficial (09/12/2026)
- `[dou_alternativa]` em `config/fontes.toml`: quando alguma fonte `DOU` falha, `dou_alternativa()` (em `radar/__main__.py`) busca os atos pelo Google Notícias (`site:in.gov.br/web/dou <termo>`). Só vem o título (sem texto); os itens levam `fonte = "DOU · alternativa (Google Notícias)"` e não passam pela leitura do texto integral.
- No status.json entra a fonte `DOU (alternativa)` (`ok: true`); ela não apaga o `falhando_desde` das fontes principais, então o alerta aos administradores continua valendo.
- A volta do DOU é detectada sozinha: a coleta tenta a busca principal a cada rodada; ao dar certo, o Apps Script (`alertarFontesComFalha_`) manda o e-mail "Voltou: DOU" só aos administradores e o plano B se desliga. Depois, rodar `python -m radar --desde 2026-11-25 --so DOU` para recuperar o intervalo.
- A faixa do painel (`mostrarAvisoFontes`) é discreta e diz se o plano B está ativo.

## Cliques nos e-mails de aviso (09/12/2026)
- `emailAviso_` marca os links: o título de cada notícia passa por `docs/r.html` (registra o clique e abre a notícia; o destino vai assinado com HMAC, o servidor só devolve a URL se a assinatura conferir) e o botão leva `?via=email&t=<tipo>&k=<chave>`, que o painel registra (`registrarCliqueEmail`, app.js) e limpa do endereço. A chave `k` é `chaveAvisos_(email)` (não expõe o e-mail). Exemplos (Meu perfil) não são marcados.
- Planilha Acessos: `email_enviado` (um por aviso enviado, em `enviarAviso_`) e `email_clique` (ação `cliqueEmail`, sem login; o mesmo link da mesma pessoa conta uma vez a cada 10 min). `api_uso_` devolve `emails` (enviados, cliques, por tipo, por pessoa) e a aba Administrador mostra o bloco "Avisos por e-mail". Só clique é contado (pixel de "abriu" não é confiável). O rodapé do e-mail avisa que os cliques são registrados.
- E-mails: `<style>` com media query reduz as margens no celular (classes `bo`, `bx`, `bt`). Prévia: `node acesso/teste/previa-emails.js` e o servidor `previa-emails` (porta 8792) em .claude/launch.json.
- Faixa de DOU fora do ar e o quadro "Situação das fontes" são só para administradores (`so-admin`); os itens do plano B aparecem para todos como "DOU · Imprensa Nacional".

## Tela "Avisos por e-mail" (09/12/2026)
- Página só de administradores `#avisos-email` (menu da engrenagem: "Avisos enviados"; link no bloco de e-mails do Uso). Dados de `api_avisosEmail_` (Acesso.gs): por notícia (quem recebeu e quem clicou, em `<details>`), por pessoa (situação: clica / só usa o painel / nem clicou nem entrou / sem aviso no período; botão copia os e-mails do filtro para pedir feedback) e mapa de calor dos cliques.
- Planilha: `email_enviado` agora tem uma linha por notícia do e-mail (`tipo|id`, mesmo horário); `email_clique` de notícia leva `tipo|noticia|id` (o link do e-mail traz `&i=<id>`). Aba nova `AvisosNoticias` (item_id com prefixo `id:`, título, instituição, prioridade, data, primeiro envio) guarda a notícia para o relatório mostrar o título depois. Envios anteriores a 09/12 (sem id) entram só nos totais.
- O simulador (`docs/simulador-acesso.js`) tem dados de exemplo da tela: entrar como Diego (código aparece no console) e abrir `?acesso=simulado#avisos-email`.

## Notícias repetidas (15/12/2026)
- `radar/duplicados.py` (`marcar_duplicados`, chamado em `radar/__main__.py` depois da triagem) agrupa a mesma notícia publicada por fontes diferentes ou com o título levemente diferente. Regras: mesmos números no título; palavras em comum ≥ 75% (≥ 60% entre instituições diferentes com até 2 dias de diferença); mínimo de 3 palavras; dois atos do DOU entre si nunca se juntam ("SÚMULA DE PARECERES", "DESPACHO" repetem para atos diferentes). Janela de 7 dias; só urgente, alta e média.
- Principal = maior prioridade e, entre essas, a vista primeiro (quem já foi avisado não recebe de novo). As outras ganham `duplicado_de` (continuam no itens.json, mas o painel as esconde, e ficam fora de avisos.json, dos alertas e de numeros.json); a principal ganha `tambem` (outras instituições), mostrado no cartão como "também em ...". Recalculado a cada coleta.
