# NeuroDrive | Modelo dos carros em Python

Esta pasta funciona separada do jogo. Requer Python 3.9 ou mais recente e usa somente a biblioteca padrão. A simulação roda no terminal, sem gráficos, navegador ou servidor.

Na pasta modelo-python, teste a rede pronta:

    python treinar.py --avaliar exemplo.json

Treine uma população e avalie a melhor rede:

    python treinar.py --carros 8 --geracoes 3
    python treinar.py --avaliar melhor.json

O treino substitui melhor.json. Use --saida outro.json para guardar experimentos separados e --semente 73819 para reproduzir a sequência original. O laboratório do navegador inicia com 40 carros. Aqui o padrão é 8 para um teste mais rápido.

## Usar a rede em outro programa

    from modelo import carregar, decidir

    rede = carregar("exemplo.json")
    volante, pedal = decidir(rede, [0.35, 0.62, 1.0, 0.7, 0.4, 0.5])
    print(volante, pedal)

Informe as cinco distâncias até a borda, da esquerda para a direita, divididas pelo alcance de 160 unidades. A sexta entrada é a velocidade dividida por 3,2. Todas ficam entre 0 e 1. Volante negativo vira à esquerda e positivo à direita. Pedal positivo acelera e negativo freia.

## Como aprende

- modelo.py implementa a rede 6 → 6 → 2 com tanh. Cada neurônio tem seis pesos e um viés no fim da linha.
- treinar.py simula sensores, direção, aceleração e frenagem. A seleção usa o maior percurso alcançado. Os melhores carros passam à próxima geração e os demais recebem mutações ou redes novas.
- serra.json contém o traçado da Serra Verde extraído de output/neuro-pista-track.js.
- exemplo.json contém os pesos obtidos após três gerações com oito carros e a semente 73819. A rede completou a volta na simulação. O treino parte de pesos que já favorecem espaço livre e frenagem, por isso pode completar a volta na primeira geração.

O modelo corresponde ao laboratório em output/neuro-pista.js. Os adversários das corridas usam um controlador separado. O jogo não importa automaticamente os pesos salvos aqui.

---

© 2026 NeuroDrive — Todos os direitos reservados.
