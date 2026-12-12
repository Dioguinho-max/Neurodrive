"""Simulação sem gráficos da Serra Verde. Execute com python treinar.py."""
import argparse
import json
from math import ceil, cos, floor, hypot, sin
from pathlib import Path

from modelo import Gerador, carregar, decidir

PASTA = Path(__file__).resolve().parent
MAXIMA = 3.2
ANGULOS = (-1.2, -.6, 0, .6, 1.2)


class Pista:
    def __init__(self):
        dados = json.loads((PASTA / "serra.json").read_text(encoding="utf-8"))
        self.largada = dados["start"]
        self.raio = dados["halfWidth"]
        self.comprimento = 0
        self.grade = {}
        self.cache = {}
        pontos = dados["points"]
        for (x, y), (u, v) in zip(pontos, pontos[1:] + pontos[:1]):
            dx, dy = u - x, v - y
            tamanho = hypot(dx, dy)
            trecho = x, y, dx, dy, tamanho, self.comprimento
            self.comprimento += tamanho
            for i in range(floor((min(x, u)-self.raio)/16), floor((max(x, u)+self.raio)/16)+1):
                for j in range(floor((min(y, v)-self.raio)/16), floor((max(y, v)+self.raio)/16)+1):
                    self.grade.setdefault((i, j), []).append(trecho)

    def perto(self, x, y):
        menor, pos = float("inf"), 0
        for a, b, dx, dy, tamanho, inicio in self.grade.get((floor(x/16), floor(y/16)), ()):
            t = max(0, min(1, ((x-a)*dx + (y-b)*dy) / tamanho**2))
            d = hypot(x-a-t*dx, y-b-t*dy)
            if d < menor:
                menor, pos = d, inicio + t*tamanho
        return menor, pos

    def dentro(self, x, y):
        # Uma célula inteiramente no asfalto dispensa novas projeções.
        chave = floor(x/16), floor(y/16)
        if chave not in self.grade:
            return False
        if chave not in self.cache:
            d, _ = self.perto(chave[0]*16+8, chave[1]*16+8)
            self.cache[chave] = d + hypot(8, 8) < self.raio
        return self.cache[chave] or self.perto(x, y)[0] < self.raio

    def sensor(self, x, y, angulo):
        dx, dy = cos(angulo), sin(angulo)
        for longe in range(0, 160, 4):
            if not self.dentro(x+dx*longe, y+dy*longe):
                perto = max(0, longe-4)
                for _ in range(3):
                    meio = (perto + longe) / 2
                    if self.dentro(x+dx*meio, y+dy*meio):
                        perto = meio
                    else:
                        longe = meio
                return perto / 160
        return 1


def avaliar(pista, rede):
    x, y, angulo = (pista.largada[k] for k in ("x", "y", "angle"))
    velocidade = volante = progresso = melhor = parado = 0
    anterior = pista.perto(x, y)[1]
    for _ in range(ceil(pista.comprimento / MAXIMA * 5)):
        sensores = [pista.sensor(x, y, angulo+a) for a in ANGULOS]
        direcao, pedal = decidir(rede, sensores + [velocidade/MAXIMA])
        volante += max(-.06, min(.06, direcao-volante))
        aceleracao = pedal * (.055 if pedal >= 0 else .13)
        velocidade = min(MAXIMA, max(0, velocidade + aceleracao - .01))
        angulo += volante * .065 * velocidade / MAXIMA
        x += cos(angulo)*velocidade
        y += sin(angulo)*velocidade
        distancia, atual = pista.perto(x, y)
        delta = atual - anterior
        anterior = atual
        if delta > pista.comprimento/2:
            delta -= pista.comprimento
        elif delta < -pista.comprimento/2:
            delta += pista.comprimento
        progresso += delta
        if progresso > melhor + .1:
            melhor, parado = progresso, 0
        else:
            parado += 1
        if (progresso >= pista.comprimento or distancia >= pista.raio-9
                or parado > 160 or progresso < -50):
            break
    return melhor


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--geracoes", type=int, default=3)
    cli.add_argument("--carros", type=int, default=8)
    cli.add_argument("--semente", type=int, default=73819)
    cli.add_argument("--saida", type=Path, default=PASTA / "melhor.json")
    cli.add_argument("--avaliar", type=Path, help="Testa pesos salvos sem treinar")
    args = cli.parse_args()
    pista = Pista()
    if args.avaliar:
        resultado = avaliar(pista, carregar(args.avaliar))
        print(f"Percurso: {min(100, resultado/pista.comprimento*100):.2f}%")
        return
    if args.carros < 2 or args.geracoes < 1:
        cli.error("Use pelo menos dois carros e uma geração.")
    gerador = Gerador(args.semente)
    redes = [gerador.criar() for _ in range(args.carros)]
    recorde = -1
    for numero in range(1, args.geracoes+1):
        resultados = sorted(((avaliar(pista, r), r) for r in redes),
                            key=lambda par: par[0], reverse=True)
        distancia, lider = resultados[0]
        if distancia > recorde:
            recorde = distancia
            args.saida.write_text(json.dumps(lider, indent=2), encoding="utf-8")
        print(f"Geração {numero}: {min(100, distancia/pista.comprimento*100):.2f}%", flush=True)
        redes = gerador.evoluir([rede for _, rede in resultados])
    print(f"Melhor rede salva em {args.saida}")


if __name__ == "__main__":
    main()
