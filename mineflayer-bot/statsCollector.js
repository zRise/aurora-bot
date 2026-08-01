const nbtUtils = require('prismarine-nbt');

function limparCor(texto) {
  return texto.replace(/§[0-9a-fk-or]/gi, '').trim();
}

function parseStatValue(text) {
  const clean = text.replace(/%/g, '').trim();
  // Se tem letras (ex: "7d 14h 32m 8s"), já é valor formatado, manter como string
  if (/[a-zA-Z]/.test(clean)) return clean;
  const isDecimal = /^\d+\.\d{1,2}$/.test(clean);
  if (isDecimal) return parseFloat(clean);
  const num = parseFloat(clean.replace(/\./g, '').replace(',', '.'));
  return isNaN(num) ? text.trim() : num;
}

function extrairStats(lore) {
  const stats = {};
  for (const linha of lore) {
    const limpa = limparCor(linha);
    if (!limpa) continue;
    const sep = limpa.indexOf(':');
    if (sep === -1) continue;
    const label = limpa.substring(0, sep).trim();
    const valor = limpa.substring(sep + 1).trim();
    if (label && valor) {
      stats[label] = parseStatValue(valor);
    }
  }
  return stats;
}

function extrairNomeRaw(item) {
  if (!item) return '';
  try {
    if (item.nbt) {
      const simp = nbtUtils.simplify(item.nbt);
      if (simp.display && simp.display.Name) return simp.display.Name;
    }
  } catch (e) {}
  return item.displayName || '';
}

function extrairLoreRaw(item) {
  if (!item) return [];
  try {
    if (item.lore && Array.isArray(item.lore)) return item.lore;
    if (item.nbt) {
      const simp = nbtUtils.simplify(item.nbt);
      return simp.display?.Lore || [];
    }
  } catch (e) {}
  return [];
}

function extrairItem(item) {
  if (!item) return null;
  const loreRaw = extrairLoreRaw(item);
  const lore = loreRaw.map(l => limparCor(l)).filter(l => l);
  const displayName = limparCor(extrairNomeRaw(item));
  return {
    slot: item.slot,
    displayName,
    itemType: item.name || 'unknown',
    lore,
    loreRaw,
    stats: extrairStats(loreRaw),
    count: item.count || 1,
  };
}

function lerJanela(window, debug = false) {
  const items = [];
  const totalSlots = window.slots ? window.slots.length : 0;
  if (debug) {
    console.log(`[STATS] inventoryStart=${window.inventoryStart} totalSlots=${totalSlots} type=${window.type}`);
  }
  for (let i = 0; i < totalSlots; i++) {
    const raw = window.slots[i];
    if (raw) {
      const item = extrairItem(raw);
      if (item) {
        if (debug) console.log(`[STATS] Slot ${i}: ${item.itemType} "${item.displayName}" lore=${item.lore.length}`);
        items.push(item);
      }
    }
  }
  return items;
}

function ehLobbyMenu(items) {
  const nomes = items.map(i => i.displayName.toLowerCase());
  const keywords = ['modos de jogo', 'seletor de lobby', 'meu perfil', 'loja', 'cosméticos', 'sair', 'amigo', 'party'];
  let matches = 0;
  for (const k of keywords) {
    if (nomes.some(n => n.includes(k))) matches++;
  }
  return matches >= 3;
}

function aguardarJanela(bot, timeout = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      bot.removeListener('windowOpen', handler);
      reject(new Error('Tempo limite: janela não abriu'));
    }, timeout);
    const handler = (window) => {
      clearTimeout(timer);
      bot.removeListener('windowOpen', handler);
      resolve(window);
    };
    bot.on('windowOpen', handler);
  });
}

function esperar(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function clickSeguro(bot, slot, botao = 0, modo = 0) {
  if (!bot.currentWindow) throw new Error('Janela fechada');
  try {
    await bot.clickWindow(slot, botao, modo);
  } catch (err) {
    if (err.message && err.message.includes('respond')) {
      console.log(`[STATS] Click slot ${slot} ignorado pelo servidor.`);
      return;
    }
    throw err;
  }
}

async function fecharJanela(bot) {
  if (bot.currentWindow) {
    try { bot.closeWindow(bot.currentWindow); } catch (e) {}
    await esperar(300);
  }
}

async function enviarEAguardarJanela(bot, comando, timeout = 10000) {
  // Registra listener ANTES de enviar o comando
  const promise = aguardarJanela(bot, timeout);
  bot.chat(comando);
  return promise;
}

async function coletarStats(nick, bot, onProgress) {
  if (onProgress) onProgress({ etapa: 'iniciando', mensagem: 'Buscando estatísticas...' });

  // Tentativa principal: /stats nick (registra listener primeiro!)
  console.log(`[STATS] Enviando: /stats ${nick}`);
  let mainWindow;
  try {
    mainWindow = await enviarEAguardarJanela(bot, `/stats ${nick}`, 8000);
    await esperar(1000);
  } catch (err) {
    console.log(`[STATS] /stats não abriu janela: ${err.message}`);
    return { found: false, error: `Não consegui abrir o stats de "${nick}". O jogador pode não existir.` };
  }

  let items = lerJanela(mainWindow, true);

  if (items.length === 0) {
    console.log('[STATS] Janela vazia, esperando mais...');
    await esperar(2000);
    items = lerJanela(bot.currentWindow || mainWindow, true);
  }

  if (items.length === 0) {
    await fecharJanela(bot);
    return { found: false, error: 'Janela de stats vazia.' };
  }

  // Itens que NÃO são minigames (lobby/utilitários)
  const LOBBY_NAMES = ['sair', 'cosméticos', 'meu perfil', 'loja', 'modos de jogo', 'jogadores', 'seletor de lobby', 'amigos', 'party'];

  // Identifica se há minigames de verdade na janela
  const nomesItems = items.map(i => i.displayName.toLowerCase());
  const temMinigame = nomesItems.some(n => {
    const games = ['bedwars', 'skywars', 'duels', 'bridge', 'blocksumo', 'build', 'speedhunt', 'hg', 'camp', 'murder', 'eggwars', 'kitpvp', 'arena'];
    return games.some(g => n.includes(g));
  });

  if (temMinigame) {
    console.log('[STATS] Minigames encontrados! Filtrando lobby items...');
    const minigames = items.filter(i => {
      const name = i.displayName.toLowerCase();
      return !LOBBY_NAMES.some(l => name.includes(l));
    });
    if (minigames.length > 0) {
      return processarItensStats(minigames, nick, bot, onProgress);
    }
  }

  // Fallback: se não achou minigames, tenta clicar em "Estatísticas" no lobby menu
  console.log('[STATS] Sem minigames diretos. Procurando estatísticas no lobby...');
  const est = items.find(i => i.displayName.toLowerCase().includes('estatísticas') || i.displayName.toLowerCase().includes('statistics'));
  if (est) {
    await clickSeguro(bot, est.slot);
    try {
      const subW = await aguardarJanela(bot, 5000);
      await esperar(500);
      const subItems = lerJanela(subW, true);
      if (subItems.length > 0) {
        await fecharJanela(bot);
        return processarItensStats(subItems, nick, bot, onProgress);
      }
    } catch (e) {
      console.log(`[STATS] Erro sub-menu: ${e.message}`);
    }
  }

  await fecharJanela(bot);
  return { found: true, nick, categories: {} };
}

async function processarItensStats(itens, nick, bot, onProgress) {
  if (onProgress) onProgress({ etapa: 'menu_principal', mensagem: `${itens.length} categorias encontradas` });

  const categories = {};

  for (let i = 0; i < itens.length; i++) {
    const item = itens[i];
    const nome = item.displayName || item.itemType || `slot_${item.slot}`;
    const key = nome.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `slot_${item.slot}`;

    if (onProgress) onProgress({ etapa: 'coletando', mensagem: `📁 ${nome}...`, progress: (i + 1) / itens.length });

    categories[key] = {
      displayName: item.displayName || item.itemType,
      lore: item.lore,
      stats: item.stats,
      subModes: {},
    };

    try {
      await clickSeguro(bot, item.slot);
      const subWindow = await aguardarJanela(bot, 5000);
      await esperar(400);
      let subItems = lerJanela(subWindow);

      console.log(`[STATS] Sub "${nome}": ${subItems.length} itens`);
      for (const sub of subItems) {
        console.log(`[STATS]   Sub slot ${sub.slot}: ${sub.itemType} "${sub.displayName}" lore=${sub.lore.length}`);
      }

      const subClicaveis = subItems.filter(si => {
        const t = si.itemType || '';
        if (t.includes('stained_glass') || t.includes('glass_pane') || t === 'air') return false;
        return true;
      });

      for (const sub of subClicaveis) {
        if (Object.keys(sub.stats).length > 0 || sub.lore.length > 0 || sub.displayName) {
          const skey = sub.displayName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `sub_${sub.slot}`;
          categories[key].subModes[skey] = {
            displayName: sub.displayName || sub.itemType,
            lore: sub.lore,
            stats: sub.stats,
          };
        }
      }

      // Volta
      const voltarSlot = encontrarSlotVoltar(subItems);
      if (voltarSlot !== null) {
        console.log(`[STATS] Voltando slot ${voltarSlot}`);
        try {
          await clickSeguro(bot, voltarSlot);
          try { await aguardarJanela(bot, 5000); } catch (e) {}
          await esperar(400);
        } catch (e) {
          console.log(`[STATS] Erro ao voltar: ${e.message}`);
          if (bot.currentWindow) bot.closeWindow(bot.currentWindow);
          return { found: true, nick, categories };
        }
      } else {
        if (bot.currentWindow) bot.closeWindow(bot.currentWindow);
        return { found: true, nick, categories };
      }
    } catch (err) {
      console.warn(`[STATS] Erro na categoria "${nome}": ${err.message}`);
      if (bot.currentWindow) bot.closeWindow(bot.currentWindow);
      return { found: true, nick, categories };
    }
  }

  await fecharJanela(bot);
  console.log(`[STATS] Final: ${Object.keys(categories).length} categorias`);
  return { found: true, nick, categories };
}

function encontrarSlotVoltar(items) {
  for (const item of items) {
    if (!item) continue;
    const nome = item.displayName.toLowerCase();
    if (nome.includes('voltar') || nome.includes('back') || nome.includes('←') || nome.includes('fechar') || nome.includes('close') || nome.includes('sair')) return item.slot;
  }
  for (const slot of [49, 40, 39, 41, 8, 0]) {
    const match = items.find(i => i && i.slot === slot);
    if (match) return match.slot;
  }
  return null;
}

module.exports = { coletarStats, extrairStats, extrairItem, lerJanela, limparCor };
