function limparCor(texto) {
  return texto.replace(/§[0-9a-fk-or]/gi, '').trim();
}

async function executarComando(comando, bot, tempoMaximo = 10000, silencioPara = 1500) {
  return new Promise((resolve) => {
    const linhas = [];
    let recebeuPrimeiraLinha = false;
    let timerSilencio = null;
    let timerMaximo = null;

    const handler = (msg, posicao) => {
      // Só captura mensagens de sistema (command responses), NÃO chat de jogadores
      if (posicao !== 'system') return;

      try {
        const texto = limparCor(msg.toString());
        if (!texto) return;
        if (texto === comando) return;

        linhas.push(texto);

        if (!recebeuPrimeiraLinha) {
          recebeuPrimeiraLinha = true;
        }

        if (timerSilencio) clearTimeout(timerSilencio);
        timerSilencio = setTimeout(finalizar, silencioPara);
      } catch (err) {}
    };

    function finalizar() {
      bot.removeListener('message', handler);
      if (timerSilencio) clearTimeout(timerSilencio);
      if (timerMaximo) clearTimeout(timerMaximo);
      resolve(linhas);
    }

    timerMaximo = setTimeout(finalizar, tempoMaximo);

    bot.on('message', handler);
    bot.chat(comando);

    setTimeout(() => {
      if (!recebeuPrimeiraLinha) finalizar();
    }, 3000);
  });
}

module.exports = { executarComando };
