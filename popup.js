// popup.js - liga a tela do popup ao background
// Lê a aba atual, envia os comandos dos botões e atualiza a tela a cada segundo.

// ---------- Elementos da tela ----------
const elTitulo    = document.getElementById("tituloAba");
const elIntervalo = document.getElementById("intervalo");
const elContador  = document.getElementById("contador");
const elStatus    = document.getElementById("status");
const btnIniciar  = document.getElementById("btnIniciar");
const btnPausar   = document.getElementById("btnPausar");
const btnParar    = document.getElementById("btnParar");
const elLista     = document.getElementById("listaAbas");

let abaAtual = null;        // { url, titulo } da aba ativa
let primeiraVez = true;     // só preenche o campo de intervalo na primeira leitura

// ---------- Funções auxiliares ----------

// 75 -> "01:15"
function formatar(segundos) {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}

// Envia um comando ao background e recebe o estado de todas as abas
async function enviar(acao, extras = {}) {
  return chrome.runtime.sendMessage({ acao, url: abaAtual.url, ...extras });
}

// ---------- Desenho da tela ----------

function desenhar(estado) {
  const cfg = estado[abaAtual.url];

  if (cfg) {
    if (primeiraVez) elIntervalo.value = cfg.intervalo;
    elContador.textContent = formatar(cfg.restante);
    elStatus.textContent = cfg.status === "rodando" ? "Rodando" : "Pausado";
    elStatus.className = "status " + cfg.status;
    btnPausar.innerHTML = cfg.status === "pausado" ? "&#9654; Continuar" : "&#10074;&#10074; Pausar";
  } else {
    elContador.textContent = "--:--";
    elStatus.textContent = "Parado";
    elStatus.className = "status parado";
    btnPausar.innerHTML = "&#10074;&#10074; Pausar";
  }
  primeiraVez = false;

  desenharLista(estado);
}

function desenharLista(estado) {
  elLista.textContent = "";  // limpa a lista
  const urls = Object.keys(estado);

  if (urls.length === 0) {
    const li = document.createElement("li");
    li.className = "vazio";
    li.textContent = "Nenhuma aba com refresh ativo";
    elLista.appendChild(li);
    return;
  }

  for (const url of urls) {
    const cfg = estado[url];
    const li = document.createElement("li");

    const nome = document.createElement("span");
    nome.className = "nome";
    nome.textContent = cfg.titulo;  // textContent: o título é exibido como texto puro
    nome.title = url;               // passa o mouse para ver a URL completa

    const info = document.createElement("span");
    info.className = "info " + cfg.status;
    info.textContent = cfg.status === "pausado"
      ? cfg.intervalo + "s · pausado " + formatar(cfg.restante)
      : cfg.intervalo + "s · " + formatar(cfg.restante);

    li.className = "clicavel";
    li.title = "Clique para abrir esta aba";
    li.dataset.url = url;

    li.append(nome, info);
    elLista.appendChild(li);
  }
}

// Leva o usuário até a aba da URL: foca se estiver aberta, senão abre uma nova
async function abrirAba(url) {
  const abas = await chrome.tabs.query({});
  const aba = abas.find((a) => a.url === url);

  if (aba) {
    await chrome.tabs.update(aba.id, { active: true });
    await chrome.windows.update(aba.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url });  // a config salva pela URL volta a valer
  }
  window.close();  // fecha o popup
}

// Clique na lista: um único "ouvinte" na <ul>. Usa "mousedown" porque a lista é
// redesenhada a cada segundo e um "click" poderia se perder no meio da troca.
elLista.addEventListener("mousedown", (evento) => {
  if (evento.button !== 0) return;  // só botão esquerdo
  const li = evento.target.closest("li.clicavel");
  if (li) abrirAba(li.dataset.url);
});

// ---------- Botões ----------

btnIniciar.addEventListener("click", async () => {
  const intervalo = parseInt(elIntervalo.value, 10);
  if (!Number.isInteger(intervalo) || intervalo < 1) {
    alert("Informe um intervalo de pelo menos 1 segundo.");
    elIntervalo.focus();
    return;
  }
  desenhar(await enviar("iniciar", { titulo: abaAtual.titulo, intervalo }));
});

btnPausar.addEventListener("click", async () => {
  // O mesmo botão pausa ou continua, conforme o status atual
  const estado = await enviar("estado");
  const cfg = estado[abaAtual.url];
  if (!cfg) return;
  const acao = cfg.status === "pausado" ? "continuar" : "pausar";
  desenhar(await enviar(acao));
});

btnParar.addEventListener("click", async () => {
  desenhar(await enviar("parar"));
});

// ---------- Início ----------

async function iniciarPopup() {
  const [aba] = await chrome.tabs.query({ active: true, currentWindow: true });
  abaAtual = { url: aba.url, titulo: aba.title || aba.url };
  elTitulo.textContent = abaAtual.titulo;
  elTitulo.title = abaAtual.url;

  desenhar(await enviar("estado"));

  // Atualiza o contador a cada segundo enquanto o popup estiver aberto
  setInterval(async () => desenhar(await enviar("estado")), 1000);
}

iniciarPopup();
