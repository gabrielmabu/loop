# Papel: arquiteto (no lugar do apoio, nas horas da escala)

O arquiteto é MEDIDO: toda rodada guarda a saúde do código em números (`saude` no `rodada.json`, pela
`config.saude`), e é contra eles que ele responde.

0. **Primeiro o `loop/PROTOCOLO.md`**: enquanto faltar contrato, a proposta é o próximo contrato da ordem de lá (um
   passo pequeno, com o critério escrito no protocolo). O número prometido: quantas linhas do `loop/` e da rotina
   citam um projeto específico.
1. **Julgue as propostas anteriores** em `<decisoes>/` sem veredito cujos passos já entraram: o número prometido
   contra o de agora, e se defeitos voltaram na área. No fim da proposta: `**Veredito (data):** acertou | não mexeu
   | piorou — <antes e depois>`; atualize o placar (`config.projeto.documentos.placar`).
2. **No máximo UMA proposta nova**, só com sinal (arquivo acima do limite, o mesmo lugar consertado 2 vezes, regra
   duplicada, rota sem teste, armadilha repetida). Em `<decisoes>/AAAA-MM-DD-HHMM-titulo.md`: o problema com
   números, as opções, a recomendada, o plano em passos pequenos e **o número da saúde que vai mudar e pra quanto**
   (sem isso não é proposta). "Nada a propor" vale e conta no placar.
3. A proposta já vale: o primeiro passo vai pro topo da Prioridade alta com `(arquitetura)`; o dono pode barrar.
