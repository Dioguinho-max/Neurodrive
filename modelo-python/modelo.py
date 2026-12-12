"""Rede 6-6-2 e neuroevolução do laboratório NeuroDrive."""
import json
import math
from pathlib import Path


class Gerador:
    """Mesma sequência pseudoaleatória do laboratório JavaScript."""
    def __init__(self, semente=73819):
        self.semente = semente

    def uniforme(self):
        self.semente = (1664525 * self.semente + 1013904223) % 2**32
        return self.semente / 2**32

    def normal(self):
        return (math.sqrt(-2 * math.log(max(1e-9, self.uniforme())))
                * math.cos(math.tau * self.uniforme()))

    def criar(self):
        oculta = [[int(i == j) for j in range(7)] for i in range(6)]
        saida = [[-1.5, -3, 0, 3, 1.5, 0, 0], [0, 0, 2.5, 0, 0, -2, .2]]
        return [[[p + self.normal() * .025 for p in linha] for linha in camada]
                for camada in (oculta, saida)]

    def evoluir(self, classificacao):
        """Recebe redes em ordem decrescente de distância percorrida."""
        elite = classificacao[:6]
        n = len(classificacao)
        filhos = []
        for i in range(n):
            if i < min(3, n - 1):
                filhos.append([[linha[:] for linha in camada] for camada in elite[i]])
            elif n > 10 and i > n - 4:
                filhos.append(self.criar())
            else:
                pai = elite[int(self.uniforme() * len(elite))]
                escala = .045 if i % 7 else .18
                def mutar(p):
                    if self.uniforme() < .2:
                        return min(6, max(-6, p + self.normal() * escala))
                    return p
                filhos.append([[[mutar(p) for p in linha] for linha in camada]
                               for camada in pai])
        return filhos


def decidir(rede, entradas):
    """Cinco sensores da esquerda à direita e velocidade, todos entre 0 e 1."""
    if len(entradas) != 6 or not all(0 <= x <= 1 for x in entradas):
        raise ValueError("Forneça seis entradas no intervalo [0, 1].")
    for camada in rede:
        valores = []
        for linha in camada:
            soma = linha[-1]  # O último peso é o viés.
            for i, valor in enumerate(entradas):
                soma += linha[i] * valor
            valores.append(math.tanh(soma))
        entradas = valores
    return tuple(entradas)


def carregar(arquivo):
    rede = json.loads(Path(arquivo).read_text(encoding="utf-8"))
    if (not isinstance(rede, list) or len(rede) != 2 or
        any(not isinstance(c, list) or len(c) != n for c, n in zip(rede, (6, 2))) or
        any(not isinstance(linha, list) or len(linha) != 7 or
            not all(type(p) in (float, int) and math.isfinite(p) for p in linha)
            for c in rede for linha in c)):
        raise ValueError("Pesos incompatíveis com a rede 6-6-2.")
    return rede
