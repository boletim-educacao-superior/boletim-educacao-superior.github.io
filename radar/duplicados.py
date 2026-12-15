"""Detecta a mesma notícia publicada mais de uma vez (em fontes diferentes ou com o título um pouco diferente).

Regra, para itens com no máximo 7 dias de diferença:
- os números do título têm que ser os mesmos (Portaria nº 644 e nº 642 são atos diferentes, mesmo parecendo iguais);
- as palavras do título têm que coincidir em pelo menos 75% (ou um título estar quase todo dentro do outro). Entre
  instituições diferentes, com até 2 dias de diferença (a mesma história contada por fontes distintas), basta 60%;
- títulos curtos demais (menos de 3 palavras) não entram: "RETIFICAÇÃO" e "SÚMULA DE PARECERES" são atos diferentes;
- dois atos do Diário Oficial entre si não entram (títulos como "DESPACHO" repetem para atos diferentes; o mesmo ato
  já tem o mesmo id pelo link). Entra o DOU contra outra fonte (SEMESP republica portarias) e contra o plano B do DOU.

Em cada grupo fica uma notícia "principal"; as outras ganham `duplicado_de` e somem do painel e dos avisos. A principal
ganha `tambem` com as outras instituições que publicaram. Principal = a de maior prioridade e, entre essas, a que o
Boletim viu primeiro (assim, quem já foi avisado não recebe de novo; e se a repetição for mais grave, ela sobe).
"""
import re
from datetime import date

from .fontes import normalizar

PARADAS = set("para com dos das uma que por sobre mais como pelo pela nos nas seus suas ao aos ser foi sao esta este esse essa".split())
JANELA_DIAS = 7
LIMIAR = 0.75
LIMIAR_OUTRA_FONTE = 0.6  # instituições diferentes, até 2 dias de diferença
FONTE_ALTERNATIVA = "DOU · Imprensa Nacional"  # plano B do DOU (ver __main__)
ORDEM = {"urgente": 0, "alta": 1, "media": 2, "baixa": 3}


def _tokens(titulo):
    palavras = re.sub(r"[^a-z0-9 ]", " ", normalizar(titulo)).split()
    numeros = {p for p in palavras if p.isdigit()}
    return {p for p in palavras if (len(p) > 2 and p not in PARADAS) or p.isdigit()}, numeros


def _dia(it):
    try:
        return date.fromisoformat((it.get("data") or "")[:10]).toordinal()
    except ValueError:
        return None


def _parecem(a, b, outra_fonte_perto):
    (ta, na), (tb, nb) = a, b
    if na != nb or len(ta) < 3 or len(tb) < 3:
        return False
    comum = len(ta & tb)
    limiar = LIMIAR_OUTRA_FONTE if outra_fonte_perto else LIMIAR
    return comum / len(ta | tb) >= limiar or (min(len(ta), len(tb)) >= 5 and comum / min(len(ta), len(tb)) >= 0.9)


def _dou_real(it):
    return it["instituicao"] == "DOU" and it.get("fonte") != FONTE_ALTERNATIVA


def marcar_duplicados(itens):
    """Marca `duplicado_de` e `tambem` nos itens (altera a lista). Só olha urgente, alta e média: o resto não aparece."""
    candidatos = [it for it in itens if it.get("prioridade") in ("urgente", "alta", "media") and _dia(it) is not None]
    for it in itens:
        it.pop("duplicado_de", None)
        it.pop("tambem", None)
    candidatos.sort(key=_dia)
    tok = {it["id"]: _tokens(it["titulo"]) for it in candidatos}
    pai = {it["id"]: it["id"] for it in candidatos}

    def raiz(x):
        while pai[x] != x:
            pai[x] = pai[pai[x]]
            x = pai[x]
        return x

    for i, a in enumerate(candidatos):
        da = _dia(a)
        for b in candidatos[i + 1:]:
            if _dia(b) - da > JANELA_DIAS:
                break
            if _dou_real(a) and _dou_real(b):
                continue
            perto = a["instituicao"] != b["instituicao"] and _dia(b) - da <= 2
            if _parecem(tok[a["id"]], tok[b["id"]], perto):
                pai[raiz(b["id"])] = raiz(a["id"])

    grupos = {}
    for it in candidatos:
        grupos.setdefault(raiz(it["id"]), []).append(it)
    marcados = 0
    for membros in grupos.values():
        if len(membros) < 2:
            continue
        principal = min(membros, key=lambda it: (ORDEM[it["prioridade"]], it.get("visto_em") or "", it["id"]))
        outras = []
        for it in membros:
            if it is principal:
                continue
            it["duplicado_de"] = principal["id"]
            marcados += 1
            if it["instituicao"] != principal["instituicao"] and it["instituicao"] not in outras:
                outras.append(it["instituicao"])
        if outras:
            principal["tambem"] = outras
    return marcados
