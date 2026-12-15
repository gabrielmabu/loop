"use strict";
// A BIBLIOTECA DE PADRÕES vem dentro da ferramenta: a referência que funciona sem rede, sem chave e sem
// configuração. Um tipo de tela é uma TAREFA ("acompanhar a vez", "escolher horário"), não um nicho: a tela de
// fila de um salão, de um hospital e de um food truck resolve a mesma coisa.
// Cada item é algo que se CONFERE olhando o print, e diz de que guia público saiu. O crítico responde
// "atende" ou "não atende" item por item, com a prova no print — nunca "ficou bonito".
// Fontes: Material Design 3 (M3), Apple Human Interface Guidelines (HIG), heurísticas de Nielsen (NN),
// WCAG 2.2 (WCAG), GOV.UK Design System (GOVUK).

const PADROES = {
  "acompanhar-status": {
    nome: "Acompanhar uma espera (fila, pedido, entrega)",
    itens: [
      ["A informação que a pessoa veio ver (a posição, o status) é a MAIOR coisa da tela e aparece sem rolar", "NN: visibilidade do status"],
      ["O que acontece a seguir está dito em frase (\"faltam 3 pessoas, uns 20 minutos\"), não só um número solto", "NN: correspondência com o mundo real"],
      ["Fica claro que a tela se atualiza sozinha, e o que acontece quando a conexão cai", "NN: visibilidade do status"],
      ["Há uma saída visível e reversível (sair da fila, cancelar), longe da ação principal", "NN: controle e liberdade; HIG: ações destrutivas"],
      ["A mudança de estado importante (chegou a vez) muda a tela inteira, não só um texto", "M3: hierarquia de ênfase"],
    ],
  },
  "painel-operador": {
    nome: "Painel de quem opera (andar a fila, atender, dar baixa)",
    itens: [
      ["A ação mais frequente (chamar o próximo) é o maior botão da tela, no alcance do polegar, sem rolar", "M3: botão de ênfase alta; HIG: alcance"],
      ["Cada item da lista tem UMA ação principal destacada; as outras são secundárias e menores", "M3: hierarquia de botões"],
      ["Ação que não se desfaz pede confirmação ou oferece desfazer", "NN: prevenção de erro; M3: snackbar com desfazer"],
      ["O estado atual (quem está sendo atendido, quantos esperam) se lê de relance, no topo", "NN: visibilidade do status"],
      ["A lista longa não empurra a ação principal pra fora da tela", "M3: botão fixo / barra inferior"],
      ["Alvos de toque de pelo menos 48px e separados entre si", "M3; WCAG 2.5.8"],
      ["A lista é compacta: dá pra ver vários itens numa tela de celular sem rolar, e os botões grandes ficam só no item em que se está agindo agora", "M3: listas e densidade; NN: divulgação progressiva"],
    ],
  },
  // vale pra QUALQUER tela: o acabamento. Os itens com "referência" se respondem olhando as imagens de referência
  // da rodada (galeria buscada pelo código e as que o dono guardou) ao lado da tela.
  "acabamento-visual": {
    nome: "Acabamento visual (vale pra qualquer tela)",
    itens: [
      ["Uma cor de destaque só, usada nas ações principais e no que está ativo; o resto é neutro", "M3: cor de ênfase; HIG: cor de destaque"],
      ["Tem identidade: o nome e a cor da marca aparecem e se repetem iguais entre as telas", "M3: tema; NN: consistência"],
      ["Cartões, botões e etiquetas têm o mesmo arredondamento, a mesma borda ou sombra e o mesmo espaço interno", "M3: formas e elevação"],
      ["Hierarquia de texto em três níveis que se distinguem de relance (título, nome, detalhe), por peso e tamanho, não só por cor", "M3: escala tipográfica"],
      ["Ícones de UM mesmo conjunto dão contexto às ações e às informações — a tela não é só texto e botão", "M3: ícones; HIG: SF Symbols"],
      ["Tem ilustração vetorial no TEMA do negócio (as pessoas, as ferramentas e o lugar do ramo), na cor da marca, nos pontos de respiro (vazio, boas-vindas, sucesso) — não clipart genérico", "M3: ilustração; NN: estados vazios"],
      ["Ao lado das imagens de referência, a tela parece do mesmo nível de acabamento — não um formulário genérico", "comparação com as referências da rodada"],
    ],
  },
  "escolher-horario": {
    nome: "Escolher dia e horário",
    itens: [
      ["Só aparecem horários que dá pra escolher; o indisponível some ou fica claramente desligado", "NN: prevenção de erro"],
      ["O dia escolhido e o serviço escolhido continuam visíveis enquanto escolhe a hora", "NN: reconhecer em vez de lembrar"],
      ["Os horários são botões grandes em grade, não uma lista suspensa", "M3: chips; HIG: alvos de toque"],
      ["Antes de confirmar, um resumo diz o quê, quando, quanto tempo e quanto custa", "GOVUK: confira suas respostas"],
      ["Depois de confirmar, a tela diz o que foi marcado e como desmarcar", "NN: visibilidade do status"],
    ],
  },
  "formulario-curto": {
    nome: "Formulário curto (entrar numa lista, cadastro rápido)",
    itens: [
      ["Pede só o que é indispensável; o opcional diz que é opcional", "GOVUK: pergunte só o necessário"],
      ["Cada campo tem rótulo visível em cima (não só o texto de exemplo dentro)", "GOVUK; WCAG 3.3.2"],
      ["O teclado certo abre (número pra telefone) e o campo não fica atrás do teclado", "HIG: tipos de teclado"],
      ["O erro aparece junto do campo, em frase que diz como corrigir", "GOVUK: mensagens de erro; NN: ajudar a se recuperar"],
      ["Um botão principal só, com o verbo do que vai acontecer (\"Entrar na fila\")", "GOVUK: botões; M3: botão de ênfase alta"],
    ],
  },
  "tela-publica": {
    nome: "Tela pública de parede (TV, totem de leitura)",
    itens: [
      ["Lê-se a 3 metros: o texto principal é enorme e o contraste é alto", "WCAG 1.4.3; legibilidade a distância"],
      ["A chamada importante (próximo atendido) domina a tela e chama atenção quando muda", "M3: ênfase; NN: visibilidade do status"],
      ["Nenhum dado pessoal além do mínimo (primeiro nome e inicial)", "privacidade"],
      ["Como participar (o QR) está explicado em uma frase, perto do código", "NN: ajuda e documentação"],
      ["A tela não depende de toque e não tem nada que só funciona com mouse", "uso em parede"],
    ],
  },
  "ranking": {
    nome: "Ranking, placar ou competição (quem está na frente)",
    itens: [
      ["A posição de QUEM ESTÁ OLHANDO aparece sem rolar, mesmo que ele não esteja no topo", "NN: visibilidade do status; relevância pessoal"],
      ["Diz em frase o que conta pro ranking e de quando a quando (\"presenças dos últimos 30 dias\")", "NN: correspondência com o mundo real"],
      ["O que falta pra subir uma posição está dito (\"mais 2 treinos passa a Ana\")", "NN: ajudar a decidir o próximo passo"],
      ["Empate e quem ainda não pontuou têm tratamento claro, sem lista vazia sem explicação", "NN: estados vazios"],
      ["Os primeiros se destacam, mas a lista inteira continua legível e compacta", "M3: listas e hierarquia"],
    ],
  },
  "conteudo-detalhe": {
    nome: "Ver o detalhe de um conteúdo (plano, ficha, receita, roteiro)",
    itens: [
      ["O que a pessoa faz AGORA (o treino de hoje, o próximo passo) vem primeiro, antes do conteúdo inteiro", "NN: divulgação progressiva"],
      ["Cada parte (exercício, passo) se lê de relance: nome grande, os números (séries, repetições, tempo) juntos e alinhados", "M3: listas; escala tipográfica"],
      ["Dá pra marcar o que já foi feito, com um toque, e o progresso aparece", "NN: visibilidade do status"],
      ["Termos técnicos têm explicação curta ou exemplo", "NN: correspondência com o mundo real"],
    ],
  },
  "confirmar-presenca": {
    nome: "Confirmar presença ou registrar uma ação (check-in, vou / não vou)",
    itens: [
      ["A pergunta e as respostas cabem numa tela e se respondem com UM toque", "NN: eficiência; HIG: alvos de toque"],
      ["Depois de responder, a tela diz o que ficou registrado e deixa trocar a resposta", "NN: controle e liberdade"],
      ["Data, hora e lugar do que se está confirmando aparecem junto da pergunta", "NN: reconhecer em vez de lembrar"],
      ["Quantos já confirmaram aparece (quando faz sentido pro grupo), sem expor quem não confirmou", "privacidade; prova social"],
    ],
  },
  "ficha-editavel": {
    nome: "Editar um registro com itens e total (ordem de serviço, orçamento, pedido, comanda)",
    itens: [
      ["O cabeçalho diz de quem é e em que etapa está (cliente, veículo ou mesa, e o status), no topo, sem rolar", "NN: visibilidade do status"],
      ["Cada item da lista se lê numa linha: descrição, quantidade e valor alinhados à direita; peça e serviço se distinguem", "M3: listas; GOVUK: summary list"],
      ["O total aparece sempre, perto da lista, e muda na hora quando um item entra ou sai", "NN: visibilidade do status"],
      ["Tirar um item pede confirmação ou oferece desfazer, e o botão de tirar é menor que o de seguir", "NN: prevenção de erro; M3: hierarquia de botões"],
      ["A ação que avança a etapa (enviar, aprovar, concluir) é UMA só, destacada, e diz pra qual etapa vai", "M3: botão de ênfase alta; NN: correspondência com o mundo real"],
    ],
  },
  "pagina-inicial": {
    nome: "Página inicial (o que é e por onde começar)",
    itens: [
      ["Diz em uma frase o que é e pra quem é, no topo", "NN: primeira impressão"],
      ["Uma ação principal clara pra começar, sem rolar", "M3: botão de ênfase alta"],
      ["Mostra o produto funcionando (exemplo, demonstração) antes de pedir cadastro", "NN: reconhecer em vez de lembrar"],
    ],
  },
};

function padraoDe(tipo) { return PADROES[tipo] ? { tipo, ...PADROES[tipo] } : null; }

module.exports = { PADROES, padraoDe };
