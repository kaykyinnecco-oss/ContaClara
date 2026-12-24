# Leitor e regras de energia

Versão 1. O leitor em lib/reader.ts agrupa fragmentos de texto do PDF.js por coordenadas e reconhece campos por rótulos e tabelas no padrão NF3e. Recebe PDF digital de até 8 MB e 8 páginas. Valida Enel Rio, classe B1 e perfil declarado, datas, instalação, consumo, itens e total em centavos. A seleção e a leitura ocorrem após a verificação de acesso. A confirmação envia somente campos estruturados. O PDF não vai ao banco. Este processo não autentica a origem do documento.

As referências são o [guia da fatura NF3e do Rio](https://www.enel.com.br/content/dam/enel-br/megamenu/para-voc%C3%AA/entenda-sua-conta/rj/1051_BTL_alteracao_img_entenda_sua_conta_rj_nf3e_02.pdf), a [estrutura de geração distribuída da Enel](https://www.enel.com.br/pt/Corporativo_e_Governo/geracao-distribuida/estrutura-da-fatura-de-energia.html) e a [base tarifária da ANEEL](https://www.gov.br/aneel/pt-br/centrais-de-conteudos/relatorios-e-indicadores/tarifas-e-informacoes-economico-financeiras). Essas fontes orientam o layout e os conceitos. Não determinam sozinhas a conta de um imóvel.

## Regras

- Valores BRL em centavos. Não duplicar ICMS, PIS e Cofins incluídos nas linhas. Uma diferença entre soma e total impede a análise. Sem medição de injeção não usar a compensação em seu lugar.
- Comparar apenas meses vizinhos, mesma instalação e ciclos contíguos. Não atribuir causa física às diferenças. Geração do mesmo período menos injeção dá o uso direto. Somar à retirada da rede para estimar o consumo.
- O modelo linear-tax-inclusive-v1 admite exclusivamente uma tarifa final linear com tributos incluídos e iluminação fixa. Em tariff_rules indicar version, distributor, category, municipality, valid_from, valid_until, source e terms. Os termos são model, full e compensated em centavos por kWh, floorKwh e lightingCents. Exigir fonte oficial, enquadramento correto e revisão antes de definir verified. As datas precisam cobrir todo o ciclo. Regras sobrepostas, itens extraordinários, bandeira cobrada à parte, Fio B separado, impostos avulsos ou incompatibilidade do cálculo com a fatura impedem a projeção monetária. Regras com faixas, mudança de vigência ou incidência variável exigem um modelo adicional específico validado.
- Sem regra confirmada, apresentar apenas medidas disponíveis. A base real começa sem tarifas de produção. Nunca importar os valores fictícios de tests/family.ts.

## Homologação necessária

Validar PDFs originais autorizados e anonimizados, incluindo variação de coordenadas e rótulos, sinal de créditos, colunas TE e TUSD com impostos, desconto de geração, custo de disponibilidade, bandeiras, crédito a vencer, mudança de medidor, datas e múltiplas páginas. Conferir leitura anterior e atual com fator multiplicador, injeção física, saldo e total com a distribuidora. Testar cenários de compensação parcial, integral e mudança de tarifa. Conferir enquadramento da geração, município, tipo de ligação, classe, tributos e iluminação municipal antes de publicar cada regra. Não há validação com documentos reais nesta entrega.
