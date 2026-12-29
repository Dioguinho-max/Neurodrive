# Safety Car experimental

Este protótipo fica separado do NeuroDrive principal. Não altera `output`, `dist`, backend de contas nem o pacote de pendrive. Não concede moedas ou recordes.

## Abrir

Na pasta raiz do projeto, execute:

```powershell
node experiments/safety-car/server.cjs
```

Abra **http://127.0.0.1:3010**. O servidor atende somente este computador. Encerre com Ctrl+C. Também é possível abrir `index.html` diretamente no navegador.

## Roteiro do teste

1. Aguarde a largada. A pilotagem automática está ligada para facilitar a observação.
2. Clique em **Acionar Safety Car** e acompanhe a saída dos boxes. Experimente a câmera **Safety Car**.
3. Observe os carros formando a fila. No protótipo, todos são conduzidos automaticamente durante a neutralização.
4. Clique em **Recolher nesta volta**. O pedido espera a fila se reunir e pelo menos 20 segundos de neutralização.
5. O Safety Car entra nos boxes; a corrida volta ao verde quando o líder cruza a próxima linha de chegada. Como a entrada dos boxes fica depois da linha nestes mapas, pode haver uma volta inteira de espera.
6. Use **4× mais rápido** para abreviar a observação. As regras continuam em passos fixos de 60 Hz.

Desmarque a pilotagem automática para dirigir com WASD/setas na bandeira verde. Ao tirar o foco da janela, o teste pausa. Os testes usam dez voltas e pista seca; o acionamento é bloqueado na volta final.

## Limites desta primeira etapa

O carro de segurança segue uma rota visual; ele não participa das colisões ou da classificação. A fila usa o motor físico normal, com um adaptador de controle temporário. Não há ainda detecção automática de incidentes, pit stops do pelotão durante a neutralização, tratamento completo de retardatários, punições ou sincronização multiplayer. Essas partes precisam de validação antes de entrar no jogo principal.

## Teste automático

```powershell
node experiments/safety-car/test.cjs
```

Verifica os seis circuitos de corrida, ciclo completo, distância entre os carros na fila formada, limite do Safety Car, retorno do controle original e novo acionamento. Não importa este protótipo no frontend de produção.

---

© 2026 NeuroDrive — Todos os direitos reservados.
