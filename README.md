# Project-CLIP

Organizador de contatos para importar planilhas, selecionar emails e copiá-los para a área de transferência.

## Como usar

Inicie um servidor web local na pasta do projeto (por exemplo, `python3 -m http.server 8000`) e abra `http://localhost:8000` no navegador. Importe arquivos `.xlsx`, `.xls`, `.xlsm` ou `.csv`. Cada arquivo importado cria uma nova aba; o nome da aba pode ser editado e as planilhas, seleções e categorias ficam salvas no armazenamento local do navegador.

Crie categorias, selecione contatos e aplique uma categoria para organizar a lista. Use o filtro para visualizar os contatos por categoria e **Copiar emails selecionados** para copiar os endereços válidos, um por linha.

O leitor de planilhas é carregado pelo jsDelivr, então é necessária uma conexão com a internet para importar arquivos.

## Testes

Execute `node --test tests/organizer.test.mjs` para validar a leitura de tabelas e as operações de seleção e categoria.
