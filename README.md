# Clip — listas de contatos

Aplicação web para importar planilhas de contatos, organizar emails por categoria e copiar os contatos selecionados. A interface abre em inglês; use o seletor de idioma para alternar entre inglês, português e espanhol.

## Usar localmente

Sirva a pasta do projeto por HTTP, por exemplo:

```sh
python3 -m http.server 8000
```

Abra `http://localhost:8000`. Os arquivos CSV e TSV são lidos pelo navegador. A leitura de XLSX e XLS usa SheetJS via CDN, portanto requer conexão com a internet. As planilhas, categorias e seleções ficam salvas no IndexedDB do navegador.
