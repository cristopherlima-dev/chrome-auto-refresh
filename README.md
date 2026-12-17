# Chrome Auto Refresh

Extensão para Google Chrome que recarrega automaticamente as abas escolhidas em um intervalo definido em segundos, com controles de **Iniciar**, **Pausar/Continuar** e **Parar** para cada aba.

![Ícone](icons/icon128.png)

## Funcionalidades

- Intervalo de refresh configurável em segundos (mínimo de 1 s)
- **Iniciar**: começa a contagem na aba atual
- **Pausar / Continuar**: congela a contagem e, ao continuar, retoma de onde parou
- **Parar**: desarma o refresh da aba e zera o contador
- Várias abas ao mesmo tempo, cada uma com seu próprio intervalo
- Lista no popup com todas as abas que estão com refresh ativo ou pausado. Clique numa delas para ir até a aba, ou para reabri-la se estiver fechada
- Contador no ícone da extensão (badge): verde quando está rodando, amarelo quando está pausado
- As configurações são salvas pela URL e voltam sozinhas quando o Chrome é reaberto
- Acompanha o tema claro ou escuro do sistema

## Instalação

A extensão não está publicada na Chrome Web Store. Para instalar:

1. Clone ou baixe este repositório:
   ```bash
   git clone https://github.com/cristopherlima-dev/chrome-auto-refresh.git
   ```
2. Abra `chrome://extensions` no Chrome.
3. Ligue o **Modo do desenvolvedor**, no canto superior direito.
4. Clique em **Carregar sem compactação** e selecione a pasta do projeto.
5. Se quiser, fixe a extensão pelo ícone de quebra-cabeça da barra de ferramentas.

## Como usar

1. Abra a página que deve ser recarregada.
2. Clique no ícone da extensão.
3. Informe o intervalo em segundos e clique em **Iniciar**.
4. Use **Pausar/Continuar** para interromper a contagem temporariamente, ou **Parar** para desligar o refresh dessa aba.

Para colocar outra aba em refresh, é só abrir o popup nela e repetir o processo. Cada aba mantém sua própria configuração.

Na lista **Abas com refresh**, clique em qualquer item para ir direto até a aba, mesmo que ela esteja em outra janela. Se a aba tiver sido fechada, ela é reaberta numa aba nova e o refresh volta a valer.

## Estrutura do projeto

```
chrome-auto-refresh/
├── manifest.json    # Configuração da extensão (Manifest V3)
├── background.js    # Service worker: contagem, refresh, badge e persistência
├── popup.html       # Estrutura da tela do popup
├── popup.css        # Estilo do popup (tema claro e escuro)
├── popup.js         # Liga os botões do popup ao background
└── icons/           # Ícones em 16, 32, 48 e 128 px
```

## Como funciona

- **Background como "motor"**: toda a lógica fica no `background.js`, que roda mesmo com o popup fechado. O popup só envia comandos (`iniciar`, `pausar`, `continuar`, `parar`, `estado`) via `chrome.runtime.sendMessage` e desenha o estado que recebe de volta.
- **Horário-alvo em vez de contador**: quando está rodando, a extensão guarda o horário exato do próximo refresh (`proximoEm`). Os segundos restantes são sempre calculados como `proximoEm - agora`, então a contagem continua correta mesmo que o Chrome suspenda o background por alguns instantes.
- **Pausa**: ao pausar, a extensão guarda os segundos que faltavam (`restante`). Ao continuar, calcula um novo `proximoEm` a partir desse valor.
- **Persistência**: as configurações ficam em `chrome.storage.local`, com a URL da página como chave. Ao reabrir o Chrome, as abas que estavam rodando recomeçam a contagem do início do intervalo.
- **Mantendo o background ativo**: o Manifest V3 desliga o service worker quando ele fica ocioso, e o `chrome.alarms` não aceita intervalos menores que 30 segundos. Por isso a contagem usa `setInterval` de 1 segundo, com um alarme de 30 em 30 segundos como "despertador" de segurança para religar o relógio caso o background seja encerrado.

### Permissões

| Permissão | Motivo |
|-----------|--------|
| `tabs`    | Ler a URL e o título das abas, para vincular a configuração e montar a lista |
| `storage` | Salvar as configurações entre sessões do navegador |
| `alarms`  | Despertador de segurança que mantém a contagem ativa |

A extensão não envia nenhum dado para fora do navegador.

## Limitações

- O vínculo é feito pela **URL exata**. Se você navegar para outra página dentro da aba, o refresh para nela, mas a configuração continua salva para a URL original.
- Se houver mais de uma aba aberta com a mesma URL, todas são recarregadas juntas, porque compartilham a mesma configuração.
- Ao reabrir o Chrome, a contagem das abas que estavam rodando começa do zero, para evitar que todas recarreguem ao mesmo tempo assim que o navegador abre.
- Abas pausadas continuam pausadas depois de reabrir o Chrome, mantendo os segundos que faltavam.
- Ao clicar numa aba da lista, se houver mais de uma aba aberta com a mesma URL, a extensão vai para a primeira que encontrar.

## Tecnologias

- JavaScript puro (sem bibliotecas)
- Chrome Extensions Manifest V3
- HTML e CSS

## Autor

Desenvolvido por [Cristopher Lima](https://github.com/cristopherlima-dev).
