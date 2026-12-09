const photoMatches = new Map([
  ['ca-3a7a9ca9326e19e59e0908ef', [2]],
  ['ca-d66104d5212f35f00076d4d4', [3]],
  ['ca-70bc1bbc812144f790f56588', [12]],
  ['ca-6f9e18d466e6b6cafeaf1dbc', [36]],
  ['ca-1fea594842f20056902e8542', [11, 'Ice']],
  ['ca-ed95618816309f6ab9721aa1', [11, 'Ice']],
  ['ca-02c924ff1103d55249cf71c2', [11, 'Ice']],
  ['ca-16a5f241f56f0fa16ab09487', [17, 'Rosa']],
  ['ca-48da01df4fd59c3f17a8e128', [18, 'Dinos']],
  ['ca-edda80654ccbe8f5141f8d17', [18, 'Unicórnio']],
  ['ca-93dd9253a5ecfd62370619ee', [24, 'Direito']],
  ['ca-f83c2bac5f836a97aa99dc31', [24, 'Esquerdo']],
  ['ca-de03c72d58f7bc004d8c29ec', [25, 'Direito']],
  ['ca-b0805e4068fdc9d7c0d69aec', [25, 'Esquerdo']],
  ['ca-1ef2211200e4bc048954f85c', [35, 'Sand Blue']],
  ['ca-f5fbd72c8fd0166230b13451', [35, 'Deepline']],
  ['ca-ec41a19b99811a9a5cc58b71', [30, undefined, 'Preto e Branco com Lentes azul']],
])

const productFamilies = [
  [/\bcanijet\b/, 'Acessórios', 'Ferramenta dobrável para retirar cabos e detritos presos na turbina do jet ski ou na hélice. Reúne um gancho e uma lâmina serrilhada na mesma peça.', { Marca: 'Âncora Alfa', Modelo: 'Canijet', Material: 'Aço inoxidável' }],
  [/\bancora alfa compact\b/, 'Âncoras', 'Kit de ancoragem para jet ski com âncora dobrável. A haste recolhe para facilitar o transporte e guardar a âncora no compartimento da embarcação.', { Marca: 'Âncora Alfa', Modelo: 'Compact' }],
  [/\bcoletes?\b.*\bhydro citrus\b/, 'Coletes', 'Colete náutico da linha Hydro Citrus da Prolife. Confira a cor e o tamanho do item ao escolher a opção.', { Marca: 'Prolife', Modelo: 'Hydro Citrus' }],
  [/\bcoletes?\b.*\bpro ?life\b.*\bn1\b/, 'Coletes', 'Colete náutico Prolife N1. Escolha o tamanho pela opção disponível e confira as medidas de ajuste com a Usina.', { Marca: 'Prolife', Modelo: 'N1' }],
  [/\bcolete\b.*\bpet aventura\b/, 'Coletes', 'Colete de flutuação para cães da linha Pet Aventura. Confira a cor e o tamanho na ficha antes de escolher.', { Modelo: 'Pet Aventura' }],
  [/\bcolete\b.*\binfantil\b.*\bpro ?life\b|\bcolete\b.*\bpro ?life\b.*\binfantil\b/, 'Coletes', 'Colete infantil Prolife para atividades na água. Confira a estampa e a faixa de peso indicada na etiqueta do modelo.', { Marca: 'Prolife' }],
  [/\bcalca slim 1 0 mm neo\b/, 'Roupas', 'Calça Johnn Brava da linha Neo, com corte slim e neoprene de 1 mm. Confira os tamanhos disponíveis na ficha.', { Marca: 'Johnn Brava', Modelo: 'Slim Neo', Espessura: '1 mm', Material: 'Neoprene' }],
  [/\bponcho atoalhado\b/, 'Roupas', 'Poncho atoalhado para se secar e facilitar a troca de roupa depois de sair da água.', { Marca: 'Johnn Brava' }],
  // Description and specs from the Accuri 2 pages of mxparts.com.br and gringamx.com.
  [/\baccuri 2\b/, 'Óculos', 'Óculos 100% Accuri 2 com amplo campo de visão e bom encaixe no rosto e no capacete. ' +
    'A armação é de uretano flexível e resistente a torções. A lente de policarbonato tem proteção UV-A, UV-B e UV-C e tratamento antiembaçante. ' +
    'Três camadas de espuma hipoalergênica absorvem o suor, e a tira larga tem silicone por dentro para firmar no capacete.', {
    Marca: '100%', Modelo: 'Accuri 2', Armação: 'Uretano flexível', Lente: 'Policarbonato com proteção UV-A, UV-B e UV-C',
    Antiembaçante: 'Sim', Espuma: 'Três camadas hipoalergênicas', Tira: '45 mm, com silicone interno',
    'Encaixe da lente': '9 pontos, compatível com Strata 2 e Racecraft 2', 'Pinos para tear-off': '3', Peso: 'Cerca de 140 g',
  }],
  [/\bstrata 2\b.*\b(?:juvenil|mini|infantil)\b/, 'Óculos', 'Óculos 100% Strata 2 Juvenil para pilotagem off-road. A armação tem ajuste para pilotos jovens, com espuma facial de duas camadas que ajuda a absorver o suor. A tira de 40 mm com silicone firma os óculos no capacete, e a lente de policarbonato tem tratamento antiembaçante.', { Marca: '100%', Modelo: 'Strata 2 Juvenil' }],
  [/\bstrata 2\b/, 'Óculos', 'Óculos 100% Strata 2 para motocross, trilha e mountain bike. A espuma facial de duas camadas ajuda a absorver o suor, ' +
    'e a tira de 40 mm com silicone firma os óculos no capacete. A lente de policarbonato tem tratamento antiembaçante e encaixe de nove pontos. ' +
    'Confira se a variante escolhida tem lente transparente ou espelhada.', {
    Marca: '100%', Modelo: 'Strata 2', Lente: 'Policarbonato com tratamento antiembaçante',
    Espuma: 'Duas camadas', Tira: '40 mm, com revestimento de silicone', 'Encaixe da lente': '9 pontos',
    'Compatibilidade de lentes e tear-offs': 'Strata 2, Accuri 2 e Racecraft 2',
    'Lentes transparentes': 'Blue, Neon Orange, Pink, White, Solar Eclipse, Grey, Neon Green e Amarelo Neon',
    'Lentes espelhadas': 'Espelhado Solar Eclipse (dourada), Espelhado White (prateada) e Maupiti (prateada)',
  }],
  [/\bstrata\b/, 'Óculos', 'Óculos da linha Strata da 100% para pilotagem off-road. Confira a versão e a cor da lente na ficha do produto.', { Marca: '100%', Modelo: 'Strata' }],
  [/\b(speedcraft|racetrap)\b/, 'Óculos', 'Óculos esportivos da 100% para ciclismo. Confira a cor e a configuração da lente na identificação do item.', { Marca: '100%' }],
  [/\boculos\b.*\b(erba|hakan|renshaw|slent)\b/, 'Óculos', 'Óculos da linha 100%. Veja o nome completo da versão para confirmar o acabamento da armação e a lente.', { Marca: '100%' }],
  [/\bluva\b.*\b(airmatic|exceeda|ridecamp|sling)\b/, 'Roupas', 'Luva esportiva da 100% para pilotagem. O tamanho e a cor disponíveis constam no nome ou na opção do produto.', { Marca: '100%' }],
  [/\bcapacetes?\b.*\bwraaap\b/, 'Equipamentos', 'Capacete off-road Airoh WRAAAP. A identificação do item indica o acabamento e a medida cadastrada.', { Marca: 'Airoh', Modelo: 'WRAAAP' }],
  [/\bbolsa (?:estanque|estaque)\b/, 'Acessórios', 'Bolsa estanque para organizar e transportar pertences nos passeios de jet ski. Confira a capacidade e as medidas indicadas para a versão selecionada.'],
  [/\bsapatilha water pro\b/, 'Roupas', 'Sapatilha para atividades aquáticas da linha Water Pro. Confira a cor e o tamanho na ficha.', { Modelo: 'Water Pro' }],
  // From the Mercado Livre listings of the 2 m, 3 m and 5 m kits; only what the listings agree on.
  [/\bkit cabo rebocador\b/, 'Acessórios', 'Kit para rebocar e atracar jet ski, com cabo trançado de 8 mm, boia flutuante e dois mosquetões de engate rápido. ' +
    'A boia mantém o cabo na superfície, o que evita que ele afunde ou se enrosque na turbina. Vem montado e pronto para usar. ' +
    'Escolha o comprimento: 2, 3 ou 5 metros.', {
    Marca: 'Âncora Alfa', Cabo: 'Trançado, 8 mm de diâmetro', Material: 'Náilon', Boia: 'Flutuante, 110 × 60 mm',
    Mosquetões: '2, de engate rápido (110 × 45 mm)', Comprimentos: '2, 3 ou 5 m', Uso: 'Reboque, atracação e resgate de jet ski',
  }],
  [/\bsuporte\b.*\b(?:camera insta|insta ?360)\b/, 'Acessórios', 'Suporte para câmera de ação Insta360 para uso em jet ski. Confirme o encaixe com a câmera e a moto aquática antes da compra.'],
  [/\bsuporte\b.*\b(?:copo|porta copo)\b/, 'Acessórios', 'Suporte para copo de jet ski. Confira a indicação de casco e de lado de instalação quando constar na identificação da peça.'],
  [/\bcapa sea doo nylon\b/, 'Acessórios', 'Capa de nylon para proteger o jet ski quando estiver fora de uso. Os modelos e o ano cadastrados constam no nome da peça.', { Material: 'Nylon' }],
  [/\bcamisa lycra pro ?life 703l\b/, 'Roupas', 'Camisa Prolife 703L de manga longa para atividades ao ar livre e esportes aquáticos. Consulte a tabela da marca para escolher o tamanho.', { Marca: 'Prolife', Modelo: '703L' }],
  [/\badaptador para kit de adocamento\b/, 'Acessórios', 'Adaptador para conectar o kit de adoçamento do jet ski. Confira o encaixe da peça com o seu kit.'],
  [/\bboia inflavel deck flutuante 244x244cm\b/, 'Acessórios', 'Deck inflável quadrado que forma uma plataforma flutuante para lazer. O modelo cadastrado tem 244 cm de lado.', { Formato: 'Quadrado', Dimensões: '244 × 244 cm' }],
  [/\bchave sea doo para codificar\b/, 'Acessórios', 'Chave Sea-Doo para programação no jet ski. Consulte o código de peça e a compatibilidade com o seu modelo.', { Marca: 'Sea-Doo' }],
  [/\bcold sak 15l duffle\b/, 'Acessórios', 'Bolsa térmica de 15 litros no formato duffle para levar bebidas e alimentos em passeios.', { Capacidade: '15 L' }],
  [/\bdefensa para jet ski alfa\b/, 'Acessórios', 'Defensa para usar na atracação do jet ski. Ajuda a reduzir o contato direto entre o casco e o atracadouro.'],
  [/\bfiltro de oleo\b.*\bsea doo 4t brp\b/, 'Acessórios', 'Filtro de óleo para manutenção de jet ski Sea-Doo de quatro tempos. Confirme o código da peça para o motor do seu modelo.', { Marca: 'BRP' }],
  [/\bblusa supreme de neoprene\b/, 'Roupas', 'Blusa de neoprene Johnn Brava da linha Supreme para esportes aquáticos.', { Marca: 'Johnn Brava', Modelo: 'Supreme', Material: 'Neoprene' }],
  [/\bjohnn brava lycra preta uv\b/, 'Roupas', 'Camiseta de lycra preta Johnn Brava para atividades na água e ao ar livre.', { Marca: 'Johnn Brava', Cor: 'Preta' }],
  [/\bjohnn brava sunga neo\b/, 'Roupas', 'Sunga Johnn Brava da linha Neo. A ficha mostra os tamanhos disponíveis para escolher.', { Marca: 'Johnn Brava', Linha: 'Neo' }],
  [/\bkit mascara oculos mergulho snorkel respirador\b/, 'Óculos', 'Conjunto com máscara de mergulho e snorkel para respiração na superfície.'],
  [/\btampa de acesso casco jet original sea doo\b/, 'Acessórios', 'Tampa para o ponto de acesso do casco de jet ski Sea-Doo. Confira as medidas e o código da peça para o seu modelo.', { Marca: 'Sea-Doo' }],
  [/\btanque externo com suporte jet cooler\b/, 'Acessórios', 'Tanque externo acompanhado de suporte da linha Jet Cooler. Confirme a capacidade e o encaixe com a Usina antes da compra.'],
]

const categoryPatterns = [
  [/\bcolete\b/, 'Coletes'],
  [/\b(?:calca|camisa|blusa|lycra|sunga|poncho|luva|sapatilha)\b/, 'Roupas'],
  [/\boculos\b/, 'Óculos'],
  [/\bancora\b/, 'Âncoras'],
  [/\b(?:capa|bolsa|suporte|filtro|chave|tampa|boia|cabo|cooler|tanque|defensa|adaptador)\b/, 'Acessórios'],
]

export function productContent(id, normalizedName, legacyById, normalize, options) {
  const [, category, description, specs] = productFamilies.find(([pattern]) => pattern.test(normalizedName)) ?? []
  const [photoId, color, optionLabel] = photoMatches.get(id) ?? []
  const source = legacyById.get(photoId)
  const hasMatchingColor = !color || options.every(option =>
    (' ' + normalize(option.label) + ' ').includes(' ' + normalize(color) + ' '))
  const hasMatchingOption = !optionLabel || (options.length === 1 && normalize(options[0].label) === normalize(optionLabel))
  return {
    category: category ?? categoryPatterns.find(([pattern]) => pattern.test(normalizedName))?.[1],
    description,
    specs,
    images: hasMatchingColor && hasMatchingOption
      ? color ? source?.imagensPorCor?.[color] : source?.imagens
      : undefined,
  }
}
