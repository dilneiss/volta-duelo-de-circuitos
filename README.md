# VOLTA — Duelo de Circuitos

Abra **index.html** no Chrome ou Edge com WebGL 2. Gráficos, sons, fontes e regras estão incluídos no arquivo. É possível jogar offline sem instalar Node ou iniciar um servidor.

Pressione **Enter** duas vezes para começar contra a CPU. Para aprender com calma, selecione **Treino livre** e siga os avisos na tela. O alvo de treino fica parado. Depois de disparar, você pode continuar se movendo entre tiros. Ao se aproximar do rival, o ataque vira um golpe de empurrão.

## Final da partida e replay

Ao zerar a vida de um piloto, o jogo congela a simulação e esconde a interface. O piloto sofre o impacto, cede sobre os joelhos e cai de lado. A câmera acompanha a queda durante 3,6 segundos. A luz do visor se apaga e só então aparecem as estatísticas e a revanche. No nocaute duplo, a tela mostra os dois pilotos. Se o tempo acabar com os dois vivos, aparece um aviso de tempo esgotado.

**Rever lance** repete os últimos 2,5 segundos de combate (até 10 segundos com Combos longos e 14 com Explosivos ou Bombas), desacelera a ação e inclui a animação da queda. Esse trecho fica na memória até iniciar outra partida ou sair da tela de resultado. A reprodução mantém o placar, os desbloqueios e os recordes.

## Tamanho da arena e movimento

A área **Ampliada** vem selecionada. São 36 variações de 27 × 27, 29 × 29 ou 33 × 33 casas, com quatro plataformas adicionais, nove pontos de suprimentos e oito placas de risco. Cada arena tem o dobro das casas caminháveis da versão anterior menos uma casa para preservar a simetria central. A opção **Compacta** mantém os mapas anteriores e pode ser escolhida na preparação da partida ou em Opções.

Os nove pilotos correm 15% mais devagar. A câmera mostra 18% a mais de largura em cada ajuste de zoom. Pilotos pesados demoram um pouco mais a mudar de direção. Ao raspar uma parede, o personagem continua avançando ao longo dela. O impulso dos socos perde força com a distância.

## Controles

| Ação | P1 | P2 | Controle padrão |
|---|---|---|---|
| Mover | W A S D | Setas | Analógico esquerdo ou direcional |
| Atirar ou golpear | J | 1 | B |
| Plantar | K | 2 | X |
| Escanear ou interagir | L | 3 | Y |
| Detonar | I | 5 | A |
| Carregar especial | Segurar U | Segurar 0 | RT |
| Trocar dispositivo | Q e E | 7 e 9 ou 4 e 6 no numérico | LB e RB |
| Câmera | C | C | R3 |
| Pausar | Esc | Esc | Start |

Use as setas e Enter nos menus. F alterna tela cheia e M silencia ou reativa o áudio. No modo local com um controle, ele assume P2. Dois controles ocupam P1 e P2 pela ordem de conexão. O navegador precisa reconhecer o mapeamento padrão. Se o teclado bloquear comandos simultâneos, use um controle para P2.

## Bombas direcionais

Em **Testes de combos → Bombas direcionais**, clique no nome para executar ou na mira para editar. Clique em uma seta roxa numerada no painel de armadilhas para girar só aquela bomba. A prévia recalcula o trajeto e o dano. **R** gira a montagem inteira, **B** restaura a posição e a direção de fábrica e **N** avança até o próximo pouso. Use **I** ou clique em **Impulso** para pausar a cada onda. Na #125, observe o destino mudar de 5 para 7, 9 e 11 casas. Na #120, as quatro bombas explodem no mesmo instante. A avaliação salva inclui a orientação de cada bomba. Se você já avaliou o combo, uma experiência só substitui o resultado salvo quando você marcar **Aprovar** ou **Ajustar**.

A explosão inicial lança o piloto três casas. Cada bomba que o atinge durante esse voo acrescenta duas casas na direção em que foi plantada. A seta determina o impulso e a posição da bomba determina se o disparo alcança o piloto. Cargas alinhadas prolongam o voo, laterais desviam o alvo e cargas contrárias podem pará-lo ou inverter o sentido. Os vetores se somam antes de aplicar o limite de 11 casas por voo. O limite vale para o deslocamento em linha reta entre partida e pouso. O percurso inclui curvas, molas, painéis e novos lançamentos. Uma parede pode encurtar o voo.

| Nº | Montagem | Resultado na posição original |
| --- | --- | --- |
| #117 a #120 | Mina, 1 a 4 bombas alinhadas e fosso | 5, 7, 9 e 11 casas, com 406, 518, 606 e 670 de dano |
| #121 | Duas cargas laterais | 3 casas à frente e 4 para o lado até o fosso |
| #122 | Dois pares opostos | 3 casas, com o mesmo dano de #120 |
| #123 | Quatro cargas contrárias | Inversão e pouso 5 casas atrás da mina |
| #124 | Cinco bombas em dois sentidos | Voo diagonal de 9,4 casas até a bobina |
| #125 | Quatro ondas de choque sucessivas | Um único voo de 11 casas |
| #126 | Duas minas e quatro bombas | Voos de 5 e 9 casas com uma curva de 90° |
| #127 | Três minas, três bombas e doze molas | 18 acertos e 48,5 casas percorridas |
| #128 | Dois voos com quatro bombas e vinte painéis | 26 acertos, 164 casas e 892 de dano |
| #129 | Duas minas, duas bombas e gás | Dois voos de 5 casas até a nuvem tóxica |
| #130 | Três minas, três bombas e dois vórtices | O primeiro vórtice puxa o alvo para outra mina e o segundo o captura no fim |
| #131 | Uma mina, quatro bombas e um detonador | Ida e volta ao ponto inicial em dois voos de 7 casas |
| #132 | Dezoito minas, três bombas e 22 painéis | 43 acertos, 202 casas percorridas e 890 de dano |

Em **Duelo contra CPU** e **Dois jogadores**, ative **Bombas**. Cada piloto recebe uma rota espelhada e um kit temporário de Mina, Bomba e Mola. Os pontos roxos na prévia indicam as cargas e o ponto branco indica o pouso final. Para criar uma combinação própria, olhe na direção desejada ao plantar cada bomba. O desenho da trajetória só considera dispositivos visíveis para o respectivo piloto.

## Explosões em série

Entre em **Testes de combos → Explosões em série** e clique em um nome para iniciar. A mira ao lado do nome abre a prévia. No piso, os arcos dourados indicam os voos por explosão. Use **Próximo pouso** ou a tecla **N** para avançar uma aterrissagem por vez. O jogo pausa no instante do contato, que pode disparar a próxima mina no mesmo quadro. Depois do último voo, **Concluir teste** deixa a sequência terminar. Use **Espaço** para continuar em tempo real.

| Nº | Sequência | Arremessos por explosão | Percurso em casas |
| --- | --- | ---: | ---: |
| #105 | Volta de fogo | 12 | 36 |
| #106 | Escada para o fosso | 6 | 18 |
| #107 | Choque de retorno | 8 | 24 |
| #108 | Três faixas | 14 | 42 |
| #109 | Revezamento aéreo | 7 | 30 |
| #110 | Pista de pouso | 7 | 40 |
| #111 | Anel de impacto | 18 | 54 |
| #112 | Rajada na queda | 10 | 32 |
| #113 | Norte e sul | 16 | 48 |
| #114 | Descarga no centro | 16 | 48 |
| #115 | Do ar ao trilho | 14 | 93 |
| #116 | Dezenove detonações | 19 | 57 |

A distância inclui molas e painéis nas rotas mistas. Só as explosões que iniciam um novo voo contam como arremessos. Para uma sequência só com minas, experimente **#105**, **#108**, **#111**, **#113** ou **#116**.

Ao plantar uma **Mina**, vire para a próxima casa de pouso. O centro da mina define a partida e a seta indica a direção. Em terreno plano e livre o alvo voa três casas. Para conectar outra mina, plante-a no ponto de pouso. As explosões de bomba e detonador lançam para fora do centro. O impacto direto do canhão segue a direção do tiro. Muros interrompem o movimento e desníveis podem mudar o pouso. O peso do piloto influencia a duração e a altura do voo.

Os danos diminuem a cada mina consecutiva para permitir a execução das séries longas. Uma bomba que atinge o piloto no ar também altera a trajetória. Escudos e invulnerabilidade continuam protegendo o piloto. O relatório informa os alcances dos voos amplificados e quantos foram interrompidos.

No **Duelo contra CPU** ou em **Dois jogadores**, ative **Explosivos** para preparar uma trilha espelhada de minas para cada piloto. O ponto branco da prévia indica o pouso final. A arena 25, **Maré • Quadrante**, na área ampliada, oferece 17 lançamentos por jogador. Escolha uma das três rotas prontas por vez. Desative a opção selecionada para voltar aos kits salvos.

## Combos longos

Abra **Testes de combos → Combos longos** para ver as 40 rotas, incluindo explosões e bombas direcionais. As primeiras 12 vão de **#093 a #104**. Use a mira ao lado do nome para inspecionar a prévia. As setas indicam a direção de cada lançamento. Os números mostram as armadilhas na ordem planejada. A barra avança com os acertos reais, inclusive quando duas bombas disparam juntas. A distância soma o deslocamento horizontal a partir do primeiro lançamento, sem contar a corrida de aproximação. Muros e desníveis podem mudar a distância.

| Nº | Sequência | O que observar |
| --- | --- | --- |
| #093 | Órbita explosiva | A mola leva da borda ao centro |
| #094 | Oito infinito | Uma mola passa sobre a outra antes de fechar o oito |
| #095 | Serpente elétrica | Retas longas terminam com descarga e bombas |
| #096 | De polo a polo | Mudanças de eixo com dois saltos |
| #097 | Doze saltos | Doze molas e uma reta final |
| #098 | Olho do furacão | O vórtice puxa o alvo até o fosso |
| #099 | Curto-circuito | A bobina alcança uma mina fora da pista |
| #100 | Cem casas | A espiral percorre exatamente cem casas |
| #101 | Quatro pontas | A rota toca os quatro lados |
| #102 | Trama de fogo | 120 casas e 458 de dano nos cruzamentos |
| #103 | Escada aérea | A rota reutiliza o espaço sob os saltos |
| #104 | Varredura total | 26 acertos, com uma mina e quatro bombas no fim |

Para posicionar, mova o mouse até a casa que receberá a primeira armadilha. **R** gira toda a rota em torno do centro da arena. Uma trajetória grande pode ocupar quase o tabuleiro inteiro. Se a prévia indicar bloqueio, o círculo verde aponta a casa mais próxima em que o combo funciona inteiro. Use **B** para restaurar a posição original. Depois do primeiro lançamento, o alvo não recebe mais nenhum comando de movimento. A sequência depende das colisões e do impulso real de cada dispositivo. O feedback inclui o número da sequência, a posição de cada peça, sua orientação relativa, o dano, a distância e o pico do combo.

Em **Duelo contra CPU** e **Dois jogadores**, ative **Combos longos** antes de iniciar. A prévia mostra as duas rotas espelhadas. O círculo vazado marca a entrada e o ponto branco marca a mina final. A opção substitui as armadilhas iniciais comuns e usa temporariamente Impulso, Mola e Mina. O kit salvo permanece intacto. O estoque mostrado durante a luta já desconta as peças plantadas.

Acerte ou empurre o adversário até a entrada para aproveitar a sequência completa. Uma entrada lateral pode ativar só a parte final. Use o scanner para descobrir e desarmar trechos rivais. Os trajetos variam por arena e tamanho. As peças são consumidas ao disparar e você pode continuar a montar novas combinações com o estoque restante.

## Testes de combos

Abra **Testes de combos** no menu principal ou no treino. As sequências **#001 a #008** preservam as oito demonstrações do laboratório original. As **#009 a #092** cobrem os 84 conjuntos de três armadilhas diferentes. O número acompanha a montagem, mesmo quando você muda o piloto, o alvo ou a orientação. Você também pode entrar por **Editar kit → Testar este kit** para experimentar o rascunho antes de salvar.

1. Clique no nome de uma sequência para montar a pista e soltar o alvo automaticamente. Busque por número, nome, armadilha ou piloto. Use os filtros para ver as demonstrações, todos os kits, os kits dos pilotos, os conjuntos prontos, o kit atual de P1 ou as avaliações.
2. Para escolher o local, clique na mira ao lado de uma sequência ou em **Posicionar**. A primeira casa acompanha o mouse na arena de 17 × 17. As outras mantêm as distâncias entre si. **R** ou o botão direito gira o conjunto em 90°. O alvo precisa de três casas livres para chegar ao início.
3. Confira as casas numeradas e o trajeto desenhado. Verde indica que todos os dispositivos atingem o alvo. Amarelo aponta uma sequência parcial, que ainda pode ser testada. Em vermelho, a montagem é inválida e o painel explica o motivo. Clique no piso para executar. No celular, toque uma vez para prever e outra para iniciar.
4. Compare a previsão, a ordem real de ativação e o dano sofrido. O teste usa o relógio fixo da partida. Acelerar ou desacelerar muda apenas a reprodução. **Espaço** pausa ou continua e **T** alterna entre 1×, 0,5× e 2×. **P** reposiciona e **B** restaura a posição padrão.
5. Marque **Aprovar** ou **Ajustar**, escreva uma observação e use **Próximo pendente**. As avaliações ficam salvas por sequência no navegador. Clique no mesmo parecer para voltar a pendente. Testar outra posição preserva a avaliação anterior até você aprovar a nova posição ou marcá-la para ajuste. Os testes não alteram o histórico de partidas.
6. **Copiar feedback** prepara o texto para você colar na conversa com o número, kit, posição, rotação, pilotos, dano, ativações e observação. O botão de lista ao lado copia o conjunto de avaliações. Nada é enviado automaticamente.

Os kits **#058, #059, #060, #062, #063, #064, #066, #067, #069 e #071** contêm uma bomba sem um dispositivo capaz de acioná-la. Na configuração inicial, dois dos três aparelhos atingem o alvo. Esse aviso permite avaliar o efeito de um gatilho ausente. Nas outras 82 sequências, todos os dispositivos da montagem atingem o alvo na posição padrão. Uma demonstração pode usar apenas parte do estoque ou repetir uma peça.

## Armadilhas e laboratório

Escolha **Editar kit** na preparação do duelo. Selecione uma das três posições e toque numa armadilha. Escolher uma que já está equipada troca a posição das duas. **Aplicar kit** salva no navegador por jogador e piloto. **Kit original** recupera os dispositivos de fábrica, e **Voltar** cancela as edições. As nove opções permitem 84 combinações distintas. Os adversários da campanha mantêm os equipamentos da história.

Em **Treino livre → Laboratório de combos**, o alvo se move automaticamente. As oito sequências usam o mesmo motor de combate dos duelos. O painel mostra a ordem real dos disparos e os pontos de vida perdidos. Troque de exemplo com ← e →, repita com Espaço e alterne entre 0,65× e 1× com T. **Usar kit** abre a configuração para praticar por conta própria. No controle, use LB e RB para trocar, A para repetir, Y para mudar a velocidade e X para abrir o kit.

Com **Criar combo** ou **B**, monte sua própria pista com o kit atual de P1. Use os números de 1 a 7 ou toque em cada casa até escolher o dispositivo. O editor respeita o estoque e deixa as células vazias quando necessário. **Editar kit** permite mudar de equipamento. Mudar o kit limpa a pista. Pressione **Espaço** para iniciar ou repetir. Se plantou um detonador, aperte **I** quando o alvo estiver no alcance. **B** retorna à edição. Com controle, mova o cursor com LB e RB, altere a casa com X, teste com A e detone com RT.

- **Mola** lança o rival por três casas em terreno plano. O voo pode passar por cima de outras armadilhas. Muros e desníveis mudam o pouso.
- **Vórtice** puxa o adversário por até 2,35 casas. Ao revelar o aparelho, o scanner desliga a ativação por proximidade. Pisar nele ainda o aciona.
- **Bobina** atordoa e dispara outras bobinas, minas, bombas e detonadores a até duas casas, no mesmo nível e com passagem livre.
- O traçado no chão indica o percurso de Mina, Mola e Impulso. As ligações entre explosivos aparecem durante o plantio ou a varredura, sem entregar dispositivos ocultos do rival.

## Armas

No treino livre, os nove pilotos ficam disponíveis desde o início. Cada piloto tem sua arma, com modelo, recuo, áudio e efeitos próprios.

| Piloto | Arma | Comportamento |
|---|---|---|
| Raia | Pistola | Um tiro preciso em linha reta |
| Lastro | Escopeta | Cinco projéteis em leque com alcance curto |
| Brisa | Íons | Acelera em voo |
| Névoa | Dupla | Duas trajetórias convergentes |
| Dique | Arco | Flecha com queda pela gravidade |
| Fenda | Disco | Um ricochete com perda de velocidade e dano |
| Ápice | Tripla | Três disparos espaçados por quatro passos de simulação |
| Titan | Canhão | Recuo, dano em área e arremesso de três casas |
| Íris | Pulsar | Duas trajetórias helicoidais |

## Primeiro combo

1. Escolha Raia com o kit original. Com E, selecione o detonador e plante com K em um cruzamento.
2. Ande uma casa, selecione bomba e plante. Repita em casas vizinhas para prolongar a explosão.
3. Saia da área e atraia o rival até a linha de bombas. Aperte I quando ele entrar no alcance.
4. Se encontrar outro piloto em curta distância, J pode empurrá-lo para uma mina. Brisa e Fenda também podem alinhar painéis de impulso com os corredores.

Cada câmera mostra os dispositivos do piloto correspondente. O scanner reduz sua velocidade pela metade e revela armadilhas inimigas por oito segundos. Solte o botão e pressione de novo ao lado da armadilha revelada. Repita a sequência indicada antes do fim do prazo. Se errar ou sofrer dano durante o desarme, o dispositivo será ativado. Mantenha o mesmo botão pressionado sobre uma armadilha sua para recuperá-la.

A bomba precisa de uma explosão próxima. A mina ativa com contato. O fosso imobiliza. O gás tem temporizador e intoxica ambos os pilotos. O painel lança na direção em que você estava virado ao plantar e alinha o piloto com o centro da casa. Explosões podem atingir o próprio dono.

## Modos e progresso

- **Duelo contra CPU** oferece três dificuldades. Em Opções, é possível trocar entre tela dividida e câmera individual.
- **Dois jogadores** usa tela dividida local. A câmera de cima pertence a P1.
- **Campanha** tem seis duelos, adversários e regras fixas. As etapas 3, 4 e 5 liberam Ápice, Titan e Íris. A vitória final libera uma nova campanha e mantém os pilotos.
- **Treino livre** usa câmera única, alvo fixo e pistas de ação. O treino fica fora dos recordes.
- **Recordes** guarda os últimos cinco resultados, vitórias de P1 e maior sequência. O progresso é salvo no armazenamento local do navegador. Trocar de navegador, endereço, perfil ou apagar os dados pode separar ou remover o progresso.

Vence quem eliminar o rival ou terminar com maior porcentagem de vida. O minimapa marca os pilotos, portais e suprimentos. Rampas conectam os dois níveis. Placas de risco pulsam antes da descarga e portais roxos ligam os extremos da arena. Há reposição de armadilhas, cura, velocidade, escudo e especial.

## Desenvolvimento

Use Node 24 na pasta do projeto. Para reinstalar as dependências e reconstruir o arquivo jogável, execute no PowerShell

```powershell
npm.cmd ci --ignore-scripts
node tools/models.mjs
npm.cmd test
npm.cmd run build
node tools/playtest.mjs
node tools/test-combos.mjs
node tools/test-routes.mjs
node tools/test-blasts.mjs
node tools/test-power.mjs
node tools/duels.mjs --all
node tools/duels.mjs --all --custom
```

O teste visual usa o Chrome ou Edge instalado, em perfil temporário. A variável CHROME permite informar outro executável. A variável opcional VOLTA_CAPTURES define a pasta das capturas de teste. Para servir localmente, npm.cmd start reconstrói e serve somente o jogo em http://127.0.0.1:4186.

| Arquivo | Função |
|---|---|
| src/routes.js, src/blastRoutes.js, src/powerRoutes.js, src/sequences.js, src/circuits.js | Rotas longas, rotação e circuitos dos duelos |
| src/catalog.js, src/trials.js | Números estáveis, arena de testes, projeção e execução por posição |
| src/testdesk.js, src/testpanel.js, src/testdesk.css, src/trialFx.js | Controles, lista, grade e trajetórias de teste |
| src/assessments.js | Avaliações e texto de feedback no navegador |
| src/armory.js, src/loadout.js, src/lab.js, src/workbench.js | Kits por piloto e laboratório de combos |
| src/weapons.js, src/projectileFx.js | Balística, projéteis, rastros e impactos |
| src/sim.js, src/fighters.js | Simulação em passos de 1/60 s, desarme, combate e balanceamento |
| src/maps.js, src/bot.js | 36 arenas em oito temas e dois tamanhos, geração determinística, rotas e IA |
| art/*.sculta, tools/models.mjs | Modelagem e conversão de 16 sólidos para src/solids.js |
| src/models.js, src/view.js, src/scenery.js | Pilotos articulados, câmeras, dispositivos e cenários |
| src/main.js, src/screens.js, src/hud.js | Entrada, campanha, menu e interface de partida |
| src/replay.js | Últimos 151 estados visuais e duração da cena final |
| src/sound.js | Música eletrônica e efeitos sintetizados com Web Audio |
| test/*.test.js, tools/playtest.mjs, tools/duels.mjs | Testes de regras, animações, partidas no navegador e simulações da IA |

## Componentes e créditos

O projeto usa o [GameFeel.js do OpenGame](https://github.com/nexu-io/opengame/tree/cf0cfce9853d83996b2b89a569f960e9bef4774b/templates/game-kits/vendor) para o retorno visual de dano por jogador e preferências de movimento. O adaptador local three.module.min.js aponta para a dependência Three.js instalada. Os testes de navegador seguem as verificações de entrada, resolução e console sugeridas pela documentação do OpenGame.

O [Sculta](https://github.com/wrong-nebula/sculta) 0.4.7 gera a geometria a partir das receitas da pasta art. O jogo inclui as malhas convertidas. As licenças e atribuições de OpenGame, GameFactory-3A, Three.js e das fontes Archivo, Barlow Condensed e IBM Plex Mono estão em vendor.

Pilotos, história, composição musical, modelos, cenários e interface são criações próprias do projeto.
