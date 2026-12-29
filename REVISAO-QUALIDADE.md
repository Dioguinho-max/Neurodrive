# Revisão de qualidade do NeuroDrive

## NeuroDrive 2.0 — 28/12/2026

A execução local de `npm test` no Windows com Node.js 26.15.0 aprovou os 106 arquivos de teste permanentes. O build web também terminou com sucesso. A produção usa a linha 22 indicada em [DEPLOY.md](DEPLOY.md), que não foi exercitada nesta execução.

- **IA** — O teste de Serra Verde verificou a reprodução dos ajustes, a separação entre seco e molhado e o efeito na corrida seguinte. O teste online conferiu o salvamento após o fim da corrida.
- **Persistência** — Os testes usaram bancos locais, incluindo PostgreSQL via PGlite. A bateria não valida a configuração dos serviços de produção.
- **Documentação** — Foram conferidos os destinos locais dos links Markdown e o guia de IA de 18 páginas. A busca por padrões de credenciais nos arquivos de texto revisados não identificou segredos reais. Essa verificação não cobre todo o histórico Git.

As seções abaixo são registros históricos das versões anteriores.

## Revisão de 26/10/2026

## Correções

- Online: os comandos contínuos de freio durante o menu, a apresentação ou com a página oculta agora impedem engatar a ré automaticamente. Antes, apenas o primeiro comando de parada tinha essa proteção.
- Preparação da pista: se a primeira atualização do renderizador falhar, seus recursos são liberados e a pista não fica marcada como pronta. Uma nova tentativa realmente recria o renderizador.
- Testes de classificação e cronometragem: os pilotos automatizados agora recebem um perfil completo de IA. O teste de cronometragem conserva as regras de encerramento do solo.
- Teste de pneus: identifica os quatro eixos das rodas, sem confundir os grupos da suspensão com pneus.

## Validação

Foram executados 59 arquivos de testes permanentes. Na primeira execução, 56 passaram; os três testes desatualizados foram corrigidos e passaram na reexecução. Os testes online e de rede local foram repetidos após as correções.

A cobertura inclui contas locais e PostgreSQL, recompensas, recordes, IA, física, chuva, pneus, boxes, drift, áudio, controles, menus, idiomas, simulação online e pacote local. Os testes de desempenho de CPU passaram; eles não medem FPS real de GPU.

Também passaram a verificação de sintaxe de 48 arquivos de aplicação/servidor/scripts e a inspeção automatizada dos resultados em navegador nas resoluções 1280×800, 390×844 e 844×390, incluindo a abertura dos detalhes sem transbordamento horizontal.

## Repetir a revisão

```powershell
npm.cmd test
```

O comando executa os testes permanentes em sequência, ignora arquivos temporários e informa todas as falhas ao final. Cada arquivo tem limite de três minutos para evitar uma execução presa indefinidamente. No Linux, use `npm test`.

## Limites

Esta revisão não comprova ausência de bugs. Não foram reproduzidas partidas prolongadas em celulares e Chromebooks físicos, nem carga de várias salas simultâneas em produção. Os testes de renderização usam geometria real com partes simuladas; a verificação de navegador dos painéis não equivale a medir o desempenho gráfico da corrida.

Nenhuma publicação, migração de banco de produção ou alteração de contas reais foi feita nesta revisão.

## Revisão para a versão 1.0 — 02/12/2026

- Primeira rodada: 77/84 arquivos aprovados. A prévia do campeonato ignorava a primeira pista personalizada; corrigida e coberta por regressão.
- Testes revisados para o catálogo atual de pistas/pinturas, identificação dos carros pelos eixos das rodas, eventos de ponteiro, relógio simulado e comportamento atual da defesa/direção.
- Rodada final completa: **84/84 arquivos aprovados**, incluindo contas, recompensas, PostgreSQL local, seis jogadores LAN, online, chuva, boxes, Safety Car, pneus, IA, controles e laboratório. Registro local: `.portable-cache/release-test-final.log`.
- Sintaxe validada em 66 arquivos da aplicação, servidor e scripts.
- Campeonatos de 2 e 7 etapas exercitados pelo teste de interface, incluindo pontuação, passagem de etapas e campeão.
- Edge headless com scripts reais: inicialização mobile, alternativa sem tela cheia, cinco abas do menu, primeira etapa personalizada, apresentação, pausa e retomada sem erros de execução no fluxo observado.
- Seletor visual: imagens reais do renderizador, navegação entre pistas, atalhos de voltas, painel online criar/entrar e verificação de largura em 1280×720, 390×844 e 844×390. Sem cena WebGL adicional no seletor.

### Decisão de lançamento

Bateria automatizada aprovada; o selo beta permanece. Ainda falta validação em aparelhos reais e no serviço publicado. Antes da 1.0, realizar uma sessão de pelo menos 30 minutos com seis jogadores, incluindo celular/Chromebook, confirmar estabilidade visual e dos controles, reconexão, resultados e persistência das contas. Completar também um campeonato e uma corrida com chuva e pit stops. Anotar aparelho, navegador, FPS, ping e qualquer falha.

Nenhum deploy, alteração de versão ou migração de produção foi realizado nesta revisão.

## Identificação oficial — 05/12/2026

Por solicitação do autor, o jogo passa a exibir a versão 1.0 oficial. Pacote: 1.0.0. Os limites de validação descritos acima continuam registrados; a mudança do selo não representa testes adicionais em dispositivos físicos. O identificador interno da temporada permanece para preservar recordes; apenas seu nome de apresentação foi atualizado.

---

© 2026 NeuroDrive — Todos os direitos reservados.
