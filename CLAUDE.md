# PBS2 — Regras absolutas

Arquivo principal: `calculadora_pd_dp beta2.html` (abas **Calculadora** e **Batalha**).

1. **CALCULADORA E BATALHA SÃO INDEPENDENTES.** Uma não tem nada a ver com a outra.
   - A batalha só puxa a **build** de cada Pokémon da calculadora, que é o **paste do Showdown**
     (nome/forma, item, habilidade, natureza, EVs, golpes): `battleBuildFromPaste()` =
     `parseBlock(serializePoke(poke))`.
   - Nenhum estado da calculadora entra na batalha: clima, terreno, crítico, estágios, status,
     HP, toggles, efetividade, xBP/xOther etc. `prepareBattleSide()` roda `calcularTime` dentro de
     `withIsolatedCalcState()` com clima/terreno `none`. Ao criar um novo estado na calculadora,
     inclua-o em `withIsolatedCalcState`.
   - Na batalha, clima, terreno, estágios, status, itens consumidos e todos os efeitos de item e
     habilidade são calculados a partir do estado da própria batalha (`battleStatCalc`,
     `battleMoveRuntime`, `battleOtherMult`, `computeBattleDamage`).
   - Nada da batalha volta para a calculadora.
2. **Item só tem efeito na CALCULADORA se o usuário pedir expressamente.** Não adicionar efeito de
   item na calculadora por conta própria. Na batalha, itens têm efeito normalmente.
3. **Modificadores passivos de stat** (habilidade/item que aumentam ou reduzem stat sem mudar
   estágio — Huge Power, Choice Band/Specs/Scarf, Assault Vest, Eviolite etc.) devem aparecer na
   barra/painel de stats da batalha em **verde** (acima do stat limpo) ou **vermelho** (abaixo), e
   consequentemente modificam a **RES**. Fonte única: `battlePassiveStatMods()`.
   Mudanças de estágio de crítico (Scope Lens etc.) também aparecem no painel.
