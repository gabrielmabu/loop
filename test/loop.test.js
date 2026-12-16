// O MOTOR DO LOOP sem o app de salão: um app de mentira (outro ramo, outras rotas) ligado só por configuração.
// Se este teste precisar de algo do Fila Viva pra passar, o protocolo ainda não está plug and play.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");

function appDeMentira() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "app-de-mentira-"));
  fs.writeFileSync(path.join(dir, "app.js"), `
const http = require("node:http");
const pedidos = [{ id: 7, cliente: "Ana Pizza" }];
http.createServer((req, res) => {
  if (req.url === "/api/pedidos") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify({ itens: pedidos })); }
  if (req.url.startsWith("/api/pronto/")) { pedidos.find((p) => p.id == req.url.split("/").pop()).pronto = true; return res.end("{}"); }
  if (req.url.startsWith("/api/") ) { res.statusCode = 404; return res.end("{}"); }
  res.setHeader("content-type", "text/html");
  res.end(\`<h1>Cardápio</h1><input type="date" id="dia"><div id="vagas"></div>
<button id="pedir" onclick="confirm('Pedir agora?')">Pedir</button>
<script>dia.onchange = () => { vagas.innerHTML = dia.value.endsWith(new Date(Date.now()+2*864e5).toISOString().slice(8,10)) ? '<button>19:00</button>' : 'lotado'; };</script>\`);
}).listen(process.env.PORT);`);
  fs.writeFileSync(path.join(dir, "teste-verde.js"), "console.log('tudo passou')");
  fs.writeFileSync(path.join(dir, "teste-mudo.js"), "process.exit(0)");
  return dir;
}

test("contrato 6: o loop vê um app que não conhece, só pelos passos da configuração (api, tentar_cada, janela)", async () => {
  const dir = appDeMentira();
  const destino = fs.mkdtempSync(path.join(os.tmpdir(), "prints-"));
  const { capturar } = require("../captura");
  const app = {
    iniciar: { comando: "node app.js", ambiente: { PORT: "{porta}" }, pronto: "/" },
    aparelhos: { celular: { viewport: { width: 360, height: 640 } } },
    telas: [
      { arquivo: "1.jpg", nome: "Cardápio", aparelho: "celular", passos: [{ ir: "/" }, { esperar: "h1" },
        { tentar_cada: { variavel: "d", valores: ["{dia+1}", "{dia+2}", "{dia+3}"] }, passos: [{ preencher: ["#dia", "{d}"] }], ate: "#vagas button" }] },
      { arquivo: "2.jpg", nome: "Cardápio — depois de pedir", aparelho: "celular", momento_de: "Cardápio", recusar_janela: true, passos: [{ ir: "/" },
        { api: { url: "/api/pedidos" }, guardar: { variavel: "p", lista: "itens", onde: { cliente: "Ana" }, pegar: "id" } },
        { api: { url: "/api/pronto/{p}" } }, { tocar: "#pedir" }] },
      { arquivo: "3.jpg", nome: "Quebrada", aparelho: "celular", passos: [{ ir: "/" }, { esperar: "#nao-existe" }] },
    ],
  };
  try {
    const feitos = await capturar({ app, raiz: dir, destino });
    assert.deepStrictEqual(feitos.map((f) => f.arquivo), ["1.jpg", "2.jpg"], "a tela que falha cai sozinha, as outras seguem");
    assert.match(feitos[1].nota, /Pedir agora\?/, "a janela do navegador vira nota do momento");
    assert.strictEqual(feitos[1].tela_base, "Cardápio");
    assert.ok(fs.statSync(path.join(destino, "1.jpg")).size > 1000);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(destino, { recursive: true, force: true }); }
});

test("contrato 6: app que não sobe é dito com a saída dele, não fica pendurado", async () => {
  const { capturar } = require("../captura");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "app-quebrado-"));
  try {
    await assert.rejects(capturar({ app: { iniciar: { comando: "node -e \"console.log('faltou a senha do banco'); process.exit(3)\"" }, telas: [] }, raiz: dir, destino: dir }), /faltou a senha do banco/);
    await assert.rejects(capturar({ app: {}, raiz: dir, destino: dir }), /não sabe como ver este app/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("contrato 7: verde é código 0 E a marca na saída — quem sai calado com 0 não é verde", () => {
  const dir = appDeMentira();
  const { verificar } = require("../verificar");
  try {
    const [ok, mudo, falha] = verificar([
      { comando: "node teste-verde.js", verde: "tudo passou" },
      { comando: "node teste-mudo.js", verde: "tudo passou" },
      { comando: "node -e \"console.log('tudo passou'); process.exit(1)\"", verde: "tudo passou" },
    ], dir);
    assert.strictEqual(ok.verde, true);
    assert.strictEqual(mudo.verde, false); assert.match(mudo.motivo, /marca de verde/);
    assert.strictEqual(falha.verde, false); assert.match(falha.motivo, /código 1/);
    assert.throws(() => verificar([], dir), /não sabe como conferir/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("saúde: conta pelo que a configuração diz, num projeto qualquer", () => {
  const dir = appDeMentira();
  const { medirSaude } = require("../saude");
  try {
    fs.mkdirSync(path.join(dir, "testes"));
    fs.writeFileSync(path.join(dir, "testes", "a.js"), "it('x')\nit('y')\nfetch('/api/pedidos')");
    const s = medirSaude(dir, { arquivos: ["app.js"], testes: "testes", contar: { casos: "^it\\(" }, limite_linhas: 5,
      rotas: { arquivo: "app.js", padrao: "\"(/api/[a-z]+)", prefixo: "/api/" } });
    assert.strictEqual(s.casos, 2);
    assert.deepStrictEqual(s.arquivos_acima_5, ["app.js"]);
    assert.deepStrictEqual(s.quais_sem_teste, ["/api/pronto"], "a rota que os testes não citam aparece");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("contrato 9: o loop responde como servidor MCP (stdio): inicializa, lista as ferramentas e roda uma", async () => {
  const { spawn } = require("node:child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "projeto-mcp-"));
  fs.writeFileSync(path.join(dir, "loop.config.json"), JSON.stringify({ escala: { fuso_horas: 0, entrega: "dev", apoio: { par: "teste", impar: "produto" } },
    verificar: [{ comando: "node -e \"console.log('verdinho')\"", verde: "verdinho" }] }));
  const srv = spawn(process.execPath, [path.join(__dirname, "..", "cli.js"), "mcp"], { cwd: dir });
  const respostas = []; let buf = "";
  srv.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { respostas.push(JSON.parse(buf.slice(0, i))); buf = buf.slice(i + 1); } });
  const mandar = (m) => srv.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
  const esperar = async (id) => { for (let k = 0; k < 200; k++) { const r = respostas.find((x) => x.id === id); if (r) return r; await new Promise((ok) => setTimeout(ok, 50)); } throw new Error(`sem resposta ${id}`); };
  try {
    mandar({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } } });
    assert.strictEqual((await esperar(1)).result.serverInfo.name, "loop");
    mandar({ method: "notifications/initialized" });
    mandar({ id: 2, method: "tools/list" });
    const nomes = (await esperar(2)).result.tools.map((t) => t.name);
    for (const n of ["rotina", "verificar", "registrar_rodada", "portao", "juiz_preparar", "juiz_gravar"]) assert.ok(nomes.includes(n), `falta ${n}`);
    mandar({ id: 3, method: "tools/call", params: { name: "verificar", arguments: {} } });
    const v = await esperar(3);
    assert.strictEqual(v.result.isError, false); assert.match(v.result.content[0].text, /tudo verde/);
    mandar({ id: 4, method: "tools/call", params: { name: "rotina", arguments: {} } });
    assert.match((await esperar(4)).result.content[0].text, /A rotina do loop[\s\S]*papel: dev/);
    mandar({ id: 5, method: "tools/call", params: { name: "juiz_preparar", arguments: {} } });
    assert.strictEqual((await esperar(5)).result.isError, true, "faltando argumento, diz o que faltou");
  } finally { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("contrato 8: a escala diz o papel pela hora local, sem nada do projeto escrito no motor", () => {
  const { papelAgora } = require("../cli");
  const cfg = { escala: { fuso_horas: -3, entrega: "dev", apoio: { par: "teste", impar: "produto" }, no_lugar_do_apoio: { "21": "designer" } } };
  assert.deepStrictEqual(papelAgora(cfg, new Date("2026-12-14T00:30:00Z")), { hora: 21, entrega: "dev", apoio: "designer" }, "21h em Brasília é meia-noite em UTC");
  assert.strictEqual(papelAgora(cfg, new Date("2026-12-14T01:30:00Z")).apoio, "teste");
  assert.strictEqual(papelAgora(cfg, new Date("2026-12-14T02:30:00Z")).apoio, "produto");
  for (const p of ["dev", "teste", "produto", "arquiteto", "designer", "juiz", "dono"]) assert.ok(require("../cli").textoDoPapel(p), `falta loop/papeis/${p}.md`);
});

test("ciclo: a corrida CONTINUA com a medida quando ela vence, e PARA na meta ou travada — quem decide é o código", () => {
  const { proxima, prioridadeAlta } = require("../ciclo");
  const cfg = { app: { telas: [{ nome: "x" }] }, ciclo: { medir_a_cada: 2, arquiteto_a_cada: 5, apoio: ["teste", "produto"], travado_depois_de: 2, parar_quando: { juiz_nao_atende_max: 3, prioridade_alta_vazia: true } } };
  const backlog = "## Prioridade alta\n- [ ] Ícones\n- [x] feito\n## Prioridade média\n- [ ] outra";
  assert.deepStrictEqual(prioridadeAlta(backlog), ["Ícones"]);
  const r = (papel, juiz) => ({ papel, ...(juiz != null ? { design: { juiz: { nao_atende: juiz } } } : {}) });
  let x = proxima({ cfg, rodadas: [r("Arquiteto"), r("Dev + Designer", 10), r("Dev + Teste")], backlog });
  assert.strictEqual(x.acao, "CONTINUAR"); assert.notStrictEqual(x.apoio, "designer", "a medida ainda não venceu");
  x = proxima({ cfg, rodadas: [r("Arquiteto"), r("Dev + Designer", 10), r("Dev + Teste"), r("Dev + Produto")], backlog });
  assert.strictEqual(x.apoio, "designer", "2 rodadas sem o juiz: a próxima mede");
  assert.strictEqual(proxima({ cfg, rodadas: [r("Arquiteto"), r("Dev + Designer", 2)], backlog: "## Prioridade alta\n- [x] tudo" }).acao, "PARAR", "meta: juiz no teto e alta vazia");
  assert.strictEqual(proxima({ cfg, rodadas: [r("Arquiteto"), r("Dev + Designer", 2)], backlog }).acao, "CONTINUAR", "juiz no teto mas ainda tem trabalho aberto");
  // travada é o mesmo item no topo depois de RODADAS que aconteceram (cada decisão com uma rodada a mais)
  let estado = {}; const rs = [r("Arquiteto")];
  for (let i = 0; i < 2; i++) { if (i) rs.push(r("Dev + Teste")); x = proxima({ cfg, rodadas: rs, backlog, estado }); estado = x.estado; assert.strictEqual(x.acao, "CONTINUAR"); }
  // a outra metade: PERGUNTAR de novo sem rodada no meio (olhar duas vezes) não conta — o ensaio cego parou à toa assim
  for (let i = 0; i < 4; i++) { const y = proxima({ cfg, rodadas: rs, backlog, estado }); assert.strictEqual(y.acao, "CONTINUAR", "olhar não é rodada"); estado = y.estado; }
  rs.push(r("Dev + Teste"));
  x = proxima({ cfg, rodadas: rs, backlog, estado });
  assert.strictEqual(x.acao, "PARAR"); assert.match(x.motivo, /travada: "Ícones"/, "o mesmo item no topo por 3 rodadas: para e diz qual");
});

test("contrato 10: o diário da corrida mede o CRÉDITO em tokens (nunca dinheiro), e sem medida diz 'não medido'", () => {
  const C = require("../corrida");
  const t0 = Date.parse("2026-12-14T00:00:00Z"), min = 60e3;
  let s = C.registrar(null, "inicio", { uso: { cost_usd: 10, output_tokens: 1000 }, limite: { status: "allowed", resetsAt: 1797219000, rateLimitType: "five_hour" } }, t0);
  assert.strictEqual(s.eventos[0].uso.cost_usd, undefined, "dinheiro não entra no diário: o dono tem plano, a medida é crédito");
  s = C.registrar(s, "rodada", { entrega: "dev", apoio: "arquiteto", item: "Ícones" }, t0 + min);
  s = C.registrar(s, "passo", { texto: "rodando os testes" }, t0 + 10 * min);
  s = C.registrar(s, "fim_rodada", { commit: "abc1234", portao: "PASSA", tokens: 84000 }, t0 + 31 * min);
  let r = C.resumo(s, { ciclo: { max_rodadas_por_corrida: 8 } }, t0 + 40 * min);
  assert.strictEqual(r.rodadas.length, 1); assert.strictEqual(r.rodadas[0].n, 1, "a rodada é numerada sozinha");
  assert.strictEqual(r.rodadas[0].tokens, 84000); assert.strictEqual(r.rodadas[0].minutos, 30); assert.strictEqual(r.rodadas[0].passos[0].texto, "rodando os testes");
  assert.strictEqual(r.tokens, 84000); assert.strictEqual(r.tokens_medio_rodada, 84000);
  assert.strictEqual(r.tokens_ate_o_limite, 84000 * 7, "faltam 7 das 8 rodadas, pela média");
  assert.strictEqual(r.rodando, true); assert.strictEqual(r.minutos_sem_noticia, 9);
  assert.strictEqual(r.limite.volta_em, 1797219000 * 1000, "o reset em segundos vira milissegundos");
  assert.ok(!JSON.stringify(r).includes("cost") && !("custo" in r), "nenhum valor em dinheiro sai pro painel");
  // a outra metade: sem medida, nada de número
  const sem = C.resumo(C.registrar(C.registrar(C.registrar(null, "inicio", {}, t0), "rodada", {}, t0), "fim_rodada", {}, t0 + min), { ciclo: { max_rodadas_por_corrida: 8 } }, t0);
  assert.strictEqual(sem.tokens, null); assert.strictEqual(sem.tokens_medio_rodada, null); assert.strictEqual(sem.tokens_ate_o_limite, null);
  // sem o --tokens, vale o que a sessão andou; leitura PARADA (o uso só anda no fim do turno) é "não medido", nunca zero
  let p = C.registrar(null, "inicio", {}, t0);
  p = C.registrar(p, "rodada", { uso: { input_tokens: 100, output_tokens: 50 } }, t0);
  p = C.registrar(p, "fim_rodada", { uso: { input_tokens: 100, output_tokens: 50 } }, t0 + min);
  p = C.registrar(p, "rodada", { uso: { input_tokens: 100, output_tokens: 50 } }, t0 + min);
  p = C.registrar(p, "fim_rodada", { uso: { input_tokens: 400, output_tokens: 250 } }, t0 + 2 * min);
  const rp = C.resumo(p);
  assert.strictEqual(rp.rodadas[0].tokens, null, "150 e 150 não é 'gastou zero'"); assert.strictEqual(rp.rodadas[1].tokens, 500);
  assert.strictEqual(rp.tokens, 500); assert.strictEqual(rp.tokens_rodadas_medidas, 1);
  // fim: para de projetar; corrida nova guarda a anterior em uma linha
  s = C.registrar(s, "fim", { motivo: "meta atingida" }, t0 + 50 * min);
  r = C.resumo(s, { ciclo: { max_rodadas_por_corrida: 8 } });
  assert.strictEqual(r.rodando, false); assert.strictEqual(r.motivo, "meta atingida"); assert.strictEqual(r.tokens_ate_o_limite, null);
  s = C.registrar(s, "inicio", {}, t0 + 60 * min);
  assert.strictEqual(s.eventos.length, 1); assert.strictEqual(s.anteriores[0].tokens, 84000); assert.strictEqual(s.anteriores[0].rodadas, 1);
  assert.throws(() => C.registrar(s, "qualquer", {}), /tipo de evento desconhecido/);
  assert.strictEqual(C.validar({ eventos: [{ tipo: "rodada", hora: "x" }] }), null, "formato estranho é recusado");
});

test("contrato 10: o painel pluga num Express com uma linha, só aceita evento com a chave e manda ao vivo", async () => {
  const express = require("express");
  const C = require("../corrida");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "painel-"));
  fs.writeFileSync(path.join(dir, "loop.config.json"), JSON.stringify({ painel: { chave: "k" }, ciclo: { max_rodadas_por_corrida: 4 } }));
  const app = express();
  const painel = require("../painel").montar(app, { raiz: dir });
  app.use(express.json({ limit: "20kb" })); // o teto do app não pode barrar o diário: o painel vem antes
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    let s = C.registrar(null, "inicio", { limite: { status: "allowed", resetsAt: 1797219000 } });
    s = C.registrar(s, "rodada", {}); s = C.registrar(s, "fim_rodada", { tokens: 5000 }); s = C.registrar(s, "rodada", {});
    for (let i = 0; i < 120; i++) s = C.registrar(s, "passo", { texto: "x".repeat(250) });
    const post = (corpo, chave = "k") => fetch(`${base}/corrida/evento`, { method: "POST", headers: { "content-type": "application/json", "x-loop-chave": chave }, body: JSON.stringify(corpo) });
    assert.strictEqual((await post({ estado: s }, "errada")).status, 401, "sem a chave certa ninguém escreve");
    assert.strictEqual((await post({ estado: { eventos: "não" } })).status, 400);
    const vivo = await fetch(`${base}/corrida/ao-vivo`);
    const leitor = vivo.body.getReader(); let txt = "";
    await leitor.read();
    assert.strictEqual((await post({ estado: s })).status, 200, "diário maior que o teto de 20kb do app passa");
    const r = await (await fetch(`${base}/corrida/estado`)).json();
    assert.strictEqual(r.rodando, true); assert.strictEqual(r.agora.texto, "x".repeat(250));
    assert.strictEqual(r.tokens, 5000, "a medida atravessa o POST");
    assert.strictEqual(r.limite.volta_em, 1797219000 * 1000, "a hora em que o limite volta atravessa o POST (já limpa, sem se perder)");
    while (!txt.includes("x".repeat(250))) txt += new TextDecoder().decode((await leitor.read()).value);
    assert.ok(txt.includes("event: corrida"), "quem está olhando recebe sem recarregar");
    leitor.cancel();
    // um envio atrasado não desfaz o que já está na tela
    const velho = { ...s, eventos: s.eventos.slice(0, 2), atualizado: s.eventos[1].hora };
    assert.match(JSON.stringify(await (await post({ estado: velho })).json()), /ignorado/);
    assert.match(await (await fetch(`${base}/corrida`)).text(), /data-corrida/, "/corrida leva pra tela única (evolução com a corrida no alto)");
  } finally { painel.fechar(); srv.close(); }
  // UMA tela só: com a página de evolução configurada, /corrida leva pra ela, e a peça vem pra qualquer página
  const app3 = express(); const p3 = require("../painel").montar(app3, { raiz: dir, cfg: { projeto: { publicado: { evolucao: "/evolucao" } } } });
  const srv3 = app3.listen(0); const b3 = `http://127.0.0.1:${srv3.address().port}`;
  try {
    const r = await fetch(`${b3}/corrida`, { redirect: "manual" });
    assert.strictEqual(r.status, 302); assert.strictEqual(r.headers.get("location"), "/evolucao");
    const w = await fetch(`${b3}/corrida/widget.js`);
    assert.match(w.headers.get("content-type"), /javascript/); assert.match(await w.text(), /data-corrida/);
  } finally { p3.fechar(); srv3.close(); }
  // a outra metade: sem chave configurada, ninguém escreve
  const app2 = express(); const p2 = require("../painel").montar(app2, { raiz: dir, cfg: {}, chave: undefined, evolucao: false });
  const srv2 = app2.listen(0);
  try {
    assert.strictEqual((await fetch(`http://127.0.0.1:${srv2.address().port}/corrida/evento`, { method: "POST", body: "{}" })).status, 404);
    assert.match(await (await fetch(`http://127.0.0.1:${srv2.address().port}/corrida`)).text(), /A corrida do loop/, "app que serve a evolução dele: o painel tem página própria");
  }
  finally { p2.fechar(); srv2.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("contrato 10: `loop corrida` grava o diário e tira o uso do que o get_session devolve", () => {
  const { spawnSync } = require("node:child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "corrida-"));
  fs.writeFileSync(path.join(dir, "loop.config.json"), JSON.stringify({ projeto: { documentos: { evolucao: "evo" } } }));
  const cli = path.join(__dirname, "..", "cli.js");
  const sessao = JSON.stringify({ ccr: { external_metadata: { usage: { cost_usd: 3.25, output_tokens: 10 }, rate_limit_info: { status: "allowed" } } } });
  try {
    let r = spawnSync(process.execPath, [cli, "corrida", "inicio", "--sessao", sessao, "--so-local"], { cwd: dir, encoding: "utf8" });
    assert.strictEqual(r.status, 0, r.stderr);
    r = spawnSync(process.execPath, [cli, "corrida", "rodada", "--entrega", "dev", "--item", "Ícones", "--so-local"], { cwd: dir, encoding: "utf8" });
    assert.strictEqual(r.status, 0, r.stderr);
    const s = JSON.parse(fs.readFileSync(path.join(dir, "evo", "corrida.json"), "utf8"));
    assert.strictEqual(s.eventos[0].uso.output_tokens, 10); assert.strictEqual(s.eventos[0].uso.cost_usd, undefined, "o dinheiro fica de fora"); assert.strictEqual(s.eventos[0].limite.status, "allowed");
    assert.strictEqual(s.eventos[1].rodada, 1); assert.strictEqual(s.eventos[1].item, "Ícones");
    r = spawnSync(process.execPath, [cli, "corrida", "inventado", "--so-local"], { cwd: dir, encoding: "utf8" });
    assert.notStrictEqual(r.status, 0, "tipo errado não grava calado");
    r = spawnSync(process.execPath, [cli, "corrida", "passo", "--texto", "sem painel"], { cwd: dir, encoding: "utf8" });
    assert.strictEqual(r.status, 0, "sem endereço publicado ou chave, só avisa — o loop não para por causa do painel");
    assert.match(r.stdout, /só no arquivo/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("ciclo: a fila anda de cima pra baixo — média só com a alta vazia, baixa só com as duas vazias — e item bloqueado não trava", () => {
  const { proxima } = require("../ciclo");
  const cfg = { app: { telas: [{ nome: "x" }] }, ciclo: { fila: ["Prioridade alta", "Prioridade média", "Prioridade baixa"], parar_quando: { juiz_nao_atende_max: 4, fila_vazia: true } } };
  const juizOk = [{ papel: "Designer", design: { juiz: { nao_atende: 2 } } }];
  const b = (alta, media, baixa) => `## Prioridade alta\n${alta}\n## Prioridade média\n${media}\n## Prioridade baixa\n${baixa}\n## Ideias pra pesquisar\n- [ ] ideia solta`;
  let x = proxima({ cfg, rodadas: juizOk, backlog: b("- [ ] A1", "- [ ] M1", "- [ ] B1") });
  assert.strictEqual(x.proximo_item, "A1"); assert.strictEqual(x.secao, "Prioridade alta");
  x = proxima({ cfg, rodadas: juizOk, backlog: b("- [x] A1", "- [ ] M1", "- [ ] B1") });
  assert.strictEqual(x.acao, "CONTINUAR", "juiz no teto não para enquanto tiver média aberta"); assert.strictEqual(x.proximo_item, "M1");
  x = proxima({ cfg, rodadas: juizOk, backlog: b("- [x] A1", "- [!] M1 precisa de banco pago", "- [ ] B1") });
  assert.strictEqual(x.proximo_item, "B1", "bloqueado [!] não é aberto: a corrida passa por ele");
  x = proxima({ cfg, rodadas: juizOk, backlog: b("- [x] A1", "- [!] M1", "- [x] B1") });
  assert.strictEqual(x.acao, "PARAR"); assert.match(x.motivo, /nada aberto em prioridade alta, prioridade média, prioridade baixa/);
  assert.strictEqual(proxima({ cfg: { app: { telas: [{}] }, ciclo: { parar_quando: { prioridade_alta_vazia: true } } }, rodadas: [], backlog: b("- [x] A1", "- [ ] M1", "") }).acao, "PARAR", "configuração antiga: só a alta conta");
});

test("montagem: sem app (config.app.telas vazio) a corrida começa montando — e o juiz e a fila nem são olhados", () => {
  const { proxima } = require("../ciclo");
  const x = proxima({ cfg: { ciclo: { parar_quando: { juiz_nao_atende_max: 4, fila_vazia: true } } }, rodadas: [], backlog: "## Prioridade alta\n" });
  assert.strictEqual(x.acao, "CONTINUAR"); assert.strictEqual(x.entrega, "montagem"); assert.strictEqual(x.apoio, null);
  assert.ok(require("../cli").textoDoPapel("montagem"), "falta papeis/montagem.md");
  assert.strictEqual(proxima({ cfg: { app: { telas: [{}] }, ciclo: { parar_quando: { fila_vazia: true } } }, rodadas: [], backlog: "## Prioridade alta\n" }).acao, "PARAR", "com app, fila vazia para");
});

test("init: liga o loop numa pasta vazia com o nicho, nunca sobrescreve o que é do projeto, e atualizar só troca o motor", () => {
  const { spawnSync } = require("node:child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "init-"));
  const cli = path.join(__dirname, "..", "cli.js");
  try {
    let r = spawnSync(process.execPath, [cli, "init", "pet shop", "--quem-usa", "a dona do pet shop"], { cwd: dir, encoding: "utf8" });
    assert.strictEqual(r.status, 0, r.stderr + r.stdout);
    for (const f of ["loop/cli.js", "loop/rotina.md", "loop/PARTIDA.md", "loop/papeis/montagem.md", "loop/evolucao.html", "loop.config.json", "CLAUDE.md", "docs/visao.md", "docs/backlog.md", "docs/diario.md", "docs/decisoes/placar.md"]) assert.ok(fs.existsSync(path.join(dir, f)), `faltou ${f}`);
    assert.ok(!fs.existsSync(path.join(dir, "loop", "test")), "os testes do motor não vão pro projeto");
    const cfg = JSON.parse(fs.readFileSync(path.join(dir, "loop.config.json"), "utf8"));
    assert.strictEqual(cfg.produto.nicho, "pet shop"); assert.strictEqual(cfg.produto.quem_usa, "a dona do pet shop");
    assert.match(cfg.design.busca.galerias[0].consulta, /pet shop/, "as referências visuais buscam o nicho, não salão");
    assert.ok(cfg.painel.chave && cfg.painel.chave.length > 16, "cada projeto ganha a sua chave do painel");
    assert.ok(!JSON.stringify(cfg).match(/sal[aã]o|barbearia|fila-viva/i), "nada do projeto de origem vaza pro novo");
    // o ciclo do projeto novo começa montando
    r = spawnSync(process.execPath, [path.join(dir, "loop", "cli.js"), "proxima", "--so-olhar"], { cwd: dir, encoding: "utf8" });
    assert.match(r.stdout, /CONTINUAR — entrega: montagem/);
    // o que é do projeto não é sobrescrito; atualizar troca só o motor
    fs.writeFileSync(path.join(dir, "docs", "visao.md"), "minha visão");
    fs.writeFileSync(path.join(dir, "loop", "cli.js"), "// velho");
    r = spawnSync(process.execPath, [cli, "init", "outra coisa"], { cwd: dir, encoding: "utf8" });
    assert.match(r.stdout, /já existia/); assert.strictEqual(fs.readFileSync(path.join(dir, "docs", "visao.md"), "utf8"), "minha visão");
    r = spawnSync(process.execPath, [cli, "atualizar"], { cwd: dir, encoding: "utf8" });
    assert.strictEqual(r.status, 0, r.stderr); assert.notStrictEqual(fs.readFileSync(path.join(dir, "loop", "cli.js"), "utf8"), "// velho");
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, "loop.config.json"), "utf8")).produto.nicho, "pet shop");
    r = spawnSync(process.execPath, [cli, "init"], { cwd: dir, encoding: "utf8" });
    assert.notStrictEqual(r.status, 0, "sem nicho, diz o que falta"); assert.match(r.stderr, /nicho/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("evolução: a tela única vem do loop — página, projeto e arquivos das rodadas, sem sair da pasta", async () => {
  const express = require("express");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "evo-"));
  fs.mkdirSync(path.join(dir, "docs", "evolucao", "2026-01-01-1200-dev"), { recursive: true });
  fs.writeFileSync(path.join(dir, "docs", "evolucao", "indice.json"), "[]");
  fs.writeFileSync(path.join(dir, "segredo.txt"), "não");
  fs.writeFileSync(path.join(dir, "loop.config.json"), JSON.stringify({ produto: { nome: "PetVida", nicho: "pet shop" }, projeto: { repositorio: "a/b", publicado: { ver: [{ caminho: "/x", nome: "Agenda" }] } } }));
  const app = express(); const p = require("../painel").montar(app, { raiz: dir });
  const srv = app.listen(0); const b = `http://127.0.0.1:${srv.address().port}`;
  try {
    assert.match(await (await fetch(`${b}/evolucao`)).text(), /data-corrida/, "a corrida mora no alto da evolução");
    const pj = await (await fetch(`${b}/evolucao/projeto.json`)).json();
    assert.strictEqual(pj.nome, "PetVida"); assert.strictEqual(pj.ver[0].nome, "Agenda"); assert.strictEqual(pj.repositorio, "a/b");
    assert.deepStrictEqual(await (await fetch(`${b}/evolucao/arquivos/indice.json`)).json(), []);
    assert.strictEqual((await fetch(`${b}/evolucao/arquivos/..%2F..%2Fsegredo.txt`)).status, 404, "nada fora da pasta das rodadas");
    assert.strictEqual((await fetch(`${b}/corrida`, { redirect: "manual" })).headers.get("location"), "/evolucao", "uma tela só");
  } finally { p.fechar(); srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("doutor: diz o que falta com o comando de cada coisa, e o opcional não reprova", () => {
  const { conferir } = require("../doutor");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dr-"));
  try {
    let r = conferir(dir);
    const cfg = r.find((x) => x.nome.startsWith("loop.config"));
    assert.strictEqual(cfg.passou, false); assert.match(cfg.falta, /init/);
    fs.writeFileSync(path.join(dir, "loop.config.json"), JSON.stringify({ produto: { nicho: "pet shop" }, app: {}, projeto: {} }));
    r = conferir(dir);
    const app = r.find((x) => x.nome.startsWith("como o loop vê"));
    assert.strictEqual(app.opcional, true, "sem app ainda é o começo normal: a montagem faz"); assert.match(app.falta, /MONTAGEM/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("site: a tela única vira página estática pro GitHub Pages, lendo os arquivos ao lado — sem servidor", () => {
  const { gerarSite } = require("../site");
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "loop-site-"));
  fs.writeFileSync(path.join(raiz, "loop.config.json"), JSON.stringify({ produto: { nome: "Bicho Feliz", nicho: "pet shop" },
    projeto: { documentos: { evolucao: "docs/evolucao" }, publicado: { endereco: "https://x.example/", ver: ["/agenda"] } } }));
  gerarSite(raiz);
  const html = fs.readFileSync(path.join(raiz, "docs/index.html"), "utf8");
  assert.match(html, /data-corrida-resumo="evolucao\/corrida-resumo.json"/);
  assert.match(html, /window.LOOP_EVO/);
  assert.doesNotMatch(html, /src="\/corrida\/widget.js"/, "no Pages não existe /corrida");
  assert.ok(fs.existsSync(path.join(raiz, "docs/widget.js")) && fs.existsSync(path.join(raiz, "docs/.nojekyll")));
  const p = JSON.parse(fs.readFileSync(path.join(raiz, "docs/projeto.json"), "utf8"));
  assert.equal(p.nome, "Bicho Feliz");
  assert.deepEqual(p.ver.map((v) => v.caminho), ["https://x.example/agenda"]);
  const r = JSON.parse(fs.readFileSync(path.join(raiz, "docs/evolucao/corrida-resumo.json"), "utf8"));
  assert.ok(Array.isArray(r.rodadas));
  // sem endereço publicado, "ver" não leva a lugar nenhum: some
  fs.writeFileSync(path.join(raiz, "loop.config.json"), JSON.stringify({ projeto: { publicado: { ver: ["/agenda"] } } }));
  gerarSite(raiz);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(raiz, "docs/projeto.json"), "utf8")).ver, []);
  // …mas "O app agora" não fica vazio: a página diz quais telas e como abrir (sem link que caia fora do site)
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(raiz, "docs/projeto.json"), "utf8")).ver_sem_endereco, ["/agenda"]);
  assert.match(fs.readFileSync(path.join(raiz, "docs/index.html"), "utf8"), /ver_sem_endereco/);
  // o app no Pages: o comando da demonstração escreve em $DEMO_SAIDA, e "O app agora" abre as telas dali (relativo)
  fs.writeFileSync(path.join(raiz, "loop.config.json"), JSON.stringify({ projeto: { publicado: { ver: ["/", "/agenda#k=demo"],
    demo: { comando: `node -e "const f=require('fs');f.mkdirSync(process.env.DEMO_SAIDA,{recursive:true});f.writeFileSync(process.env.DEMO_SAIDA+'/index.html','ok');f.writeFileSync(process.env.DEMO_SAIDA+'/404.html','<html><p>leva')"`, pasta: "app" } } } }));
  gerarSite(raiz);
  assert.equal(fs.readFileSync(path.join(raiz, "docs/app/index.html"), "utf8"), "ok");
  const pd = JSON.parse(fs.readFileSync(path.join(raiz, "docs/projeto.json"), "utf8"));
  assert.deepEqual(pd.ver.map((v) => v.caminho), ["app/", "app/agenda#k=demo"]);
  assert.match(fs.readFileSync(path.join(raiz, "docs/index.html"), "utf8"), /data-corrida-demo="app\/"/, "o painel da corrida sabe onde está a demonstração");
  assert.equal(pd.demo, "app/"); assert.equal(pd.ver_sem_endereco, undefined);
  assert.match(fs.readFileSync(path.join(raiz, "docs/404.html"), "utf8"), /data-loop-demo[\s\S]*leva/, "o Pages só lê o 404.html da raiz: o da demonstração vai pra lá");
  assert.match(pd.ver_texto, /navegador/, "a frase de cima dos botões diz o que é a demonstração");
  // comando que falha: aviso, e a evolução sai do mesmo jeito (com a demonstração que já estava lá)
  fs.writeFileSync(path.join(raiz, "loop.config.json"), JSON.stringify({ projeto: { publicado: { ver: ["/"], demo: { comando: "node -e \"process.exit(1)\"", pasta: "app" } } } }));
  assert.doesNotThrow(() => gerarSite(raiz));
  // pasta fora do site: recusa
  fs.writeFileSync(path.join(raiz, "loop.config.json"), JSON.stringify({ projeto: { publicado: { demo: { pasta: "../fora" } } } }));
  assert.throws(() => gerarSite(raiz), /dentro da do site/);
  // a evolução fora do site não teria como ser lida pela página: recusa dizendo por quê
  fs.writeFileSync(path.join(raiz, "loop.config.json"), JSON.stringify({ projeto: { documentos: { site: "docs", evolucao: "outra/evo" } } }));
  assert.throws(() => gerarSite(raiz), /precisa ficar dentro/);
});

test("corrida: a tarefa da hora retoma a corrida que caiu (crédito acabou) e não atropela a que está rodando", () => {
  const { registrar, podeComecar, CAIU } = require("../corrida");
  const t0 = Date.parse("2026-12-14T10:00:00Z"), min = 60e3;
  let s = registrar(null, "inicio", {}, t0);
  s = registrar(s, "rodada", { entrega: "dev" }, t0 + min);
  // notícia de 5 min atrás: tem alguém rodando — quem acorda espera
  assert.equal(podeComecar(s, {}, t0 + 6 * min).pode, false);
  // sem notícia há 2h: caiu — pode começar, e diz que está retomando
  const p = podeComecar(s, {}, t0 + 121 * min);
  assert.ok(p.pode && p.retomando && /rodada 1/.test(p.motivo), p.motivo);
  // o prazo de espera é da configuração
  assert.equal(podeComecar(s, { ciclo: { retomar_apos_min: 3 } }, t0 + 6 * min).pode, true);
  // a nova corrida guarda a anterior como CAÍDA, nunca como terminada calada
  const n = registrar(s, "inicio", {}, t0 + 121 * min);
  assert.equal(n.anteriores[0].motivo, CAIU);
  // a outra metade: corrida que terminou com fim não é "caiu", e quem acorda começa direto
  let f = registrar(registrar(null, "inicio", {}, t0), "fim", { motivo: "meta atingida" }, t0 + min);
  const p2 = podeComecar(f, {}, t0 + 2 * min);
  assert.ok(p2.pode && !p2.retomando);
  assert.equal(registrar(f, "inicio", {}, t0 + 3 * min).anteriores[0].motivo, "meta atingida");
});

test("vigia: acusa o ciclo que não evolui — e fica calado no que evolui; o proxima põe o arquiteto uma vez, depois é do dono", () => {
  const { vigiar } = require("../vigia");
  const { proxima } = require("../ciclo");
  const d = (n) => ({ mais: n, menos: 0 });
  const r = (papel, diff, juiz) => ({ papel, diff: d(diff), ...(juiz != null ? { design: { juiz: { nao_atende: juiz } } } : {}) });
  // evolui: código mudando, juiz caindo, portão passando
  const bom = [r("montagem", 0), r("Dev + Designer", 40, 12), r("Dev + Teste", 30), r("Dev + Designer", 20, 8), r("Dev + Produto", 10, 5)];
  const corridaBoa = { eventos: [{ tipo: "fim_rodada", portao: "PASSA" }, { tipo: "fim_rodada", portao: "VOLTA PRO DEV" }, { tipo: "fim_rodada", portao: "PASSA" }], anteriores: [{ motivo: "meta atingida" }, { motivo: "caiu no meio, sem fim" }] };
  assert.ok(vigiar({ rodadas: bom, corrida: corridaBoa }).ok, "um VOLTA e uma corrida caída não são loop fechado");
  // não evolui: cada sinal acusa sozinho
  const sinais = (x) => vigiar(x).alertas.map((a) => a.sinal);
  assert.deepEqual(sinais({ rodadas: [r("Dev + Designer", 5, 8), r("Dev + Designer", 5, 9), r("Dev + Designer", 5, 8)] }), ["juiz_parado"]);
  assert.deepEqual(sinais({ rodadas: [r("montagem", 0), r("Dev", 0), r("Dev", 0), r("Dev", 0)] }), ["sem_codigo"]);
  assert.deepEqual(sinais({ corrida: { eventos: ["VOLTA PRO DEV", "PASSA", "VOLTA PRO DEV"].map((portao) => ({ tipo: "fim_rodada", portao })) } }), ["portao_volta"]);
  assert.deepEqual(sinais({ corrida: { eventos: [], anteriores: [{ motivo: "travada: x" }, { motivo: "caiu no meio, sem fim" }] } }), ["corridas_ruins"]);
  // o proxima: o vigia acusa → arquiteto agora; acusa de novo depois do arquiteto → segue e manda pro dono
  const cfg = { app: { telas: [{ nome: "x" }] }, ciclo: { arquiteto_a_cada: 99, medir_a_cada: 99 } };
  const parado = [r("montagem", 0), r("Dev + Teste", 0), r("Dev + Produto", 0), r("Dev + Teste", 0)];
  const x = proxima({ cfg, rodadas: parado, backlog: "## Prioridade alta\n- [ ] item" });
  assert.equal(x.apoio, "arquiteto"); assert.match(x.motivo, /^vigia: .*sem mudar/);
  const y = proxima({ cfg, rodadas: [...parado, r("Dev + Arquiteto", 0)], backlog: "## Prioridade alta\n- [ ] item" });
  assert.equal(y.acao, "CONTINUAR"); assert.notEqual(y.apoio, "arquiteto"); assert.ok(y.vigia?.persiste);
  assert.equal(proxima({ cfg, rodadas: bom, backlog: "## Prioridade alta\n- [ ] item" }).vigia, null);
});

test("contribuir: o atrito e o nicho voltam pro loop por um link pronto, sem chave e sem segredo — e o nicho pronto vira o ponto de partida do próximo", () => {
  const { contribuir, semSegredos } = require("../contribuir");
  const { init } = require("../init");
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "loop-contrib-"));
  init(["oficina mecânica"], raiz);
  assert.match(contribuir(["atritos"], raiz).texto, /nada novo/, "sem atrito, nada sai");
  fs.writeFileSync(path.join(raiz, "docs/decisoes/atritos-do-loop.md"), "# Atritos\n\n- `loop registrar` falhou: bad revision\n- o papel X não diz Y (token ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789)\n");
  const r = contribuir(["atritos"], raiz);
  const u = new URL(r.link);
  assert.equal(u.origin + u.pathname, "https://github.com/gabrielmabu/loop/issues/new");
  assert.equal(u.searchParams.get("labels"), "atrito");
  assert.match(u.searchParams.get("title"), /oficina mecânica \(2\)/);
  assert.match(u.searchParams.get("body"), /bad revision/);
  assert.doesNotMatch(u.searchParams.get("body"), /ghp_/, "token nunca sai");
  assert.match(contribuir(["atritos"], raiz).texto, /nada novo/, "o que já foi não vai de novo");
  assert.ok(contribuir(["atritos", "--de-novo"], raiz).link, "--de-novo refaz");
  // a chave do painel some do nicho
  const n = new URL(contribuir(["nicho"], raiz).link).searchParams;
  assert.equal(n.get("labels"), "nicho");
  assert.doesNotMatch(semSegredos(fs.readFileSync(path.join(raiz, "loop.config.json"), "utf8")), new RegExp(JSON.parse(fs.readFileSync(path.join(raiz, "loop.config.json"), "utf8")).painel.chave));
  // muitos atritos pra um endereço só: vários links, cada um cabendo, e NENHUM atrito fica de fora (cortar no meio
  // perdia os de trás — o ensaio do personal trainer mandou 15 de 23)
  fs.appendFileSync(path.join(raiz, "docs/decisoes/atritos-do-loop.md"), Array.from({ length: 400 }, (_, i) => `- atrito comprido número ${i} ${"x".repeat(40)}`).join("\n"));
  const g = contribuir(["atritos"], raiz);
  assert.ok(g.links.length > 1 && g.links.every((l) => l.length <= 7000) && !g.cortado);
  const juntos = g.links.map((l) => new URL(l).searchParams.get("body")).join("\n");
  for (const i of [0, 199, 399]) assert.match(juntos, new RegExp(`atrito comprido número ${i} `));
  assert.match(new URL(g.links[1]).searchParams.get("title"), /parte 2 de/);
  // o nicho pronto: pet shop já está no loop — o init começa dali, e um nicho sem pasta continua em branco
  const pet = fs.mkdtempSync(path.join(os.tmpdir(), "loop-pet-"));
  const ri = init(["pet shop"], pet);
  assert.ok(ri.feito.includes("nicho pronto: pet-shop"));
  assert.ok(fs.readdirSync(path.join(pet, "docs/decisoes")).some((f) => /-nicho-pet-shop\.md$/.test(f)));
  assert.match(fs.readFileSync(path.join(pet, "docs/backlog.md"), "utf8"), /Ficha do pet/);
  assert.doesNotMatch(fs.readFileSync(path.join(pet, "docs/backlog.md"), "utf8"), /^\s*- \[x\]|\(design\)/m, "o próximo começa com tudo aberto");
  const cp = JSON.parse(fs.readFileSync(path.join(pet, "loop.config.json"), "utf8"));
  assert.equal(cp.design.telas["Painel do dia"], "painel-operador");
  assert.ok(!fs.readdirSync(path.join(raiz, "docs/decisoes")).some((f) => /-nicho-/.test(f)), "oficina não tem nicho pronto");
});

test("init liga o loop como ferramenta MCP (.mcp.json + aprovação do projeto), juntando com o que já existe — e o servidor responde", () => {
  const { init } = require("../init");
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "loop-mcpjson-"));
  fs.writeFileSync(path.join(raiz, ".mcp.json"), JSON.stringify({ mcpServers: { outro: { command: "x" } } }));
  fs.mkdirSync(path.join(raiz, ".claude"));
  fs.writeFileSync(path.join(raiz, ".claude/settings.json"), JSON.stringify({ permissions: { allow: ["Bash(ls)"] }, enabledMcpjsonServers: ["outro"] }));
  init(["padaria"], raiz);
  const m = JSON.parse(fs.readFileSync(path.join(raiz, ".mcp.json"), "utf8"));
  assert.deepEqual(m.mcpServers.loop, { command: "node", args: ["loop/cli.js", "mcp"] });
  assert.ok(m.mcpServers.outro, "o servidor que já existia fica");
  const st = JSON.parse(fs.readFileSync(path.join(raiz, ".claude/settings.json"), "utf8"));
  assert.deepEqual(st.enabledMcpjsonServers, ["outro", "loop"]);
  assert.deepEqual(st.permissions, { allow: ["Bash(ls)"] }, "o resto das configurações fica");
  init(["padaria"], raiz); // de novo: não duplica
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(raiz, ".claude/settings.json"), "utf8")).enabledMcpjsonServers, ["outro", "loop"]);
  // o comando do .mcp.json, rodado na raiz do projeto, é um servidor MCP de verdade
  const { spawnSync } = require("node:child_process");
  const ent = ['{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}', '{"jsonrpc":"2.0","id":2,"method":"tools/list"}'].join("\n") + "\n";
  const r = spawnSync(m.mcpServers.loop.command, m.mcpServers.loop.args, { cwd: raiz, input: ent, encoding: "utf8", timeout: 20e3 });
  const nomes = JSON.parse(r.stdout.trim().split("\n")[1]).result.tools.map((t) => t.name);
  for (const n of ["proxima", "verificar", "registrar_rodada", "corrida", "vigia", "contribuir"]) assert.ok(nomes.includes(n), `falta a ferramenta ${n}`);
});

test("limite do plano: o percentual usado entra quando o Claude manda (perto do limite) e a corrida sabe quanto gastou na janela", () => {
  const { registrar, resumo } = require("../corrida");
  const t = Date.parse("2026-12-14T12:00:00Z"), volta = (t + 2 * 3600e3) / 1000;
  let s = registrar(null, "inicio", {}, t - 6 * 3600e3);
  s = registrar(s, "rodada", {}, t - 6 * 3600e3); s = registrar(s, "fim_rodada", { tokens: 100 }, t - 5.5 * 3600e3); // antes da janela abrir
  s = registrar(s, "rodada", {}, t - 3600e3); s = registrar(s, "fim_rodada", { tokens: 142000, limite: { status: "allowed_warning", rateLimitType: "five_hour", resetsAt: volta, utilization: 0.83 } }, t);
  const r = resumo(s, {}, t);
  assert.equal(r.limite.uso, 0.83);
  assert.equal(r.tokens_na_janela, 142000, "só o que caiu dentro das 5 horas de agora");
  // longe do limite o Claude não manda percentual: nada inventado
  const s2 = registrar(s, "passo", { limite: { status: "allowed", rateLimitType: "five_hour", resetsAt: volta } }, t + 1);
  assert.equal(resumo(s2, {}, t + 1).limite.uso, undefined);
  // e o percentual em 0..100 também vale
  const s3 = registrar(s, "passo", { limite: { status: "allowed_warning", resetsAt: volta, utilization: 91 } }, t + 1);
  assert.equal(resumo(s3, {}, t + 1).limite.uso, 0.91);
});

test("o limite de rodadas da corrida é do código; o portão diz o que mediu; tela sem tarefa na biblioteca vale só o acabamento", () => {
  const { proxima } = require("../ciclo");
  const { registrar } = require("../corrida");
  const { julgar } = require("../portao");
  const cfg = { app: { telas: [{ nome: "x" }] }, ciclo: { max_rodadas_por_corrida: 3, medir_a_cada: 99, arquiteto_a_cada: 99 } };
  const backlog = "## Prioridade alta\n- [ ] item";
  let c = registrar(null, "inicio", {});
  for (let i = 0; i < 2; i++) c = registrar(c, "rodada", {});
  assert.equal(proxima({ cfg, rodadas: [], backlog, corrida: c }).acao, "CONTINUAR", "2 de 3: segue");
  c = registrar(c, "rodada", {});
  const x = proxima({ cfg, rodadas: [], backlog, corrida: c });
  assert.equal(x.acao, "PARAR"); assert.match(x.motivo, /limite de rodadas: 3 de 3/);
  // a corrida que terminou não conta pra próxima
  assert.equal(proxima({ cfg, rodadas: [], backlog, corrida: registrar(c, "fim", {}) }).acao, "CONTINUAR");
  const j = julgar({ saude: { testes_servidor: 9, rotas_sem_teste_aparente: 1 } }, { saude: { testes_servidor: 12, rotas_sem_teste_aparente: 1 } });
  assert.ok(j.passa); assert.ok(j.medido.includes("testes do servidor 9 → 12") && j.medido.includes("rotas sem teste 1"));
  const { PADROES } = require("../padroes");
  for (const t of ["ranking", "conteudo-detalhe", "confirmar-presenca", "ficha-editavel", "pagina-do-cliente", "linha-do-tempo"]) assert.ok(PADROES[t]?.itens.length >= 4, t);
  assert.doesNotMatch(PADROES["painel-operador"].itens[0][0], /chamar o próximo/, "lista de trabalho (pátio, estoque) não é fila: o item vale pra ação desta tela");
});

test("sem teto de rodadas por padrão (decisão do dono): a corrida vai até a meta — o teto só existe se alguém puser", () => {
  const { proxima } = require("../ciclo");
  const { registrar } = require("../corrida");
  const { config } = require("../init");
  assert.equal(config({ nicho: "x" }).ciclo.max_rodadas_por_corrida, null);
  let c = registrar(null, "inicio", {});
  for (let i = 0; i < 20; i++) c = registrar(c, "rodada", {});
  const x = proxima({ cfg: { app: { telas: [{ nome: "x" }] }, ciclo: { medir_a_cada: 99, arquiteto_a_cada: 99 } }, rodadas: [], backlog: "## Prioridade alta\n- [ ] item", corrida: c });
  assert.equal(x.acao, "CONTINUAR", "20 rodadas e segue");
});

test("atritos do personal trainer: o init lê o ramo da sessão, o --sessao vem de arquivo e diz o que leu, a saúde já sabe as rotas", () => {
  const { spawnSync, execFileSync } = require("node:child_process");
  const { init } = require("../init");
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "loop-ramo-"));
  execFileSync("git", ["init", "-q", "-b", "claude/sessao-x"], { cwd: raiz });
  init(["academia"], raiz);
  const cfg = JSON.parse(fs.readFileSync(path.join(raiz, "loop.config.json"), "utf8"));
  assert.equal(cfg.projeto.ramo, "claude/sessao-x");
  assert.equal(cfg.saude.rotas.arquivo, "server.js");
  const sessao = { external_metadata: { usage: { input_tokens: 10, output_tokens: 5 }, rate_limit_info: { status: "allowed", rateLimitType: "five_hour", resetsAt: Math.round(Date.now() / 1000) + 3600 } }, outro: "texto com 'aspas' e \"aspas\"" };
  fs.writeFileSync(path.join(raiz, "s.json"), JSON.stringify(sessao));
  const r = spawnSync(process.execPath, [path.join(raiz, "loop/cli.js"), "corrida", "inicio", "--sessao", "@s.json", "--so-local"], { cwd: raiz, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /lido do --sessao: uso da sessão 15 tokens · limite allowed, zera às/);
  const r2 = spawnSync(process.execPath, [path.join(raiz, "loop/cli.js"), "corrida", "passo", "--texto", "x", "--sessao", "-", "--so-local"], { cwd: raiz, encoding: "utf8", input: JSON.stringify(sessao) });
  assert.match(r2.stdout, /lido do --sessao/);
});

test("painel: o \"Pra ver\" é texto com link só no que leva a algum lugar — nunca href=\"#\" (voltava pro alto da página)", () => {
  const { partesPraVer } = require("../painel-widget");
  // texto de passos, na página estática: só texto, nenhum link
  assert.deepEqual(partesPraVer("DEMO=1 npm start → /a/demo → toque em Treinei hoje", true), [{ texto: "DEMO=1 npm start → /a/demo → toque em Treinei hoje" }]);
  // endereço no meio do texto: só ele vira link
  assert.deepEqual(partesPraVer("abra https://x.example/a e toque", true).filter((p) => p.link).map((p) => p.link), ["https://x.example/a"]);
  // caminho sozinho: link com o app servindo a página; no Pages cairia fora do site
  assert.deepEqual(partesPraVer("/a/demo", false), [{ link: "/a/demo", texto: "/a/demo" }]);
  assert.ok(!partesPraVer("/a/demo", true).some((p) => p.link));
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "..", "painel-widget.js"), "utf8"), /: "#"/);
  // no Pages com a demonstração: cada caminho do texto abre a tela dela (relativo, o site mora em /<repositório>/)
  const d = partesPraVer("DEMO=1 npm start → /a/demo → toque em Treinei hoje, depois /a/demo/ranking", true, "app/");
  assert.deepEqual(d.filter((p) => p.link).map((p) => [p.texto, p.link]), [["/a/demo", "app/a/demo"], ["/a/demo/ranking", "app/a/demo/ranking"]]);
  assert.equal(d.map((p) => p.texto).join(""), "DEMO=1 npm start → /a/demo → toque em Treinei hoje, depois /a/demo/ranking", "o texto fica inteiro");
  assert.ok(!partesPraVer("abra http://localhost:3000/personal", true, "app/").some((p) => p.link === "app/localhost:3000/personal"));
});

test("registrar --textos aceita o nome da pasta ou o caminho dela (como o juiz usa), e sem ela diz uma frase", () => {
  const { spawnSync } = require("node:child_process");
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "loop-textos-"));
  fs.writeFileSync(path.join(raiz, "loop.config.json"), JSON.stringify({ projeto: { documentos: { evolucao: "docs/evolucao" } } }));
  const pasta = path.join(raiz, "docs/evolucao/2026-12-14-1543-dev");
  fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(path.join(pasta, "rodada.json"), JSON.stringify({ data: "2026-12-14T15:43:00Z", papel: "Dev", titulo: "antes", prints: [] }));
  const evo = path.join(__dirname, "..", "evolucao.js");
  for (const [arg, titulo] of [["docs/evolucao/2026-12-14-1543-dev", "pelo caminho"], ["2026-12-14-1543-dev", "pelo nome"]]) {
    const r = spawnSync(process.execPath, [evo, "--textos", arg, "--titulo", titulo], { cwd: raiz, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(fs.readFileSync(path.join(pasta, "rodada.json"), "utf8")).titulo, titulo);
  }
  const r = spawnSync(process.execPath, [evo, "--textos", "nao-existe", "--titulo", "x"], { cwd: raiz, encoding: "utf8" });
  assert.equal(r.status, 2); assert.match(r.stderr, /não achei a rodada "nao-existe"/); assert.doesNotMatch(r.stderr, /ENOENT/);
});

test("verificar: no vermelho diz QUAL teste caiu, não só o resumo das últimas linhas", () => {
  const { verificar } = require("../verificar");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "loop-verif-"));
  const tap = ["TAP version 13", "# Subtest: marca presença", "not ok 1 - marca presença", "  ---", "  ...", "ok 2 - ranking", "# tests 2", "# pass 1", "# fail 1"].join("\n");
  fs.writeFileSync(path.join(dir, "tap.txt"), tap);
  const [r] = verificar([{ comando: "node -e \"process.stdout.write(require('fs').readFileSync('tap.txt','utf8'));process.exit(1)\"", verde: "^# fail 0$" }], dir);
  assert.equal(r.verde, false);
  assert.deepEqual(r.cairam, ["not ok 1 - marca presença"]);
  assert.match(r.final, /caiu: not ok 1 - marca presença[\s\S]*# fail 1/);
});

test("portão: depois de um VOLTA, o conserto é comparado com a última rodada que passou", () => {
  const { base } = require("../portao");
  const rodadas = { a: { portao: "PASSA" }, b: { portao: "VOLTA PRO DEV" }, c: {} };
  const ids = ["a", "b", "c"];
  assert.equal(base(ids, "c", (d) => rodadas[d]), "a");
  assert.equal(base(ids, "b", (d) => rodadas[d]), "a");
  assert.equal(base(ids, "a", (d) => rodadas[d]), null);
  // rodada antiga sem veredito gravado conta como base
  assert.equal(base(["x", "y"], "y", () => ({})), "x");
});

test("design: texto escondido pra leitor de tela (sr-only) não conta como texto cortado", async (t) => {
  let chromium; try { ({ chromium } = require("playwright")); } catch { return t.skip("sem playwright nesta máquina"); }
  const { medirDesign } = require("../critico/design");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 327, height: 600 } });
    await page.setContent(`<style>.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
      .corta{width:60px;overflow:hidden;white-space:nowrap}</style>
      <p><span class="sr">Editar o plano de Fulano de Tal</span></p><p class="corta">um texto comprido que não cabe aqui</p>`);
    const m = await medirDesign(page, {});
    assert.equal(m.textos_cortados, 1);
  } finally { await browser.close(); }
});

test("portão aceita o caminho da pasta da rodada, não só o nome", () => {
  const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), { execFileSync } = require("node:child_process");
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "portao-"));
  for (const d of ["2026-01-01-1000-dev", "2026-01-01-1100-dev"]) { fs.mkdirSync(path.join(raiz, "docs/evolucao", d), { recursive: true }); fs.writeFileSync(path.join(raiz, "docs/evolucao", d, "rodada.json"), "{}"); }
  const saida = execFileSync(process.execPath, [path.join(__dirname, "..", "portao.js"), "docs/evolucao/2026-01-01-1100-dev"], { cwd: raiz, encoding: "utf8" });
  assert.match(saida, /^PASSA — 2026-01-01-1100-dev/);
});

test("corrida: começar a terceira corrida não cai sobre as anteriores já resumidas", () => {
  const C = require("../corrida");
  const t0 = Date.parse("2026-01-01T10:00:00Z"), h = 3600e3;
  let s = C.registrar(null, "inicio", {}, t0);
  s = C.registrar(s, "rodada", { entrega: "dev", apoio: "teste", item: "a" }, t0 + 1000);
  s = C.registrar(s, "inicio", {}, t0 + h);
  s = C.registrar(s, "rodada", { entrega: "dev", apoio: "teste", item: "b" }, t0 + 2 * h);
  s = C.registrar(s, "inicio", {}, t0 + 3 * h);
  s = C.registrar(s, "inicio", {}, t0 + 4 * h);
  assert.equal(s.anteriores[s.anteriores.length - 1].rodadas, 1);
  assert.ok(s.anteriores.every((r) => typeof r.rodadas === "number"));
});

test("captura: { sem_rede: true } tira a internet do aparelho, pra o aviso de sem conexão sair no print", async () => {
  const dir = appDeMentira();
  const destino = fs.mkdtempSync(path.join(os.tmpdir(), "prints-"));
  const { capturar } = require("../captura");
  const app = {
    iniciar: { comando: "node app.js", ambiente: { PORT: "{porta}" }, pronto: "/" },
    aparelhos: { celular: { viewport: { width: 360, height: 640 } } },
    telas: [
      { arquivo: "sem-rede.jpg", nome: "Sem rede", aparelho: "celular", passos: [{ ir: "/" }, { esperar: "h1" }, { sem_rede: true }, { esperar_que: "navigator.onLine === false" }] },
      { arquivo: "volta.jpg", nome: "Volta", aparelho: "celular", passos: [{ ir: "/" }, { sem_rede: true }, { com_rede: true }, { esperar_que: "navigator.onLine === true" }] },
    ],
  };
  try {
    const feitos = await capturar({ app, raiz: dir, destino });
    assert.deepStrictEqual(feitos.map((f) => f.arquivo), ["sem-rede.jpg", "volta.jpg"]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(destino, { recursive: true, force: true }); }
});

test("portão: a medida que deixa de enxergar as rotas da API volta pro dev", () => {
  const { julgar } = require("../portao");
  const j = julgar({ saude: { rotas_api: 21, rotas_sem_teste_aparente: 0 } }, { saude: { rotas_api: 0, rotas_sem_teste_aparente: 0 } });
  assert.equal(j.passa, false);
  assert.match(j.motivos.join(" "), /rotas da API que a medida enxerga: 21 → 0/);
});

test("verificar: vermelho guarda a saída inteira num arquivo e diz onde", () => {
  const { verificar } = require("../verificar");
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "vermelho-"));
  try {
    const [r] = verificar([{ comando: "node -e \"for (let i = 0; i < 50; i++) console.log('linha ' + i); process.exit(1)\"" }], process.cwd(), { pasta_vermelho: pasta });
    assert.equal(r.verde, false);
    assert.ok(r.guardado && fs.existsSync(r.guardado), "a saída vermelha não foi guardada");
    assert.match(fs.readFileSync(r.guardado, "utf8"), /linha 0\n[\s\S]*linha 49/);
    assert.match(r.final, /a saída inteira ficou em /);
  } finally { fs.rmSync(pasta, { recursive: true, force: true }); }
});

test("mesma tela: ruído espalhado é igual, uma borda que trocou de cor numa página longa é diferente", () => {
  const { mesmaTela } = require("../imagem.js");
  const largura = 720, altura = 4000;
  const base = () => { const d = new Uint8ClampedArray(largura * altura * 4); d.fill(255); return d; };
  const pintar = (d, x, y, cor) => { const k = (y * largura + x) * 4; d[k] = d[k + 1] = d[k + 2] = cor; };
  const a = base();
  // ruído do JPEG: um pixel diferente em cada 3º bloco, solto
  const ruido = base();
  for (let y = 0; y < altura; y += 24) for (let x = 0; x < largura; x += 24) pintar(ruido, x + 3, y + 5, 150);
  assert.equal(mesmaTela(a, ruido, largura, altura), true);
  // 4 botões de 120×44 cuja borda de 2px passou de cinza-claro a escuro: bem menos de 0,2% da imagem
  const claro = base(), escuro = base();
  for (let b = 0; b < 4; b++) {
    const x0 = 20 + b * 170, y0 = 300;
    for (let x = x0; x < x0 + 120; x++) for (const y of [y0, y0 + 1, y0 + 42, y0 + 43]) { pintar(claro, x, y, 220); pintar(escuro, x, y, 80); }
    for (let y = y0; y < y0 + 44; y++) for (const x of [x0, x0 + 1, x0 + 118, x0 + 119]) { pintar(claro, x, y, 220); pintar(escuro, x, y, 80); }
  }
  let diferentes = 0;
  for (let k = 0; k < claro.length; k += 4) if (claro[k] !== escuro[k]) diferentes++;
  assert.ok(diferentes / (largura * altura) < 0.002, "a mudança fica abaixo da conta antiga de 0,2%");
  assert.equal(mesmaTela(claro, escuro, largura, altura), false);
  assert.equal(mesmaTela(claro, claro, largura, altura), true);
  assert.equal(mesmaTela(claro, new Uint8ClampedArray(4), largura, altura), false);
});

test("juiz: o pacote diz se cada imagem mostra a página inteira ou só o que cabe sem rolar", () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "loop-juiz-"));
  const id = "2026-01-01-0000-dev";
  fs.mkdirSync(path.join(raiz, "docs/evolucao", id), { recursive: true });
  fs.writeFileSync(path.join(raiz, "loop.config.json"), JSON.stringify({ app: { telas: [
    { arquivo: "1-plano.jpg", nome: "Plano" }, { arquivo: "1a-plano-corrigir.jpg", nome: "Plano — corrigir", pagina_inteira: true },
  ] } }));
  for (const f of ["1-plano.jpg", "1a-plano-corrigir.jpg"]) fs.writeFileSync(path.join(raiz, "docs/evolucao", id, f), "x");
  fs.writeFileSync(path.join(raiz, "docs/evolucao", id, "rodada.json"), JSON.stringify({
    prints: [{ arquivo: "1-plano.jpg", tela: "Plano" }, { arquivo: "1a-plano-corrigir.jpg", tela: "Plano — corrigir", tela_base: "Plano", momento: true }],
    design: { padroes: { Plano: { nome: "montar", itens: [["um botão principal só"]] } } },
  }));
  const saida = require("node:child_process").execFileSync(process.execPath, [path.join(__dirname, "..", "juiz.js"), "--preparar", id], { cwd: raiz, encoding: "utf8" });
  const pacote = saida.match(/\/[^\s]*juiz-cego-[A-Za-z0-9]+/)[0];
  const { telas } = JSON.parse(fs.readFileSync(path.join(pacote, "itens.json"), "utf8"));
  const [parada, momento] = telas[0].imagens;
  assert.match(parada.enquadra, /só o que cabe na tela sem rolar/);
  assert.match(momento.enquadra, /página inteira/);
  assert.match(fs.readFileSync(path.join(pacote, "PEDIDO.txt"), "utf8"), /"enquadra"/);
});

test("capacidades do ramo: o nível vem da frequência, 'tem' só conta com prova nos testes, e o portão acusa quando os pontos caem", () => {
  const os = require("node:os");
  const { medirCapacidades } = require("../capacidades");
  const { julgar } = require("../portao");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cap-"));
  try {
    fs.mkdirSync(path.join(dir, "test")); fs.mkdirSync(path.join(dir, "docs"));
    fs.writeFileSync(path.join(dir, "test", "a.test.js"), "test('o aluno vê o plano', () => {})\nconferir('mensagem ao personal')");
    const estudo = { apps: 10, capacidades: [
      { id: "plano", apps_com: 10, estado: "tem", prova: "o aluno vê o plano" },          // essencial, com prova
      { id: "mensagens", apps_com: 9, estado: "tem", prova: "não existe nos testes" },     // essencial, diz que tem: sem prova
      { id: "medidas", apps_com: 8, estado: "falta", reclamada: 2 },                       // essencial, falta, reclamada
      { id: "habitos", apps_com: 5, estado: "parcial", prova: "mensagem ao personal" },    // comum, parcial com prova
      { id: "pagamento", apps_com: 8, estado: "bloqueado", motivo: "precisa de serviço pago" },
      { id: "dieta", apps_com: 6, estado: "fora", motivo: "prescrição é do nutricionista" },
      { id: "desafios", apps_com: 2, estado: "falta" },                                     // diferencial
    ] };
    fs.writeFileSync(path.join(dir, "docs", "capacidades.json"), JSON.stringify(estudo));
    const m = medirCapacidades(dir, {});
    assert.deepEqual(m.tabela.map((c) => [c.id, c.nivel, c.estado]), [["plano", "essencial", "tem"], ["mensagens", "essencial", "falta"], ["medidas", "essencial", "falta"],
      ["habitos", "comum", "parcial"], ["pagamento", "essencial", "bloqueado"], ["dieta", "comum", "fora"], ["desafios", "diferencial", "falta"]]);
    assert.deepEqual(m.sem_prova, ["mensagens"], "diz que tem e nenhum teste confere: conta como falta");
    // pontos: plano 3 + habitos 2×0,5 = 4, de 3+3+3+2+1 = 12 (bloqueado e fora saem da conta)
    assert.deepEqual([m.pontos, m.pontos_max, m.cobertura, m.essenciais_cobertas, m.essenciais], [4, 12, 33, 1, 3]);
    // a ordem: essencial com mais apps primeiro; o comum parcial antes do diferencial
    assert.deepEqual(m.proximas.map((x) => x.split(" ")[0]), ["mensagens", "medidas", "habitos", "desafios"]);
    // o estudo crescer não derruba os pontos; uma prova que some, sim — e o portão acusa
    fs.writeFileSync(path.join(dir, "test", "a.test.js"), "conferir('mensagem ao personal')");
    const depois = medirCapacidades(dir, {});
    const j = julgar({ produto: m }, { produto: depois });
    assert.ok(!j.passa && j.motivos.some((x) => /capacidades do ramo \(com prova\): 4 → 1/.test(x)), j.motivos.join(" | "));
    assert.equal(medirCapacidades(path.join(dir, "nada"), {}), null, "sem estudo: null, sem erro");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("sem o estudo do ramo, o apoio da rodada é o produto (depois do vigia); com ele, a escala segue", () => {
  const { proxima } = require("../ciclo");
  const cfg = { app: { telas: [{ nome: "x" }] }, ciclo: { medir_a_cada: 99, arquiteto_a_cada: 99, apoio: ["teste"] } };
  const backlog = "## Prioridade alta\n- [ ] item";
  const sem = proxima({ cfg, rodadas: [], backlog, temEstudo: false });
  assert.equal(sem.apoio, "produto"); assert.match(sem.motivo, /estudo do ramo/);
  assert.equal(proxima({ cfg, rodadas: [], backlog }).apoio, "teste", "com estudo (o padrão), nada muda");
  // na montagem (sem telas) o papel é a montagem, que monta o estudo no passo 0
  assert.equal(proxima({ cfg: {}, rodadas: [], backlog, temEstudo: false }).entrega, "montagem");
});

test("init num nicho com estudo pronto: as frequências vêm, o estado e a prova começam do zero", () => {
  const os = require("node:os");
  const { nichoPronto } = require("../init");
  const { execFileSync } = require("node:child_process");
  const dir = path.join(__dirname, "..", "nichos", "teste-estudo");
  fs.mkdirSync(dir, { recursive: true });
  try {
    fs.writeFileSync(path.join(dir, "capacidades.json"), JSON.stringify({ apps: 10, capacidades: [{ id: "a", apps_com: 9, estado: "tem", prova: "x" }, { id: "b", apps_com: 8, estado: "bloqueado", motivo: "pago" }] }));
    const p = nichoPronto("teste estudo");
    assert.equal(p.capacidades.capacidades.length, 2);
    const proj = fs.mkdtempSync(path.join(os.tmpdir(), "proj-"));
    try {
      execFileSync(process.execPath, [path.join(__dirname, "..", "cli.js"), "init", "teste estudo"], { cwd: proj, stdio: "pipe" });
      const e = JSON.parse(fs.readFileSync(path.join(proj, "docs", "capacidades.json"), "utf8"));
      assert.deepEqual(e.capacidades.map((c) => [c.id, c.estado, c.prova]), [["a", "falta", undefined], ["b", "bloqueado", undefined]]);
    } finally { fs.rmSync(proj, { recursive: true, force: true }); }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("front: o scan da guia web nas pastas do navegador vira número, e o portão acusa quando os achados sobem; sem rede, segue", () => {
  const os = require("node:os");
  const { medirFront, pastasDoFront } = require("../front");
  const { julgar } = require("../portao");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "front-"));
  try {
    fs.mkdirSync(path.join(dir, "public")); fs.writeFileSync(path.join(dir, "public", "index.html"), "<p>oi</p>");
    fs.mkdirSync(path.join(dir, "lib")); fs.writeFileSync(path.join(dir, "lib", "banco.js"), "");
    assert.deepEqual(pastasDoFront(dir, { saude: { pastas: ["lib", "public"] } }), ["public"], "o servidor (lib) não entra");
    let pediu = null;
    const antes = medirFront(dir, {}, { rodar: (r, p) => { pediu = p; return { totalFindings: 0, scannedFileCount: 1, guides: [] }; } });
    assert.deepEqual(pediu, ["public"]); assert.equal(antes.achados, 0);
    const depois = medirFront(dir, {}, { rodar: () => ({ totalFindings: 2, scannedFileCount: 1, guides: [{ id: "dialog", findings: [{}, {}] }] }) });
    assert.deepEqual(depois.guias, [{ id: "dialog", achados: 2 }]);
    const j = julgar({ front: antes }, { front: depois });
    assert.ok(!j.passa && j.motivos.includes("padrões antigos do navegador (guia web): 0 → 2"), j.motivos.join(" | "));
    const fora = medirFront(dir, {}, { rodar: () => { throw new Error("ENOTFOUND registry.npmjs.org"); } });
    assert.match(fora.erro, /guia web fora do ar/);
    assert.ok(julgar({ front: antes }, { front: fora }).passa, "sem rede não é piora");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("congelar e repetir: o caso aceito vira prova — repetir diz campo por campo o que mexeu, ignora a hora e não suja um caso com outro", async () => {
  const { congelar, repetir } = require("../congelar");
  const { spawnSync } = require("node:child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "congelar-"));
  // um app que o loop não conhece: carrinho com total, e um preço que a gente vai "mexer" pelo ambiente
  fs.writeFileSync(path.join(dir, "app.js"), `
const http = require("node:http");
const itens = [];
const preco = Number(process.env.PRECO || 100);
http.createServer((req, res) => {
  res.setHeader("content-type", "application/json");
  let corpo = ""; req.on("data", (d) => { corpo += d; }); req.on("end", () => {
    if (req.method === "POST" && req.url === "/api/itens") { const codigo = Math.random().toString(36).slice(2, 12); const it = { id: itens.length + 1, nome: JSON.parse(corpo).nome, preco, criado_em: new Date().toISOString(), codigo, link: "http://" + req.headers.host + "/ver?c=" + codigo + "&nome=" + encodeURIComponent(JSON.parse(corpo).nome), zap: "https://wa.me/?text=" + encodeURIComponent("veja http://" + req.headers.host + "/ver?c=" + codigo) }; itens.push(it); return res.end(JSON.stringify(it)); }
    if (req.url.startsWith("/api/itens/")) { const it = itens.find((i) => i.id == req.url.split("/").pop()); if (!it) { res.statusCode = 404; return res.end(JSON.stringify({ erro: "Esse item não existe." })); } return res.end(JSON.stringify(it)); }
    if (req.url === "/api/total") return res.end(JSON.stringify({ total: itens.reduce((s, i) => s + i.preco, 0), quantos: itens.length }));
    res.end("{}");
  });
}).listen(process.env.PORT);`);
  const pasta = path.join(dir, "test", "congelados"); fs.mkdirSync(pasta, { recursive: true });
  const passos = [
    { api: { metodo: "POST", url: "/api/itens", corpo: { nome: "filtro de óleo" } }, guardar: { item: "id" } },
    { api: { url: "/api/itens/{item}" } },
    { api: { url: "/api/total" } },
    { api: { url: "/api/itens/999" } },
  ];
  fs.writeFileSync(path.join(pasta, "carrinho.json"), JSON.stringify({ porque: "um item soma no total", passos }));
  fs.writeFileSync(path.join(pasta, "outro.json"), JSON.stringify({ passos: [{ api: { url: "/api/total" } }] }));
  const cfg = (preco) => ({ app: { iniciar: { comando: "node app.js", ambiente: { PORT: "{porta}", PRECO: String(preco) }, pronto: "/api/total" } }, congelar: { ignorar: ["criado_em", "codigo"] } });
  try {
    const nunca = await repetir(cfg(100), dir, []);
    assert.ok(nunca.every((r) => r.sem_congelar && !r.mexeu.length), "caso nunca congelado é dito, não vira verde nem vermelho");

    const c = await congelar(cfg(100), dir, "carrinho");
    assert.strictEqual(c.primeira_vez, true);
    const gravado = JSON.parse(fs.readFileSync(path.join(pasta, "carrinho.json"), "utf8"));
    assert.strictEqual(gravado.passos[1].resposta.corpo.criado_em, "‹ignorado›", "a hora sai da comparação, o campo fica");
    assert.strictEqual(gravado.passos[1].resposta.corpo.link, "{base}/ver?c=‹ignorado›&nome=filtro%20de%20%C3%B3leo", "a porta vira {base} e o código sorteado some de dentro do link — o resto do link é comparado");
    assert.strictEqual(gravado.passos[1].resposta.corpo.zap, "https://wa.me/?text=veja%20{base}%2Fver%3Fc%3D‹ignorado›", "também dentro de texto codificado (o link do WhatsApp)");
    assert.deepStrictEqual(gravado.passos[3].resposta, { status: 404, corpo: { erro: "Esse item não existe." } }, "o erro também é congelado: frase e status");
    await congelar(cfg(100), dir, "outro");
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(pasta, "outro.json"), "utf8")).passos[0].resposta.corpo, { total: 0, quantos: 0 }, "cada caso roda num app novo: o carrinho não sujou o outro");

    const igual = await repetir(cfg(100), dir, []);
    assert.deepStrictEqual(igual.map((r) => r.mexeu.length), [0, 0], "mesmo código, mesma resposta — mesmo com a hora diferente");

    const mexeu = await repetir(cfg(150), dir, ["carrinho"]);
    assert.deepStrictEqual(mexeu[0].mexeu, [
      "passo 1 (POST /api/itens) · corpo.preco: 100 → 150",
      "passo 2 (GET /api/itens/{item}) · corpo.preco: 100 → 150",
      "passo 3 (GET /api/total) · corpo.total: 100 → 150",
    ], "o que mexeu, campo por campo, com o passo e a rota");

    const aceito = await congelar(cfg(150), dir, "carrinho");
    assert.strictEqual(aceito.mudou.length, 3, "congelar de novo diz o que mudou do que estava aceito");
    assert.strictEqual((await repetir(cfg(150), dir, ["carrinho"]))[0].mexeu.length, 0);

    // pela porta única: repetir sai com 1 e diz MEXEU quando algo mudou, e com 0 dizendo "nada mexeu"
    fs.writeFileSync(path.join(dir, "loop.config.json"), JSON.stringify(cfg(100)));
    const r = spawnSync(process.execPath, [path.join(__dirname, "..", "cli.js"), "repetir"], { cwd: dir, encoding: "utf8" });
    assert.strictEqual(r.status, 1, r.stdout + r.stderr); assert.match(r.stdout, /MEXEU — carrinho/); assert.match(r.stdout, /IGUAL — outro/);
    fs.writeFileSync(path.join(dir, "loop.config.json"), JSON.stringify(cfg(150)));
    const r2 = spawnSync(process.execPath, [path.join(__dirname, "..", "cli.js"), "repetir"], { cwd: dir, encoding: "utf8" });
    assert.strictEqual(r2.status, 0, r2.stdout + r2.stderr); assert.match(r2.stdout, /^nada mexeu$/m);
    // projeto novo, sem caso nenhum: verde (a marca do verificar casa), mas diz que falta congelar
    fs.rmSync(pasta, { recursive: true, force: true });
    const r3 = spawnSync(process.execPath, [path.join(__dirname, "..", "cli.js"), "repetir"], { cwd: dir, encoding: "utf8" });
    assert.strictEqual(r3.status, 0); assert.match(r3.stdout, /^nada mexeu$/m); assert.match(r3.stdout, /congele o fluxo principal/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("espiral: uma linha só — a rodada 1 é a fatia da Montagem, cada rodada seguinte uma volta, colorida onde o agente trabalhou", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "evolucao.html"), "utf8");
  const bloco = html.match(/<script id="loop-espiral">([\s\S]*?)<\/script>/)[1];
  const mod = { exports: {} };
  new Function("module", bloco)(mod);
  const { desenhar } = mod.exports;
  assert.strictEqual(desenhar([]), null, "sem rodada, sem espiral");
  const rods = [
    { papel: "Montagem", titulo: "Montagem", cobertura: 26 },
    { papel: "Dev + Produto", titulo: "Orçamento <b>já</b>", cobertura: 30 },
    { papel: "Dev + Teste", titulo: "Sem medida" }, // sem cobertura: fica com a da anterior
    { papel: "dev + juiz", titulo: "Papel novo", cobertura: 40 },
  ];
  const e = desenhar(rods);
  assert.deepStrictEqual(e.papeis.slice(0, 6), ["Montagem", "Dev", "Teste", "Produto", "Designer", "Arquiteto"], "a Montagem é a primeira fatia, à direita do início");
  assert.strictEqual(e.papeis[6], "Juiz", "papel que não está na lista ganha fatia própria");
  assert.deepStrictEqual(e.cobertura, [26, 30, 30, 40]);
  const da = (i) => e.trechos.filter((t) => t.i === i);
  assert.deepStrictEqual(da(0).map((t) => [t.q, t.aceso]), [["Montagem", true]], "a rodada 1 ocupa só a fatia da Montagem");
  assert.strictEqual(da(1).length, e.papeis.length, "cada rodada seguinte é uma volta inteira");
  assert.strictEqual(da(1)[0].q, "Dev", "e começa no Dev");
  assert.deepStrictEqual(da(1).filter((t) => t.aceso).map((t) => t.q).sort(), ["Dev", "Produto"]);
  assert.deepStrictEqual(da(3).filter((t) => t.aceso).map((t) => t.q).sort(), ["Dev", "Juiz"], "o papel vem sem diferença de maiúscula");
  assert.match(e.svg, /Orçamento &lt;b&gt;já&lt;\/b&gt;/, "o título da rodada entra escapado no SVG");
  assert.doesNotMatch(e.svg, /<b>/);
  assert.deepStrictEqual(e.legenda.map((x) => [x.papel, x.voltas]), [["Montagem", 1], ["Dev", 3], ["Teste", 1], ["Produto", 1], ["Juiz", 1]], "a legenda só traz quem trabalhou, com as voltas de cada um");
  // muitas rodadas: a espiral continua cabendo no quadro
  const muitas = desenhar(Array.from({ length: 80 }, (_, i) => ({ papel: i ? "Dev + Teste" : "Montagem", cobertura: i })));
  const nums = [...muitas.svg.matchAll(/ d="M([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.ok(nums.every(([x, y]) => x >= 0 && x <= 720 && y >= 0 && y <= 720), "nada sai do quadro");
});

test("atritos da distribuidora: saúde entra nas subpastas e aceita a lista de rotas; --limite sem JSON; contagem e confronto na biblioteca", () => {
  const { spawnSync, execFileSync } = require("node:child_process");
  const { medirSaude } = require("../saude");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "saude-sub-"));
  for (const [f, txt] of [["public/app.js", "a\nb"], ["public/js/tela.js", "a\nb\nc"], ["public/shared/dominio.js", "x"], ["public/node_modules/lib.js", "nao conta"], ["public/.oculta/x.js", "nao"], ["test/a.test.js", "fetch('/api/pedidos')"]]) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), txt);
  }
  const s = medirSaude(dir, { pastas: ["public"], rotas: { lista: ["/api/pedidos", "/api/caixa"], prefixo: "/api/" } });
  assert.equal(s.linhas_total, 6);
  assert.deepEqual([s.rotas_api, s.quais_sem_teste], [2, ["/api/caixa"]]);

  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "loop-limite-"));
  execFileSync("git", ["init", "-q"], { cwd: raiz });
  require("../init").init(["distribuidora de água"], raiz);
  const r = spawnSync(process.execPath, [path.join(raiz, "loop/cli.js"), "corrida", "inicio", "--limite", "allowed", "--zera", String(Math.round(Date.now() / 1000) + 3600), "--so-local"], { cwd: raiz, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /limite allowed, zera às/);

  const { padraoDe } = require("../padroes");
  for (const tipo of ["contagem", "confronto"]) assert.ok(padraoDe(tipo)?.itens.length >= 5, tipo);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "../PARTIDA.md"), "utf8"), /init "<o nicho[^\n]*--rodadas 3/);
});

test("design: o radio dentro de um label grande não é alvo pequeno — o alvo é o label", async (t) => {
  let chromium; try { ({ chromium } = require("playwright")); } catch { return t.skip("sem playwright nesta máquina"); }
  const { medirDesign } = require("../critico/design");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 327, height: 600 } });
    await page.setContent(`<label style="display:flex;align-items:center;min-height:48px;padding:0 12px"><input type="radio" name="p"> Pagou tudo</label>
      <input type="checkbox" id="solto"><button style="height:20px">mini</button>`);
    const m = await medirDesign(page, { alvo_toque_min: 48 });
    assert.equal(m.alvos_pequenos, 2, JSON.stringify(m.quais_alvos_pequenos));
  } finally { await browser.close(); }
});

test("referência por imagem de tela: direto quando a rede deixa, e pelo serviço de print quando recusa", async () => {
  const http = require("node:http");
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(3000, 1)]);
  const srv = http.createServer((req, res) => {
    if (req.url.startsWith("/tela.png")) { res.setHeader("content-type", "image/png"); return res.end(png); }
    if (req.url.startsWith("/microlink/")) { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify({ data: { screenshot: { url: `http://127.0.0.1:${srv.address().port}/tela.png?via=print` } } })); }
    res.statusCode = 403; res.end("recusado");
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const antes = { ...process.env };
  Object.assign(process.env, { LOOP_PRINT_DIRETO: "0", MICROLINK_BASE: `${base}/microlink`, MSHOTS_BASE: `${base}/nada` });
  try {
    const { baixarVisuais } = require("../critico/referencias");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ref-img-"));
    const r = await baixarVisuais({ visuais: [{ imagem: `${base}/tela.png`, nome: "Pedido — a" }, { imagem: `${base}/recusada.png`, nome: "Pedido — b" }] }, dir);
    assert.deepEqual(r.avisos, []);
    assert.equal(r.feitos[0].origem, `${base}/tela.png`);
    assert.match(r.feitos[1].origem, /via Microlink/);
    assert.ok(fs.statSync(path.join(dir, "ref-2.png")).size > 2000);
  } finally { process.env = antes; srv.close(); }
});
