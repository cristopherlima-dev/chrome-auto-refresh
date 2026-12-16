// background.js - o "motor" da extensão
// Conta os segundos, recarrega as abas e mostra o contador no ícone.
// As configurações ficam salvas pela URL da página no chrome.storage.

const CHAVE = "configs";
let configs = null;            // cache em memória: { "url": { titulo, intervalo, status, proximoEm, restante } }
let abasComBadge = new Set();  // ids das abas que estão mostrando o contador no ícone
let relogio = null;            // referência do setInterval

// ---------- Armazenamento ----------

async function carregar() {
  if (configs === null) {
    const dados = await chrome.storage.local.get(CHAVE);
    configs = dados[CHAVE] || {};
  }
  return configs;
}

async function salvar() {
  await chrome.storage.local.set({ [CHAVE]: configs });
}

function segundosRestantes(cfg) {
  if (cfg.status === "rodando") {
    return Math.max(0, Math.ceil((cfg.proximoEm - Date.now()) / 1000));
  }
  return cfg.restante;
}

// ---------- Ações vindas do popup ----------

async function iniciar(url, titulo, intervalo) {
  await carregar();
  const atual = configs[url];

  // Se estava pausado e o intervalo não mudou, só continua de onde parou
  if (atual && atual.status === "pausado" && atual.intervalo === intervalo) {
    return continuar(url);
  }

  configs[url] = {
    titulo,
    intervalo,
    status: "rodando",
    proximoEm: Date.now() + intervalo * 1000,
    restante: intervalo
  };
  await salvar();
  garantirRelogio();
}

async function pausar(url) {
  await carregar();
  const cfg = configs[url];
  if (!cfg || cfg.status !== "rodando") return;

  cfg.restante = segundosRestantes(cfg);  // guarda quanto faltava
  cfg.status = "pausado";
  await salvar();
}

async function continuar(url) {
  await carregar();
  const cfg = configs[url];
  if (!cfg || cfg.status !== "pausado") return;

  cfg.proximoEm = Date.now() + cfg.restante * 1000;  // retoma do ponto salvo
  cfg.status = "rodando";
  await salvar();
  garantirRelogio();
}

async function parar(url) {
  await carregar();
  delete configs[url];  // "desarma": remove a configuração da aba
  await salvar();

  // Limpa o contador do ícone nas abas dessa URL
  const abas = await chrome.tabs.query({});
  for (const aba of abas) {
    if (aba.url === url) {
      chrome.action.setBadgeText({ tabId: aba.id, text: "" }).catch(() => {});
      abasComBadge.delete(aba.id);
    }
  }
}

// Monta a resposta que o popup usa para desenhar a tela
function montarEstado() {
  const estado = {};
  for (const [url, cfg] of Object.entries(configs)) {
    estado[url] = {
      titulo: cfg.titulo,
      intervalo: cfg.intervalo,
      status: cfg.status,
      restante: segundosRestantes(cfg)
    };
  }
  return estado;
}

// ---------- Contagem (roda a cada 1 segundo) ----------

async function tique() {
  await carregar();

  // Nada configurado: desliga o relógio para não gastar recurso
  if (Object.keys(configs).length === 0) {
    clearInterval(relogio);
    relogio = null;
    return;
  }

  const agora = Date.now();
  const abas = await chrome.tabs.query({});
  let mudou = false;

  for (const [url, cfg] of Object.entries(configs)) {
    if (cfg.status === "rodando" && agora >= cfg.proximoEm) {
      for (const aba of abas) {
        if (aba.url === url) {
          chrome.tabs.reload(aba.id).catch(() => {});
        }
      }
      cfg.proximoEm = agora + cfg.intervalo * 1000;  // agenda o próximo
      mudou = true;
    }
  }

  if (mudou) await salvar();
  atualizarBadges(abas);
}

function textoBadge(segundos) {
  // O badge só cabe uns 4 caracteres; acima de 999s mostra em minutos
  return segundos > 999 ? Math.ceil(segundos / 60) + "m" : String(segundos);
}

function atualizarBadges(abas) {
  const novas = new Set();

  for (const aba of abas) {
    const cfg = configs[aba.url];
    if (!cfg) continue;

    novas.add(aba.id);
    const cor = cfg.status === "pausado" ? "#BA7517" : "#3B6D11";  // amarelo ou verde
    chrome.action.setBadgeText({ tabId: aba.id, text: textoBadge(segundosRestantes(cfg)) }).catch(() => {});
    chrome.action.setBadgeBackgroundColor({ tabId: aba.id, color: cor }).catch(() => {});
  }

  // Abas que tinham contador e não têm mais (mudaram de página, por exemplo)
  for (const id of abasComBadge) {
    if (!novas.has(id)) {
      chrome.action.setBadgeText({ tabId: id, text: "" }).catch(() => {});
    }
  }
  abasComBadge = novas;
}

function garantirRelogio() {
  if (relogio === null) {
    relogio = setInterval(tique, 1000);
  }
}

// ---------- Eventos do Chrome ----------

// Mensagens do popup
chrome.runtime.onMessage.addListener((msg, remetente, responder) => {
  tratarMensagem(msg).then(responder);
  return true;  // avisa o Chrome que a resposta vem depois (assíncrona)
});

async function tratarMensagem(msg) {
  switch (msg.acao) {
    case "iniciar":   await iniciar(msg.url, msg.titulo, msg.intervalo); break;
    case "pausar":    await pausar(msg.url); break;
    case "continuar": await continuar(msg.url); break;
    case "parar":     await parar(msg.url); break;
  }
  await carregar();
  return montarEstado();
}

// Ao instalar ou atualizar: cria o "despertador" de segurança
chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("manterAtivo", { periodInMinutes: 0.5 });
});

// Ao abrir o Chrome: recomeça a contagem das abas que estavam rodando
chrome.runtime.onStartup.addListener(async () => {
  chrome.alarms.create("manterAtivo", { periodInMinutes: 0.5 });
  await carregar();
  for (const cfg of Object.values(configs)) {
    if (cfg.status === "rodando") {
      cfg.proximoEm = Date.now() + cfg.intervalo * 1000;
    }
  }
  await salvar();
});

// O despertador acorda o background, se o Chrome tiver desligado ele
chrome.alarms.onAlarm.addListener((alarme) => {
  if (alarme.name === "manterAtivo") garantirRelogio();
});

// Sempre que o background acorda, religa o relógio
garantirRelogio();